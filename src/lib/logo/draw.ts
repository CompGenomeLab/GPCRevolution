import * as d3 from 'd3';
import { REGION_COLORS } from '@/lib/figure-colors';
import { loadGlyph } from './glyphs';

export type Svg = d3.Selection<SVGSVGElement, unknown, null, undefined>;

/** The tooltip of useHoverTooltip, for the drawings. */
export interface TooltipActions {
  showTooltip: (event: MouseEvent, html: string) => void;
  moveTooltip: (event: MouseEvent) => void;
  hideTooltip: () => void;
}

interface LetterStack {
  letterHeights: Record<string, number>;
  /** left edge and width of the column */
  x: number;
  width: number;
  /** bottom of the stack */
  baseline: number;
  /** bits to pixels */
  scale: (bits: number) => number;
  color: (residue: string) => string;
  tooltip: TooltipActions;
  tooltipHtml: (residue: string, bits: number) => string;
  /** true once the chart was cleared: the rest of the stack is not drawn */
  cancelled: () => boolean;
  /** width of I, a narrow letter, as a share of the column; the others take 0.9 */
  narrowWidth?: number;
}

/** Draws one column of a logo, the most frequent letter on top. */
export async function drawLetterStack(svg: Svg, stack: LetterStack): Promise<void> {
  const { x, width, baseline, scale, color, tooltip, narrowWidth = 0.2 } = stack;
  let bottom = baseline;
  for (const [residue, bits] of Object.entries(stack.letterHeights).sort(([, a], [, b]) => a - b)) {
    if (stack.cancelled()) return;
    if (bits <= 0) continue;
    const height = scale(bits);
    const letterWidth = width * (residue === 'I' ? narrowWidth : 0.9);
    const glyph = await loadGlyph(residue);

    const letter = svg
      .append('svg')
      .attr('x', x + width / 2 - letterWidth / 2)
      .attr('y', bottom - height)
      .attr('width', letterWidth)
      .attr('height', height)
      .attr('viewBox', glyph ? `0 0 ${glyph.width} ${glyph.height}` : '0 0 100 100')
      .attr('preserveAspectRatio', 'none')
      .style('overflow', glyph ? 'visible' : 'hidden')
      .style('cursor', 'pointer');
    if (glyph) {
      letter.append('path').attr('d', glyph.path).attr('fill', color(residue)).attr('transform', glyph.transform ?? null);
    } else {
      letter
        .append('text')
        .attr('x', 50)
        .attr('y', 88)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'Helvetica')
        .attr('font-weight', 'bold')
        .attr('font-size', 100)
        .attr('fill', color(residue))
        .text(residue);
    }
    letter
      .on('mouseover', event => tooltip.showTooltip(event, stack.tooltipHtml(residue, bits)))
      .on('mousemove', tooltip.moveTooltip)
      .on('mouseout', tooltip.hideTooltip);
    bottom -= height;
  }
}

interface NumberedColumn {
  position: number;
  gpcrdb: string;
  region: string;
}

/** The GPCRdb numbers under a logo, turned to read upwards. */
export function drawGpcrdbNumbers(svg: Svg, columns: NumberedColumn[], x: d3.ScaleBand<string>, centerY: number) {
  svg
    .selectAll('text.gpcrdb')
    .data(columns)
    .enter()
    .append('text')
    .attr('class', 'gpcrdb text-foreground fill-current')
    .style('font-size', '12px')
    .attr('text-anchor', 'middle')
    .attr('dominant-baseline', 'middle')
    .attr('transform', d => `translate(${x(d.position.toString())! + x.bandwidth() / 2}, ${centerY}) rotate(-90)`)
    .text(d => d.gpcrdb);
}

/** The blocks of the regions (N-term, TM1, ICL1, ...) under a logo. */
export function drawRegions(
  svg: Svg,
  columns: NumberedColumn[],
  x: d3.ScaleBand<string>,
  y: number,
  height: number,
  { showTooltip, moveTooltip, hideTooltip }: TooltipActions
) {
  const colors = new Map<string, string>();
  const regions: { name: string; start: number; end: number }[] = [];
  for (const { region, position } of columns) {
    if (!colors.has(region)) colors.set(region, REGION_COLORS[colors.size % REGION_COLORS.length]);
    const last = regions[regions.length - 1];
    if (last?.name === region) last.end = position;
    else regions.push({ name: region, start: position, end: position });
  }
  const left = (region: { start: number }) => x(region.start.toString())!;
  const right = (region: { end: number }) => x(region.end.toString())! + x.bandwidth();

  svg
    .selectAll('rect.region-block')
    .data(regions)
    .enter()
    .append('rect')
    .attr('class', 'region-block')
    .attr('x', left)
    .attr('y', y)
    .attr('width', d => right(d) - left(d))
    .attr('height', height)
    .attr('fill', d => colors.get(d.name)!)
    .on('mouseover', (event, d) => {
      d3.select(event.currentTarget as SVGRectElement).style('stroke', '#000').style('stroke-width', 1);
      showTooltip(event, `<strong>Region:</strong> ${d.name}<br/>Positions ${d.start} - ${d.end}`);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', event => {
      d3.select(event.currentTarget as SVGRectElement).style('stroke', 'none');
      hideTooltip();
    });

  svg
    .selectAll('text.region-label')
    .data(regions)
    .enter()
    .append('text')
    .attr('class', 'region-label')
    .style('fill', 'black')
    .style('font-size', '12px')
    .attr('text-anchor', 'middle')
    .attr('x', d => (left(d) + right(d)) / 2)
    .attr('y', y + height / 2)
    .attr('dominant-baseline', 'middle')
    .text(d => d.name);
}
