/** The amino-acid groups of the site's logos and alignments, with their colors. Figures and downloads depend on the exact
 * values. `dark` is used by the alignments; the logos keep the light colors and only turn the near-black of P, G and A white
 * (useResidueColors). */
export const aminoAcidGroups = {
  aromatic: { residues: ['W', 'Y', 'H', 'F'], color: '#FCB315', dark: '#FFD700', label: 'Aromatic (WYHF)' },
  polar: { residues: ['S', 'T', 'Q', 'N'], color: '#7D2985', dark: '#DA70D6', label: 'Polar (STQN)' },
  small: { residues: ['P', 'G', 'A'], color: '#231F20', dark: '#F0F0F0', label: 'Small (PGA)' },
  acidic: { residues: ['E', 'D'], color: '#DD6030', dark: '#FF6347', label: 'Acidic (ED)' },
  basic: { residues: ['R', 'K'], color: '#7CAEC4', dark: '#87CEEB', label: 'Basic (RK)' },
  hydrophobic: { residues: ['V', 'C', 'I', 'M', 'L'], color: '#B4B4B4', dark: '#C0C0C0', label: 'Hydrophobic (VCIML)' },
};

const GROUP_OF = new Map(Object.values(aminoAcidGroups).flatMap(group => group.residues.map(aa => [aa, group] as const)));

/** Color of an amino acid (one-letter code, either case); undefined for gaps and other letters (X, B, Z, ...). */
export const aminoAcidColor = (residue: string, dark = false) => GROUP_OF.get(residue.toUpperCase())?.[dark ? 'dark' : 'color'];
