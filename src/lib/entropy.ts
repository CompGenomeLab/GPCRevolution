const AMINO_ACIDS = 'ACDEFGHIKLMNPQRSTVWY';

/** Highest possible entropy of a column: 20 amino acids and the gap, all equally frequent. In bits. */
export const MAX_ENTROPY = Math.log2(AMINO_ACIDS.length + 1);

/**
 * Shannon entropy (bits) of the ortholog alignment at each residue of the human sequence; index 0 is residue 1. As in the
 * sequence logo, a gap counts as a symbol of its own, and so does everything that is not a standard amino acid.
 */
export function residueEntropies(fasta: string, human: string): number[] {
  const rows = fasta
    .split(/^>/m)
    .slice(1)
    .map(record => record.slice(record.indexOf('\n') + 1).replace(/\s/g, '').toUpperCase());
  const reference = rows.find(row => row.replace(/-/g, '') === human);
  if (!reference) throw new Error('The human sequence is not in the alignment');

  const entropies: number[] = [];
  for (let column = 0; column < reference.length; column++) {
    if (reference[column] === '-') continue;
    const counts = new Array<number>(AMINO_ACIDS.length + 1).fill(0);
    for (const row of rows) {
      const symbol = row[column] ? AMINO_ACIDS.indexOf(row[column]) : -1;
      counts[symbol < 0 ? AMINO_ACIDS.length : symbol]++;
    }
    let entropy = 0;
    for (const count of counts) {
      if (count) entropy -= (count / rows.length) * Math.log2(count / rows.length);
    }
    entropies.push(entropy);
  }
  return entropies;
}
