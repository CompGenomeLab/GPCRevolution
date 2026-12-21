/** One record of a FASTA file; the header is without its ">". */
export interface SequenceRecord {
  header: string;
  sequence: string;
}

/** A record with its identifier: the header up to the first space. */
export interface IdentifiedSequence extends SequenceRecord {
  id: string;
}

export interface SequencesByGene {
  [geneName: string]: SequenceRecord;
}
