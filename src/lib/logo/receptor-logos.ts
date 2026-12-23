import * as d3 from 'd3';
import type { SequenceRecord } from '@/types/sequence';
import type { ConservationData, ResidueMapping } from '@/types/comparison';
import { drawGpcrdbNumbers, drawLetterStack, drawRegions, type TooltipActions } from './draw';
import { logoColumn, type LogoColumn } from './information';

/** The logos of several receptors under each other, in the columns of a reference receptor (Multi-Receptor Comparison and
 * the custom analysis page). */

interface ReceptorColumn extends LogoColumn {
  /** residue of the reference receptor, which places the column */
  position: number;
  gpcrdb: string;
  region: string;
  /** the receptor's own residue number and GPCRdb number, for the tooltip */
  receptorPosition: number;
  receptorGpcrdb: string;
}

export interface ReceptorLogo {
  receptorName: string;
  columns: ReceptorColumn[];
}

const GAP_BETWEEN_ROWS = 15;
const NUMBERS_HEIGHT = 20;
const REGION_HEIGHT = 22;
const MARGIN = { top: 20, right: 20, bottom: 20, left: 20 };

/** Height of the box that holds the drawing on the page. */
export const receptorLogosHeight = (rows: number, rowHeight: number) =>
  (rowHeight + GAP_BETWEEN_ROWS) * rows - GAP_BETWEEN_ROWS + 40 + REGION_HEIGHT + 40 + 8;

/**
 * The logo columns of each receptor. `alignments` are without the gaps of the human sequence, so that column n holds residue
 * n + 1. `labels` gives the GPCRdb numbers and the region of a comparison row.
 */
export function receptorLogos(
  rows: ResidueMapping[],
  receptorNames: string[],
  referenceReceptor: string,
  alignments: Record<string, SequenceRecord[]>,
  labels: (row: ResidueMapping, receptorName: string, receptorPosition: number, referencePosition: number) => {
    gpcrdb: string;
    receptorGpcrdb: string;
    region: string;
  }
): ReceptorLogo[] {
  const missing = (value: string | undefined) => !value || value === '-';
  return receptorNames.map(receptorName => {
    const sequences = (alignments[receptorName] || []).map(record => record.sequence);
    const columns: ReceptorColumn[] = [];
    for (const row of sequences.length ? rows : []) {
      const number = row[`${receptorName}_resNum`];
      const referenceNumber = row[`${referenceReceptor}_resNum`];
      if (missing(number) || missing(row[`${receptorName}_AA`])) continue;
      if (missing(referenceNumber) || missing(row[`${referenceReceptor}_AA`])) continue;
      const receptorPosition = parseInt(number);
      const position = parseInt(referenceNumber);
      if (receptorPosition < 1 || receptorPosition > sequences[0].length) continue;
      columns.push({
        ...logoColumn(sequences, receptorPosition - 1),
        ...labels(row, receptorName, receptorPosition, position),
        position,
        receptorPosition,
      });
    }
    return { receptorName, columns };
  });
}

export function drawReceptorLogos(
  axisContainer: HTMLElement,
  chartContainer: HTMLElement,
  logos: ReceptorLogo[],
  { referenceReceptor, rowHeight, nameOffset, color, tooltip, cancelled }: {
    referenceReceptor: string;
    rowHeight: number;
    /** shift of the first line of the axis title (the receptor name) */
    nameOffset?: string;
    color: (residue: string) => string;
    tooltip: TooltipActions;
    cancelled: () => boolean;
  }
) {
  const axisWidth = 120;
  const width = Math.max(...logos.map(logo => logo.columns.length)) * 18 + MARGIN.left + MARGIN.right;
  const numbersY = MARGIN.top + logos.length * (rowHeight + GAP_BETWEEN_ROWS) - GAP_BETWEEN_ROWS + 8;
  const height = numbersY + NUMBERS_HEIGHT + REGION_HEIGHT + MARGIN.bottom;
  const reference = logos.find(logo => logo.receptorName === referenceReceptor) || logos[0];

  const axisSvg = d3.select(axisContainer).append('svg').attr('width', axisWidth).attr('height', height);
  const chartSvg = d3.select(chartContainer).append('svg').attr('width', width).attr('height', height);
  const x = d3
    .scaleBand<string>()
    .domain(reference.columns.map(column => column.position.toString()))
    .range([0, width])
    .paddingInner(0.05);
  const y = d3.scaleLinear().domain([0, 4.32]).range([rowHeight, 0]); // log2(20) bits
  const rowTop = (row: number) => MARGIN.top + row * (rowHeight + GAP_BETWEEN_ROWS);

  // Low rows have two ticks and a level title, so that nothing overlaps
  const low = rowHeight < 60;
  // the three lines of a title have to fit in a row and the gap below it
  const titleLine = rowHeight < 30 ? '1em' : '1.2em';
  logos.forEach(({ receptorName }, row) => {
    const axis = low
      ? d3.axisLeft(y).tickValues([0, 4]).tickFormat(d => Number(d).toFixed(0))
      : d3.axisLeft(y).ticks(5).tickFormat(d => Number(d).toFixed(1));
    axisSvg
      .append('g')
      .attr('transform', `translate(${axisWidth - 1}, ${rowTop(row)})`)
      .attr('class', 'axis text-foreground')
      .call(axis)
      .attr('font-family', null)
      .selectAll('text')
      .style('font-size', '12px');

    const title = axisSvg
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('transform', `translate(${axisWidth - 75}, ${rowTop(row) + rowHeight / 2})${low ? '' : ' rotate(-90)'}`)
      .attr('class', 'text-foreground fill-current')
      .style('font-size', '12px');
    title.append('tspan').attr('x', 0).attr('dy', nameOffset ?? null).text(receptorName);
    title.append('tspan').attr('x', 0).attr('dy', titleLine).text('Information');
    title.append('tspan').attr('x', 0).attr('dy', titleLine).text('Content (bits)');
  });

  logos.forEach(({ receptorName, columns }, row) => {
    for (const column of columns) {
      drawLetterStack(chartSvg, {
        letterHeights: column.letterHeights,
        x: x(column.position.toString())!,
        width: x.bandwidth(),
        baseline: rowTop(row) + y(0),
        scale: bits => y(0) - y(bits),
        color,
        tooltip,
        cancelled,
        tooltipHtml: (residue, bits) =>
          `<strong>Receptor:</strong> ${receptorName}<br/>` +
          `<strong>Position:</strong> ${column.receptorPosition}<br/>` +
          `<strong>Residue:</strong> ${residue}<br/>` +
          `<strong>Conservation:</strong> ${bits.toFixed(2)} bits<br/>` +
          `<strong>GPCRdb #:</strong> ${column.receptorGpcrdb}<br/>` +
          `<strong>Region:</strong> ${column.region}`,
      });
    }
  });

  drawGpcrdbNumbers(chartSvg, reference.columns, x, numbersY + NUMBERS_HEIGHT / 2);
  drawRegions(chartSvg, reference.columns, x, numbersY + NUMBERS_HEIGHT + 8, REGION_HEIGHT, tooltip);
}

/** `labels` of receptorLogos from the conservation files of the receptors, or else from the comparison row. */
export const conservationLabels =
  (referenceReceptor: string, conservation: Record<string, Record<string, ConservationData>>) =>
  (row: ResidueMapping, receptorName: string, receptorPosition: number, referencePosition: number) => {
    const own = conservation[receptorName]?.[receptorPosition];
    const reference = conservation[referenceReceptor]?.[referencePosition];
    return {
      receptorGpcrdb: own?.gpcrdb || row[`${receptorName}_gpcrdb`] || `${receptorPosition}`,
      region: own?.region || reference?.region || row[`${referenceReceptor}_region`] || 'Unknown',
      gpcrdb: reference?.gpcrdb || row[`${referenceReceptor}_gpcrdb`] || `${referencePosition}`,
    };
  };
