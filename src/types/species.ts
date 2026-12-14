/** Data of the per-species page, written by build_species_data.py
 * (GPCR_Superfamily, 04_overlap_assignment/website) into public/species/. */

/** 'control': a control sequence (G protein, TBP, RPB1); the GPCR filters do not apply to it */
export type SequenceStatus = 'kept' | 'core' | 'topology' | 'overlap' | 'dikarya' | 'control';

export interface SpeciesEntry {
  taxID: string;
  name: string;
  /** Figure 2 lineage of the genome, and its sub-lineage where Figure 2 gives one */
  lineage: string;
  sublineage: string;
  /** distinct sequences in any extracted family clade */
  candidates: number;
  /** final GPCR family members (after the GPR1 reassignment) */
  total: number;
  counts: Record<string, number>;
  controls: Record<string, number>;
}

export interface SpeciesIndex {
  families: { key: string; display: string; lineage: string }[];
  controls: { key: string; display: string }[];
  lineages: string[];
  speciesLineages: string[];
  species: SpeciesEntry[];
}

/** accession, family clade, E-value, topology score, status, final family, description, gene,
 * the other families whose topology-filtered clade also held it */
export type GpcrRow = [string, string, string, number | null, SequenceStatus, string, string, string, string[]];
/** accession, control, E-value, description, gene */
export type ControlRow = [string, string, string, string, string];

/** taxID, name, rank; a negative taxID is a grouping added in the study, not an NCBI node */
export type TaxonomyNode = [number, string, string];

/* Literature data of the species pages, written by scripts/build_literature_species.py from Supplementary
 * Table S3a into public/species/literature/. Kept apart from our counts above. */

/** study (index into LiteratureIndex.studies), the study's family label, our families for that label, the
 * study's ID, our matched protein, our family ('' none), the match ('m' direct: a protein of ours in the same
 * species or genus at >= 0.9 identity; 'i' loose: only the best MMseqs2 hit, an indicator; '' no hit), best hit,
 * identity, E-value, query coverage, outcome, explanation, note on how the row came here, the step of ours
 * our protein passed or stopped at, and for a protein our searches found but no family clade took, the family
 * searches that hit it (comma-separated family keys; direct matches only). Our family is the final family of our protein (the direct match, else the
 * best hit), or for a protein a filter removed the family clade it was found in. */
export type LiteratureRow = [number, string, string, string, string, string, '' | 'm' | 'i', string, string, string,
  string, string, string, string, LiteratureStep, string];

/** passed: a final member of ours; 7tm, topology: removed by that filter; extraction: in none of our family
 * clades; search: hit by none of our searches (known for direct matches only); '': no protein of ours */
export type LiteratureStep = 'passed' | '7tm' | 'topology' | 'extraction' | 'search' | '';

export interface LiteratureStudy {
  short: string;
  /** the supplementary files the sequences were read from */
  sources: string[];
  /** full reference and DOI; empty until filled in */
  citation: string;
  doi: string;
}

export interface LiteratureIndex {
  studies: LiteratureStudy[];
  /** genome key -> name, literature rows, 1 if it is one of our searched proteomes */
  genomes: Record<string, [string, number, 0 | 1]>;
}

export interface LiteratureGenome {
  /** the NCBI taxID, or lit-<name> for a genome not resolved to an NCBI species */
  key: string;
  inOurSet: boolean;
  /** the genome names the studies gave */
  reported: string[];
  /** empty when the genome is not resolved to an NCBI species */
  taxID: string;
  name: string;
  /* literature-only genomes */
  common?: string;
  /** how far the NCBI taxonomy resolves the genome: the species, only its genus, only a higher group (a family
   * or an order), or not at all */
  resolution?: 'ncbi' | 'genus' | 'higher' | 'none';
  /** for a genome placed by hand (named as in the study): how the NCBI Taxonomy records it */
  placement?: string;
  lineage?: string;
  sublineage?: string;
  taxonomy?: TaxonomyNode[];
  rows: LiteratureRow[];
}

export interface SpeciesPayload extends SpeciesEntry {
  /** from Eukaryota down to the genome */
  taxonomy: TaxonomyNode[];
  gpcr: GpcrRow[];
  controlRows: ControlRow[];
}
