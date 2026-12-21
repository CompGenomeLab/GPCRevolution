/** The four categories of Differential Residue Conservation: their names, order and default colors. The table, the logo, the
 * snake plot and the structure look colors up by these names, which carry the gene names of the two receptors. */
export const getCategoryLabels = (receptor1Name?: string, receptor2Name?: string) => ({
  common: 'Common Residues',
  specific_both: 'Specifically Conserved for Both',
  specific1: `Specifically Conserved for ${receptor1Name || 'Receptor 1'}`,
  specific2: `Specifically Conserved for ${receptor2Name || 'Receptor 2'}`,
});

export const categoryOrder = {
  common: 0,
  specific_both: 1,
  specific1: 2,
  specific2: 3,
};

/** Default color of each category, by its name. Figures depend on the exact values. */
export function defaultCategoryColors(receptor1Name?: string, receptor2Name?: string): Record<string, string> {
  const labels = getCategoryLabels(receptor1Name, receptor2Name);
  return {
    [labels.common]: '#E6E6FA',
    [labels.specific_both]: '#A85638',
    [labels.specific1]: '#FFF9C2',
    [labels.specific2]: '#8F9871',
  };
}
