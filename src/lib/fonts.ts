/**
 * The site's two fonts as font-family lists, for drawings: a canvas and a downloaded SVG cannot read the `font-mono` class
 * or a CSS variable. The names after the first are used until the font has loaded, and by programs that ignore the fonts
 * stored in an SVG.
 */
const SANS_FALLBACKS = "'Open Sans', Arial, Helvetica, sans-serif";
export const MONO_FALLBACKS =
  "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

/** next/font gives each font a name of its own and stores it in a variable (see src/app/layout.tsx). */
const siteFont = (variable: string, fallbacks: string) => {
  const name = getComputedStyle(document.body).getPropertyValue(variable).trim();
  return name ? `${name}, ${fallbacks}` : fallbacks;
};
export const sansFont = () => siteFont('--font-open-sans', SANS_FALLBACKS);
export const monoFont = () => siteFont('--font-source-code-pro', MONO_FALLBACKS);

/** Wait for both fonts before drawing on a canvas, which does not redraw itself when a font arrives. Never fails. */
export const loadFonts = () =>
  Promise.all([sansFont(), monoFont()].map(font => document.fonts.load(`600 12px ${font}`))).catch(() => undefined);
