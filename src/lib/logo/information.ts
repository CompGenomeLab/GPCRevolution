import type { SequenceRecord } from '@/types/sequence';

const AMINO_ACIDS = 'ACDEFGHIKLMNPQRSTVWY';

/** What a sequence logo draws in one column of an alignment. */
export interface LogoColumn {
  residueCounts: Record<string, number>;
  totalSequences: number;
  /** bits, shown as "Conservation" in the tooltips */
  informationContent: number;
  /** height of each amino acid in bits; together they are the information content without the share of the gaps */
  letterHeights: Record<string, number>;
}

/**
 * The information content of a column: log2(21) - H, where H is the Shannon entropy of the 20 amino acids and the gap. The
 * gaps (with X, B, Z, ...) count as a 21st symbol that is not drawn, so a column with many gaps has a low stack.
 */
export function logoColumn(sequences: string[], column: number): LogoColumn {
  const residueCounts: Record<string, number> = {};
  const totalSequences = sequences.length;
  let gaps = 0;
  for (const sequence of sequences) {
    const residue = sequence[column]?.toUpperCase();
    if (residue && AMINO_ACIDS.includes(residue)) residueCounts[residue] = (residueCounts[residue] || 0) + 1;
    else gaps++;
  }
  if (gaps === totalSequences) return { residueCounts: {}, totalSequences, informationContent: 0, letterHeights: {} };

  let entropy = 0;
  for (const count of [...Object.values(residueCounts), gaps]) {
    const frequency = count / totalSequences;
    if (frequency > 0) entropy -= frequency * Math.log2(frequency);
  }
  const informationContent = Math.max(0, Math.log2(21) - entropy);
  const letterHeights = Object.fromEntries(
    Object.entries(residueCounts).map(([residue, count]) => [residue, (count / totalSequences) * informationContent])
  );
  return { residueCounts, totalSequences, informationContent, letterHeights };
}

/** The alignment without the columns where the first sequence, the human receptor, has a gap ("-"). */
export function withoutHumanGaps(records: SequenceRecord[]): SequenceRecord[] {
  if (!records.length) return [];
  const human = records[0].sequence;
  return records.map(({ header, sequence }) => ({
    header,
    sequence: Array.from(sequence).filter((_, i) => human[i] !== '-').join(''),
  }));
}
