/** One record of a FASTA file; the header is without its ">". */
export interface SequenceRecord {
  header: string;
  sequence: string;
}

export interface SequencesByGene {
  [geneName: string]: SequenceRecord;
}
