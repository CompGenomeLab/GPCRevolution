import type { SequenceRecord } from '@/types/sequence';

/** Removes the columns in which every sequence has a gap. The sequences are of one alignment. */
export function trimSharedGaps<T extends SequenceRecord & { geneName: string }>(receptors: T[]): T[] {
  if (receptors.length === 0) return receptors;
  const { length } = receptors[0].sequence;
  for (const { geneName, sequence } of receptors) {
    if (sequence.length !== length) throw new Error(`Sequence length mismatch for receptor ${geneName}.`);
  }
  const kept: number[] = [];
  for (let i = 0; i < length; i++) {
    if (receptors.some(({ sequence }) => sequence[i] !== '-')) kept.push(i);
  }
  return receptors.map(receptor => ({ ...receptor, sequence: kept.map(i => receptor.sequence[i]).join('') }));
}

/** Puts the gaps that a human sequence has in the family alignment into the sequences of its orthologs. */
export function addFamilyGaps(human: string, orthologs: SequenceRecord[]): SequenceRecord[] {
  return orthologs.map(ortholog => {
    let position = 0;
    const sequence = Array.from(human, residue => (residue === '-' ? '-' : ortholog.sequence[position++] || '-')).join('');
    return { ...ortholog, sequence };
  });
}
