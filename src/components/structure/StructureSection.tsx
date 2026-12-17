'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Slider } from '@/components/ui/slider';
import { parseConservation, residueTooltip, type ConservationRow } from '@/lib/conservation';
import { findReceptorChains, type Chain, type ChainMatch } from '@/lib/structure/compare';
import type { Match } from '@/lib/structure/edit-map';
import { countSubstitutions } from '@/lib/structure/residue-map';
import { MAX_ENTROPY, residueEntropies } from '@/lib/entropy';
import {
  fetchAlphaFoldModel,
  fetchPdbEntry,
  readStructureFile,
  StructureError,
  type LoadedStructure,
} from '@/lib/structure/sources';
import type { DownloadImage, HoveredResidue } from './MolstarViewer';
import AlignmentEditor from './AlignmentEditor';
import OtherChains, { defaultChainStyles, LIGAND_COLOR, type PartStyle } from './OtherChains';
import StructureLoader from './StructureLoader';

const MolstarViewer = dynamic(() => import('./MolstarViewer'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-foreground" />
    </div>
  ),
});

/**
 * What colors the structure. Both run from 0 (not conserved) to 100 (conserved) on the controls, so that they work the same
 * way: for the entropy, 0 is the highest possible entropy and 100 is no entropy.
 */
const METRICS = {
  conservation: { label: 'Conservation', sign: '≥', format: (value: number) => `${value}%` },
  entropy: {
    label: 'Entropy',
    sign: '≤',
    format: (value: number) => `${((1 - value / 100) * MAX_ENTROPY).toFixed(2)} bits`,
  },
};
type Metric = keyof typeof METRICS;

const BINS = 100;

/** Number of residues per 1% of the scale, above the threshold slider. Columns below the threshold are dimmed. */
function ValueHistogram({
  values,
  threshold,
  color,
  disabled,
  format,
}: {
  values: Map<number, number>;
  format: (value: number) => string;
  threshold: number;
  color: string;
  disabled: boolean;
}) {
  const counts = useMemo(() => {
    const bins = new Array<number>(BINS).fill(0);
    // the last column also holds 100%
    for (const value of values.values()) bins[Math.min(BINS - 1, Math.max(0, Math.floor(value)))]++;
    return bins;
  }, [values]);
  const highest = Math.max(1, ...counts);
  const firstShown = Math.min(threshold, BINS - 1);

  return (
    // The side padding is half a slider thumb, so that the columns stand above their values on the slider.
    <div className={`flex h-12 items-end gap-px px-2 ${disabled ? 'opacity-50' : ''}`} aria-hidden="true">
      {counts.map((count, bin) => (
        <div key={bin} className="flex h-full flex-1 items-end" title={`${format(bin)} to ${format(bin + 1)}: ${count} residues`}>
          <div
            className="w-full"
            style={{
              height: `${(100 * count) / highest}%`,
              minHeight: count ? 1 : 0,
              backgroundColor: color,
              opacity: bin < firstShown ? 0.25 : 1,
            }}
          />
        </div>
      ))}
    </div>
  );
}

/** default color of high conservation: that of the snake plot, or a yellow that is easier to see on the dark background */
const HIGH = { light: '#b7b7eb', dark: '#fcb315' };
const SWATCH = 'h-6 w-6 shrink-0 cursor-pointer rounded border';

/** The color scale: a color picker below each end, and a handle for the middle color: drag it to move it, click it to pick its color. */
function ColorBar({
  low,
  middle,
  high,
  from,
  format,
  onChange,
}: {
  low: string;
  middle: string;
  high: string;
  from: number;
  format: (value: number) => string;
  onChange: (change: { low?: string; middle?: string; high?: string; from?: number }) => void;
}) {
  const middleInput = useRef<HTMLInputElement>(null);
  /** where the handle was pressed, to tell a click from a drag */
  const pressed = useRef<{ x: number; dragged: boolean } | null>(null);
  // The middle of the handle (16 px wide) stays half its width away from the ends of the bar.
  const at = (value: number) => `calc(8px + (100% - 16px) * ${value / 100})`;
  const lowLabel = useRef<HTMLSpanElement>(null);
  const middleLabel = useRef<HTMLSpanElement>(null);
  const highLabel = useRef<HTMLSpanElement>(null);
  const middleText = format(from);
  // The middle label stands under the handle, but stops 8 px before the labels of the ends.
  useLayoutEffect(() => {
    const label = middleLabel.current;
    if (!label || !lowLabel.current || !highLabel.current) return;
    const space = label.offsetWidth / 2 + 8;
    const least = `${lowLabel.current.offsetWidth + space}px`;
    const most = `calc(100% - ${highLabel.current.offsetWidth + space}px)`;
    label.style.left = `clamp(${least}, calc(8px + (100% - 16px) * ${from / 100}), ${most})`;
  }, [from, middleText]);
  return (
    <div className="space-y-2">
      <SliderPrimitive.Root
        value={[from]}
        // at 100% there would be no scale left
        onValueChange={([value]) => onChange({ from: Math.min(99, value) })}
        className="relative flex h-6 w-full touch-none select-none items-center"
      >
        {/* Opened by the handle; it lies under it so that the browser shows the color picker there. */}
        <input
          ref={middleInput}
          type="color"
          value={middle}
          onChange={e => onChange({ middle: e.target.value })}
          className="pointer-events-none absolute top-0 h-6 w-4 -translate-x-1/2 opacity-0"
          style={{ left: at(from) }}
          tabIndex={-1}
          aria-hidden="true"
        />
        <SliderPrimitive.Track
          className="h-4 w-full cursor-pointer rounded border border-border"
          style={{ background: `linear-gradient(to right, ${low} ${at(0)}, ${middle} ${at(from)}, ${high} ${at(100)})` }}
        />
        <SliderPrimitive.Thumb
          onPointerDown={e => (pressed.current = { x: e.clientX, dragged: false })}
          onPointerMove={e => {
            if (pressed.current && Math.abs(e.clientX - pressed.current.x) > 3) pressed.current.dragged = true;
          }}
          onClick={() => {
            if (pressed.current && !pressed.current.dragged) middleInput.current?.click();
            pressed.current = null;
          }}
          onKeyDown={e => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            middleInput.current?.click();
          }}
          style={{ backgroundColor: middle }}
          className="block h-6 w-4 cursor-pointer rounded border-2 border-foreground shadow-sm ring-ring/50 hover:ring-4 focus-visible:outline-hidden focus-visible:ring-4"
          aria-label="Middle color: arrow keys move it, Enter picks the color"
          title="Drag to move, click to pick a color"
        />
      </SliderPrimitive.Root>
      <div className="relative flex justify-between text-sm text-muted-foreground">
        <div className="flex flex-col items-start gap-1">
          <span ref={lowLabel}>{format(0)}</span>
          <input
            type="color"
            value={low}
            onChange={e => onChange({ low: e.target.value })}
            className={SWATCH}
            aria-label="Color of the receptor (low conservation)"
            title="Color of the receptor (low conservation)"
          />
        </div>
        <span ref={middleLabel} className="absolute top-0 -translate-x-1/2 whitespace-nowrap">
          {middleText}
        </span>
        <div className="flex flex-col items-end gap-1">
          <span ref={highLabel}>{format(100)}</span>
          <input
            type="color"
            value={high}
            onChange={e => onChange({ high: e.target.value })}
            className={SWATCH}
            aria-label="Color of high conservation"
            title="Color of high conservation"
          />
        </div>
      </div>
    </div>
  );
}

/** `low`: the receptor, where residues are not conserved or have no value */
const DEFAULTS = {
  low: '#ffffff',
  /** null: the same as `low` */
  middle: null as string | null,
  high: null as string | null,
  opacity: 0.5,
  showSpheres: true,
};
/** positions on the scale of each metric: of the middle color, and from where residues are shown as spheres */
const SCALES = { conservation: { from: 50, threshold: 95 }, entropy: { from: 50, threshold: 90 } };

interface StructureSectionProps {
  geneName: string;
  accession: string;
  conservationFile: string;
  /** ortholog alignment, for the entropy */
  alignment: string;
}

/**
 * A structure of a receptor (AlphaFold model, PDB entry or a file of the reader), colored by conservation or entropy. Its
 * residues are matched to those of the page by aligning the sequences. Mol* and the structure are only loaded when the reader
 * asks for them; until then the area of the structure holds the buttons, so that the section keeps its size.
 */
export default function StructureSection({ geneName, accession, conservationFile, alignment }: StructureSectionProps) {
  const [rows, setRows] = useState<ConservationRow[]>([]);
  const human = useMemo(() => rows.map(r => r.humanAA).join(''), [rows]);
  const [structure, setStructure] = useState<LoadedStructure | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  /** chains of the structure that are this receptor, and the one shown */
  const [matches, setMatches] = useState<ChainMatch[]>([]);
  const [chainId, setChainId] = useState('');
  /** alignments changed by hand, by chain */
  const [edits, setEdits] = useState<Record<string, Match>>({});
  const automatic = matches.find(m => m.chain.id === chainId) ?? null;
  const edited = automatic && edits[chainId] !== automatic.map.toPage ? edits[chainId] : undefined;
  const match = useMemo(() => (automatic && edited ? { ...automatic, map: { ...automatic.map, toPage: edited } } : automatic), [automatic, edited]);
  const substitutions = useMemo(
    () => (match ? countSubstitutions(human, match.chain.residues.map(r => r.aa).join(''), match.map.toPage) : 0),
    [match, human]
  );
  /** everything in the structure, and how the parts that are not the receptor are shown */
  const [chains, setChains] = useState<Chain[]>([]);
  const [chainStyles, setChainStyles] = useState<Record<string, PartStyle>>({});
  const [ligands, setLigands] = useState<string[]>([]);
  const [ligandStyle, setLigandStyle] = useState<PartStyle>({ shown: true, color: LIGAND_COLOR });
  const otherChains = useMemo(() => chains.filter(chain => chain.id !== chainId), [chains, chainId]);
  const requestRef = useRef<AbortController | null>(null);

  const [downloadImage, setDownloadImage] = useState<DownloadImage | null>(null);
  const [downloading, setDownloading] = useState(false);
  // in a function, because React would call a function passed as the new state
  const onDownloadReady = useCallback((download: DownloadImage | null) => setDownloadImage(() => download), []);
  const savePNG = async () => {
    if (!downloadImage) return;
    setDownloading(true);
    try {
      await downloadImage(`${geneName}_${structure?.id.replace(/[^\w-]+/g, '_')}_${metric}.png`);
    } catch (err) {
      console.error('Error saving the structure image:', err);
      toast.error('The image could not be saved.');
    } finally {
      setDownloading(false);
    }
  };

  const [metric, setMetric] = useState<Metric>('conservation');
  const { label, sign, format } = METRICS[metric];
  const [scales, setScales] = useState(SCALES);
  const { from, threshold } = scales[metric];
  const setScale = (change: Partial<typeof SCALES.entropy>) =>
    setScales(old => ({ ...old, [metric]: { ...old[metric], ...change } }));

  const [settings, setSettings] = useState(DEFAULTS);
  const set = (change: Partial<typeof DEFAULTS>) => setSettings(old => ({ ...old, ...change }));
  const { resolvedTheme } = useTheme();
  // a color picked by the reader stays in both modes
  const high = settings.high ?? (resolvedTheme === 'dark' ? HIGH.dark : HIGH.light);
  const { low, opacity, showSpheres } = settings;
  const middle = settings.middle ?? low;

  const fetchRows = useCallback(
    async (signal: AbortSignal) => {
      const response = await fetch(`/${conservationFile}`, { signal });
      if (!response.ok) throw new Error(`Conservation file: status ${response.status}`);
      return parseConservation(await response.text());
    },
    [conservationFile]
  );

  // The conservation values are small, and fill the histogram before the structure is loaded.
  useEffect(() => {
    const request = new AbortController();
    fetchRows(request.signal)
      .then(setRows)
      .catch(err => {
        if (!request.signal.aborted) console.error('Error loading the conservation values:', err);
      });
    return () => {
      request.abort();
      requestRef.current?.abort();
    };
  }, [fetchRows]);

  // The entropy is calculated from the alignment, the first time it is asked for.
  const [entropies, setEntropies] = useState<number[] | null>(null);
  const [entropyFailed, setEntropyFailed] = useState(false);
  useEffect(() => {
    if (metric !== 'entropy' || entropies || !rows.length) return;
    const request = new AbortController();
    setEntropyFailed(false);
    fetch(`/${alignment}`, { signal: request.signal })
      .then(async response => {
        if (!response.ok) throw new Error(`Alignment: status ${response.status}`);
        return residueEntropies(await response.text(), rows.map(r => r.humanAA).join(''));
      })
      .then(setEntropies)
      .catch(err => {
        if (request.signal.aborted) return;
        console.error('Error calculating the entropy:', err);
        setEntropyFailed(true);
      });
    return () => request.abort();
  }, [metric, entropies, rows, alignment]);

  const load = async (get: (signal: AbortSignal) => Promise<LoadedStructure>) => {
    const request = new AbortController();
    const { signal } = request;
    requestRef.current = request;
    setLoading(true);
    setMessage('');
    try {
      const [found, values] = await Promise.all([get(signal), rows.length ? rows : fetchRows(signal)]);
      if (signal.aborted) return;
      setRows(values);
      setStructure(found);
    } catch (err) {
      if (signal.aborted) return;
      if (!(err instanceof StructureError)) console.error('Error loading the structure:', err);
      setMessage(err instanceof StructureError ? err.message : 'The structure could not be loaded.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  const unload = useCallback((reason = '') => {
    setStructure(null);
    setMatches([]);
    setEdits({});
    setChains([]);
    setLigands([]);
    setChainId('');
    setMessage(reason);
  }, []);

  const onRead = useCallback(
    (read: Chain[], ligandNames: string[]) => {
      const found = findReceptorChains(human, read);
      if (!found.length) {
        unload(`No chain of this structure resembles the human sequence of ${geneName}.`);
        return;
      }
      setChains(read);
      setChainStyles(defaultChainStyles(read));
      setLigands(ligandNames);
      setMatches(found);
      setChainId(found[0].chain.id);
    },
    [human, geneName, unload]
  );

  /** rows of the page by residue number in the structure (label_seq_id), or on the page while there is no structure */
  const byResidue = useMemo(
    () =>
      new Map(
        match
          ? Array.from(match.map.toPage, ([at, page]) => [match.chain.residues[at - 1].seqId, rows[page - 1]] as const)
          : rows.map(row => [row.residue, row] as const)
      ),
    [match, rows]
  );
  /** residues of the shown chain by their number in the structure */
  const chainResidues = useMemo(() => new Map(match?.chain.residues.map(r => [r.seqId, r] as const)), [match]);
  /** position of each residue on the scale of the metric, 0 to 100; empty while the entropy is calculated */
  const values = useMemo(() => {
    const positions = new Map<number, number>();
    if (metric === 'entropy' && !entropies) return positions;
    for (const [residue, row] of byResidue) {
      if (match && !chainResidues.get(residue)?.author) continue; // without coordinates
      positions.set(
        residue,
        metric === 'entropy' && entropies ? 100 * (1 - entropies[row.residue - 1] / MAX_ENTROPY) : row.conservation
      );
    }
    return positions;
  }, [byResidue, match, chainResidues, metric, entropies]);
  const conserved = useMemo(
    () => Array.from(values).filter(([, value]) => value >= threshold).map(([residue]) => residue),
    [values, threshold]
  );
  const style = useMemo(
    () =>
      chainId
        ? {
            chain: chainId,
            others: otherChains
              .filter(({ id }) => chainStyles[id].shown)
              .map(({ id }) => ({ chain: id, color: chainStyles[id].color })),
            ligands: ligandStyle.shown ? ligandStyle.color : null,
            values,
            low,
            middle,
            high,
            from,
            opacity,
            spheres: showSpheres ? conserved : [],
          }
        : null,
    [chainId, otherChains, chainStyles, ligandStyle, values, low, middle, high, from, opacity, showSpheres, conserved]
  );

  const tooltip = useCallback(
    ({ chain, seqId, name }: HoveredResidue) => {
      const inStructure = `<strong>In the structure:</strong> ${name}`;
      const residue = chain === chainId ? chainResidues.get(seqId) : undefined;
      if (!residue) return inStructure;
      const row = byResidue.get(seqId);
      if (!row) return `${inStructure}<br/>Not matched to the human sequence`;
      const extra = [
        entropies && `<strong>Entropy:</strong> ${entropies[row.residue - 1].toFixed(2)} bits`,
        `${residue.aa}${residue.author}` !== `${row.humanAA}${row.residue}` && inStructure,
      ];
      return residueTooltip(row.residue, row, extra.filter(Boolean).join('<br/>'));
    },
    [byResidue, chainId, chainResidues, entropies]
  );

  return (
    <div className="rounded-lg bg-card text-card-foreground shadow-md">
      <div className="flex items-center justify-between gap-4 border-b border-border p-6">
        <h2 className="text-xl font-semibold text-foreground">Residue Conservation on the Structure</h2>
        <button
          type="button"
          onClick={savePNG}
          disabled={!downloadImage || downloading}
          title={downloadImage ? 'Save the structure as it is shown, with a transparent background' : 'Load the structure first'}
          className="inline-flex shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> {downloading ? 'Saving…' : 'Download PNG'}
        </button>
      </div>
      <div className="space-y-4 p-6">
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="relative aspect-square w-full shrink-0 self-start overflow-hidden rounded-lg border border-border lg:w-[680px]">
            {structure ? (
              <MolstarViewer
                structure={structure}
                onRead={onRead}
                style={style}
                tooltip={tooltip}
                onDownloadReady={onDownloadReady}
              />
            ) : (
              <StructureLoader
                loading={loading}
                message={message}
                onAlphaFold={() => load(signal => fetchAlphaFoldModel(accession, signal))}
                onPdb={id => load(signal => fetchPdbEntry(id, signal))}
                onFile={file => load(() => readStructureFile(file))}
              />
            )}
          </div>

          {/* As high as the structure, so that the texts on the model do not change the size of the section. */}
          <div className="flex-1 space-y-5 lg:h-[680px] lg:overflow-y-auto lg:pr-2">
            {structure && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="max-w-56 truncate font-medium" title={structure.id}>
                  {structure.id}
                </span>
                {match && (
                  <label className="flex items-center gap-2">
                    <span>Chain</span>
                    <select
                      value={chainId}
                      onChange={e => setChainId(e.target.value)}
                      disabled={matches.length < 2}
                      className="rounded-md border bg-card px-2 py-1"
                    >
                      {matches.map(({ chain }) => (
                        <option key={chain.id} value={chain.id}>
                          {chain.author}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" onClick={() => unload()} className="rounded-md border px-3 py-1 hover:bg-accent">
                  Change structure
                </button>
              </div>
            )}

            <div className="flex items-center gap-3 text-sm">
              <span>Color by</span>
              <div className="inline-flex overflow-hidden rounded-md border" role="group" aria-label="Color by">
                {(Object.keys(METRICS) as Metric[]).map(key => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMetric(key)}
                    aria-pressed={metric === key}
                    className={`px-3 py-1.5 ${metric === key ? 'bg-[#424874] text-white' : 'hover:bg-accent'}`}
                  >
                    {METRICS[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={showSpheres}
                  onChange={e => set({ showSpheres: e.target.checked })}
                  className="h-4 w-4"
                />
                <span>Show conserved residues as spheres</span>
              </label>
              <div className="flex justify-between text-sm">
                <span>{label} threshold</span>
                <span className="font-medium">
                  {sign} {format(threshold)}
                </span>
              </div>
              <ValueHistogram
                values={values}
                threshold={threshold}
                color={high}
                disabled={!showSpheres}
                format={format}
              />
              <Slider
                value={[threshold]}
                onValueChange={([value]) => setScale({ threshold: value })}
                disabled={!showSpheres}
                aria-label={`${label} threshold`}
              />
              <p className="text-sm text-muted-foreground">
                {metric === 'entropy' && !entropies
                  ? entropyFailed
                    ? 'The entropy could not be calculated.'
                    : 'Calculating the entropy…'
                  : `${conserved.length} of ${values.size} residues are at or ${metric === 'entropy' ? 'below' : 'above'} the threshold.`}
              </p>
              <div className="flex justify-between pt-2 text-sm">
                <span>Sphere opacity</span>
                <span className="font-medium">{opacity.toFixed(2)}</span>
              </div>
              <Slider
                value={[opacity]}
                max={1}
                step={0.05}
                onValueChange={([value]) => set({ opacity: value })}
                disabled={!showSpheres}
                aria-label="Sphere opacity"
              />
            </div>

            <div className="space-y-3 border-t border-border pt-5">
              <div className="flex items-center justify-between text-sm">
                <span>{label} color</span>
                <button
                  type="button"
                  onClick={() => {
                    setSettings(DEFAULTS);
                    setScales(SCALES);
                  }}
                  className="rounded border bg-muted px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
                >
                  Reset
                </button>
              </div>
              <ColorBar
                low={low}
                middle={middle}
                high={high}
                from={from}
                format={format}
                onChange={({ from: start, ...colors }) => (start === undefined ? set(colors) : setScale({ from: start }))}
              />
              {metric === 'entropy' && (
                <p className="text-sm text-muted-foreground">
                  Shannon entropy of the ortholog alignment at each residue, with gaps counted as a symbol. Low entropy means
                  conserved.
                </p>
              )}
            </div>

            {match && otherChains.length + ligands.length > 0 && (
              <div className="border-t border-border pt-5">
                <OtherChains
                  chains={otherChains}
                  styles={chainStyles}
                  onChange={setChainStyles}
                  ligands={ligands}
                  ligandStyle={ligandStyle}
                  onLigandChange={setLigandStyle}
                />
              </div>
            )}

            <div className="space-y-2 border-t border-border pt-5 text-sm text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Sequence check: </span>
                {!match
                  ? 'shown when a structure is loaded.'
                  : match.map.identical && !edited
                    ? `the structure has the same human sequence as this page (${human.length} residues).`
                    : `${match.map.toPage.size} of the ${human.length} residues of this page were matched to the structure ${edited ? 'in the alignment that you changed' : 'by aligning the sequences'}, ${substitutions} of them with a different amino acid. Residues of the structure without a match keep the receptor color. Check or change the alignment below.`}
              </p>
              {structure?.note && <p>{structure.note}</p>}
            </div>
          </div>
        </div>

        {match && structure && (
          <AlignmentEditor
            key={`${structure.id} ${chainId}`}
            human={human}
            chain={match.chain}
            match={match.map.toPage}
            automatic={automatic!.map.toPage}
            onChange={changed => setEdits(old => ({ ...old, [chainId]: changed }))}
            structureName={structure.source === 'alphafold' ? 'the AlphaFold model' : structure.id}
          />
        )}

        <p className="text-sm text-muted-foreground">
          {structure?.page ? (
            <>
              {structure.source === 'alphafold' ? 'Predicted structure' : 'PDB entry'}{' '}
              <a href={structure.page} target="_blank" rel="noopener noreferrer" className="underline">
                {structure.id}
              </a>{' '}
              {structure.source === 'alphafold'
                ? `(version ${structure.version}, average pLDDT ${structure.confidence?.toFixed(1)}) from AlphaFold DB, CC BY 4.0.`
                : 'from the Protein Data Bank (RCSB PDB).'}{' '}
              Shown with Mol*.
            </>
          ) : (
            'AlphaFold models are loaded from AlphaFold DB (EMBL-EBI) and PDB entries from RCSB PDB. Shown with Mol*.'
          )}
        </p>
      </div>
    </div>
  );
}
