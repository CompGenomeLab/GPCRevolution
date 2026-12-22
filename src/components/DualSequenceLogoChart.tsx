'use client';

import React, { useRef, useEffect, useState } from 'react';
import * as d3 from 'd3';
import { Download } from 'lucide-react';
import HoverTooltip from '@/components/HoverTooltip';
import ResetColorsButton from '@/components/logo/ResetColorsButton';
import ResidueColorPickers from '@/components/logo/ResidueColorPickers';
import useCleanedSequences from '@/hooks/useCleanedSequence';
import useHoverTooltip from '@/hooks/useHoverTooltip';
import useResidueColors from '@/hooks/useResidueColors';
import { defaultCategoryColors, getCategoryLabels } from '@/lib/comparison-categories';
import { saveAxisAndChart } from '@/lib/download';
import { parseFasta } from '@/lib/fasta';
import { drawLetterStack } from '@/lib/logo/draw';
import { loadGlyphs } from '@/lib/logo/glyphs';
import { logoColumn } from '@/lib/logo/information';
import type { CategorizedResidue } from '@/types/comparison';
import type { SequenceRecord } from '@/types/sequence';

interface Position {
  residue1: CategorizedResidue | null;
  residue2: CategorizedResidue | null;
  category: string;
  gpcrdb1: string;
  gpcrdb2: string;
  receptor1Column: number;
  receptor2Column: number;
}

interface DualSequenceLogoChartProps {
  categorizedResidues: CategorizedResidue[];
  receptor1Name: string;
  receptor2Name: string;
  receptor1Alignment: string; // Path to receptor 1's ortholog MSA
  receptor2Alignment: string; // Path to receptor 2's ortholog MSA
  colorMap: Record<string, string>;
  height?: number;
  onLoaded?: () => void;
  onColorMapChange?: (newColorMap: Record<string, string>) => void;
}

const DualSequenceLogoChart: React.FC<DualSequenceLogoChartProps> = ({ 
  categorizedResidues, 
  receptor1Name, 
  receptor2Name, 
  receptor1Alignment,
  receptor2Alignment,
  colorMap, 
  height = 400,
  onLoaded,
  onColorMapChange
}) => {
  const yAxisContainerRef = useRef<HTMLDivElement>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const { tooltip, actions } = useHoverTooltip();
  const { residueColor, resetColors, ...pickers } = useResidueColors();
  const [receptor1Sequences, setReceptor1Sequences] = useState<SequenceRecord[]>([]);
  const [receptor2Sequences, setReceptor2Sequences] = useState<SequenceRecord[]>([]);

  // Cleaned sequences using the hook
  const cleanedReceptor1Sequences = useCleanedSequences(receptor1Sequences);
  const cleanedReceptor2Sequences = useCleanedSequences(receptor2Sequences);

  // Load alignment sequences
  useEffect(() => {
    if (receptor1Alignment && receptor2Alignment) {
      // Load receptor 1 alignment
      fetch(receptor1Alignment)
        .then(response => response.text())
        .then(fastaContent => {
          const parsedSequences = parseFasta(fastaContent);
          setReceptor1Sequences(parsedSequences);
        })
        .catch(error => {
          console.error('Error loading receptor 1 alignment:', error);
        });

      // Load receptor 2 alignment
      fetch(receptor2Alignment)
        .then(response => response.text())
        .then(fastaContent => {
          const parsedSequences = parseFasta(fastaContent);
          setReceptor2Sequences(parsedSequences);
        })
        .catch(error => {
          console.error('Error loading receptor 2 alignment:', error);
        });
    }
  }, [receptor1Alignment, receptor2Alignment]);

  // Function to reset category colors to defaults
  const resetCategoryColors = () => {
    if (onColorMapChange) {
      onColorMapChange(defaultCategoryColors(receptor1Name, receptor2Name));
    }
  };

  // Download SVG function
  const downloadSVG = () =>
    saveAxisAndChart(`dual_sequence_logo_${receptor1Name}_${receptor2Name}.svg`, yAxisContainerRef.current, chartContainerRef.current);

  useEffect(() => {
    const yAxisContainer = yAxisContainerRef.current;
    const chartContainer = chartContainerRef.current;

    if (!yAxisContainer || !chartContainer) return;
    if (!categorizedResidues.length) return;
    if (!cleanedReceptor1Sequences.length || !cleanedReceptor2Sequences.length) return;
    let cancelled = false;

    // Call onLoaded when component mounts
    if (onLoaded) {
      onLoaded();
    }

    yAxisContainer.innerHTML = '';
    chartContainer.innerHTML = '';

    // Create positions array with proper mapping to cleaned sequence columns
    const positions = categorizedResidues.map((residue, index) => ({
      index,
      residue1: residue.resNum1 !== 'gap' ? residue : null,
      residue2: residue.resNum2 !== 'gap' ? residue : null,
      category: residue.category,
      gpcrdb1: residue.gpcrdb1,
      gpcrdb2: residue.gpcrdb2,
      // Map residue numbers to cleaned sequence positions (1-indexed to 0-indexed)
      receptor1Column: residue.resNum1 !== 'gap' ? parseInt(residue.resNum1) - 1 : -1,
      receptor2Column: residue.resNum2 !== 'gap' ? parseInt(residue.resNum2) - 1 : -1
    }));

    const sequences1 = cleanedReceptor1Sequences.map(record => record.sequence);
    const sequences2 = cleanedReceptor2Sequences.map(record => record.sequence);
    const columns1 = positions.map(({ receptor1Column: i }) => (i >= 0 && i < sequences1[0].length ? logoColumn(sequences1, i) : null));
    const columns2 = positions.map(({ receptor2Column: i }) => (i >= 0 && i < sequences2[0].length ? logoColumn(sequences2, i) : null));

    loadGlyphs([...columns1, ...columns2].filter(column => column !== null)).then(() => {
      if (cancelled) return;
      renderChart(positions);
    });

    function renderChart(positions: Position[]) {
      if (cancelled) return;
      if (!yAxisContainer || !chartContainer) return;

      // Layout constants
      const margin = { top: 20, right: 20, bottom: 80, left: 20 };
      const yAxisWidth = 120; // Increased for labels
      const totalHeight = height;
      const barWidthEstimate = 18;
      const totalWidth = positions.length * barWidthEstimate + margin.left + margin.right;
      
      // Heights for different sections
      const infoRowHeight = 20;
      const gapBetweenRows = 8;
      const categoryRowHeight = 18;
      const logoAreaHeight = (totalHeight - margin.top - margin.bottom - infoRowHeight * 2 - gapBetweenRows * 2 - categoryRowHeight) / 2;

      // Create SVGs
      const yAxisSvg = d3.select(yAxisContainer)
        .append('svg')
        .attr('width', yAxisWidth)
        .attr('height', totalHeight)
        .attr('viewBox', `0 0 ${yAxisWidth} ${totalHeight}`)
        .style('max-height', `${totalHeight}px`);

      const chartSvg = d3.select(chartContainer)
        .append('svg')
        .attr('width', totalWidth)
        .attr('height', totalHeight)
        .attr('viewBox', `0 0 ${totalWidth} ${totalHeight}`)
        .style('max-height', `${totalHeight}px`);

      // Scales
      const x = d3.scaleBand<string>()
        .domain(positions.map((_, i) => i.toString()))
        .range([0, totalWidth])
        .paddingInner(0.01);

      const maxInformationContent = 4.32; // log2(20) for amino acids
      const y1 = d3.scaleLinear()
        .domain([0, maxInformationContent])
        .range([margin.top + logoAreaHeight, margin.top]);

      const y2 = d3.scaleLinear()
        .domain([0, maxInformationContent])
        .range([margin.top + logoAreaHeight * 2 + gapBetweenRows, margin.top + logoAreaHeight + gapBetweenRows]);

      // Y-Axis labels
      const yAxis1 = d3.axisLeft(y1).ticks(3).tickFormat(d => `${Number(d).toFixed(1)}`);
      const yAxis2 = d3.axisLeft(y2).ticks(3).tickFormat(d => `${Number(d).toFixed(1)}`);

      yAxisSvg.append('g')
        .attr('transform', `translate(${yAxisWidth - 1},0)`)
        .attr('class', 'axis text-foreground')
        .call(yAxis1)
        .attr('font-family', null);

      yAxisSvg.append('g')
        .attr('transform', `translate(${yAxisWidth - 1},0)`)
        .attr('class', 'axis text-foreground')
        .call(yAxis2)
        .attr('font-family', null);

      // Y-axis labels (moved slightly to the right)
      const yLabel1 = yAxisSvg.append('text')
        .attr('text-anchor', 'middle')
        .attr('transform', `translate(${yAxisWidth - 75},${margin.top + logoAreaHeight / 2}) rotate(-90)`)
        .attr('class', 'text-foreground fill-current')
        .style('font-size', '12px');

      yLabel1.append('tspan').attr('x', 0).text(`${receptor1Name}`);
      yLabel1.append('tspan').attr('x', 0).attr('dy', '1.2em').text('Information');
      yLabel1.append('tspan').attr('x', 0).attr('dy', '1.2em').text('Content (bits)');

      const yLabel2 = yAxisSvg.append('text')
        .attr('text-anchor', 'middle')
        .attr('transform', `translate(${yAxisWidth - 75},${margin.top + logoAreaHeight * 1.5 + gapBetweenRows}) rotate(-90)`)
        .attr('class', 'text-foreground fill-current')
        .style('font-size', '12px');

      yLabel2.append('tspan').attr('x', 0).text(`${receptor2Name}`);
      yLabel2.append('tspan').attr('x', 0).attr('dy', '1.2em').text('Information');
      yLabel2.append('tspan').attr('x', 0).attr('dy', '1.2em').text('Content (bits)');

      // GPCRdb row labels
      const gpcrdb1Y = margin.top + logoAreaHeight * 2 + gapBetweenRows * 2 + 4;
      const gpcrdb2Y = gpcrdb1Y + infoRowHeight + gapBetweenRows + 8; // Added 8px extra space
      const categoryY = gpcrdb2Y + infoRowHeight + gapBetweenRows;

      yAxisSvg.append('text')
        .attr('text-anchor', 'end')
        .attr('x', yAxisWidth - 10)
        .attr('y', gpcrdb1Y + infoRowHeight / 2)
        .attr('class', 'text-foreground fill-current')
        .style('font-size', '12px')
        .attr('dominant-baseline', 'middle')
        .text(`${receptor1Name} GPCRdb #:`);

      yAxisSvg.append('text')
        .attr('text-anchor', 'end')
        .attr('x', yAxisWidth - 10)
        .attr('y', gpcrdb2Y + infoRowHeight / 2)
        .attr('class', 'text-foreground fill-current')
        .style('font-size', '12px')
        .attr('dominant-baseline', 'middle')
        .text(`${receptor2Name} GPCRdb #:`);

      // Category label
      yAxisSvg.append('text')
        .attr('text-anchor', 'end')
        .attr('x', yAxisWidth - 10)
        .attr('y', categoryY + categoryRowHeight / 2)
        .attr('class', 'text-foreground fill-current')
        .style('font-size', '12px')
        .attr('dominant-baseline', 'middle')
        .text('Category:');

      // The two logos of each position
      positions.forEach((pos, index) => {
        [
          { name: receptor1Name, column: columns1[index], shown: pos.residue1 && pos.residue1.humanAa1 !== '-', y: y1, number: pos.residue1?.resNum1, gpcrdb: pos.gpcrdb1 },
          { name: receptor2Name, column: columns2[index], shown: pos.residue2 && pos.residue2.humanAa2 !== '-', y: y2, number: pos.residue2?.resNum2, gpcrdb: pos.gpcrdb2 },
        ].forEach(({ name, column, shown, y, number, gpcrdb }) => {
          if (!column || !shown) return;
          drawLetterStack(chartSvg, {
            letterHeights: column.letterHeights,
            x: x(index.toString())!,
            width: x.bandwidth(),
            baseline: y(0),
            scale: bits => y(0) - y(bits),
            color: residueColor,
            tooltip: actions,
            cancelled: () => cancelled,
            narrowWidth: 0.18,
            tooltipHtml: (residue, bits) =>
              `<strong>${name}</strong><br/>` +
              `<strong>Position:</strong> ${number}<br/>` +
              `<strong>Residue:</strong> ${residue}<br/>` +
              `<strong>Frequency:</strong> ${((column.residueCounts[residue] / column.totalSequences) * 100).toFixed(1)}%<br/>` +
              `<strong>Conservation:</strong> ${bits.toFixed(2)} bits<br/>` +
              `<strong>GPCRdb #:</strong> ${gpcrdb}`,
          });
        });
      });

      // GPCRdb numbers for receptor 1
      chartSvg.selectAll('text.gpcrdb1')
        .data(positions)
        .enter()
        .append('text')
        .attr('class', 'gpcrdb1 text-foreground fill-current')
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .style('font-size', '10px')
        .attr('transform', (d, i) => {
          const cx = x(i.toString())! + x.bandwidth() / 2;
          const cy = gpcrdb1Y + infoRowHeight / 2;
          return `translate(${cx}, ${cy}) rotate(-90)`;
        })
        .text(d => d.gpcrdb1 !== '-' ? d.gpcrdb1 : '');

      // GPCRdb numbers for receptor 2
      chartSvg.selectAll('text.gpcrdb2')
        .data(positions)
        .enter()
        .append('text')
        .attr('class', 'gpcrdb2 text-foreground fill-current')
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .style('font-size', '10px')
        .attr('transform', (d, i) => {
          const cx = x(i.toString())! + x.bandwidth() / 2;
          const cy = gpcrdb2Y + infoRowHeight / 2;
          return `translate(${cx}, ${cy}) rotate(-90)`;
        })
        .text(d => d.gpcrdb2 !== '-' ? d.gpcrdb2 : '');

      // Category blocks
      const categoryGroups: Array<{category: string, start: number, end: number}> = [];
      if (positions.length > 0) {
        let currentCategory = positions[0].category;
        let start = 0;
        
        for (let i = 1; i < positions.length; i++) {
          if (positions[i].category !== currentCategory) {
            categoryGroups.push({
              category: currentCategory,
              start,
              end: i - 1
            });
            currentCategory = positions[i].category;
            start = i;
          }
        }
        categoryGroups.push({
          category: currentCategory,
          start,
          end: positions.length - 1
        });
      }

      chartSvg.selectAll('rect.category-block')
        .data(categoryGroups)
        .enter()
        .append('rect')
        .attr('class', 'category-block')
        .attr('x', d => x(d.start.toString())!)
        .attr('y', categoryY)
        .attr('width', d => x(d.end.toString())! + x.bandwidth() - x(d.start.toString())!)
        .attr('height', categoryRowHeight)
        .attr('fill', d => {
          const categoryLabels = getCategoryLabels(receptor1Name, receptor2Name);
          return colorMap[categoryLabels[d.category as keyof typeof categoryLabels]];
        })
        .style('cursor', 'pointer')
        .on('mouseover', (event, d) => {
          const categoryLabels = getCategoryLabels(receptor1Name, receptor2Name);
          const content = `<strong>Category:</strong> ${categoryLabels[d.category as keyof typeof categoryLabels]}`;
          actions.showTooltip(event, content);
        })
        .on('mousemove', actions.moveTooltip)
        .on('mouseout', actions.hideTooltip);
    }

    return () => {
      cancelled = true;
      yAxisContainer.innerHTML = '';
      chartContainer.innerHTML = '';
      actions.hideTooltip();
    };
  }, [categorizedResidues, receptor1Name, receptor2Name, colorMap, cleanedReceptor1Sequences, cleanedReceptor2Sequences, residueColor, actions, height, onLoaded]);

  return (
    <div className="bg-card text-card-foreground rounded-lg shadow-md">
      <div className="p-6 border-b border-border">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-xl font-semibold text-foreground">Dual Sequence Logo Comparison</h2>
          <div className="flex items-center gap-2 mt-2 sm:mt-0">
            {categorizedResidues.length > 0 && (
              <button
                type="button"
                onClick={downloadSVG}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm hover:bg-accent"
              >
                <Download className="h-4 w-4" />
                Download SVG
              </button>
            )}
          </div>
        </div>
      </div>
      
      <div className="p-6">
        <div className="relative w-full flex overflow-hidden" style={{ height: `${height}px`, maxHeight: `${height}px` }}>
          <div ref={yAxisContainerRef} className="flex-shrink-0 z-10 bg-card" style={{ maxHeight: `${height}px` }} />
          <div className="flex-grow overflow-x-auto overflow-y-hidden" style={{ maxHeight: `${height}px` }}>
            <div ref={chartContainerRef} className="h-full" style={{ maxHeight: `${height}px` }} />
          </div>
        </div>
      </div>
      
            {/* Color controls section */}
      <div className="p-6 pt-0">
        <div className="space-y-4">
          {/* Amino acid group colors */}
          <div>
            <div className="flex items-center gap-3 mb-3">
              <h3 className="text-base font-semibold text-foreground">Amino Acid Group Colors</h3>
              <ResetColorsButton onClick={resetColors} title="Reset amino acid colors to default" />
            </div>
            <ResidueColorPickers {...pickers} />
          </div>
          
          {/* Category colors */}
          <div>
            <div className="flex items-center gap-3 mb-3">
              <h3 className="text-base font-semibold text-foreground">Category Colors</h3>
              <ResetColorsButton onClick={resetCategoryColors} title="Reset category colors to default" />
            </div>
            <div className="flex flex-wrap gap-4 items-center justify-center">
              {Object.entries(getCategoryLabels(receptor1Name, receptor2Name)).map(([categoryKey, categoryLabel]) => (
                <div key={categoryKey} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colorMap[categoryLabel] || '#000000'}
                    onChange={(e) => {
                      if (onColorMapChange) {
                        const newColorMap = { ...colorMap, [categoryLabel]: e.target.value };
                        onColorMapChange(newColorMap);
                      }
                    }}
                    className="w-5 h-5 rounded cursor-pointer border"
                    title={`Color for ${categoryLabel}`}
                  />
                  <span className="text-base text-foreground">{categoryLabel}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <HoverTooltip tooltip={tooltip} above={40} />
    </div>
  );
};

export default DualSequenceLogoChart; 