# GPCR Evolution Database

The GPCR Evolution Database ([gpcrevolution.org](https://gpcrevolution.org)) brings together evolutionary data on
G protein-coupled receptors (GPCRs):

- **Human receptors:** ortholog alignments, trees, residue conservation and snake plots for 846 human GPCRs, with
  tools to compare receptors.
- **The GPCR superfamily:** the members of 19 GPCR families in 2,760 eukaryotic reference proteomes (UniProt 2025_02),
  with species pages, the families' taxonomic distribution, superfamily trees and sequence logos.

This repository holds the website and all the data it serves.

## Data in this repository

Everything the site shows is in `public/`, as plain files:

| Folder | Contents |
|---|---|
| `receptors.json` | The human receptors: gene name, family, number of orthologs and the paths of their files |
| `alignments/` | Ortholog alignments per receptor (`<gene>_orthologs_MSA.fasta`) and the human alignment of each family (`class<family>_humans_MSA.fasta`) |
| `receptor_trees/` | Ortholog trees per receptor (Newick) |
| `conservation_files/` | Residue conservation per receptor |
| `snakeplots/` | Snake plots per receptor (HTML) |
| `species/` | One JSON file per genome (`species/<taxID>.json`): every candidate GPCR, its family and filter outcome, and the control proteins; `index.json` and `search.json` list the genomes; `literature/` holds the GPCRs reported by published studies |
| `sequences/` | Full-length sequences (FASTA) of the superfamily: `<family>.fasta` the final members, `removed/` the sequences removed by the filters, `controls/` the control proteins (G alpha, G beta, G gamma, TBP, RPB1) |
| `phyletic-distribution/` | GPCR counts per genome and family at each filtering step (TSV), and the NCBI and Open Tree of Life taxonomies |
| `superfamily-trees/` | Maximum likelihood trees of the superfamily |
| `superfamily_logo_*` | Family alignments and position mappings for the superfamily logos |
| `family-assignment/`, `topology-filter/` | Data of the transparency pages |

## Downloading the data

- **Single files:** every file in `public/` is served by the site at the same path, e.g.
  `https://gpcrevolution.org/receptors.json` or `https://gpcrevolution.org/sequences/classA_1.fasta`.
- **Everything:** clone the repository (several hundred MB):
  `git clone https://github.com/CompGenomeLab/GPCRevolution.git`
- **From the site:** the species pages and the Family Taxonomic Distribution page have **Download FASTA** and TSV
  buttons for the rows in view.

FASTA files over 95 MB are split into numbered parts (`classA_1.fasta`, `classA_2.fasta`), since GitHub refuses
files over 100 MB. Within a file, the sequences of one genome form one block; `<family>.index.json` gives each
block's byte position, which the download buttons use to fetch only the genomes needed.

## Running the site locally

With [Node.js](https://nodejs.org) installed (the deployment uses version 24):

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000). The live site is a static export deployed to GitHub Pages
on every push to `main` (`.github/workflows/deploy.yml`). The conventions for changing the site are in
[CONTRIBUTING.md](CONTRIBUTING.md).

## Updating the data

The superfamily data are built from the analysis archive of the GPCR superfamily study; the builders live in that
analysis (`GPCR_Superfamily`) and write into `public/`. [scripts/README.md](scripts/README.md) lists every script of
this repository and when to run it. The most common steps:

- **Sequences:** after any change to `public/sequences/`, rebuild the byte-position indexes with
  `node scripts/index-sequence-fasta.mjs`. A FASTA replaced without it leaves stale offsets and the downloads
  return wrong sequences.
- **Literature sequences:** `python scripts/build_literature_species.py --archive <archive> --species-dir public/species --out public/species/literature`.
- **Taxonomy tree:** `npm run generate:phyletic-tree` writes the NCBI taxonomy tree
  (`public/phyletic-distribution/taxonomy_eukaryotes_filtered.nwk` and `.tree-order.json`) from
  `taxonomy_eukaryotes_filtered.json`. The Open Tree of Life files are built in the superfamily analysis.
- **Sitemap:** `node scripts/build-sitemap.mjs` writes `public/sitemap.xml` and `public/robots.txt`.
- **Site updates:** add a line for new content or features to `src/data/updates.ts`; the home page and `/updates`
  show them. Bug fixes and clean-up are not listed there.

Google Analytics reports from the production build only, with the measurement ID in `src/lib/gtag.ts` (or
`NEXT_PUBLIC_GA_MEASUREMENT_ID`, e.g. in `.env.local`, if set).

## Feature requests and contact

Missing a feature or found a problem? [Open an issue](https://github.com/CompGenomeLab/GPCRevolution/issues) or
write to us through the [contact page](https://gpcrevolution.org/contact).

## License

- **Code:** [MIT License](LICENSE).
- **Data** (everything in `public/`): [CC BY-NC 4.0](LICENSE-DATA), free for non-commercial use with citation. For
  commercial use, [contact us](https://gpcrevolution.org/contact). Sequences from UniProtKB stay available from
  UniProt under its own license.

## Citation

See [Cite Us](https://gpcrevolution.org/cite-us): cite the database preprint (Selçuk & Adebali, bioRxiv 2026,
doi:[10.64898/2026.09.08.750181](https://doi.org/10.64898/2026.09.08.750181)), and for the human receptor data and
tools also Selçuk et al., *British Journal of Pharmacology* 2026
(doi:[10.1111/bph.70538](https://doi.org/10.1111/bph.70538)).
