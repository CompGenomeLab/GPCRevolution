import type { SequenceRecord, SequencesByGene } from '@/types/sequence';

/** The records of a FASTA file, in its order. The headers are without their ">". */
export function parseFasta(text: string): SequenceRecord[] {
  const records: SequenceRecord[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('>')) records.push({ header: line.slice(1).trim(), sequence: '' });
    else if (records.length) records[records.length - 1].sequence += line;
  }
  return records.filter(record => record.header && record.sequence);
}

/** The records of a human family alignment by gene name: ">sp|P07550|ADRB2_HUMAN/..." is ADRB2. */
export function sequencesByGene(text: string): SequencesByGene {
  const byGene: SequencesByGene = {};
  for (const record of parseFasta(text)) {
    const name = record.header.split('|')[2];
    if (name === undefined) console.warn(`Unexpected FASTA header format: ${record.header}`);
    else byGene[name.split('_')[0]] = record;
  }
  return byGene;
}

export const formatFasta = (records: SequenceRecord[]) =>
  records.map(record => `>${record.header}\n${record.sequence}`).join('\n');
