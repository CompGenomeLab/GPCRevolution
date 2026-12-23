'use client';

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Download } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Slider } from '@/components/ui/slider';
import { callGroup, summarizeColumn } from '@/lib/conservation-entropy';
import { saveFile, saveThemedChart } from '@/lib/download';
import { ENTROPY_COLORS, maxEntropyOf, scaleColor } from '@/lib/entropy-color';
import EntropyStructure from '@/components/structure/EntropyStructure';

interface ConservationEntropyPlotProps {
  /** rows of the comparison table, one per residue of the reference: `<gene>_resNum`, `<gene>_Conservation` ... */
  resultData: Record<string, string>[];
  /** the reference first, then the receptors compared with it */
  receptorNames: string[];
  referenceReceptor: string;
  /** the reference, for its structure */
  reference: { geneName: string; accession: string; conservationFile: string };
  /** rows of every column of the alignment, also those where the reference has a gap; empty if the comparison is of some residues */
  alignmentRows: Record<string, string>[];
  thresholds: Thresholds;
  onThresholdsChange: (thresholds: Thresholds) => void;
  /** compares the same receptors with another of them as the reference */
  onReferenceChange: (gene: string) => void;
}

interface Thresholds {
  /** % conservation from which a receptor is conserved at a position */
  receptor: number;
  /** % of the receptors conserved from which a position is kept */
  group: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { receptor: 70, group: 50 };

interface Position {
  residue: string;
  aa: string;
  region: string;
  gpcrdb: string;
  /** % of the receptors conserved at this position, and how many that is */
  percent: number;
  conserved: number;
  entropy: number;
  /** where it is drawn, in the units of the plot: points at the same place are moved a little at random, so that none hides another */
  x: number;
  y: number;
}

const WIDTH = 640;
const HEIGHT = 400;
/** the color scale below the plot, part of the drawing so that the SVG download has it */
const SCALE = { width: 220, height: 10, space: 36 };
const MARGIN = { top: 16, right: 20, bottom: 48, left: 56 };
/** how far points at the same place are moved at most: bits of entropy and % conserved (the manuscript used 0.06 and 2.5) */
const SPREAD_ENTROPY = 0.08;
const SPREAD_PERCENT = 2.5;
/** grey of the positions below the minimum, as the Superfamily Logo greys positions (rgba(128, 128, 128, 0.7)) */
const DIMMED = 'rgba(128, 128, 128, 0.7)';
/** With this many receptors or fewer, a position can only be conserved in a few ways, and the plot is a grid of categories. */
const CATEGORICAL_MAX = 10;

/** What each receptor says about one column of the alignment. */
const callsOf = (row: Record<string, string>, receptorNames: string[], threshold: number) =>
  receptorNames.map(gene => {
    const conservation = parseFloat(row[`${gene}_Conservation`]);
    return callGroup(
      Number.isNaN(conservation) ? undefined : { conservation, conservedAA: row[`${gene}_Conserved_AA`] ?? '' },
      threshold
    );
  });

/** A random number from 0 to 1 that depends only on the seed, so that the points do not move when a slider moves. */
function seeded(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value moved past an end of its range is folded back inside, so that no point leaves the plot. */
const fold = (value: number, max: number) => {
  if (value < 0) return Math.min(max, -value);
  if (value > max) return Math.max(0, 2 * max - value);
  return value;
};

/** Points at the same place are moved at random around it, the more of them the further, up to three times the base. */
function spread(positions: Omit<Position, 'x' | 'y'>[], maxEntropy: number): Position[] {
  const places = new Map<string, number>();
  const key = (p: Omit<Position, 'x' | 'y'>) => `${p.percent.toFixed(4)}|${p.entropy.toFixed(4)}`;
  for (const p of positions) places.set(key(p), (places.get(key(p)) ?? 0) + 1);
  return positions.map(p => {
    const count = places.get(key(p)) ?? 1;
    if (count < 2) return { ...p, x: p.entropy, y: p.percent };
    const random = seeded(parseInt(p.residue, 10) || 1);
    const reach = Math.min(3, 0.5 + Math.sqrt(count) / 2);
    return {
      ...p,
      x: fold(p.entropy + (random() * 2 - 1) * SPREAD_ENTROPY * reach, maxEntropy),
      y: fold(p.percent + (random() * 2 - 1) * SPREAD_PERCENT * reach, 100),
    };
  });
}

/**
 * In the grid of categories, a position is drawn in the cell of its entropy (a column) and its number of receptors conserved (a
 * row), at a random place of the cell that depends only on the residue. x and y are in cells.
 */
function place(positions: Omit<Position, 'x' | 'y'>[], column: (entropy: number) => number): Position[] {
  return positions.map(p => {
    const random = seeded(parseInt(p.residue, 10) || 1);
    return { ...p, x: column(p.entropy) + 0.5 + (random() - 0.5) * 0.7, y: p.conserved + 0.5 + (random() - 0.5) * 0.7 };
  });
}

/**
 * Entropy against conservation of the positions of the reference receptor, over the receptors compared with it: each receptor
 * is a group, called conserved at a position when the conservation of its orthologs reaches the threshold. Positions conserved
 * in too few of the receptors can be left out.
 */
export default function ConservationEntropyPlot({
  resultData,
  receptorNames,
  referenceReceptor,
  reference,
  alignmentRows,
  thresholds,
  onThresholdsChange,
  onReferenceChange,
}: ConservationEntropyPlotProps) {
  const { receptor: threshold, group: minPercent } = thresholds;
  /** where the neutral color of the entropy is, as % of the highest entropy */
  const [midpoint, setMidpoint] = useState(50);
  const dark = useTheme().resolvedTheme === 'dark';
  const highest = maxEntropyOf(receptorNames.length);
  /** the axis title under the pointer, and where its explanation is shown */
  const [axisHint, setAxisHint] = useState<{ axis: 'x' | 'y'; left: number; top: number } | null>(null);
  const chart = useRef<SVGSVGElement>(null);
  // letters and digits only, so that every SVG editor finds it
  const gradientId = `entropy-scale-${useId().replace(/\W/g, '')}`;
  const [hovered, setHovered] = useState<{ position: Position; left: number; top: number } | null>(null);
  /**
   * The area selected on the plot. In the grid it is whole cells (columns x0 to x1 and rows y0 to y1, the upper ends excluded);
   * otherwise it is entropies and percentages. Positions outside it are dimmed, like those below the minimum.
   */
  const [area, setArea] = useState<{ x0: number; x1: number; y0: number; y1: number } | null>(null);
  /** the drag in progress, in the units of the drawing */
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const all = useMemo(
    () =>
      resultData.map(row => {
        const calls = callsOf(row, receptorNames, threshold);
        const { percentConserved, entropy } = summarizeColumn(calls);
        return {
          residue: row[`${referenceReceptor}_resNum`],
          aa: row[`${referenceReceptor}_AA`],
          region: row[`${referenceReceptor}_region`] ?? '-',
          gpcrdb: row[`${referenceReceptor}_gpcrdb`] ?? '-',
          percent: percentConserved,
          conserved: calls.filter(call => call.conserved).length,
          entropy,
        };
      }),
    [resultData, receptorNames, referenceReceptor, threshold]
  );

  /** the values of every column of the alignment, read once: with hundreds of receptors it is too slow for every slider move */
  const columnValues = useMemo(
    () =>
      alignmentRows.map(row =>
        receptorNames.map(gene => ({ gap: row[`${gene}_resNum`] === '-', conservation: parseFloat(row[`${gene}_Conservation`]) }))
      ),
    [alignmentRows, receptorNames]
  );
  /**
   * The plot has only the columns where the reference has a residue. `missed` counts the others that pass both thresholds, and
   * `best` is the receptor with the fewest of them as the reference: the present one if none has fewer.
   */
  const gaps = useMemo(() => {
    const passing = columnValues.filter(column => {
      const conserved = column.reduce((count, { conservation }) => (conservation >= threshold ? count + 1 : count), 0);
      return (conserved / receptorNames.length) * 100 >= minPercent;
    });
    const missedBy = receptorNames.map((_, i) => passing.filter(column => column[i].gap).length);
    const missed = missedBy[receptorNames.indexOf(referenceReceptor)] ?? 0;
    let best = { gene: referenceReceptor, missed };
    missedBy.forEach((count, i) => {
      if (count < best.missed) best = { gene: receptorNames[i], missed: count };
    });
    return { passing: passing.length, missed, best };
  }, [columnValues, receptorNames, referenceReceptor, threshold, minPercent]);

  const groups = receptorNames.length;
  /** few receptors: the entropies that occur are the columns of a grid, the numbers of receptors conserved its rows */
  const categorical = groups <= CATEGORICAL_MAX;
  const levels = useMemo(
    () => Array.from(new Set(all.map(p => Math.round(p.entropy * 1e4)))).sort((a, b) => a - b).map(v => v / 1e4),
    [all]
  );
  const levelOf = useCallback((entropy: number) => levels.indexOf(Math.round(entropy * 1e4) / 1e4), [levels]);

  const maxEntropy = Math.max(1, Math.ceil(Math.max(0, ...all.map(p => p.entropy)) * 2 + 0.5) / 2);
  /** a position is kept when it reaches the minimum and is inside the selected area, if there is one */
  const isKept = useCallback(
    (p: { percent: number; entropy: number; conserved: number }) => {
      if (p.percent < minPercent) return false;
      if (!area) return true;
      // in the grid by cell, so that the place of a point inside its cell does not matter
      return categorical
        ? levelOf(p.entropy) >= area.x0 && levelOf(p.entropy) < area.x1 && p.conserved >= area.y0 && p.conserved < area.y1
        : p.entropy >= area.x0 && p.entropy <= area.x1 && p.percent >= area.y0 && p.percent <= area.y1;
    },
    [minPercent, area, categorical, levelOf]
  );
  // All positions are drawn, so that the places of the points do not change with the minimum or the area; those that are not
  // kept are dimmed and drawn first, under the others.
  const drawn = useMemo(() => {
    const placed = categorical ? place(all, levelOf) : spread(all, maxEntropy);
    return [...placed.filter(p => !isKept(p)), ...placed.filter(p => isKept(p))];
  }, [all, isKept, maxEntropy, categorical, levelOf]);
  const kept = drawn.filter(isKept).length;

  // what the structure shows of each residue of the reference, by its number, and the colors of the plot
  const positions = useMemo(
    () => new Map(all.map(p => [parseInt(p.residue, 10), { ...p, kept: isKept(p) }] as const)),
    [all, isKept]
  );
  // In the grid the colors follow the order of the entropies that occur, so that the middle category has the neutral color;
  // otherwise they follow the entropy itself.
  const scalePlace = useCallback(
    (entropy: number) =>
      categorical ? (levels.length > 1 ? (levelOf(entropy) / (levels.length - 1)) * 100 : 50) : (entropy / highest) * 100,
    [categorical, levels, levelOf, highest]
  );
  const colorOf = useCallback((entropy: number) => scaleColor(scalePlace(entropy), midpoint, dark), [scalePlace, midpoint, dark]);
  /** the entropy at the midpoint: the category nearest to it in the grid */
  const midEntropy = categorical && levels.length ? levels[Math.round((midpoint / 100) * (levels.length - 1))] : (midpoint / 100) * highest;
  const legend = useMemo(
    () => [
      { color: scaleColor(0, midpoint, dark), label: `Low entropy${categorical && levels.length ? ` (${levels[0].toFixed(2)} bits)` : ''}` },
      { color: scaleColor(midpoint, midpoint, dark), label: `Midpoint (${midEntropy.toFixed(2)} bits)` },
      {
        color: scaleColor(100, midpoint, dark),
        label: `High entropy (${(categorical && levels.length ? levels[levels.length - 1] : highest).toFixed(2)} bits)`,
      },
    ],
    [midpoint, dark, categorical, levels, midEntropy, highest]
  );
  const plotWidth = WIDTH - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const PAD = 0.03;
  const columns = Math.max(1, levels.length);
  const rows = groups + 1;
  const px = (x: number) =>
    categorical ? MARGIN.left + (x / columns) * plotWidth : MARGIN.left + ((x / maxEntropy + PAD) / (1 + 2 * PAD)) * plotWidth;
  const py = (y: number) =>
    categorical
      ? MARGIN.top + plotHeight - (y / rows) * plotHeight
      : MARGIN.top + plotHeight - ((y / 100 + PAD) / (1 + 2 * PAD)) * plotHeight;
  const xTicks = categorical ? levels.map((level, i) => ({ at: i + 0.5, label: level.toFixed(2) })) : Array.from({ length: Math.floor(maxEntropy) + 1 }, (_, i) => ({ at: i, label: String(i) }));
  const yTicks = categorical
    ? Array.from({ length: rows }, (_, k) => ({ at: k + 0.5, label: `${k}/${groups}` }))
    : [0, 20, 40, 60, 80, 100].map(t => ({ at: t, label: String(t) }));
  /** a place of the drawing in the units of the plot: cells in the grid, bits and % otherwise */
  const unitsOf = (x: number, y: number) =>
    categorical
      ? { x: ((x - MARGIN.left) / plotWidth) * columns, y: ((MARGIN.top + plotHeight - y) / plotHeight) * rows }
      : {
          x: (((x - MARGIN.left) / plotWidth) * (1 + 2 * PAD) - PAD) * maxEntropy,
          y: (((MARGIN.top + plotHeight - y) / plotHeight) * (1 + 2 * PAD) - PAD) * 100,
        };
  /** where the pointer is in the drawing, kept inside the plot */
  const drawingPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return {
      x: Math.min(WIDTH - MARGIN.right, Math.max(MARGIN.left, point.x)),
      y: Math.min(HEIGHT - MARGIN.bottom, Math.max(MARGIN.top, point.y)),
    };
  };
  const startDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const point = drawingPoint(e);
    if (!point) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setHovered(null);
    setDrag({ x0: point.x, y0: point.y, x1: point.x, y1: point.y });
  };
  const moveDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    const point = drawingPoint(e);
    if (drag && point) setDrag({ ...drag, x1: point.x, y1: point.y });
  };
  const endDrag = () => {
    if (!drag) return;
    setDrag(null);
    // a click, not a drag, clears the area
    if (Math.abs(drag.x1 - drag.x0) < 4 && Math.abs(drag.y1 - drag.y0) < 4) {
      setArea(null);
      return;
    }
    const a = unitsOf(Math.min(drag.x0, drag.x1), Math.max(drag.y0, drag.y1));
    const b = unitsOf(Math.max(drag.x0, drag.x1), Math.min(drag.y0, drag.y1));
    setArea(
      categorical
        ? {
            x0: Math.min(columns - 1, Math.max(0, Math.floor(a.x))),
            x1: Math.min(columns, Math.max(1, Math.floor(b.x) + 1)),
            y0: Math.min(rows - 1, Math.max(0, Math.floor(a.y))),
            y1: Math.min(rows, Math.max(1, Math.floor(b.y) + 1)),
          }
        : { x0: a.x, x1: b.x, y0: a.y, y1: b.y }
    );
  };
  // in the grid, the first row that reaches the minimum
  const firstKeptRow = Math.ceil((minPercent / 100) * groups - 1e-9);
  const labelEvery = Math.ceil(xTicks.length / 14);

  const download = () => {
    const lines = [
      ['residue', 'amino_acid', 'region', 'gpcrdb', 'receptors_conserved', 'percent_conserved', 'entropy'].join('\t'),
      ...all.map(p =>
        [p.residue, p.aa, p.region, p.gpcrdb, p.conserved, p.percent.toFixed(2), p.entropy.toFixed(2)].join('\t')
      ),
    ];
    saveFile(`${referenceReceptor}_conservation_entropy.tsv`, lines.join('\n'), 'text/tab-separated-values');
  };

  /** Shows the explanation of an axis while its title is hovered or focused: above the x title, to the right of the y title. */
  const axisHintEvents = (axis: 'x' | 'y') => {
    const show = (e: { currentTarget: SVGTextElement }) => {
      const title = e.currentTarget.getBoundingClientRect();
      const box = e.currentTarget.ownerSVGElement?.parentElement?.getBoundingClientRect();
      if (!box) return;
      setAxisHint(
        axis === 'x'
          ? { axis, left: title.left - box.left + title.width / 2, top: title.top - box.top - 8 }
          : { axis, left: title.right - box.left + 8, top: title.top - box.top + title.height / 2 }
      );
    };
    const hide = () => setAxisHint(null);
    return {
      tabIndex: 0,
      'aria-describedby': axisHint?.axis === axis ? 'axis-hint' : undefined,
      onMouseEnter: show,
      onMouseLeave: hide,
      onFocus: show,
      onBlur: hide,
      // a click on a title is not a click on the plot, which clears the selected area
      onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    };
  };

  return (
    <div className="space-y-4 rounded-lg bg-card p-6 text-card-foreground shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-foreground">Conservation and Entropy</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This analysis follows the family-wide conservation and entropy approach we introduced in{' '}
            {/* a new tab, so that the comparison is not lost */}
            <Link
              href="/cite-us#selcuk-2026-residue-profiling"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground"
            >
              Selçuk et al. (2026)
            </Link>
            , applied here to the receptors you selected. Conservation shows how many of the receptors conserve a position among
            their orthologs, and entropy shows how much the conserved amino acid differs between receptors. Among highly
            conserved positions, those with lower entropy (blue) are more likely to be ancestral and to support functions shared
            by the group, such as structural integrity and activation. As entropy increases (red), positions are more likely to
            contribute to what distinguishes the receptors, such as ligand or transducer selectivity.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Each point is a residue of {referenceReceptor}. Hover over the axis titles to see how the values are calculated.
            {categorical &&
              ` With ${CATEGORICAL_MAX} receptors or fewer, a position can be conserved in only a few ways, so the plot is a grid of the entropies that occur and the numbers of receptors conserved; the colors follow their order, and the middle one is neutral.`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => chart.current && void saveThemedChart(`${referenceReceptor}_conservation_entropy.svg`, chart.current)}
            className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-accent"
          >
            <Download className="h-4 w-4" /> Download SVG
          </button>
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-accent"
          >
            <Download className="h-4 w-4" /> Download TSV
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="relative min-w-0 flex-1">
          <svg
            ref={chart}
            viewBox={`0 0 ${WIDTH} ${HEIGHT + SCALE.space}`}
            className="w-full cursor-crosshair touch-none select-none"
            role="img"
            aria-label="Entropy against conservation"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={() => setDrag(null)}
          >
            {categorical &&
              levels.flatMap((level, i) =>
                Array.from({ length: rows }, (_, k) =>
                  (i + k) % 2 === 0 ? (
                    <rect
                      key={`cell${level}-${k}`}
                      x={px(i)}
                      y={py(k + 1)}
                      width={plotWidth / columns}
                      height={plotHeight / rows}
                      className="fill-foreground/[0.035]"
                    />
                  ) : null
                )
              )}
            {yTicks.map(t => (
              <g key={`y${t.at}`}>
                {!categorical && (
                  <line x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={py(t.at)} y2={py(t.at)} className="stroke-border" strokeDasharray="3 3" />
                )}
                <text x={MARGIN.left - 8} y={py(t.at) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
                  {t.label}
                </text>
              </g>
            ))}
            {categorical &&
              Array.from({ length: columns + 1 }, (_, i) => (
                <line key={`edge${i}`} x1={px(i)} x2={px(i)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} className="stroke-foreground/15" />
              ))}
            {categorical &&
              Array.from({ length: rows + 1 }, (_, k) => (
                <line key={`row${k}`} x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={py(k)} y2={py(k)} className="stroke-foreground/15" />
              ))}
            {!categorical &&
              xTicks.map(t => (
                <line key={`g${t.at}`} x1={px(t.at)} x2={px(t.at)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} className="stroke-border" strokeDasharray="3 3" />
              ))}
            {xTicks.map((t, i) =>
              i % labelEvery === 0 ? (
                <text key={`x${t.at}`} x={px(t.at)} y={HEIGHT - MARGIN.bottom + 16} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                  {t.label}
                </text>
              ) : null
            )}
            <line x1={MARGIN.left} x2={MARGIN.left} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} className="stroke-foreground/70" strokeWidth={1.5} />
            <line
              x1={MARGIN.left}
              x2={WIDTH - MARGIN.right}
              y1={HEIGHT - MARGIN.bottom}
              y2={HEIGHT - MARGIN.bottom}
              className="stroke-foreground/70"
              strokeWidth={1.5}
            />
            {minPercent > 0 && (
              <line
                x1={MARGIN.left}
                x2={WIDTH - MARGIN.right}
                y1={py(categorical ? firstKeptRow : minPercent)}
                y2={py(categorical ? firstKeptRow : minPercent)}
                className="stroke-foreground/60"
                strokeWidth={categorical ? 2 : 1.5}
                strokeDasharray="7 5"
              />
            )}
            <text
              x={MARGIN.left + plotWidth / 2}
              y={HEIGHT - 8}
              textAnchor="middle"
              className="cursor-pointer fill-foreground text-xs"
              {...axisHintEvents('x')}
            >
              Group-wide Entropy (bits)
            </text>
            <text
              transform={`translate(14 ${MARGIN.top + plotHeight / 2}) rotate(-90)`}
              textAnchor="middle"
              className="cursor-pointer fill-foreground text-xs"
              {...axisHintEvents('y')}
            >
              {categorical ? 'Group-wide Conservation (receptors)' : 'Group-wide Conservation (%)'}
            </text>
            {area && (
              <rect
                x={px(area.x0)}
                y={py(area.y1)}
                width={px(area.x1) - px(area.x0)}
                height={py(area.y0) - py(area.y1)}
                className="fill-primary/10 stroke-primary"
                strokeDasharray="5 3"
                pointerEvents="none"
              />
            )}
            {drag && (
              <rect
                x={Math.min(drag.x0, drag.x1)}
                y={Math.min(drag.y0, drag.y1)}
                width={Math.abs(drag.x1 - drag.x0)}
                height={Math.abs(drag.y1 - drag.y0)}
                className="fill-primary/10 stroke-primary"
                pointerEvents="none"
              />
            )}
            {drawn.map(p => (
              <circle
                key={p.residue}
                cx={px(p.x)}
                cy={py(p.y)}
                r={hovered?.position === p ? 6 : 4}
                className={isKept(p) ? 'stroke-background' : 'stroke-none'}
                // the grey of the positions that the Superfamily Logo covers (its masked and blurred positions)
                fill={isKept(p) ? colorOf(p.entropy) : DIMMED}
                onMouseEnter={e => {
                  if (drag) return;
                  const circle = e.currentTarget.getBoundingClientRect();
                  const box = e.currentTarget.ownerSVGElement?.parentElement?.getBoundingClientRect();
                  if (box) setHovered({ position: p, left: circle.left - box.left + circle.width / 2, top: circle.top - box.top });
                }}
                onMouseLeave={() => setHovered(null)}
              />
            ))}
            <defs>
              <linearGradient id={gradientId}>
                <stop offset="0%" stopColor={ENTROPY_COLORS[dark ? 'dark' : 'light'].low} />
                <stop offset={`${midpoint}%`} stopColor={ENTROPY_COLORS[dark ? 'dark' : 'light'].middle} />
                <stop offset="100%" stopColor={ENTROPY_COLORS[dark ? 'dark' : 'light'].high} />
              </linearGradient>
            </defs>
            <rect x={MARGIN.left} y={HEIGHT + 6} width={SCALE.width} height={SCALE.height} rx={3} fill={`url(#${gradientId})`} />
            <text x={MARGIN.left} y={HEIGHT + 30} className="fill-muted-foreground text-[11px]">
              {categorical && levels.length ? levels[0].toFixed(2) : '0'} bits
            </text>
            <text x={MARGIN.left + SCALE.width} y={HEIGHT + 30} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {(categorical && levels.length ? levels[levels.length - 1] : highest).toFixed(2)} bits
            </text>
          </svg>
          {axisHint && !drag && (
            <div
              id="axis-hint"
              role="tooltip"
              className={`pointer-events-none absolute z-10 w-72 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ${
                axisHint.axis === 'x' ? '-translate-x-1/2 -translate-y-full' : '-translate-y-1/2'
              }`}
              style={{ left: axisHint.left, top: axisHint.top }}
            >
              {axisHint.axis === 'y'
                ? `${categorical ? 'Number' : 'Percentage'} of the ${groups} receptors whose conservation at a given position is equal to or above the Receptor Conservation Threshold (${threshold}%). A receptor with a gap at the position counts as not conserved.`
                : `Shannon entropy of the most conserved residues of the ${groups} receptors at a given position, one residue per receptor. Entropy is 0 when all receptors have the same residue and increases as they differ. Gaps and receptors below the Receptor Conservation Threshold are included.`}
            </div>
          )}
          {hovered && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
              style={{ left: hovered.left, top: hovered.top - 8 }}
            >
              <div className="font-semibold">
                {hovered.position.aa}
                {hovered.position.residue}
                {hovered.position.gpcrdb !== '-' && ` (${hovered.position.gpcrdb})`}, {hovered.position.region}
              </div>
              <div>
                Conserved in {hovered.position.conserved} of {receptorNames.length} receptors (
                {hovered.position.percent.toFixed(1)}%)
              </div>
              <div>Entropy: {hovered.position.entropy.toFixed(2)} bits</div>
            </div>
          )}
        </div>
        <div className="w-full shrink-0 space-y-6 lg:w-80">
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>Receptor Conservation Threshold</span>
              <span className="font-medium">{threshold}%</span>
            </div>
            <Slider value={[threshold]} max={100} step={1} onValueChange={([v]) => onThresholdsChange({ ...thresholds, receptor: v })} aria-label="Receptor Conservation Threshold" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>Group-wide Conservation Threshold</span>
              <span className="font-medium">{minPercent}%</span>
            </div>
            <Slider value={[minPercent]} max={100} step={1} onValueChange={([v]) => onThresholdsChange({ ...thresholds, group: v })} aria-label="Group-wide Conservation Threshold" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>Entropy Color Midpoint</span>
              <span className="font-medium">{midEntropy.toFixed(2)} bits</span>
            </div>
            <Slider value={[midpoint]} min={1} max={99} step={1} onValueChange={([v]) => setMidpoint(v)} aria-label="Entropy Color Midpoint" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p>
            {kept} of {all.length} positions {area ? 'are in the selected area and ' : ''}are conserved in at least {minPercent}% of the
            receptors; the others are dimmed. {area ? '' : 'Drag on the plot to select an area. '}Points at the same place are moved a
            little at random{categorical ? ' inside their cell' : ' around it'}.
          </p>
          {area && (
            <button type="button" onClick={() => setArea(null)} className="rounded-md border px-3 py-1 text-foreground hover:bg-accent">
              Clear the selected area
            </button>
          )}
        </div>
        {gaps.missed > 0 && (
          <div role="note" className="flex gap-3 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
            <div className="space-y-2">
              <p>
                <span className="font-semibold text-red-700 dark:text-red-400">
                  {gaps.missed} of {gaps.passing} positions that pass both thresholds {gaps.missed === 1 ? 'is' : 'are'} not shown
                </span>
                , because {referenceReceptor} has a gap there.{' '}
                {gaps.best.gene === referenceReceptor
                  ? 'No other receptor in this comparison misses fewer.'
                  : `With ${gaps.best.gene} as the reference, ${gaps.best.missed === 0 ? 'none' : gaps.best.missed} would be missed.`}
              </p>
              {gaps.best.gene !== referenceReceptor && (
                <button
                  type="button"
                  onClick={() => onReferenceChange(gaps.best.gene)}
                  className="rounded-md border border-destructive/50 bg-card px-3 py-1 hover:bg-accent"
                >
                  Use {gaps.best.gene} as the Reference
                </button>
              )}
            </div>
          </div>
        )}
        </div>
      </div>

      <EntropyStructure
        reference={reference}
        positions={positions}
        receptors={receptorNames.length}
        minPercent={minPercent}
        areaSelected={area !== null}
        colorOf={colorOf}
        legend={legend}
      />
    </div>
  );
}
