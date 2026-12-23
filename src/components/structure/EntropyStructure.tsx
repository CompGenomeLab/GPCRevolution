'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { parseConservation } from '@/lib/conservation';
import type { HoveredResidue } from './MolstarViewer';
import type { ResidueShape } from './show-structure';
import StructurePanel from './StructurePanel';
import { useStructure } from './useStructure';

/** A residue of the reference receptor, with what the scatter plot knows about it. */
export interface EntropyPosition {
  aa: string;
  region: string;
  gpcrdb: string;
  /** % of the compared receptors conserved at the position, and how many */
  percent: number;
  conserved: number;
  entropy: number;
  /** reaches the minimum and is inside the area selected on the plot, if there is one */
  kept: boolean;
}

interface EntropyStructureProps {
  reference: { geneName: string; accession: string; conservationFile: string };
  /** by residue number of the reference */
  positions: Map<number, EntropyPosition>;
  /** number of receptors compared, the reference included */
  receptors: number;
  /** positions conserved in fewer of the receptors than this (%) are not colored by their entropy */
  minPercent: number;
  /** an area is selected on the plot */
  areaSelected: boolean;
  /** the color of an entropy, the same as on the plot */
  colorOf: (entropy: number) => string;
  /** for the PNG: the colors at the ends and at the midpoint of the scale */
  legend: Array<{ color: string; label: string }>;
}

/** color of the residues below the minimum, and of those without a value */
const DIMMED = '#9a9a9a';
/** how the residues above the thresholds are shown on the cartoon */
const SHAPES: Array<{ value: ResidueShape | 'none'; label: string }> = [
  { value: 'alpha-spheres', label: 'Spheres' },
  { value: 'sticks', label: 'Sticks' },
  { value: 'none', label: 'Cartoon Only' },
];
const SWATCH = 'h-5 w-5 shrink-0 rounded border';

/**
 * The structure of the reference receptor of Multi-Receptor Comparison, colored by the entropy of the comparison, as the points
 * of the plot. Residues conserved in fewer of the receptors than the minimum are grey; the others can be shown as one sphere each, at the C-alpha atom, or as
 * sticks of their side chains.
 */
export default function EntropyStructure({ reference, positions, receptors, minPercent, areaSelected, colorOf, legend }: EntropyStructureProps) {
  const [human, setHuman] = useState('');

  // The human sequence comes from the conservation file, as on the receptor pages.
  useEffect(() => {
    const request = new AbortController();
    fetch(`/${reference.conservationFile}`, { signal: request.signal })
      .then(response => (response.ok ? response.text() : Promise.reject(new Error(`status ${response.status}`))))
      .then(text => setHuman(parseConservation(text).map(row => row.humanAA).join('')))
      .catch(err => {
        if (!request.signal.aborted) console.error('Error loading the conservation values:', err);
      });
    return () => request.abort();
  }, [reference.conservationFile]);

  // A structure asked for before the sequence arrived waits for it.
  const prepare = useCallback(
    async (signal: AbortSignal) => {
      if (human) return;
      const response = await fetch(`/${reference.conservationFile}`, { signal });
      if (!response.ok) throw new Error(`Conservation file: status ${response.status}`);
      setHuman(parseConservation(await response.text()).map(row => row.humanAA).join(''));
    },
    [human, reference.conservationFile]
  );
  const state = useStructure(human, reference.geneName, prepare);
  const { placed, chainId, chainResidues } = state;

  const [shape, setShape] = useState<ResidueShape | 'none'>('alpha-spheres');
  const [opacity, setOpacity] = useState(0.9);
  const sphereCount = Array.from(placed.values()).filter(r => positions.get(r)?.kept).length;

  const colored = useMemo(() => {
    const colors = new Map<number, string>();
    const spheres: number[] = [];
    for (const [seqId, residue] of placed) {
      const position = positions.get(residue);
      if (!position) continue;
      colors.set(seqId, position.kept ? colorOf(position.entropy) : DIMMED);
      if (position.kept && shape !== 'none') spheres.push(seqId);
    }
    return { colors, spheres };
  }, [placed, positions, colorOf, shape]);

  const style = useMemo(
    () =>
      chainId
        ? {
            receptors: [{ chain: chainId, ...colored }],
            base: DIMMED,
            others: state.others,
            ligands: state.ligandColor,
            opacity,
            residuesAs: shape === 'none' ? undefined : shape,
          }
        : null,
    [chainId, colored, state.others, state.ligandColor, opacity, shape]
  );

  const tooltip = useCallback(
    ({ chain, seqId, name }: HoveredResidue) => {
      const inStructure = `<strong>In the structure:</strong> ${name}`;
      if (chain !== chainId || !chainResidues.get(seqId)) return inStructure;
      const residue = placed.get(seqId);
      if (residue === undefined) return `${inStructure}<br/>Not matched to the human sequence of ${reference.geneName}`;
      const position = positions.get(residue);
      if (!position) return inStructure;
      return [
        `<strong>${reference.geneName}:</strong> ${[`${position.aa}${residue}`, position.gpcrdb !== '-' && position.gpcrdb, position.region].filter(Boolean).join(', ')}`,
        `<strong>Conserved:</strong> ${position.conserved} of ${receptors} receptors (${position.percent.toFixed(1)}%)`,
        `<strong>Entropy:</strong> ${position.entropy.toFixed(2)} bits`,
        inStructure,
      ].join('<br/>');
    },
    [chainId, chainResidues, placed, positions, reference.geneName, receptors]
  );

  const imageLegend = useMemo(
    () =>
      state.structure
        ? { title: `${reference.geneName}, ${state.structure.id}`, items: [...legend, { color: DIMMED, label: areaSelected ? 'Outside the thresholds or the selected area' : `Conserved in fewer than ${minPercent}% of the receptors` }] }
        : undefined,
    [state.structure, reference.geneName, legend, minPercent, areaSelected]
  );

  return (
    <StructurePanel
      embedded
      title={`Entropy on the Structure of ${reference.geneName}`}
      state={state}
      accession={reference.accession}
      style={style}
      tooltip={tooltip}
      imageName="entropy"
      legend={imageLegend}
    >
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {legend.map(item => (
            <span key={item.label} className="flex items-center gap-2">
              <span className={SWATCH} style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
          <span className="flex items-center gap-2">
            <span className={SWATCH} style={{ background: DIMMED }} />
            {areaSelected ? 'Outside the thresholds or the selected area' : 'Below the Group-wide Conservation Threshold'}
          </span>
        </div>
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <legend className="mb-1">Show the residues above the thresholds as</legend>
          {SHAPES.map(({ value, label }) => (
            <label key={value} className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="residue-shape"
                checked={shape === value}
                onChange={() => setShape(value)}
                className="h-4 w-4 accent-primary"
              />
              {label}
            </label>
          ))}
        </fieldset>
        <p className="text-muted-foreground">
          {state.match &&
            `${sphereCount} residues of ${reference.geneName} in this structure ${areaSelected ? 'are in the area selected on the plot and ' : ''}are conserved in at least ${minPercent}% of the receptors (a receptor is conserved at a position when its orthologs reach the Receptor Conservation Threshold). The cartoon is colored by entropy.`}
        </p>
        {shape !== 'none' && (
          <>
            <div className="flex justify-between pt-2">
              <span>{shape === 'sticks' ? 'Stick Opacity' : 'Sphere Opacity'}</span>
              <span className="font-medium">{opacity.toFixed(2)}</span>
            </div>
            <Slider value={[opacity]} max={1} step={0.05} onValueChange={([value]) => setOpacity(value)} aria-label={shape === 'sticks' ? 'Stick Opacity' : 'Sphere Opacity'} />
          </>
        )}
      </div>
    </StructurePanel>
  );
}
