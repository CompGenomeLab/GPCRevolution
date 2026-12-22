/** The letters of the sequence logos: one shape per letter in public/tight_caps/, cut to its edges, so that a letter can be
 * stretched to exactly the height of its frequency. */
export interface Glyph {
  path: string;
  width: number;
  height: number;
  transform?: string;
}

const glyphs = new Map<string, Glyph>();

/** The shape of a letter, or null if it cannot be read. Each letter is fetched once for all logos. */
export async function loadGlyph(letter: string): Promise<Glyph | null> {
  const known = glyphs.get(letter);
  if (known) return known;
  try {
    const response = await fetch(`/tight_caps/${letter}.svg`);
    if (!response.ok) throw new Error(`status ${response.status}`);
    const file = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    const path = file.querySelector('path');
    const viewBox = file.querySelector('svg')?.getAttribute('viewBox');
    if (!path || !viewBox) throw new Error('no path or viewBox');
    const [, , width, height] = viewBox.split(' ').map(Number);
    const glyph = { path: path.getAttribute('d') || '', width, height, transform: path.getAttribute('transform') || undefined };
    glyphs.set(letter, glyph);
    return glyph;
  } catch (error) {
    console.warn(`Could not load the logo letter ${letter}:`, error);
    return null;
  }
}

/** Loads the letters of some columns before they are drawn. */
export const loadGlyphs = (columns: { letterHeights: Record<string, number> }[]) =>
  Promise.all([...new Set(columns.flatMap(column => Object.keys(column.letterHeights)))].map(loadGlyph));
