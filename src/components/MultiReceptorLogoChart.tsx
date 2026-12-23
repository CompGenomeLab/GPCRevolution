'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import HoverTooltip from '@/components/HoverTooltip';
import ResetColorsButton from '@/components/logo/ResetColorsButton';
import ResidueColorPickers from '@/components/logo/ResidueColorPickers';
import useHoverTooltip from '@/hooks/useHoverTooltip';
import useResidueColors from '@/hooks/useResidueColors';
import { conservationByResidue } from '@/lib/conservation';
import { saveAxisAndChart } from '@/lib/download';
import { parseFasta } from '@/lib/fasta';
import { loadGlyphs } from '@/lib/logo/glyphs';
import { withoutHumanGaps } from '@/lib/logo/information';
import { conservationLabels, drawReceptorLogos, receptorLogos, receptorLogosHeight } from '@/lib/logo/receptor-logos';
import type { ConservationData, ResidueMapping } from '@/types/comparison';
import type { SequenceRecord } from '@/types/sequence';

interface MultiReceptorLogoChartProps {
  resultData: ResidueMapping[];
  receptorNames: string[];
  referenceReceptor: string;
  /** height of each receptor's logo (px) */
  logoHeight?: number;
  onLogoHeightChange?: (height: number) => void;
}

interface ReceptorFiles {
  alignments: Record<string, SequenceRecord[]>;
  conservation: Record<string, Record<string, ConservationData>>;
}

/** Reads one file per receptor; a receptor whose file cannot be read gets the empty value. */
async function readPerReceptor<T>(names: string[], path: (name: string) => string, read: (text: string) => T, empty: T) {
  const entries = await Promise.all(
    names.map(async name => {
      try {
        const response = await fetch(path(name));
        if (!response.ok) throw new Error(`status ${response.status}`);
        return [name, read(await response.text())] as const;
      } catch (error) {
        console.warn(`Could not load ${path(name)}:`, error);
        return [name, empty] as const;
      }
    })
  );
  return Object.fromEntries(entries) as Record<string, T>;
}

/** lowest and highest row the reader can choose, in pixels */
const ROW_HEIGHT = { min: 25, max: 250 };

/** The logos of the Multi-Receptor Comparison, from the ortholog alignment of each receptor. */
export default function MultiReceptorLogoChart({ resultData, receptorNames, referenceReceptor, logoHeight = 50, onLogoHeightChange }: MultiReceptorLogoChartProps) {
  const yAxisContainerRef = useRef<HTMLDivElement>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const { tooltip, actions } = useHoverTooltip();
  const { residueColor, resetColors, ...pickers } = useResidueColors();
  const [files, setFiles] = useState<ReceptorFiles | null>(null);

  // The text field takes effect on Enter or when it loses the focus
  const [heightInputValue, setHeightInputValue] = useState(String(logoHeight));
  useEffect(() => setHeightInputValue(String(logoHeight)), [logoHeight]);
  const handleHeightInputCommit = () => {
    const value = Number(heightInputValue);
    if (value >= ROW_HEIGHT.min && value <= ROW_HEIGHT.max) onLogoHeightChange?.(value);
    else setHeightInputValue(String(logoHeight));
  };

  useEffect(() => {
    if (!receptorNames.length) return;
    let cancelled = false;
    setFiles(null);
    Promise.all([
      readPerReceptor(receptorNames, name => `/alignments/${name}_orthologs_MSA.fasta`, text => withoutHumanGaps(parseFasta(text)), []),
      readPerReceptor(receptorNames, name => `/conservation_files/${name}_conservation.txt`, conservationByResidue, {}),
    ]).then(([alignments, conservation]) => {
      if (!cancelled) setFiles({ alignments, conservation });
    });
    return () => {
      cancelled = true;
    };
  }, [receptorNames]);

  const logos = useMemo(
    () =>
      files
        ? receptorLogos(resultData, receptorNames, referenceReceptor, files.alignments, conservationLabels(referenceReceptor, files.conservation))
        : [],
    [files, resultData, receptorNames, referenceReceptor]
  );

  useEffect(() => {
    const yAxisContainer = yAxisContainerRef.current;
    const chartContainer = chartContainerRef.current;
    if (!yAxisContainer || !chartContainer || !logos[0]?.columns.length) return;
    let cancelled = false;

    loadGlyphs(logos.flatMap(logo => logo.columns)).then(() => {
      if (cancelled) return;
      drawReceptorLogos(yAxisContainer, chartContainer, logos, {
        referenceReceptor,
        rowHeight: logoHeight,
        nameOffset: '-0.6em',
        color: residueColor,
        tooltip: actions,
        cancelled: () => cancelled,
      });
    });

    return () => {
      cancelled = true;
      yAxisContainer.innerHTML = '';
      chartContainer.innerHTML = '';
      actions.hideTooltip();
    };
  }, [logos, referenceReceptor, logoHeight, residueColor, actions]);

  if (!resultData.length || !receptorNames.length || !files) return null;

  if (!receptorNames.some(name => files.alignments[name]?.length)) {
    return (
      <div className="max-w-7xl mx-auto bg-card text-card-foreground rounded-lg p-6 shadow-md">
        <h2 className="text-xl font-semibold text-foreground mb-4">Multi-Receptor Sequence Logos</h2>
        <div className="flex items-center justify-center">
          <div className="text-center">
            <p className="text-muted-foreground">No alignment data available for the selected receptors.</p>
            <p className="text-sm text-muted-foreground mt-2">
              Please ensure that ortholog alignment files are available for: {receptorNames.join(', ')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto bg-card text-card-foreground rounded-lg shadow-md">
      {/* Header with title and download button */}
      <div className="p-6 border-b border-border flex items-center justify-between">
        <h2 className="text-xl font-semibold text-foreground">Multi-Receptor Sequence Logos</h2>
        <button
          type="button"
          onClick={() => saveAxisAndChart('multi_receptor_logo.svg', yAxisContainerRef.current, chartContainerRef.current)}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm hover:bg-accent"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
            <path d="M12 16l4-5h-3V4h-2v7H8l4 5z" />
            <path d="M4 18h16v2H4z" />
          </svg>
          Download SVG
        </button>
      </div>
      
      <div className="p-6">
        {/* Row Height Control */}
        <div className="mb-4 flex items-center gap-4">
          <label className="text-sm font-medium whitespace-nowrap">Row Height:</label>
          <input
            type="range"
            min={ROW_HEIGHT.min}
            max={ROW_HEIGHT.max}
            value={logoHeight}
            onChange={(e) => onLogoHeightChange?.(Number(e.target.value))}
            className="flex-1 max-w-xs"
          />
          <input
            type="text"
            value={heightInputValue}
            onChange={(e) => setHeightInputValue(e.target.value)}
            onBlur={handleHeightInputCommit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleHeightInputCommit();
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-16 px-2 py-1 text-sm border rounded bg-background text-foreground text-center"
          />
        </div>
    
      <div 
        className="relative w-full flex overflow-hidden mb-4" 
        style={{ 
          height: `${receptorLogosHeight(receptorNames.length, logoHeight)}px`,
          visibility: 'visible',
          opacity: 1,
        }}
      >
        <div ref={yAxisContainerRef} className="flex-shrink-0 z-10 bg-card" />
        <div className="flex-grow overflow-x-auto">
          <div ref={chartContainerRef} className="h-full" />
        </div>
      </div>
    
      <ResidueColorPickers {...pickers}>
        <ResetColorsButton onClick={resetColors} className="ml-2" />
      </ResidueColorPickers>
      </div>
      <HoverTooltip tooltip={tooltip} />
    </div>
  );
}
