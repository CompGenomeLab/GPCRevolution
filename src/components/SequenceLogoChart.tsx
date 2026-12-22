'use client';

import React, { useRef, useEffect, useState } from 'react';
import * as d3 from 'd3';
import HoverTooltip from '@/components/HoverTooltip';
import ResetColorsButton from '@/components/logo/ResetColorsButton';
import ResidueColorPickers from '@/components/logo/ResidueColorPickers';
import useCleanedSequences from '@/hooks/useCleanedSequence';
import useHoverTooltip from '@/hooks/useHoverTooltip';
import useResidueColors from '@/hooks/useResidueColors';
import { parseConservation } from '@/lib/conservation';
import { saveAxisAndChart } from '@/lib/download';
import { parseFasta } from '@/lib/fasta';
import { drawGpcrdbNumbers, drawLetterStack, drawRegions } from '@/lib/logo/draw';
import { loadGlyphs } from '@/lib/logo/glyphs';
import { logoColumn, type LogoColumn } from '@/lib/logo/information';
import type { SequenceRecord } from '@/types/sequence';

interface PositionLogoData extends LogoColumn {
  position: number;
  humanAA: string;
  /** tooltip line on the residue in UniProt 2025_02, if it changed */
  newer?: string;
  gpcrdb: string;
  region: string;
}

interface SequenceLogoChartProps {
  sequences?: SequenceRecord[];
  conservationFile?: string | null;
  alignmentPath?: string;
  onLoaded?: () => void;
  height?: number;
}

/** The logo of each residue of the human sequence; the numbers and regions are filled in from the conservation file. */
function calculateLogoData(alignment: SequenceRecord[]): PositionLogoData[] {
  const sequences = alignment.map(record => record.sequence);
  return Array.from(sequences[0] || '', (residue, i) => ({
    ...logoColumn(sequences, i),
    position: i + 1,
    humanAA: residue.toUpperCase(),
    gpcrdb: `${i + 1}`,
    region: 'Unknown',
  }));
}

const SequenceLogoChart: React.FC<SequenceLogoChartProps> = ({ sequences, conservationFile, alignmentPath, onLoaded, height = 242 }) => {
  const yAxisContainerRef = useRef<HTMLDivElement>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [loadedSequences, setLoadedSequences] = useState<SequenceRecord[]>([]);
  const { tooltip, actions } = useHoverTooltip();
  const { residueColor, resetColors, ...pickers } = useResidueColors();

  // Load sequences from alignmentPath if provided
  useEffect(() => {
    if (alignmentPath) {
      fetch(alignmentPath)
        .then(response => response.text())
        .then(fastaContent => {
          const parsedSequences = parseFasta(fastaContent);
          setLoadedSequences(parsedSequences);
          if (onLoaded) {
            onLoaded();
          }
        })
        .catch(error => {
          console.error('Error loading alignment:', error);
          if (onLoaded) {
            onLoaded();
          }
        });
    } else if (sequences) {
      setLoadedSequences(sequences);
      if (onLoaded) {
        onLoaded();
      }
    }
  }, [alignmentPath, sequences, onLoaded]);

  // Use the same filtering logic as MSAVisualization
  const cleanedSequences = useCleanedSequences(loadedSequences);

  // Download SVG function
  const downloadSVG = () =>
    saveAxisAndChart('sequence_logo.svg', yAxisContainerRef.current, chartContainerRef.current);

  useEffect(() => {
    let cancelled = false;
    const yAxisContainer = yAxisContainerRef.current;
    const chartContainer = chartContainerRef.current;

    if (!yAxisContainer || !chartContainer) return;

    // Clear any previous SVG content
    yAxisContainer.innerHTML = '';
    chartContainer.innerHTML = '';
    
    const logoData = calculateLogoData(cleanedSequences);
    if (!logoData.length) return;

    // Update with conservation file data if available
    if (conservationFile) {
      fetch(`/${conservationFile}`)
        .then(res => res.text())
        .then(text => {
          const byPosition = new Map(parseConservation(text).map(row => [row.residue, row]));

          // Update logoData with conservation info
          logoData.forEach(item => {
            const row = byPosition.get(item.position);
            if (row) {
              item.gpcrdb = row.gpcrdb;
              item.region = row.region;
              item.newer = row.newer;
            }
          });
          
          renderChartAfterGlyphPreload(logoData);
        })
        .catch(err => {
          console.error('Error loading conservation data:', err);
          renderChartAfterGlyphPreload(logoData);
        });
    } else {
      renderChartAfterGlyphPreload(logoData);
    }

    function renderChartAfterGlyphPreload(data: PositionLogoData[]) {
      loadGlyphs(data).then(() => {
        if (cancelled) return;
        renderChart(data);
      });
    }

    function renderChart(data: PositionLogoData[]) {
      if (cancelled) return;
      if (!yAxisContainer || !chartContainer) return;

      /* ---------- Layout constants ---------- */
      const margin = { top: 20, right: 20, bottom: 20, left: 20 };
      const yAxisWidth = 80;
      const totalHeight = height;
      const barWidthEstimate = 18; // Slightly wider for letters
      const totalWidth = data.length * barWidthEstimate + margin.left + margin.right;
      const infoRowHeight = 20;
      const gapBetweenInfoRows = 8;
      const gapBeforeRegion = 12;
      const regionBlockHeight = 22;
      const chartAreaHeight =
        totalHeight -
        margin.top -
        margin.bottom -
        infoRowHeight * 2 -
        gapBetweenInfoRows -
        gapBeforeRegion -
        regionBlockHeight;


      /* ---------- SVGs for Axis and Chart ---------- */
      const yAxisSvg = d3
        .select(yAxisContainer)
        .append('svg')
        .attr('width', yAxisWidth)
        .attr('height', totalHeight);

      const chartSvg = d3
        .select(chartContainer)
        .append('svg')
        .attr('width', totalWidth)
        .attr('height', totalHeight);

      /* ---------- Scales ---------- */
      const x = d3
        .scaleBand<string>()
        .domain(data.map(d => d.position.toString()))
        .range([0, totalWidth])
        .paddingInner(0.01);

      // Calculate actual maximum information content from the data
      const maxInformationContent = Math.max(...data.map(d => d.informationContent));
      const yDomainMax = Math.max(maxInformationContent, 1); // Ensure minimum of 1 for scale
      
      const y = d3.scaleLinear().domain([0, yDomainMax]).range([margin.top + chartAreaHeight, margin.top]);

      /* ---------- Y-Axis ---------- */
      const yAxis = d3.axisLeft(y).ticks(5).tickFormat(d => `${Number(d).toFixed(1)}`);
      yAxisSvg
        .append('g')
        .attr('transform', `translate(${yAxisWidth - 1},0)`)
        .attr('class', 'axis text-foreground')
        .call(yAxis)
        .attr('font-family', null)
        .selectAll('text')
        .style('font-size', '12px');

      const yLabel = yAxisSvg
        .append('text')
        .attr('text-anchor', 'middle')
        .attr(
          'transform',
          `translate(${yAxisWidth - 65},${margin.top + chartAreaHeight / 2}) rotate(-90)`
        )
        .attr('class', 'text-foreground fill-current')
        .style('font-size', '14px');

      yLabel.append('tspan').attr('x', 0).text('Information');
      yLabel.append('tspan').attr('x', 0).attr('dy', '1.2em').text('Content (bits)');

      /* ---------- Sequence Logos ---------- */
      data.forEach(d => {
        drawLetterStack(chartSvg, {
          letterHeights: d.letterHeights,
          x: x(d.position.toString())!,
          width: x.bandwidth(),
          baseline: y(0),
          scale: bits => y(0) - y(bits),
          color: residueColor,
          tooltip: actions,
          cancelled: () => cancelled,
          tooltipHtml: (residue, bits) =>
            `<strong>Position:</strong> ${d.position}<br/>` +
            `<strong>Residue:</strong> ${residue}<br/>` +
            `<strong>Frequency:</strong> ${((d.residueCounts[residue] / d.totalSequences) * 100).toFixed(1)}%<br/>` +
            `<strong>Conservation:</strong> ${bits.toFixed(2)} bits<br/>` +
            `<strong>Human AA:</strong> ${d.humanAA}<br/>` +
            `<strong>GPCRdb #:</strong> ${d.gpcrdb}<br/>` +
            `<strong>Region:</strong> ${d.region}` +
            (d.newer ? `<br/>${d.newer}` : ''),
        });
      });

      /* ---------- Information rows ---------- */
      const humanRowY = margin.top + chartAreaHeight + 4;
      chartSvg
        .selectAll('text.human-aa')
        .data(data)
        .enter()
        .append('text')
        .attr('class', 'human-aa text-foreground fill-current')
        .attr('text-anchor', 'middle')
        .style('font-size', '12px')
        .attr('x', d => x(d.position.toString())! + x.bandwidth() / 2)
        .attr('y', humanRowY + infoRowHeight / 2)
        .attr('dominant-baseline', 'middle')
        .text(d => d.humanAA);

      const gpcrRowY = humanRowY + infoRowHeight + gapBetweenInfoRows;
      const regionRowY = gpcrRowY + infoRowHeight + gapBeforeRegion;

      drawRegions(chartSvg, data, x, regionRowY, regionBlockHeight, actions);
      drawGpcrdbNumbers(chartSvg, data, x, gpcrRowY + infoRowHeight / 2);
    }

    return () => {
      cancelled = true;
      yAxisContainer.innerHTML = '';
      chartContainer.innerHTML = '';
      actions.hideTooltip();
    };
  }, [cleanedSequences, conservationFile, height, residueColor, actions]);

  return (
    <div className="bg-card text-card-foreground rounded-lg shadow-md">
      <div className="p-6 border-b border-border flex items-center justify-between">
        <h2 className="text-xl font-semibold text-foreground">Sequence Logo</h2>
        <div className="flex items-center gap-2">
          {cleanedSequences.length > 0 && (
            <button
              type="button"
              onClick={downloadSVG}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm hover:bg-accent"
              data-action="download-sequence-logo"
            >
              <span className="sr-only">Download Sequence Logo SVG</span>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                <path d="M12 16l4-5h-3V4h-2v7H8l4 5z" />
                <path d="M4 18h16v2H4z" />
              </svg>
              Download SVG
            </button>
          )}
        </div>
      </div>
      
      <div className="p-6">
        <div className="relative w-full h-[300px] flex overflow-hidden">
          <div ref={yAxisContainerRef} className="flex-shrink-0 z-10 bg-card" />
          <div className="flex-grow overflow-x-auto">
            <div ref={chartContainerRef} className="h-full" />
          </div>
        </div>
      </div>
      
      <div className="p-6 pt-0">
        <ResidueColorPickers {...pickers}>
          <ResetColorsButton onClick={resetColors} className="ml-2" />
        </ResidueColorPickers>
      </div>
      <HoverTooltip tooltip={tooltip} />
    </div>
  );
};

export default SequenceLogoChart; 