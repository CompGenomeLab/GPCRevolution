'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Download } from 'lucide-react';
import HoverTooltip from '@/components/HoverTooltip';
import ResetColorsButton from '@/components/logo/ResetColorsButton';
import ResidueColorPickers from '@/components/logo/ResidueColorPickers';
import useHoverTooltip from '@/hooks/useHoverTooltip';
import useResidueColors from '@/hooks/useResidueColors';
import { saveAxisAndChart } from '@/lib/download';
import { loadGlyphs } from '@/lib/logo/glyphs';
import { withoutHumanGaps } from '@/lib/logo/information';
import { drawReceptorLogos, receptorLogos, receptorLogosHeight } from '@/lib/logo/receptor-logos';
import type { ResidueMapping } from '@/types/comparison';
import type { SequenceRecord } from '@/types/sequence';

interface CustomMultiReceptorLogoProps {
  resultData: ResidueMapping[];
  receptorNames: string[];
  referenceReceptor: string;
  /** alignment of each receptor, read from the visitor's file */
  alignmentData: Record<string, SequenceRecord[]>;
}

const ROW_HEIGHT = 150;

/** The logos of the custom analysis page, from an alignment that the visitor opens. */
export default function CustomMultiReceptorLogo({ resultData, receptorNames, referenceReceptor, alignmentData }: CustomMultiReceptorLogoProps) {
  const yAxisContainerRef = useRef<HTMLDivElement>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const { tooltip, actions } = useHoverTooltip();
  const { residueColor, resetColors, ...pickers } = useResidueColors();

  const logos = useMemo(() => {
    const alignments = Object.fromEntries(Object.entries(alignmentData).map(([name, records]) => [name, withoutHumanGaps(records)]));
    return receptorLogos(resultData, receptorNames, referenceReceptor, alignments, (row, receptorName, receptorPosition, referencePosition) => ({
      receptorGpcrdb: row[`${receptorName}_gpcrdb`] || `${receptorPosition}`,
      region: row[`${receptorName}_region`] || 'N/A',
      gpcrdb: row[`${referenceReceptor}_gpcrdb`] || `${referencePosition}`,
    }));
  }, [resultData, receptorNames, referenceReceptor, alignmentData]);

  useEffect(() => {
    const yAxisContainer = yAxisContainerRef.current;
    const chartContainer = chartContainerRef.current;
    if (!yAxisContainer || !chartContainer || !logos[0]?.columns.length) return;
    let cancelled = false;

    loadGlyphs(logos.flatMap(logo => logo.columns)).then(() => {
      if (cancelled) return;
      drawReceptorLogos(yAxisContainer, chartContainer, logos, {
        referenceReceptor,
        rowHeight: ROW_HEIGHT,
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
  }, [logos, referenceReceptor, residueColor, actions]);

  if (!resultData.length || !receptorNames.length) return null;

  return (
    <div className="max-w-7xl mx-auto bg-card text-card-foreground rounded-lg p-6 shadow-md">
      <h2 className="text-2xl font-bold mb-4">Multi-Receptor Sequence Logos</h2>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div className="flex items-center gap-2 mt-2 sm:mt-0">
          <button
            type="button"
            onClick={() => saveAxisAndChart('custom_multi_receptor_logo.svg', yAxisContainerRef.current, chartContainerRef.current)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm hover:bg-accent"
          >
            <Download className="h-4 w-4" />
            Download SVG
          </button>
        </div>
      </div>

      <div
        className="relative w-full flex overflow-hidden mb-4"
        style={{ height: `${receptorLogosHeight(receptorNames.length, ROW_HEIGHT)}px`, opacity: 1 }}
      >
        <div ref={yAxisContainerRef} className="flex-shrink-0 z-10 bg-card" />
        <div className="flex-grow overflow-x-auto">
          <div ref={chartContainerRef} className="h-full" />
        </div>
      </div>

      <ResidueColorPickers {...pickers}>
        <ResetColorsButton onClick={resetColors} className="ml-2" />
      </ResidueColorPickers>
      <HoverTooltip tooltip={tooltip} />
    </div>
  );
}
