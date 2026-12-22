/** Colors that several figures share. They are written into the drawings (and so into downloaded files), where the theme
 * variables of src/app/globals.css do not work. Amino-acid colors: amino-acid-colors.ts; categories: comparison-categories.ts. */

/** The navy of the site, `brand` in globals.css: bars of the conservation plot. */
export const BRAND_NAVY = '#424874';

/** The region blocks (N-term, TM1, ICL1, ...) under the logos and the conservation plot, in turn. */
export const REGION_COLORS = ['#FFFACD', '#E6E6FA'];

/** 100% conserved, on the snake plot and on the structure; the second on the structure in dark mode. */
export const CONSERVED_COLOR = '#B7B7EB';
export const CONSERVED_COLOR_DARK = '#FCB315';
