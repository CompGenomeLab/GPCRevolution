'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { parseConservation, type ConservationRow } from '@/lib/conservation';
import type { HoveredResidue } from './MolstarViewer';
import StructurePanel from './StructurePanel';
import { useStructure } from './useStructure';

export interface ComparedReceptor {
  geneName: string;
  accession: string;
  conservationFile: string;
}

/** A residue of the comparison, a row of its table: its category, and its values in each receptor; resNum is 'gap' in a gap. */
export interface CategorizedPosition {
  category: string;
  resNum1: string;
  humanAa1: string;
  conservedAa1: string;
  perc1: number;
  region1: string;
  gpcrdb1: string;
  resNum2: string;
  humanAa2: string;
  conservedAa2: string;
  perc2: number;
  region2: string;
  gpcrdb2: string;
}

/** the values of one receptor in a row, as lines of a tooltip */
function receptorLines(gene: string, row: CategorizedPosition, side: 1 | 2) {
  const residue = side === 1 ? row.resNum1 : row.resNum2;
  if (residue === 'gap') return [`<strong>${gene}:</strong> gap`];
  const [aa, conserved, perc, region, gpcrdb] =
    side === 1
      ? [row.humanAa1, row.conservedAa1, row.perc1, row.region1, row.gpcrdb1]
      : [row.humanAa2, row.conservedAa2, row.perc2, row.region2, row.gpcrdb2];
  return [
    // without a GPCRdb number, the files repeat the residue number
    `<strong>${gene}:</strong> ${[`${aa}${residue}`, gpcrdb !== residue && gpcrdb !== '-' && gpcrdb, region].filter(Boolean).join(', ')}`,
    `&nbsp;&nbsp;conserved ${conserved}, ${perc.toFixed(2)}%`,
  ];
}

interface ComparisonStructureProps {
  receptors: [ComparedReceptor, ComparedReceptor];
  residues: CategorizedPosition[];
  /** label of each category, e.g. specific1 → Specifically Conserved for RHO */
  labels: Record<string, string>;
  /** colors by label, shared with the sequence logo and the snake plot */
  colorMap: Record<string, string>;
  setColorMap: (colorMap: Record<string, string>) => void;
}

/** color of the residues in no category: white, as on the snake plot */
const BASE = '#ffffff';
const SWATCH = 'h-5 w-5 shrink-0 cursor-pointer rounded border';

async function fetchRows(receptor: ComparedReceptor, signal?: AbortSignal) {
  const response = await fetch(`/${receptor.conservationFile}`, { signal });
  if (!response.ok) throw new Error(`Conservation file: status ${response.status}`);
  return parseConservation(await response.text());
}

/**
 * The structure of one of the two receptors of Differential Residue Conservation, at a time, colored by the categories of the
 * comparison. Each receptor keeps its own structure while the other is shown.
 */
export default function ComparisonStructure({ receptors, residues, labels, colorMap, setColorMap }: ComparisonStructureProps) {
  const [shown, setShown] = useState<0 | 1>(0);
  const [rows, setRows] = useState<[ConservationRow[], ConservationRow[]]>([[], []]);
  const humans = useMemo(() => rows.map(r => r.map(row => row.humanAA).join('')), [rows]);

  // The human sequences come from the conservation files, as on the receptor pages.
  useEffect(() => {
    const request = new AbortController();
    Promise.all(receptors.map(r => fetchRows(r, request.signal)))
      .then(([first, second]) => setRows([first, second]))
      .catch(err => {
        if (!request.signal.aborted) console.error('Error loading the conservation values:', err);
      });
    return () => request.abort();
  }, [receptors]);

  // A structure asked for before the sequences arrived waits for them.
  const prepare = (index: 0 | 1) => async (signal: AbortSignal) => {
    if (rows[index].length) return;
    const loaded = await fetchRows(receptors[index], signal);
    setRows(old => (index === 0 ? [loaded, old[1]] : [old[0], loaded]));
  };
  const states = [
    useStructure(humans[0], receptors[0].geneName, prepare(0), humans[1]),
    useStructure(humans[1], receptors[1].geneName, prepare(1), humans[0]),
  ];
  const state = states[shown];
  const other = shown === 0 ? 1 : 0;
  const { placed, chainId, chainResidues, partner, partnerPlaced } = state;

  const [opacity, setOpacity] = useState(0.9);

  /** categories whose residues are shown as spheres */
  const [asSpheres, setAsSpheres] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(Object.keys(labels).map(category => [category, true]))
  );

  /** rows of the comparison by residue number, of each receptor */
  const rowsBySide = useMemo(() => {
    const sides = [new Map<number, CategorizedPosition>(), new Map<number, CategorizedPosition>()];
    for (const row of residues) {
      if (row.resNum1 !== 'gap') sides[0].set(Number(row.resNum1), row);
      if (row.resNum2 !== 'gap') sides[1].set(Number(row.resNum2), row);
    }
    return sides;
  }, [residues]);
  const rowsByResidue = rowsBySide[shown];

  /** by category: residues of the comparison, those that are a gap in the shown receptor, and those shown on the structure */
  const counts = useMemo(() => {
    const byCategory: Record<string, { all: number; gaps: number; placed: number }> = {};
    for (const category of Object.keys(labels)) byCategory[category] = { all: 0, gaps: 0, placed: 0 };
    for (const row of residues) {
      const count = byCategory[row.category];
      if (!count) continue;
      count.all++;
      if ((shown === 0 ? row.resNum1 : row.resNum2) === 'gap') count.gaps++;
    }
    for (const residue of placed.values()) {
      const row = rowsByResidue.get(residue);
      if (row && byCategory[row.category]) byCategory[row.category].placed++;
    }
    return byCategory;
  }, [residues, labels, shown, placed, rowsByResidue]);

  /** colors and spheres of a receptor chain, from its residues and their rows */
  const colorChain = useCallback(
    (onChain: Map<number, number>, rowsOf: Map<number, CategorizedPosition>) => {
      const colors = new Map<number, string>();
      const spheres: number[] = [];
      for (const [seqId, residue] of onChain) {
        const category = rowsOf.get(residue)?.category;
        if (!category) continue;
        colors.set(seqId, colorMap[labels[category]] ?? BASE);
        if (asSpheres[category]) spheres.push(seqId);
      }
      return { colors, spheres };
    },
    [colorMap, labels, asSpheres]
  );
  const main = useMemo(() => colorChain(placed, rowsByResidue), [colorChain, placed, rowsByResidue]);
  const second = useMemo(
    () => (partner ? colorChain(partnerPlaced, rowsBySide[other]) : null),
    [colorChain, partner, partnerPlaced, rowsBySide, other]
  );

  const style = useMemo(
    () =>
      chainId
        ? {
            receptors: [
              { chain: chainId, ...main },
              ...(partner && second ? [{ chain: partner.chain.id, ...second }] : []),
            ],
            base: BASE,
            others: state.others,
            ligands: state.ligandColor,
            opacity,
          }
        : null,
    [chainId, main, partner, second, state.others, state.ligandColor, opacity]
  );

  /** for the PNG: the receptors and the structure, and the categories that are on the structure */
  const legend = useMemo(() => {
    if (!state.structure || !state.match) return undefined;
    const onStructure = new Set<string>();
    const collect = (onChain: Map<number, number>, rowsOf: Map<number, CategorizedPosition>) => {
      for (const residue of onChain.values()) {
        const category = rowsOf.get(residue)?.category;
        if (category) onStructure.add(category);
      }
    };
    collect(placed, rowsByResidue);
    if (partner) collect(partnerPlaced, rowsBySide[other]);
    const receptorsShown = partner
      ? `${receptors[shown].geneName} (chain ${state.match.chain.author}) and ${receptors[other].geneName} (chain ${partner.chain.author})`
      : receptors[shown].geneName;
    return {
      title: `${receptorsShown}, ${state.structure.id}`,
      items: Object.entries(labels)
        .filter(([category]) => onStructure.has(category))
        .map(([, label]) => ({ color: colorMap[label] ?? BASE, label })),
    };
  }, [state.structure, state.match, placed, rowsByResidue, partner, partnerPlaced, rowsBySide, other, receptors, shown, labels, colorMap]);

  const tooltip = useCallback(
    ({ chain, seqId, name }: HoveredResidue) => {
      const inStructure = `<strong>In the structure:</strong> ${name}`;
      // the receptor shown, or the second receptor in its own chain
      const side = chain === chainId ? shown : chain === partner?.chain.id ? other : null;
      if (side === null || (side === shown && !chainResidues.get(seqId))) return inStructure;
      const residue = (side === shown ? placed : partnerPlaced).get(seqId);
      if (residue === undefined) return `${inStructure}<br/>Not matched to the human sequence of ${receptors[side].geneName}`;
      const row = rowsBySide[side].get(residue);
      const lines = row
        ? [
            `<strong>Category:</strong> ${labels[row.category]}`,
            ...receptorLines(receptors[0].geneName, row, 1),
            ...receptorLines(receptors[1].geneName, row, 2),
          ]
        : [
            `<strong>${receptors[side].geneName}:</strong> ${rows[side][residue - 1]?.humanAA ?? ''}${residue}`,
            '<strong>Category:</strong> none at this threshold',
          ];
      return [...lines, inStructure].join('<br/>');
    },
    [chainId, chainResidues, placed, partner, partnerPlaced, rowsBySide, rows, shown, other, receptors, labels]
  );

  return (
    <StructurePanel
      key={shown}
      title="Residue Categories on the Structure"
      state={state}
      accession={receptors[shown].accession}
      style={style}
      tooltip={tooltip}
      imageName="categories"
      legend={legend}
    >
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>Receptor</span>
        <div className="inline-flex overflow-hidden rounded-md border" role="group" aria-label="Receptor shown">
          {receptors.map((receptor, index) => (
            <button
              key={receptor.geneName}
              type="button"
              onClick={() => setShown(index as 0 | 1)}
              aria-pressed={shown === index}
              className={`px-3 py-1.5 ${shown === index ? 'bg-[#424874] text-white' : 'hover:bg-accent'}`}
            >
              {receptor.geneName}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex justify-between text-sm">
          <span>Categories</span>
          <span className="text-muted-foreground">spheres · color</span>
        </div>
        <div className="space-y-2">
          {Object.entries(labels).map(([category, label]) => {
            const count = counts[category];
            return (
              <div key={category} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={asSpheres[category] ?? true}
                  onChange={e => setAsSpheres(old => ({ ...old, [category]: e.target.checked }))}
                  className="h-4 w-4 shrink-0"
                  aria-label={`Show ${label} as spheres`}
                />
                <input
                  type="color"
                  value={colorMap[label] || BASE}
                  onChange={e => setColorMap({ ...colorMap, [label]: e.target.value })}
                  className={SWATCH}
                  aria-label={`Color for ${label}`}
                />
                <span className="flex-1">{label}</span>
                <span className="text-muted-foreground" title="Residues in this category">
                  {count.all}
                  {count.gaps > 0 && `, ${count.gaps} gap${count.gaps > 1 ? 's' : ''}`}
                </span>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-muted-foreground">
          Residues in no category are white. The colors are those of the sequence logo and the snake plot.
        </p>
        {Object.values(counts).some(count => count.gaps) && (
          <p className="text-sm text-muted-foreground">
            Gaps: residues of the other receptor where {receptors[shown].geneName} has a gap in the family alignment. They cannot
            be shown on the structure of {receptors[shown].geneName}.
          </p>
        )}
        {partner && (
          <p className="text-sm text-muted-foreground">
            Chain {partner.chain.author} of this structure is {receptors[other].geneName}, and is colored by its own residues:{' '}
            {partnerPlaced.size} of the {humans[other].length} residues of {receptors[other].geneName} are in it, matched by
            aligning the sequences.
          </p>
        )}
        {state.match && (
          <p className="text-sm text-muted-foreground">
            {Object.values(counts).reduce((sum, c) => sum + c.placed, 0)} of the{' '}
            {Object.values(counts).reduce((sum, c) => sum + c.all - c.gaps, 0)} category residues of{' '}
            {receptors[shown].geneName} are in this structure.
          </p>
        )}
        <div className="flex justify-between pt-2 text-sm">
          <span>Sphere opacity</span>
          <span className="font-medium">{opacity.toFixed(2)}</span>
        </div>
        <Slider value={[opacity]} max={1} step={0.05} onValueChange={([value]) => setOpacity(value)} aria-label="Sphere opacity" />
      </div>
    </StructurePanel>
  );
}
