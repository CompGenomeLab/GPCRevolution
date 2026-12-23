/** Downloads made in the browser: every "Download" button of the site saves its file through this module. */

import { sansFont } from '@/lib/fonts';
import { createEmbeddedFontCss } from '@/lib/svg-fonts';

/** How long the browser may take to start saving before the file is freed. */
const FREE_AFTER_MS = 10_000;

export function saveFile(fileName: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), FREE_AFTER_MS);
}

export function saveSvg(fileName: string, svg: Element) {
  const text = `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}`;
  saveFile(fileName, text, 'image/svg+xml');
}

/** A chart that takes the font of the page: the file gets the font too, stored in it. */
export async function saveChart(fileName: string, chart: SVGSVGElement) {
  const svg = chart.cloneNode(true) as SVGSVGElement;
  svg.setAttribute('font-family', sansFont());
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = await createEmbeddedFontCss(sansFont(), new Set([400, 600, 700]));
  svg.insertBefore(style, svg.firstChild);
  saveSvg(fileName, svg);
}

/** A color of the page as #rrggbb and an opacity, which every SVG editor reads (the browser may give oklab() or rgba()). */
function plainColor(color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d');
  if (!context) return { color, opacity: 1 };
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
  return { color: `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`, opacity: Math.round((a / 255) * 100) / 100 };
}

/** A chart styled with the theme classes of the page, as it is shown: the file gets the colors and sizes, not the classes. */
export async function saveThemedChart(fileName: string, chart: SVGSVGElement) {
  const svg = chart.cloneNode(true) as SVGSVGElement;
  const copies = svg.querySelectorAll('*');
  chart.querySelectorAll('*').forEach((shown, i) => {
    const copy = copies[i];
    copy.removeAttribute('class');
    copy.removeAttribute('tabindex');
    if (!/^(rect|line|circle|text|path)$/.test(shown.tagName)) return;
    const style = getComputedStyle(shown);
    for (const name of ['fill', 'stroke'] as const) {
      const value = style[name];
      if (value.startsWith('url(')) continue;
      if (value === 'none') {
        copy.setAttribute(name, 'none');
        continue;
      }
      const { color, opacity } = plainColor(value);
      copy.setAttribute(name, color);
      if (opacity < 1) copy.setAttribute(`${name}-opacity`, String(opacity));
    }
    if (shown.tagName === 'text') copy.setAttribute('font-size', style.fontSize);
  });
  const { width, height } = chart.viewBox.baseVal;
  svg.removeAttribute('class');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  await saveChart(fileName, svg);
}

/** The charts whose y axis stays in place while the chart scrolls are two SVGs on the page. They are saved as one. */
export function saveAxisAndChart(fileName: string, axisContainer: Element | null, chartContainer: Element | null) {
  const axis = axisContainer?.querySelector('svg');
  const chart = chartContainer?.querySelector('svg');
  if (!axis || !chart) return;

  const axisWidth = parseInt(axis.getAttribute('width') ?? '0');
  const width = axisWidth + parseInt(chart.getAttribute('width') ?? '0');
  const height = parseInt(chart.getAttribute('height') ?? '0');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  for (const [part, x] of [[axis, 0], [chart, axisWidth]] as const) {
    const copy = part.cloneNode(true) as SVGElement;
    copy.setAttribute('x', String(x));
    copy.setAttribute('y', '0');
    svg.appendChild(copy);
  }
  void saveChart(fileName, svg);
}
