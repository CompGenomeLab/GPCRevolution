/** A human receptor with a page: one row of public/receptors.json (made by scripts/build_receptor_page.py). Paths are
 * relative to public/, without a leading slash. */
export interface Receptor {
  geneName: string;
  /** family key, e.g. A, B1, Olfactory; shown with receptorFamily (src/lib/receptor-family.ts) */
  class: string;
  numOrthologs: number;
  /** last common ancestor of the orthologs */
  lca: string;
  /** UniProt entry name in lower case, which GPCRdb also uses, e.g. 5ht1a_human */
  gpcrdbId: string;
  /** UniProt accession of the human sequence */
  accession: string;
  tree: string;
  alignment: string;
  conservationFile: string;
  snakePlot: string;
  name: string;
  /** UniProt release of the orthologs, when it is not 2021_03 */
  release?: string;
}
