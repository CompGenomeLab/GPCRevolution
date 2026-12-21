/** The amino-acid group colors of the site's alignments and logos. Figures and downloads depend on the exact values.
 * The dark-mode colors are those of the alignments; the logos only turn the near-black of P, G and A white. */
const GROUPS: { aminoAcids: string; light: string; dark: string }[] = [
  { aminoAcids: 'WYHF', light: '#FCB315', dark: '#FFD700' },
  { aminoAcids: 'STQN', light: '#7D2985', dark: '#DA70D6' },
  { aminoAcids: 'PGA', light: '#231F20', dark: '#F0F0F0' },
  { aminoAcids: 'ED', light: '#DD6030', dark: '#FF6347' },
  { aminoAcids: 'RK', light: '#7CAEC4', dark: '#87CEEB' },
  { aminoAcids: 'VCIML', light: '#B4B4B4', dark: '#C0C0C0' },
];

const GROUP_OF = new Map(GROUPS.flatMap(group => [...group.aminoAcids].map(aa => [aa, group] as const)));

/** Color of an amino acid (one-letter code, either case); undefined for gaps and other letters (X, B, Z, ...). */
export const aminoAcidColor = (residue: string, dark = false) =>
  GROUP_OF.get(residue.toUpperCase())?.[dark ? 'dark' : 'light'];
