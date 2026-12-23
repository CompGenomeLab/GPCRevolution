# Scripts

These scripts make data files in `public/`. None of them runs when the site is built or published: run one by hand when
its input changes, look at what changed with `git diff`, and commit the result. Run them from the repository root. Each
script starts with a comment that explains its options.

## Which script to run

| After this change | Run | It writes |
|---|---|---|
| A FASTA in `public/sequences/` was replaced | `node scripts/index-sequence-fasta.mjs` | `public/sequences/**/<family>.index.json`. Without it the downloads return wrong sequences. |
| `public/species/index.json` or the list of pages changed | `node scripts/build-sitemap.mjs` | `public/sitemap.xml`, `public/robots.txt` |
| The literature comparison (Table S3a) changed | `python scripts/build_literature_species.py --archive <GPCR_Superfamily_data.zip> --species-dir public/species --out public/species/literature` | `public/species/literature/` |
| A guide sequence is added to the family assignment trees | `python scripts/add_guide_markers.py <GPCR_Superfamily_data.zip>` | edits `public/family-assignment/*.json` |
| A new species set | `python scripts/ncbi_taxonomy_create.py --taxids <table with a taxID column> ...`, then `npm run generate:phyletic-tree` | `public/phyletic-distribution/taxonomy_eukaryotes_filtered.json`, then its `.nwk` and `.tree-order.json` |
| A new superfamily alignment or logo | see *Superfamily Logo data* | `public/superfamily_logo_mappings*/` |
| Any file was added to or replaced in `public/` | `node scripts/check-public-files.mjs` | nothing: it lists files that no page reads, and receptor files that are missing |
| `molstar` was updated | `node scripts/build_molstar_dark.mjs` | `src/components/structure/molstar-dark.css` |

## Human receptor pages

| Script | Use |
|---|---|
| [`ortholog-pipeline/`](ortholog-pipeline/README.md) | Finds the orthologs of a human receptor in the UniProt reference proteomes. Runs on a SLURM cluster, not from the repository root. |
| `build_receptor_page.py` | Makes every data file of a new receptor page from the results of the ortholog pipeline. |
| `vote_gpcrdb_numbers.py` | GPCRdb numbers for a receptor that GPCRdb does not cover, by a vote of the receptors aligned with it. |
| `draw_snake_plot.py` | The snake plot of such a receptor, with GPCRdb's own drawing code (two files to download, named in the script). |
| `draw_missing_snake_plots.py` | The snake plots of the 38 receptors without one in December 2026, incomplete helices included. |
| `use_alignment_sequence.py` | Shows the sequence of the ortholog alignment on a page whose files hold a newer UniProt version. |

## Superfamily Logo data

There is one folder per alignment set, and **the published folders are not the direct output of
`precompute-mappings.mjs`**. They are made in three steps, and steps 2 and 3 are in the superfamily analysis
(`step11_motif_detection/`):

1. `precompute-mappings.mjs` lays out each family on the superfamily alignment, using one representative per family.
2. `consensus_logo_mappings.py` replaces the residue counts, using the family column that most representatives agree on
   (confidence of at least 0.33; the two tree-guided sets use the five best representatives: `--treein --top5`).
3. `apply_voted_labels.py` (tree-guided sets only) replaces the GPCRdb numbers with the majority of the human receptors.

The outputs of the analysis are then copied over the folders here. Running step 1 alone into a published folder would
replace the logos with different values, so the script stops when the folder holds finished data; `--overwrite` skips
that check, for when steps 2 and 3 will follow.

Class C has 17,609 sequences. The Class C alignments in `step11_motif_detection/` and in
`public/superfamily_logo_source_files/` still hold one more, A0A8C6WFI5, which is not a final member: leave it out before
rerunning the steps.

Step 1 for each set (`--alignment` and `--helix-columns` are files in `public/superfamily_logo_source_files/`; most of
those FASTA files are too large for the repository and exist only on the computer of the analysis):

```
node scripts/precompute-mappings.mjs --alignment <alignment> --helix-columns <helix columns> --out <folder>
```

| `<folder>` | `<alignment>` | `<helix columns>` |
|---|---|---|
| `superfamily_logo_mappings` | `representatives_all_Oct08_ginsi_ep0.123_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns.tsv` |
| `superfamily_logo_mappings_lower_gap` | `representatives_all_Oct08_ginsi_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_lower_gap.tsv` |
| `superfamily_logo_mappings_treein` | `representatives_all_Oct08_ginsi_ep0.123_treein_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_representatives_all_Oct08_ginsi_ep0.123_treein.tsv` |
| `superfamily_logo_mappings_lower_gap_treein` | `representatives_all_Oct08_ginsi_treein_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_representatives_all_Oct08_ginsi_treein.tsv` |
| `superfamily_logo_mappings_no_ste2` | `representatives_no_ste2_Oct08_ginsi_ep0.123_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_no_ste2_ginsi_ep0.123.tsv` |
| `superfamily_logo_mappings_no_ste2_lower_gap` | `representatives_no_ste2_Oct08_ginsi_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_no_ste2_ginsi.tsv` |
| `superfamily_logo_mappings_no_ste2ste3classCV2` | `representatives_no_ste2ste3classCV2_Oct08_ginsi_ep0.123_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_no_ste2ste3classCV2_ginsi_ep0.123.tsv` |
| `superfamily_logo_mappings_no_ste2ste3classCV2_lower_gap` | `representatives_no_ste2ste3classCV2_Oct08_ginsi_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_no_ste2ste3classCV2_ginsi.tsv` |
| `superfamily_logo_mappings_and_literature` | `representatives_and_literature_Oct08_ginsi_ep0.123_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_and_literature_ginsi_ep0.123.tsv` |
| `superfamily_logo_mappings_and_literature_lower_gap` | `representatives_and_literature_Oct08_ginsi_plus_SLT_TRNS_topology.fasta` | `topology_placed_helix_columns_and_literature_ginsi.tsv` |

## One-off scripts

Kept as a record of how something was made. Do not run them again without reading them first.

- `precompute-identical-sequences.mjs` filled the GPCRdb numbers of receptors from receptors with the same sequence
  (May 2026). It rewrites `public/conservation_files/` and `public/manual_curation.json`, and could undo later edits.
- `evaluate_manual_curation_conservation_impact.py` draws a histogram for the manuscript and makes no site data. Its
  output path is set inside the file.

## Requirements

- `.mjs`: Node 24 and `npm install`.
- `.py`: Python 3. `build_receptor_page.py` and the scripts that use it need Biopython and ete3;
  `evaluate_manual_curation_conservation_impact.py` needs numpy, matplotlib and blosum.
