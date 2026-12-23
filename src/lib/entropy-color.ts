import { gradientColor } from '@/lib/structure/gradient';

/**
 * The heat colors of the entropy of Multi-Receptor Comparison, for the scatter plot and the structure: low entropy
 * blue, high entropy red, with a neutral color at the midpoint. The tones are those of the site (slate blue like the primary
 * color, a muted brick red, a warm neutral like its cream), lighter in the dark mode so that they stand out on its background.
 */
export const ENTROPY_COLORS = {
  light: { low: '#3f5f9a', middle: '#e6dfd2', high: '#b4443a' },
  dark: { low: '#7d9ddb', middle: '#cfc8bd', high: '#e2705f' },
};

/** The highest entropy that `groups` groups can give, in bits: every group with a different residue. */
export const maxEntropyOf = (groups: number) => Math.log2(Math.max(2, groups));

/** Color of a place on the scale, 0 (lowest entropy) to 100 (highest), with the neutral color at `midpoint` (1 to 99). */
export function scaleColor(value: number, midpoint: number, dark: boolean) {
  const { low, middle, high } = ENTROPY_COLORS[dark ? 'dark' : 'light'];
  // the midpoint at an end of the scale would divide by zero
  return gradientColor(Math.min(100, Math.max(0, value)), low, middle, high, Math.min(99, Math.max(1, midpoint)));
}
