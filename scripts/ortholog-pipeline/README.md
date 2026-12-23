# Ortholog pipeline

Finds the orthologs of a human G protein-coupled receptor and writes their sequences, alignment and tree. It made the
orthologs of seven receptor pages added to the GPCR Evolution Database in December 2026: OR9H1, TA2R2 (gene TAS2R2) and
VN1R1 to VN1R5, from the UniProt 2025_02 eukaryotic reference proteomes.

It is an updated version of the pipeline of Selçuk et al. 2026 ([doi:10.1111/bph.70538](https://doi.org/10.1111/bph.70538),
[code](https://github.com/CompGenomeLab/GPCR_Family_Divergence),
[data](https://doi.org/10.5281/zenodo.16505397)), which made the orthologs of all other receptor pages.

## Steps

`run_pipeline.sh` runs all steps for one receptor per SLURM array task.

1. **Search.** MMseqs2 searches the human sequence against the proteomes (`-s 7.5`, one iteration, E-value up to 100,000).
2. **Hit selection** (`select_hits.py`, `label_fasta.py`). Hits are read from the best down to the third human hit, among
   the first 10,000. The first human hit is normally the receptor itself; the third is the outgroup of the first tree.
   Human hits that follow each other directly count as one.
3. **First tree.** MAFFT FFT-NS-2, ClipKIT `kpic-gappy`, FastTree.
4. **Gene clade** (`gene_clade.py`). The tree is rooted on the outgroup and climbed from the receptor. A sister group
   joins the clade if it brings only species that are not there yet, and is skipped if any species repeats. The climb ends
   where a human sequence repeats.
5. **Second alignment.** MAFFT L-INS-i of the full sequences of the clade.
6. **Second tree.** IQ-TREE's ModelFinder chooses the model (JTT, 2 to 15 rate categories); RAxML-NG searches the tree from
   10 parsimony and 10 random starting trees.
7. **Paralog removal** (`extract_orthologs.py`). The tree is rooted on the last group that joined the gene clade. Where the
   two sides of a node share a species, the side less similar to the human receptor is removed; the exact rule is at the top
   of the script. What remains are the orthologs.

## Differences from the published pipeline

| | Published | Here |
|---|---|---|
| Sequences | UniProtKB as of 14 July 2021 (release 2021_03), reference proteomes | UniProt 2025_02, eukaryotic reference proteomes |
| Search | BLASTP 2.9.0 | MMseqs2 |
| MAFFT | 7.407 | 7.520 |
| FastTree | 2.1.10 | 2.1.11 |
| IQ-TREE | 2.0.6 | 2.3.6 |
| RAxML-NG | 1.0.3 | 1.2.2 |
| All-gap columns of the final alignment | removed with trimAl | removed by `extract_orthologs.py` |

The alignment methods, the tree settings and the rules of steps 2, 4 and 7 are the same. Run on the published files of ten
receptors (HRH2, GP158, FFAR1, T2R10, SMO, GLP1R, ADRB2, CXCR4, GPR42, OR1A1), the scripts of these three steps select the
same hits, the same gene clades and the same final alignments.

In step 7, the script in the published repository (`ete3trimmer.py`) also removes any side without a human sequence when the
other side has one. The published results do not follow that extra rule: with it, GP158, CXCR4 and GPR42 lose orthologs that
the published sets hold. It is therefore off here; `--keep-human-side` turns it on.

## Requirements

A Linux cluster with SLURM, and these programs. The versions are those of the December 2026 run.

| Program | Version |
|---|---|
| MMseqs2 | commit `78ae2c5b8dba889079745e8013deeb30c3ac8a1a` |
| MAFFT | 7.520 |
| ClipKIT | 2.4.1 |
| FastTree | 2.1.11, the multi-threaded `FastTreeMP` |
| IQ-TREE | 2.3.6 |
| RAxML-NG | 1.2.2 |
| Python | 3.9.21 with biopython 1.85, ete3 3.1.3, numpy 1.26.4, scipy 1.10.0rc1 |

`mmseqs` and `clipkit` must be on the `PATH`, for example in the Python environment that the script activates.

Step 7 uses the NCBI taxonomy database of ete3, which ete3 downloads the first time it is used. Run
`python -c "from ete3 import NCBITaxa; NCBITaxa()"` once on a login node before the first job, so that the array tasks do not
all download it at the same time.

The job asks for 160 GB of memory, 40 threads and 5 hours. MMseqs2 estimated 122 GB for a database of 46.5 million sequences.
A gene clade of 658 sequences took 3.7 hours in RAxML-NG alone, so larger ones need more time.

## Input

- **The human sequence,** `fasta/<gene>.fasta` in the working folder: one sequence with its UniProt header, such as
  `>sp|Q9GZP7|VN1R1_HUMAN Vomeronasal type-1 receptor 1 OS=Homo sapiens OX=9606 ...`.
- **The proteomes,** as an MMseqs2 database made from FASTA files with UniProt headers. The species is read from `OX=`, and
  the human receptor must be in the database under the same accession. The database is not part of this repository.

## Running it for a new receptor

1. Make a working folder and put the sequence in it, here for VN1R1 (Q9GZP7):

   ```bash
   mkdir -p working_folder/fasta
   curl -o working_folder/fasta/VN1R1.fasta https://rest.uniprot.org/uniprotkb/Q9GZP7.fasta
   ```

2. At the top of `run_pipeline.sh`, set the SLURM account, the paths (without spaces), and the receptors in `genes=( )`, with
   `--array` to match: `--array=0-9` for ten receptors, `--array=0` for one. The script lists the
   seven receptors above.
3. Submit it:

   ```bash
   sbatch run_pipeline.sh
   ```

To run a receptor again, first delete its folder in `receptors/`.

## Output

Everything goes to `receptors/<gene>/` in the working folder. The job log is written where `sbatch` was called.

| File | Content |
|---|---|
| `<gene>_orthologs.fasta` | **The orthologs,** unaligned, the human receptor first |
| `<gene>_orthologs_MSA.fasta` | **Their alignment:** their rows of the second alignment, without all-gap columns |
| `<gene>_orthologs.nwk` | **Their tree** |
| `<gene>_removed_paralogs.tsv` | The sequences removed in step 7, with the reason |
| `<gene>.m8` | All MMseqs2 hits (the columns are in `--format-output`) |
| `<gene>_human_hits.tsv` | The human hits read, with their rank |
| `<gene>_target_outgroup.tsv` | The receptor and the outgroup of the first tree |
| `<gene>_accessions.txt`, `<gene>_hits.fasta` | The hits kept |
| `<gene>_fftns.fasta`, `<gene>_fftns_kpicgappy.fasta`, `<gene>_first.tree` | First alignment, trimmed alignment and tree |
| `<gene>_clade.fasta`, `<gene>_clade.tree`, `<gene>_clade_outgroup.txt` | The gene clade, and the root of the second tree |
| `<gene>_clade_linsi.fasta` | Second alignment |
| `<gene>_bestmodel.*` | Model selection (IQ-TREE) |
| `<gene>.raxml.*` | Second tree (RAxML-NG); step 7 reads `<gene>.raxml.bestTree` |

Sequences are named `sp|Q9GZP7|VN1R1_HUMAN|9606`: Swiss-Prot (`sp`) or TrEMBL (`tr`), accession, entry name and taxon ID.

## Checking a result

- The log ends with `===== Done: <gene> =====`. Each selection step prints one line; for VN1R1 these are 391 hits kept,
  23 sequences in the gene clade, and 20 orthologs in 20 species with 3 paralogs removed.
- `<gene>_human_hits.tsv`: close paralogs next to each other share a number, so the outgroup can be further down the list
  than the third human receptor. In the TAS2R and VN1R families, check that the outgroup is a sensible one.
- `<gene>_removed_paralogs.tsv`: look for species you expected to keep.
- More orthologs than species means that some species keep more than one sequence, usually because neither side of a
  duplication was clearly closer to the human receptor (OR9H1: 55 orthologs in 49 species).
- The pipeline does not check that a sequence has seven transmembrane helices.

A run stops with a message when no ortholog set can be made:

| Message | Meaning |
|---|---|
| `The query ... is not among its own hits` | The human sequence is not in the database under that accession |
| `Fewer than 3 human hits` | There is no outgroup |
| `Only ... sequences in the gene clade` | Fewer than four sequences |
| `The whole gene clade joined in one step ...` | Nothing is left to root the second tree |
| `Taxon IDs missing from the ete3 taxonomy database` | Update it with the command in the message |

## From the result to a receptor page

Run on the cluster, in the working folder, to pack the files that the page needs:

```bash
zip -r ortholog_results.zip receptors -i "*_orthologs.nwk" "*_orthologs_MSA.fasta" "*_fftns.fasta" "*_first.tree"
```

Then, from the root of this repository:

```bash
python scripts/build_receptor_page.py --results ortholog_results.zip --gene VN1R1 \
    --name "Vomeronasal type-1 receptor 1" --class Vomeronasal1 --release 2025_02
```

[`build_receptor_page.py`](../build_receptor_page.py) writes the alignment, tree, conservation file and snake plot in `public/`
and adds the receptor to `receptors.json`. The page takes the UniProt entry name, so TAS2R2 becomes TA2R2. For receptors that
GPCRdb does not cover, [`vote_gpcrdb_numbers.py`](../vote_gpcrdb_numbers.py) makes the residue numbers and
[`draw_snake_plot.py`](../draw_snake_plot.py) the snake plot. The comment at the top of each script explains its options.

## Citation

Selçuk B, Schulte G, Zhulin IB, Adebali O. Decoding functional specialization in G protein-coupled receptors (GPCRs) through
evolution-guided residue profiling. *British Journal of Pharmacology* (2026).
[doi:10.1111/bph.70538](https://doi.org/10.1111/bph.70538)

For the receptor pages, also cite the GPCR Evolution Database ([gpcrevolution.org/cite-us](https://gpcrevolution.org/cite-us)).
The code is under the [MIT License](../../LICENSE) of this repository.
