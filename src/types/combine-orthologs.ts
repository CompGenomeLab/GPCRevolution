/** One row of the combined alignment. */
export interface AlignedSequence {
  /** gene name of the receptor whose orthologs it belongs to */
  receptor: string;
  /** FASTA header */
  header: string;
  /** aligned, with '-' for gaps */
  sequence: string;
}
