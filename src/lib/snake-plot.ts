/** Space kept around the drawing, for line widths. */
const MARGIN = 4;

/**
 * GPCRdb draws many snake plots larger than their canvas, which cuts off residues, loop lines and labels (mostly of
 * ICL2, at the bottom). Grow the canvas until the whole drawing is inside it. Plots that fit keep their size.
 */
export function fitSnakePlotCanvas(svg: SVGElement) {
  const width = Number(svg.getAttribute('width'));
  const height = Number(svg.getAttribute('height'));
  if (!width || !height || svg.hasAttribute('viewBox')) return;

  // Only an SVG in the page can be measured: measure a hidden copy.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
  const copy = document.importNode(svg, true) as SVGSVGElement;
  host.appendChild(copy);
  document.body.appendChild(host);
  const box = copy.getBBox();
  host.remove();

  const left = Math.min(0, box.x - MARGIN);
  const top = Math.min(0, box.y - MARGIN);
  const right = Math.max(width, box.x + box.width + MARGIN);
  const bottom = Math.max(height, box.y + box.height + MARGIN);

  svg.setAttribute('viewBox', `${left} ${top} ${right - left} ${bottom - top}`);
  svg.setAttribute('width', String(right - left));
  svg.setAttribute('height', String(bottom - top));
}
