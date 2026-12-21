/** Zoom steps of the Combine Orthologs alignment, and the drawing of its zoomed-out view, where each residue is a
 * colored block instead of a letter. */
import { aminoAcidColor } from '@/lib/amino-acid-colors';
import type { AlignedSequence } from '@/types/combine-orthologs';

/** Letters of a font size, or blocks of a width and height (px). */
export type ZoomStep = { font: number } | { width: number; height: number };

/** From far to near. */
export const ZOOM_STEPS: ZoomStep[] = [
  { width: 1, height: 2 }, { width: 2, height: 3 }, { width: 3, height: 4 }, { width: 4, height: 6 },
  { font: 9 }, { font: 11 }, { font: 13 }, { font: 16 }, { font: 20 },
];
export const DEFAULT_FONT = 13;
export const DEFAULT_ZOOM = ZOOM_STEPS.findIndex(step => 'font' in step && step.font === DEFAULT_FONT);

/** A letter of the monospace font, Source Code Pro, is 0.6 of its font size wide. */
const LETTER_WIDTH = 0.6;
/** Line height of a row of letters: 24 px at the default font size. */
export const lineHeight = (font: number) => Math.round((24 * font) / DEFAULT_FONT);
/** Size of one residue on screen; a row of letters has 2 px of padding above and below. */
export const cellSize = (step: ZoomStep) =>
  'font' in step ? { width: step.font * LETTER_WIDTH, height: lineHeight(step.font) + 4 } : step;
/** Width of a residue as a percentage of its width at the default zoom. */
export const zoomPercent = (step: ZoomStep) =>
  Math.round((100 * cellSize(step).width) / cellSize(ZOOM_STEPS[DEFAULT_ZOOM]).width);

/** The rows of each receptor, in the order of the alignment. */
export function receptorBlocks(sequences: AlignedSequence[]) {
  const blocks: { receptor: string; start: number; count: number }[] = [];
  sequences.forEach(({ receptor }, row) => {
    const last = blocks[blocks.length - 1];
    if (last?.receptor === receptor) last.count++;
    else blocks.push({ receptor, start: row, count: 1 });
  });
  return blocks;
}

/** Letters that are not one of the 20 amino acids (X, B, Z, ...); gaps are left empty. */
const OTHER_LETTER = { light: '#E5E5E5', dark: '#4A4A4A' };
const blockColor = (residue: string, dark: boolean) =>
  residue === '-' || residue === '.' ? null : (aminoAcidColor(residue, dark) ?? OTHER_LETTER[dark ? 'dark' : 'light']);

/** Draws the part of the alignment in view (`view`: its scroll position and size) on `canvas`, with a line in the text
 * color between the receptors. The background is that of the page. */
export function drawBlocks(
  canvas: HTMLCanvasElement, view: { left: number; top: number; width: number; height: number },
  sequences: AlignedSequence[], width: number, height: number, dark: boolean
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(view.width * ratio);
  canvas.height = Math.round(view.height * ratio);
  canvas.style.width = `${view.width}px`;
  canvas.style.height = `${view.height}px`;

  // whole device pixels, so that no seams show between the blocks
  const x = (column: number) => Math.round((column * width - view.left) * ratio);
  const y = (row: number) => Math.round((row * height - view.top) * ratio);
  const firstColumn = Math.floor(view.left / width);
  const lastRow = Math.min(sequences.length, Math.ceil((view.top + view.height) / height));
  for (let row = Math.floor(view.top / height); row < lastRow; row++) {
    const { sequence } = sequences[row];
    const lastColumn = Math.min(sequence.length, Math.ceil((view.left + view.width) / width));
    // neighbors of one color are drawn as one block
    for (let start = firstColumn; start < lastColumn; ) {
      const color = blockColor(sequence[start], dark);
      let end = start + 1;
      while (end < lastColumn && blockColor(sequence[end], dark) === color) end++;
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x(start), y(row), x(end) - x(start), y(row + 1) - y(row));
      }
      start = end;
    }
  }

  const alignmentEnd = x(sequences.reduce((max, s) => Math.max(max, s.sequence.length), 0));
  ctx.fillStyle = getComputedStyle(canvas).color;
  for (const { start } of receptorBlocks(sequences).slice(1)) {
    ctx.fillRect(0, y(start), alignmentEnd, Math.max(1, Math.round(ratio)));
  }
}
