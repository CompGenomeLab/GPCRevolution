/**
 * What changed on the site, for visitors, shown on the home page: one entry per push date, newest first, with short
 * bullets (written for users, no unpublished results). When a change visitors would notice is pushed, add its bullet
 * under that day's date. `PLANNED` lists what is coming: only work that is safe to announce.
 */
export interface UpdateItem {
  text: string;
  /** page the bullet is about */
  href?: string;
}

export interface Release {
  /** YYYY-MM-DD, the day of the push */
  date: string;
  items: UpdateItem[];
}

export const RELEASES: Release[] = [
  {
    date: '2026-12-23',
    items: [
      { text: 'Multi-Receptor Comparison extended with a conservation and entropy analysis, also shown on the structure of the reference receptor', href: '/tools/multi-receptor-comparison' },
    ],
  },
  {
    date: '2026-12-18',
    items: [
      { text: 'Structure viewer in the Differential Residue Conservation tool', href: '/tools/receptor-comparison' },
    ],
  },
  {
    date: '2026-12-17',
    items: [
      { text: 'Structure viewer on the receptor pages', href: '/receptor?gene=ADRB2' },
    ],
  },
  {
    date: '2026-12-16',
    items: [
      { text: 'Seven new receptor pages: OR9H1, TA2R2 and VN1R1 to VN1R5, the first Vomeronasal 1 receptors', href: '/receptor?gene=VN1R1' },
      { text: 'Vomeronasal 1 receptors in the comparison tools, with a temporary family alignment', href: '/tools/receptor-comparison' },
      { text: 'Corrected residue and GPCRdb numbers for 13 receptors, including OPSB and LPAR2, whose conservation values were shown next to the wrong residues', href: '/receptor?gene=OPSB' },
      { text: 'Human sequences of 25 receptors now all from UniProt 2021_03; the plots show where UniProt 2025_02 differs', href: '/receptor?gene=T2R42' },
      { text: 'Snake plots no longer cut off at the edges, and corrected colors for a few loop residues in 57 receptors' },
      { text: 'Multi-Receptor Comparison: shorter sequence logos by default', href: '/tools/multi-receptor-comparison' },
    ],
  },
  {
    date: '2026-12-14',
    items: [
      { text: 'Receptors grouped into the 19 GPCR families of the superfamily analysis; Class B split into B1 and B2' },
      { text: 'Six proteins that are not GPCRs removed from the receptor list (GPR107, GPR108, GPR137A/B/C, TPRA1)' },
      { text: 'Home page statistics for the superfamily data and a card for every tool', href: '/' },
      { text: 'Family Taxonomic Distribution count table: a Taxonomy column with the ranks of your choice', href: '/taxonomic-distribution' },
      { text: 'Latest updates on the home page, and all updates on the new Updates page', href: '/updates' },
      { text: 'Beta tools marked in the Tools menu' },
      { text: 'Data released under CC BY-NC 4.0 and code under the MIT License; new README on GitHub' },
    ],
  },
  {
    date: '2026-12-13',
    items: [
      { text: 'GPCRs reported by published studies shown on the species pages, next to ours', href: '/species?taxid=9606' },
      { text: 'UniProt release shown on the receptor and species pages' },
    ],
  },
  {
    date: '2026-12-08',
    items: [{ text: 'Species, trees, distribution and transparency pages open to search engines' }],
  },
  {
    date: '2026-11-13',
    items: [{ text: 'Simplified circular view on the Superfamily Trees page', href: '/superfamily-trees' }],
  },
  {
    date: '2026-10-24',
    items: [
      { text: 'Species pages for 2,760 eukaryotes, with FASTA downloads', href: '/species?taxid=9606' },
      { text: 'New tool: Superfamily Trees', href: '/superfamily-trees' },
      { text: 'Family Taxonomic Distribution: filtering steps, count table and FASTA downloads', href: '/taxonomic-distribution' },
    ],
  },
  {
    date: '2026-10-22',
    items: [{ text: 'Transparency pages on family assignment and filtering (listed in the FAQ)', href: '/faq' }],
  },
  {
    date: '2026-09-27',
    items: [{ text: 'Superfamily Logo Comparison: more families, controls and a second alignment', href: '/superfamily-logo' }],
  },
  {
    date: '2026-07-23',
    items: [{ text: 'New tool: taxonomic distribution of the GPCR families', href: '/taxonomic-distribution' }],
  },
];

export const PLANNED: string[] = [
  'A page for every GPCR family, including the fungal and protist families without a human member',
  'A taxon browser for the taxonomic distribution, with downloads per lineage',
];
