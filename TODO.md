# GPCRevolution to-do

Work list for the whole database and website, for every project that feeds it, not only the superfamily
paper. Kept at the repository root rather than in `public/`, because everything in `public/` is served by
the site. Add new requests under *Open* in their section, and move an item to *Done* with its date when it
is finished.

## Open

### First when the superfamily paper is back from review (user, 2026-12-21)

- [ ] **Rebuild the literature data of the species pages from the corrected Supplementary Table S3.** Some published receptors
  show no match, or only a loose one, although we have the protein (e.g. human FZD1, FZD4, FZD5 and FZD7 of Nordstrom et al.
  2009). The table is corrected first, with the paper, not before the decision (user).
  - Diagnosis and order of work: `GPCR_classes_manuscript/superfamily_paper/new_pipeline/step6_literature_validation/s3_correction_2026-12-21/README.md`.
  - Then run `scripts/build_literature_species.py` (command in README *Updating the data*) and check the Literature table of
    `/species?taxid=9606`: the ten Frizzleds should show their own human proteins.

- [ ] **Structure viewer of the shared motifs** (Fig. 5). Goes on the superfamily motifs page (Superfamily Logo Comparison)
  with the Mol* structure viewer (*Done*), and uses the same viewer (user, 2026-12-16).
  - Use the superimposed structures of the submitted manuscript, with its three lineage colors, to show the structural alignment and
    its variation (user, 2026-12-17). Data made 2026-12-17 with `scripts/build_motif_structures.py`: 23 structures and the motif
    positions of the figure, in `public/superfamily-structures/`. Next: the viewer on the page.
  - Readers' own structures are not added here, but in the GPCR check tool above, which compares them with these structures and
    motifs to annotate GPCRs (user, 2026-12-17).
  - Waits for the review (user, 2026-12-23), then the superimposed structures are added to the Superfamily Logo page.
  - The same kind of structure view for the Superfamily Logo page, with the overlaps of the structures (superimposed, as in the manuscript's
    Fig. 5 data in `public/superfamily-structures/`, not committed yet). It was to be pushed together with the Multi-Receptor
    Comparison one, which the user released first (2026-12-23). Both reuse `src/lib/conservation-entropy.ts`
    and `src/lib/entropy-color.ts`; the superfamily one differs in its groups (families) and in what counts as a similar residue.
    Worked on 2026-12-18 with T2R39 as reference and the 16 Taste-2 receptors of the paper's analysis (25 in its alignment,
    without TA2R2, which was added later; the paper kept receptors with at least 26 orthologs).

### Next to implement (user, 2026-12-23)

- [ ] **Divergent orthologs found automatically, learned from the manual curation (user, 2026-12-18).** "Highlight Divergent
  Orthologs" on the receptor pages reads `public/manual_curation.json` (made with `/database-curation`): 838 of 846 receptors
  curated, 6,419 sequences flagged in 681 of them. Criteria in the FAQ: missing helices, regions of extreme or unexpected
  divergence, termini mostly ignored. Goal: an algorithm that reproduces these choices, then proposes flags for the 8 receptors
  not curated (VN1R1 to VN1R5 and one each in Class A, Olfactory and Taste-2) and the sequences missed in the curated ones.
  - Plan: per sequence, measures against the human sequence of the page outside the termini (gaps per helix from the GPCRdb
    numbers, identity per helix and loop, the worst window, insertions); fit them to the manual flags and check on receptors
    left out of the fit, so the agreement with the curation is known before it is used.
  - Proposals are listed for the user to accept or reject (e.g. in `/database-curation`), never written into
    `manual_curation.json` automatically.
  - **Paused 2026-12-23: not straightforward, the user continues later.** Version 1 of the rule, its metrics (precision 0.88,
    recall 0.91 on held-out receptors), findings, open decisions and how to show the suggestions on the receptor pages
    again: start from `ortholog_pipeline/divergent_orthologs/README.md` (git-ignored, only on the user's computer).
  - Main difficulty: the curation measures divergence from human, the rule divergence from a normal receptor. In O51J1 the
    human sequence itself lacks TM3 and TM4 (listed as a pseudogene), so the two are nearly opposite.
  - User, 2026-12-23: real but divergent orthologs are to be flagged too; whether a shared deletion counts depends on where
    it is; human sequences follow the rule, but with caution.

- [ ] **New Class A human alignment (user makes it).** FFAR1 is misaligned in `public/alignments/classA_humans_MSA.fasta` (found 2026-12-23): its residues are in columns where on
  average 6% of the receptors have one (FFAR2-4: 81-84%). Affects every comparison with FFAR1.
  - [x] (2026-12-23) Temporary position, with the warning of `src/lib/family-alignment.ts`: FFAR1 placed through its cobra
    ortholog V8NHE6 and FFAR3/FFAR2 (`ortholog_pipeline/fused_orthologs/place_ffar1.py`, git-ignored); all x50 positions right.
  - [ ] Make the Class A alignment again (user), then remove the FFAR1 entry of `TEMPORARY_ALIGNMENTS`. FFAR1 was pulled away by
    representatives that hold two receptors (A0A091DJS4, S9WZ14, A0A5J5D000). Such proteins are fine as long as the human
    sequences look right (user, 2026-12-23), so check the x50 positions of every human receptor in the new alignment; candidates
    are in `ortholog_pipeline/fused_orthologs/fused_orthologs_classA.tsv` (82 in 40 receptors, found by score).
  - [ ] **Other misaligned receptors (found 2026-12-23, the user takes care of them later).** Every receptor of Class A, B1, B2, C, F, Taste-2 and
    Olfactory was checked as FFAR1 was. FFAR1 was the only one misaligned from end to end; these have misaligned helices:
    - Class A: GPR160 (TM1, start of TM3, TM5, most of TM7), GPR153 and GPR162 (TM5, parts of TM6 and TM7), GPR141 (TM5), GPR149 (half of
      TM6, end of TM7), LT4R2 (first 10 residues of TM1), GPR152 (TM5, by 1 to 3 residues), OXYR (half of TM4, by 2 residues).
    - Class B2: AGRV1 (TM1, by 5 residues). This alignment needs a small correction too.
    - LT4R2 has the cause of FFAR1, a representative that holds two receptors (A0A1A6HY59): remove it as well. For GPR141, GPR149, GPR153,
      GPR160 and GPR162 no such sequence was found, so they may need better representatives.
    - The comparison tools warn about them (2026-12-23): remove their entries of `MISALIGNED_HELICES` in `src/lib/family-alignment.ts` when
      fixed. GP148 has a Class A page but is not in the alignment.
    - Exact residues and shifts: `ortholog_pipeline/family_alignment_check/displaced.tsv`; `check.py` there can check a new alignment.

- [ ] **New human family alignments for Vomeronasal 1, Class T and Olfactory (user, 2026-12-16; not part of the missing pages).** The
  comparison tools read `public/alignments/class<key>_humans_MSA.fasta`. Make them as for the other families: align
  the human receptors together with the representatives of their family, then remove the representatives.
  - Vomeronasal 1: temporary file since 2026-12-16, taken from the superfamily alignment
    (`Vomeronasal1_genes_filtered_db_FAMSA.ref_trimmed.fasta`) with the trimmed residues put back. VN1R5 is not in it: its TM5
    does not align with the others.
  - Class T: TA2R2 was added to the existing alignment as a row (2026-12-16), not aligned with the others.
  - Olfactory: OR9H1 was added the same way (2026-12-16).
  The tools show a warning for these (`src/lib/family-alignment.ts`); remove its entry when an alignment is replaced.

### Superfamily paper (GPCR superfamily manuscript)

**All items of this section wait for the reviews of the paper (user, 2026-12-23).**

**Priority (user, 2026-10-22):** 1. ML trees (superfamily tree visualizations), 2. per-species page. The other
items follow.

- [ ] **Cite the manuscript on the transparency pages and their FAQ entries.** Each transparency page and its
  FAQ answer (`src/lib/transparency.ts`) should refer to the paper, as the preprint until it is published and
  then the published version, so readers can find the full methods. Waiting (user, 2026-10-24): the manuscript
  is not public yet; possible once a preprint is posted.
- [ ] **Phyletic distribution, filtering steps: built 2026-10-23, committed and pushed 2026-10-24 (`3bee107`).** Source Data now offers the five
  steps (found, seven-helix core, structural fit, overlaps resolved, final; final opens first), explained in its
  info hint. Tables `public/phyletic-distribution/tax_counts_per_family_{clade,core,topology,overlap}.tsv` from
  `release/.../04_overlap_assignment/website/build_step_count_tables.py` (overlap and final checked equal to the
  published count tables). Next: taxon browser (tree, group summary, genome list, TSV/FASTA download of our own
  2025_02 sequences, not UniProt).
  Built with it (2026-10-23): a click on a family count cell opens that genome's species page filtered to the
  family (`/species?taxid=..&family=..`), the hover names the genome, and at 25 genomes or fewer in view the
  plot lists links to their species pages.
- [ ] **Recover the GPCRs the filters removed wrongly, e.g. long ICL3 (found 2026-10-23; one item since
  2026-12-14, user: the same thing).** `trimal -gt 0.1` drops the TM6/TM7 columns of sequences with a long ICL3
  (human CHRM1-5, HRH1), so they score 0 there and fail the topology filter. Scoring over the helices present (at
  least 5) would recover 9,429 of 16,853 topology removals (Class A 7,712). Changes the paper's counts; not applied.
  Decided (user, 2026-12-13): fix later, and name it as a limitation in the paper's Discussion. The literature
  comparison on the species pages shows it directly: known receptors removed by the topology filter, e.g. human
  and mouse muscarinic M1-M5, HRH1, GnRHR, CysLT2, GPR75 and ADGRL4, and many zebrafish muscarinic receptors
  (Filter column "Topology"). For the database, without changing the paper's counts: bring them back, e.g. as a
  separate, flagged set (no general approach yet, user 2026-10-24).
  - **Also the six human Class A receptors lost before the filters (merged here 2026-12-23, user):** adding them back only makes sense together
    with M1-M5 and HRH1. Found 2026-12-14; reasons checked 2026-12-23 with the Class A search, alignment and tree of the pipeline archive:
    - **ACKR1** (Q16570): missed by the HMM. Human and most mammalian orthologs have no hit, although human ACKR1 is a reviewed entry of the
      reference proteome; it lacks the DRY motif and has a very short ICL2. 20 of 119 orthologs, mostly non-mammals, are in the Class A clade.
    - **MRGPRG** (Q86SM5, E = 110): weak HMM match, so the human sequence gave no region for the tree. The receptor is borderline: 29 of 59
      orthologs are in the Class A clade.
    - **GPR149** (Q86SP6, E = 0.0059): in the tree, but outside the clade, next to the GPR1 family. Misaligned in all of TM5 and part of TM6,
      possibly because of its long ICL3 (78 residues), and lacks several conserved residues.
    - **GPR160** (Q9UJ42, E = 62): in the tree, but outside the clade, next to cAMP, Mth and Class B2. Misaligned in all of TM5 and parts of
      other helices, with loops of normal length, and lacks several conserved residues. 57 of 190 orthologs were not found by the search.
    - **GPR26** (Q8NDV2, E = 1.5e-32): in the tree, but its whole group is outside the clade, among proteins that are not GPCRs. Alignment, loops
      and the number of conserved positions are normal, so probably an error of the tree (not tested).
    - **GPR78** (Q96P69, E = 9.4e-27): groups with GPR26 (support 0.985), same explanation.
    - **Overall, a limitation of the large-scale extraction (user, 2026-12-23):** the HMM can miss a receptor; a receptor can be misaligned, for
      example because of a long loop; and it can be misplaced in the tree, mostly because it diverged from the other receptors and lacks
      important motifs, which is similar to the HMM mismatch but not the same. GPR26 and GPR78 are misplaced without a clear lack of motifs.
    - Next: add them back, GPR26, GPR78, GPR149 and GPR160 as whole groups (moving the clade boundary would bring in thousands of
      non-GPCRs), ACKR1 and MRGPRG through their orthologs in the clade. Optional test of the causes: a small Class A tree without the
      unrelated proteins, before and after realigning. Tables and scripts: `ortholog_pipeline/superfamily_coverage/` (git-ignored).
    - Some unreviewed olfactory entries (e.g. A0A126GWB0, A0A2R8YEG4) may not be in the 2025_02 reference proteome.
- [ ] **Fig. 2, lineage distribution and origins** (new). Port `06_family_origins/lineage_origin_figure.html`
  of the archive, as the third card of the Family Taxonomic Distribution page, after the plot and the count
  table (user, 2026-12-14).
- [ ] **Family-assignment page, decision:** Class A and Class C still count the nested families (GPR1 and
  Vomeronasal 1, Vomeronasal 2) inside their clade until "Overlaps resolved", so their counts differ from
  Table S1 at the first three steps. Decide whether to remove them at clade extraction, as in the Methods.
- [ ] **Topology-filter page: show the sequence as well.** Next to the topology state of each cell, show the
  residue: in the tooltip, as the letter once the map is zoomed in, and optionally as a second map coloured by
  residue (the analysis viewer already supports a protein alignment beside its topology projection). Needs the
  residue alignment the topology alignments were projected from, `<family>_genes_7TMfilter_db_TMonly_FAMSA.fasta`
  per family; it is on the cluster (`$P/families/<family>/`) but not yet in the Zenodo archive. Roughly doubles
  the page data (Class A about 14 MB more).
- [ ] **Lineage on the receptor pages (user, 2026-12-14): wait until the superfamily paper is accepted.** Add a
  "Lineage" line next to "Family" on each receptor page, with the paper's lineages (e.g. "Lineage: Rhodopsin-related"
  for Class A, Olfactory, Taste-2; Glutamate-related, cAMP-related). Not "Class A (Rhodopsin-like)": in the paper
  "Rhodopsin-related" is a lineage of several families. Families shown since 2026-12-14 (`src/lib/receptor-family.ts`).

### Human receptor data (ortholog set)

- [ ] **Pages for the families without human receptor pages (idea, user, 2026-12-14).** The receptor pages are
  built per human receptor, so the families of the 19-family organization that have no human member, or a single
  one, are missing or reduced to one page. Give each a page from the superfamily data (final members, Table S1
  counts): alignment, conservation, tree, logo, taxonomic distribution and a link to the species pages.
  - No human member (9): STE2 (658), STE3 (2,345), TM116 (497; human TMEM116 removed by the seven-helix core
    filter), FSL (1,035), GPR1 (2,755 with the 136 Dikarya Class A sequences), cAMP (1,861), Mth (2,302),
    Nematode (3,488), Vomeronasal 2 (6,814).
  - One human member, page exists from the 2021 ortholog set (2): GP143 (732), GP157 (755). Add the new superfamily
    data to these pages (family-wide alignment and distribution), or give them family pages as above.
  Since 2026-12-14 the receptor list gives GP143 and GP157 their family as class (was "Unclassified").

### Postponed

Planned for later, after the work they depend on.

- [ ] **GPCR check and annotation tool (idea, user, 2026-12-13; long-term, not a short-term goal, user 2026-12-14).** A tool that says whether a sequence is a GPCR
  and what the evidence is, using the paper's molecular definition: align the candidate structurally to the
  structural alignment of the 19 families, run the motif check, report its similarity to each family, and show
  which motifs and domains it has. Two uses: people check their own sequences, and match a receptor of interest
  to a family to see its motifs and domains (an annotation tool). Could also be the general way to recover the
  GPCRs the filters removed wrongly (open item). Test cases from the literature comparison (species pages):
  - likely GPCRs we miss: Liu C16 and Garcia Glutamate red "Class C?",
    Garcia GPRch1 (GP143 search; e.g. A9UZG3 Monosiga brevicollis, F2TZB4 Salpingoeca rosetta), Krishnan 2012
    fungal "Nutrient receptor" removed by topology from the Class C clade (e.g. E9DY03, A0A0L0S2M4, I1BSI9),
    Liu C14 / Pth11-like removed by topology from the Class A clade (e.g. V5IR26 Neurospora crassa), and Class A
    receptors with long ICL3 (muscarinic M1-5, HRH1).
  - likely not GPCRs, as negative controls: Liu C4 (PQ-loop), C8 (HlyIII), C9 (bacteriorhodopsin), C11 (GPR89),
    C13 (Ost-alpha / TMEM184); Garcia TMEM87, GPR107/108, GPR137, GPR180, TMEM145.
  - unknown: Liu C6 (RGS-domain 7TM, item below), C10, C12, C14 bulk; Garcia GPCR_TKL/K (174, acanthoecid choanoflagellates only; their 7TM
    parts, 142-371 aa, have no hit in our proteomes, best E = 0.68).
  - Build it on the structure viewer of the shared motifs (below): align a new candidate to the same structures and
    annotate its motifs (user, 2026-12-16).
- [ ] **Transparency for every study (idea, user, 2026-10-24).** Provide transparency pages and files for every study
  associated with the database, not only the superfamily paper. Possible shape: an overview page `/transparency`
  listing each study's pages in its Methods order, a "Transparency" item in the top menu (separate from Tools),
  and links from the tools to the matching step. For now the transparency pages stay reachable only through the
  FAQ, not linked from the menu or the tools.

- [ ] **Liu et al. 2026 class C6 (RGS-domain 7TM, "GprK-like"): future characterization (user, 2026-12-20).**
  Checked 2026-12-20: they do not appear to belong to any GPCR family, and there is no evidence that they are
  GPCRs (probably not, user), though their RGS domains are interesting. This replaces the 2026-12-13 note that
  they are Class C. Background: none of the 774 C6 sequences is in any of our clades; 226 (174 direct matches,
  52 loose) were taken into the Class C search tree and by no other search (the red "Class C?" labels on the
  species pages), from 128 fungal genomes, 125 of which have no Class C member of ours. Still open, same kind of
  check: Liu C16 (112) and Garcia De Las Bayonas & King Glutamate (25) red "Class C?" proteins, and the
  early-diverging fungi with red "Class A?" but no Class A of ours (Rhizophagus irregularis, Rozella allomycis,
  Glomus cerebriforme, Thamnocephalis sphaerospora).
- [ ] **DeepTMHMM topology on the receptor pages and comparison tools: future (user, 2026-12-20: no clear benefit for now;
  moved from *Next to implement*).** Show which residues are inside, outside or in a
  helix, and the direction of each helix (inside to outside, outside to inside).
  - Keep the UniProt 2021_03 sequences of our pages; no data update for now (user).
  - The full-length DeepTMHMM results of the superfamily analysis match our sequence for 807 of the 846 human receptors.
    Run DeepTMHMM on our own sequence for the other 39: 28 with a different sequence and 11 without a result (user).
  - 2026-12-17: recounted by exact sequence, with the orthologs: 8,783 sequences of the receptor pages have no result (42 human,
    first in the file). To run (user): `ortholog_pipeline/deeptmhmm/receptor_pages_missing_deeptmhmm.fasta`.
  - Full-length DeepTMHMM results of the superfamily analysis (user, 2026-12-18):
    `Desktop/GPCR_classes_manuscript/superfamily_paper/new_pipeline/step2_deeptmhmm/all_families_oriented_Sep24.3line` (on this PC,
    in OneDrive; corrected 2026-12-19). Outside the repository. 505,024 records, 448 MB, with the
    sequences. Labels: M helix inside to outside, W helix outside to inside, I inside, O outside, S signal peptide.
  - The script of the 2026-12-17 recount was not saved: redo the exact-sequence comparison with this file and keep the script
    in `ortholog_pipeline/deeptmhmm/` (2026-12-18).
  - 2026-12-19: the 8,783 missing sequences are run (`ortholog_pipeline/predicted_topologies.3line`) and oriented with
    `deeptmhmm/orient_3line.py` into `deeptmhmm/receptor_pages_oriented.3line` (M and W as the superfamily file). Tried 2026-12-19 as a topology row under the
    conservation plot and logo (FZD7, FZD1) and removed (user): for the human sequence it repeats the GPCRdb regions. Keep the
    predictions as data, e.g. on a possible Zenodo page of the database with the larger files (user). Possible later uses, if
    any: divergent orthologs (helix counts), ortholog alignment coloring, families without GPCRdb numbers. Human FZD1 is the
    only Class F page with 8 predicted helices: residues 51-62, likely its signal peptide (41 of 158 orthologs also 8).
- [ ] **A Zenodo repository for the whole database (user, 2026-12-23: future).** For the larger files, because GitHub Pages holds only
  a limited amount of data. Candidates: the intermediate files of the ortholog pipeline (MMseqs2 hits, alignments, trees; clean the
  cluster paths out of the log files first) and the DeepTMHMM predictions of the receptor pages. To decide: license and contents.
- [ ] **Linked position selection in the comparison tools (user, 2026-12-20: postponed).** Select positions in the logo, snake
  plot or structure of Differential Residue Conservation, later also Multi-Receptor Comparison (its scatter plot and table too).
  Hover highlights the position in every view for the moment; click keeps it; a bar (sticky at the top) lists the selections,
  each removable, with Clear; possibly "show only selected". Tried 2026-12-20 for the snake plot and reverted (user: not for
  now). Design of that try: a small shared store with useSyncExternalStore, so a hover re-renders only the views that read
  it; positions keyed by the residue pair (`resNum1|resNum2`), so a new threshold keeps the selection; hover orange, selected
  navy outlines. Order: snake plot and bar, then the logo, then the structure.

## Done

- [x] (2026-12-23) **Publish the ortholog pipeline of the receptors added on 2026-12-16 (user, 2026-12-16).** Published in
  `scripts/ortholog-pipeline/`, with a link under the UniProt release of each receptor page and an FAQ entry. Checked against the
  published scripts; its Python steps give the December files of the seven receptors exactly. The
  intermediate files are not needed for this (user, 2026-12-23); see the Zenodo item under *Postponed*.
- [x] (2026-12-23) **How many of the receptor-page orthologs the superfamily analysis covers (user, 2026-12-20).** 75,085 of the 84,033
  orthologs from searched species are in a final family: 89.4%.
  - 90.0% without the 645 entries gone from UniProt before 2025_02 (75,085 of 83,388).
  - 95.1% when the 4,401 removed by the single 7TM core filter are left out as well (75,085 of 78,987). The other losses: 2,541 topology
    filter, 653 outside the clades, 708 not found.
  - 820 of the 846 human sequences are in a final family. Matched by accession, exact sequence, or a near-identical sequence of the same
    species. Tables per receptor and ortholog, with scripts: `ortholog_pipeline/superfamily_coverage/` (git-ignored).
- [x] **Conservation and entropy plots in Multi-Receptor Comparison,** as in the GPCR divergence manuscript.
  - An entropy-conservation plot to explore the data, and a heatmap coloring by entropy with a conservation threshold, as
    in the supplementary figure of the manuscript. Later, the same colors on the structure.
  - Likely starting points, in `GPCR_classes_manuscript/`: `family_wide_conservation_entropy_calculate.py`,
    `entropy_conservat_comparison_classes.py`, `sum_ent_cons_plot.py` (found by name, not read yet).
  - Two ways to call a residue conserved, for the user to choose from (user): a fixed threshold, and the occupancy-based
    threshold that matches the paper (the C/NC labels in the pipeline's `AAconservation.txt` files, which
    `family_wide_conservation_entropy_calculate.py` reads). The entropy is the same with both.
  - Calculate over the receptors the user selected. Buttons switch to whole families, from pre-calculated data (user).
  - Class C button: the 15 receptors of the paper by default, with a short explanation on the page (user).
  - Neutral default for the family-wide conservation threshold. No entropy thresholds, since the heatmap colors show the
    entropy; possibly let the user move the midpoint of the colors (user).
  - Decided 2026-12-18 (user), to build in this order: (1) fixed conservation threshold first, the occupancy-based one later
    (more occupied columns get a looser threshold, as in the paper); (2) controls like the Superfamily Logo page: the receptors
    selected, a conservation threshold, and a minimum number of groups conserved, shown as a percentage; (3) a scatter plot of
    conservation against entropy with overlapping points jittered (the manuscript's `distribute_overlapping_points` in
    `scatter_plot_generate.py` spreads identical points on a circle); (4) the structure of the reference receptor colored by
    entropy; (5) later, to test: bootstrapping the plot, since the conserved/not call is binary and would give a spread.
  - Colors (user, 2026-12-18): the points of the scatter plot are a heatmap of the entropy, blue low, red high, with a
    midpoint the reader can move; the structure gets the same colors. Built for the plot as `src/lib/entropy-color.ts`
    (`entropyColor`, tones of the site, one set per theme), scaled from 0 to log2 of the number of receptors. Points below the
    minimum of receptors conserved are dimmed in grey, not hidden. Structure: not built yet.
  - Built 2026-12-18 on Multi-Receptor Comparison, committed and pushed 2026-12-23 (user):
    `src/components/ConservationEntropyPlot.tsx` (plot, controls on the right, area selection by dragging, a grid of cells for
    10 receptors or fewer) and `src/components/structure/EntropyStructure.tsx` (the reference receptor colored by entropy;
    residues above the thresholds and inside the area as spheres). Checked with tsc and lint only, not in a browser by me.
    Before committing (user, 2026-12-18):
    - [x] (2026-12-23) Reference the manuscript on the Cite Us page for this approach (`src/data/publications.ts`; the paper that describes
      the family-wide conservation and entropy, `GPCR_classes_manuscript`) and in the explanation on the page.
    - [x] (2026-12-23, user) Explain the approach better on the page: what a receptor counts as conserved, what the entropy is over, what the grid is,
      how the minimum, the area and the midpoint work, how the numbers are made (as the info hints of the Superfamily Logo page).
    - [x] Better axis titles (2026-12-23, user): "Group-wide Conservation (%)" and "Group-wide Entropy (bits)".
    - [x] Area selection and grid tried in a browser (2026-12-23, 5 and 13 receptors).
  - Added 2026-12-23 (user): Download SVG of the plot; the number of positions that pass both thresholds but are not shown because
    the reference has a gap there, with the receptor that misses the fewest and a button to use it as the reference; the
    structure shows the residues as C-alpha spheres, sticks of the side chains, or cartoon only.
  - The same calculation serves the scatter plot of the Superfamily Logo page; only the groups (families there) and what counts
    as a similar residue differ. Built 2026-12-18 as `src/lib/conservation-entropy.ts` (`summarizeColumn`, `callGroup`, a
    `same` function for similar residues). Method of the manuscript: percent conserved = groups called conserved / all groups
    (a gap counts as not conserved); entropy = Shannon entropy in bits of the first conserved residue of every group, gaps and
    not-conserved groups included; the manuscript only used receptors with at least 26 orthologs.
  - No check against the manuscript's label files (user, 2026-12-22: not needed).
  - Closed 2026-12-23: built and pushed. The Superfamily Logo structure view waits for the review; FFAR1 is under *Next to implement*.
- [x] **Structure viewer on the receptor pages and most tools.** AlphaFold model by default; possibly also a PDB entry or
  the user's own file.
  - Fetch structures when requested, do not store them (user). AlphaFold DB and RCSB PDB both allow requests from other
    websites (checked 2026-12-16). Get the file address from the AlphaFold API, since it contains the model version. Read
    the user's own file in the browser, without uploading it.
  - AlphaFold uses the current UniProt sequence (e.g. 345 residues for OPSB, 348 on our page): map the 25 changed
    receptors with the `uniprot_2025_02` column. Map PDB entries and user files by aligning their sequence to ours.
  - Receptor pages done and reviewed 2026-12-17 (`src/components/structure/`): AlphaFold model, PDB entry or own file; colored by
    conservation or entropy; conserved residues as spheres; other chains and ligands; alignment editor; PNG download.
  - Next (user, 2026-12-17): add the viewer to more places. pLDDT coloring dropped (user, 2026-12-18: unclear what it adds).
  - Differential Residue Conservation, decided 2026-12-17 (user): one viewer with a toggle between the two receptors, as the
    snake plot; colored by the four categories only, in the tool's shared color map and with the form's threshold (no gradient,
    no threshold slider); spheres for the categories the reader checks, all four by default; a PDB entry with chains of both
    receptors (e.g. GABA-B1/B2) colors both chains by their own residues.
  - Built 2026-12-17, pushed 2026-12-18 (`ComparisonStructure.tsx`, with the shared
    `useStructure.ts` and `StructurePanel.tsx`; PNG legend in `src/lib/structure/legend.ts`). 
  - No full-length AlphaFold DB model for CELR1, CELR2, CELR3, AGRG4 and AGRV1 (found 2026-12-16/17). Decided 2026-12-18 (user):
    no ColabFold run; use the full-length GPCRdb AlphaFold2-Multistate models, inactive state, stored in
    `public/structures/gpcrdb/` (GPCRdb gives no cross-origin access and serves ZIPs, so they cannot be fetched on request).
    Checked: sequences identical to our pages, all seven helices formed, chain continuous. The active models have 19 to 216
    chain breaks and are not used. GPCRdb warns that the placement of the domains relative to each other can be wrong. AGRV1 has
    no GPCRdb model: keeps the AlphaFold DB model of isoform 2 (checked 2026-12-18: residues 21-1967 of the isoform are
    identical to 4360-6306 of the page, so the GAIN domain and all seven helices are covered).
  - B-factor column of the GPCRdb files (their model pages say so): GPCRdb generic numbers in the Cα atoms, pLDDT in the C
    atoms. So pLDDT is there after all; mean over the helices of CELR1 is 62 and over its GAIN domain 45. Nothing in the viewer
    reads the B-factor column, which colors by conservation or entropy.
  - Loaded in the viewer 2026-12-18 (`gpcrdbModel`/`fetchGpcrdbModel` in `src/lib/structure/sources.ts`): for these four the
    button reads "Load GPCRdb model" and the credit says the model is retrieved from GPCRdb, with the references below.
    Not checked at runtime. License checked 2026-12-22 (docs.gpcrdb.org/legal_notice.html): CC BY 4.0,
    redistribution allowed with credit and a link to the license. Both, and the sentence GPCRdb asks for, are below the structure.
  - References (resolved through Crossref 2026-12-18): GPCRdb models, Pándy-Szekeres G. et al. "GPCRdb in 2023: state-specific
    structure models using AlphaFold2 and new ligand resources", Nucleic Acids Research 51(D1):D395-D402, doi
    10.1093/nar/gkac1013; method, Heo L. and Feig M. "Multi-state modeling of G-protein coupled receptors at experimental
    accuracy", Proteins 90(11):1873-1885, doi 10.1002/prot.26382. Not on the Cite Us page (user, 2026-12-22): the
    GPCRdb article is linked next to the structure.
  - The ColabFold FASTA made before this decision (`ortholog_pipeline/colabfold/celsr_gain_to_cterm.fasta`) is not needed.
  - Use Mol* instead of a viewer of our own (user, 2026-12-16); the old unpublished viewer was removed. Used later for
    "Structure viewer of the shared motifs" (*Postponed*).
  - Closed 2026-12-23 (user): on the receptor pages, Differential Residue Conservation and Multi-Receptor Comparison. The last
    place, the Superfamily Logo page, waits for the review of the superfamily paper.
- 2026-12-23 (confirmed done by the user)
  - **One sans-serif and one monospace font across the site (user, 2026-12-18).** Open Sans is stored in the repository
    since 2026-12-18 (`src/app/fonts/`; a Google Fonts fetch once failed a deploy). Still to do: `--font-mono` points at an
    undefined Geist variable, so `font-mono` text shows in Open Sans; four different monospace lists and Arial, system-ui and
    "Open Sans" by name in canvas and SVG text (CombinedTreeAlignment, MSAVisualization_CO, AlignmentEditor, the topology
    and family-assignment viewers). Define both once and use them everywhere. Now done within the architecture review below
    (Source Code Pro chosen 2026-12-21; the font steps there).
  - **Review of the whole website and database architecture, for consistency and easier editing (user, 2026-12-20).** The site
    was built with several different agents, so the same things are done in different ways. Go over all pages, components, data
    and scripts and make them consistent and easier to edit; the font item above is one part of it. Quick count (2026-12-20):
    132 TS/TSX files; `interface Receptor` defined 9 times, `CategorizedResidue` 4, `getCategoryLabels` 3; hex colors written
    in 38 files (#424874 in 11); five logo components (SequenceLogoChart, DualSequenceLogoChart, MultiReceptorLogoChart,
    CustomMultiReceptorLogo, SuperfamilyLogo, 800-2,200 lines each); 10 `superfamily_logo_mappings*` folders in `public/`.
    Plan agreed 2026-12-20 (user), one step at a time, each reviewed before the next. Rules (user, 2026-12-21): the site must
    work exactly as before; every visible or critical change is asked first; fixes and refactors are not announced on the
    Updates page. Inventory, decisions log and details for agents: git-ignored `plans/architecture-review/`.
    - [x] Inventory and report (2026-12-21), and the decisions taken one by one with the user.
    - [x] Bug fixes found by it (2026-12-21, pushed `a4d390c`): receptor page "not found", Superfamily Logo controls match the
      existing data, snake plot Reset colors, EPS button removed, Combine Orthologs download kept, Multi-Receptor table text,
      sitemap without `/database-curation`, `/phyletic-distribution` forwarding page, "UniProt Entry" label.
    - [x] GPCRdb acknowledgment and CC BY 4.0 link where GPCRdb models are shown (2026-12-21, `aebb5e4`).
    - [x] Google Analytics: the site sends no page views of its own; GA's "Page changes based on browser history events"
      (on) counts every move, so nothing is counted twice (2026-12-21). Per-receptor views: Explore, dimension "Page path +
      query string".
    - [x] Conventions written down for people and agents: `CONTRIBUTING.md`; `CLAUDE.md` only points to it (2026-12-21).
    Remaining, in this order:
    - [x] Unused code deleted (2026-12-21, `3d917dc`, pushed): 8 component files no page imports (the "10" noted before was a
      miscount) and 12 packages (Chart.js and plugins, papaparse, react-window, react-virtual, three, react-toast, types).
    - [x] Fonts, safe part (2026-12-21, `a7212b5`, pushed): Source Code Pro stored in the repository and behind `font-mono`,
      `<code>` and `<pre>`; unread `tailwind.config.ts` and `tailwindcss-animate` removed. Tables stay in Open Sans (user, after
      seeing both): monospace is for alignments, plus citation and code text. The shared font module comes with the first chart step.
    - [x] Shared receptor type and one loader for `receptors.json` (2026-12-21, `d0eb853`): `src/types/receptor.ts`, `src/lib/receptors.ts`.
    - [x] Combine Orthologs alignment (2026-12-21, `7b1fe8c`, pushed): Source Code Pro at 13 px, and zoom buttons
      with a slider that replace the letters by colored blocks when zoomed out. In `src/components/combine-orthologs/`,
      `src/lib/combine-orthologs/` and `src/types/combine-orthologs.ts`; dark-mode colors.
    - [x] Structure alignment editor in Source Code Pro (2026-12-21, `c639546`, pushed). Seen while testing,
      also with the old font: a very fast drag can end one letter short of the pointer (AlignmentEditor.tsx).
    - [x] Receptor page tree + alignment in Source Code Pro, with the font stored in its SVG download (2026-12-21, `f8a0be8`,
      pushed): `src/hooks/useMonoFont.ts`, `src/lib/svg-fonts.ts`. Species labels and column numbers stay in Arial.
    - [x] One home for colors, exact values kept (2026-12-21, `dce7e5a`): `amino-acid-colors.ts`, `comparison-categories.ts`,
      `figure-colors.ts`, `useIsDark.ts`.
    - [x] Fonts in charts (2026-12-21, `e95c6dc`, `596f6fd`): the site's font on screen and stored in the downloads. Arial stays in
      the Superfamily Trees and the receptor tree + alignment view; Helvetica stays as the logo fallback letter.
    - [x] Shared readers for conservation and FASTA files and one download helper (2026-12-21, `e88cd49`): `src/lib/fasta.ts`,
      `conservation.ts`, `download.ts`.
    - [x] Unused published files deleted (2026-12-21, `1a6fa2b`, 213 MB; `public/` is now 906 MB) and the old root scripts. Kept: the
      inputs in `superfamily_logo_source_files/`, which `precompute-mappings.mjs` reads.
    - [x] Page text (2026-12-21, `a57ad03`; logo tooltips `828cec1`): tab titles, Title Case, download buttons, spelling, home page
      counts read from the data.
    - [x] `scripts/README.md` (2026-12-21, `cb032a8`). The published logo folders are finished by two scripts of the superfamily
      analysis; `precompute-mappings.mjs` alone would replace them with other values, so it now stops unless `--overwrite`.
    - [x] One shared logo engine for the five logos (2026-12-21, `8b704ba`): `src/lib/logo/`, `src/components/logo/`.
    - [x] Checks (2026-12-21, `ce2f814`): lint rule for the shared colors, `scripts/check-public-files.mjs`.
    - [x] Final check (2026-12-21): production build of the commits, every page compared with before. It showed that the receptor
      tab would have been named "Receptor" online: fixed (`9728bca`). `7b22767` keeps the sequence files intact in Windows copies.
    - [x] The user looks at the steps from `1a6fa2b` on (local commits, start marked by the tag `review-start-2026-12-21`), then push.
    - [x] Class C logos count 17,609 sequences in every set (2026-12-22). The final membership of 2026-10-22 leaves out A0A8C6WFI5
      (a goby Vomeronasal 2 receptor below the topology cutoff); the tree-guided sets already did, the other four sets still had it.
      The outputs in `new_pipeline/step11_motif_detection/` still hold 17,610: do not copy them over.
  - **Family-assignment page:** mark more named reference sequences (known annotations that guided the
    extraction) besides the human ones, so the separation of the clades is easier to see. The builder takes
    them as guide accessions (`GUIDE_MARKERS` in `build_family_assignment_data.py`).
    - 2026-12-19: guide sequences added with `scripts/add_guide_markers.py` (reads the trees from the Zenodo archive; the builder is
      not on this PC, so its `GUIDE_MARKERS` needs the same list): ten on every tree that holds them (STE2_YEAST, STE3_YEAST,
      PRA1_MYCMD, CAR1_DICDI, GCR1_ARATH, FSLB_DICDI, MTH_DROME, ODR10_CAEEL, V2R26_MOUSE, RGS1_ARATH) and page-only ones for the
      subfamilies of Nematode (one per C. elegans chemoreceptor class), FSL (dictyostelid and fungal parts) and Vomeronasal 2
      (sequences named V2R only). The marker track is "Guide Sequences" on every family. Agent proposals per search, with final
      families: `ortholog_pipeline/family_assignment_markers/`.
  - **Data Availability links:** the manuscript links `/transparency/family-assignment` (Methods and the
    Figure 1 legend) and `/taxonomic-distribution`; check every linked page is live once pushed.
- 2026-12-22
  - Snake plots, GPCRdb numbers and curation notes for the 38 receptors without them (`scripts/draw_missing_snake_plots.py`),
    reviewed by the user and checked again: every residue is right, and all 38 keep their page. The notes of all 69 receptors
    whose human gene is labeled as a pseudogene by UniProt, HGNC or NCBI Gene say so.
- 2026-12-16
  - Missing human receptor pages (user, 2026-12-14): the superfamily analysis found 11 human candidates without a page.
    Seven pages added, with orthologs from UniProt 2025_02 (846 receptors now): OR9H1, TA2R2 (TAS2R2), VN1R1 to VN1R5.
    Built with `scripts/build_receptor_page.py`, `scripts/vote_gpcrdb_numbers.py` and `scripts/draw_snake_plot.py`.
    - Left out: TAS2R33 (no orthologs: dubious gene prediction in UniProt, not in GRCh38; the chimpanzee TAS2R64 next to
      it in the first tree is the ortholog of the human pseudogene TAS2R64P, 98.4% identical); TAS2R36 (no orthologs
      found); TMEM116 (user: 6 TM domains); FKSG35 / Q9BZC5 (98-residue fragment of an olfactory receptor).
    - GPCRdb does not cover OR9H1 and TA2R2: their numbers and snake plots were transferred or assigned, as their curation
      notes say.
  - Comparison tools: warning for temporary family alignments, and a clear message for receptors not in them.
  - Receptors whose page mixed two UniProt versions of the human sequence (25; found through T2R42): the alignments and
    conservation values are from 2021_03, the residues, GPCRdb numbers and snake plots were from a newer version. All
    now use 2021_03 (`scripts/use_alignment_sequence.py`), with curation notes and tooltips that show the residue in
    2025_02. In 13 the values were next to the wrong residues: LPAR2, OPSB, OR4KH, O52E8, OR5H2, O52H1, OR1B1, OR1N2,
    OR4KF, O14L1, O4C45, OR4Q2, O12D1. In 12 only 1 to 6 residues differed: 5HT2C, CALCR, CALRL, DRD3, O10J4, GPR42,
    OR6J1, OR1P1, OPSR, T2R42, O52L1, O10G2. The conservation of 68 residues at the C-terminus of 10 of them was missing
    and is calculated from the same alignments. User: O4C45 stays, with a note that the gene is a pseudogene in some people.
  - Snake plots: 123 loop residues in 57 plots had a coordinate as id, so they got the conservation color of another
    residue or none. Corrected.
  - Snake plots no longer cut off at the edges; default logo height of Multi-Receptor Comparison halved.
- 2026-12-14
  - README.md rewritten (what the database is, the data in `public/`, downloading it, running the site locally,
    updating the data, feature requests, license, citation), and licenses added: code MIT (`LICENSE`), data in
    `public/` CC BY-NC 4.0 (`LICENSE-DATA`), copyright CompGenomeLab (user, option A).
  - Per-species page (`/species`), with site search, FASTA downloads and the literature sequences; approved by the user
    2026-12-14. Original item: For each searched species: every potential GPCR (all sequences after clade
    extraction) with its search E-value and whether and at which step it was removed (single 7TM core, topology
    score, overlap assignment, Dikarya reassignment); UniProt IDs and counts per family, per lineage
    (Glutamate-, cAMP-, Rhodopsin-related; STE2 apart) and in total; G protein IDs and counts; optionally the
    control counts (TBP, RBP1). All inputs are in the paper's Zenodo archive (stages 01-04 and 10).
    **First version built 2026-10-23, committed and pushed 2026-10-24 (`3bee107`), indexed by search engines since
    2026-12-08 (`eea8980`); reached through the site search, not the Tools menu:** `/species?taxid=<taxID>`
    (`src/app/species/page.tsx`, `src/components/species/SpeciesViewer.tsx`, `src/types/species.ts`), data
    `public/species/` (index.json + one JSON per genome, 64 MB) from
    `release/.../04_overlap_assignment/website/build_species_data.py --out <public/species>`. Totals equal the
    final counts (391,856). Reviewed and approved by the user 2026-12-14.
    - Site search with a scope switch (Receptors default, Species), `src/components/SiteSearch.tsx`, used on the
      home page and in the header; species names from `public/species/search.json` (with NCBI common names).
      Built 2026-10-23; 2026-10-24: dropdown restyled as part of the box, "Species" marked Beta, the home heading
      follows it ("Find your receptor" / "Find your species").
    - Done 2026-12-13 (`fa67775`): the database version is shown on the page ("UniProtKB Release 2025_02" at the
      top right of the title; receptor pages show 2021_03), with an FAQ question on the release of each part.
    - **FASTA download built 2026-10-24:** "Download FASTA" above the sequence table gives exactly the rows shown
      (kept, removed and control sequences, after the filters and search), one FASTA per family in a ZIP;
      `public/sequences/` (final, `removed/`, `controls/`; indexes by `scripts/index-sequence-fasta.mjs`; README
      "Sequence downloads"). Checked on the live site 2026-12-14 (user): the download works.
    - **Literature sequences on the species pages (long run; user, 2026-10-24).** All sequences of the literature
      comparison (not only the 18 of the trees), each on its species page with the study's citation, the family
      the study gave, our matching family and the MMseqs2 search metrics (best hit, bits, identity, coverage,
      E-value; `05_literature_comparison` of the archive). Keep them apart from our counts (391,856 stays as
      published). Species with literature sequences only (e.g. Petromyzon marinus) would need their own pages.
      **Committed and pushed 2026-12-13 (`b0750bf`):** "Literature" section of the species pages and literature-only genome pages
      (`src/components/species/Literature.tsx`), data `public/species/literature/` (1,463 genomes, 49,663 rows; 862
      of ours, 601 literature-only) from `scripts/build_literature_species.py --archive <release/ or the archive zip>
      --species-dir public/species --out public/species/literature` (now also runs from the unpacked archive).
      - 2026-12-13: study list links each study's full reference to its DOI (`CITATIONS` in the builder, from the
        superfamily manuscript's reference list); the study filter is only the menu above the table.
      - 2026-12-13, taxonomy of the literature-only genomes: all 601 now have a lineage (582 species, 16 genus,
        3 higher; before, 10 had none and 23 only a genus). Checked in order: closeness to our species (archive
        taxdump, sequence hits), the studies' own tables (Liu et al. Table S1/S3 MycoCosm portals; Garcia De Las
        Bayonas & King Supplementary Table 1 and EukProt dataset IDs), then the current NCBI Taxonomy. **The study
        is the reference** (user): a page keeps the study's name and its own page; NCBI only gives the lineage, with
        a note on the page on how NCBI records it (`TAXON_OVERRIDES`, each with its source; `placement` field).
        Fixed this way: Mortierella globulifera AD054 (NCBI Dissophora globulifera), Rhodosporidium glutinis ATCC
        204091 (Rhodotorula glutinis; NCBI files the strain under R. toruloides), Absidia padenii NRRL 2977
        (Chlamydoabsidia padenii), Pinnaticoemansia coranantispora and Phyllosticta citrichinaensis x2 (NCBI
        spellings coronantispora, citrichinensis), Saccharomycetaceae sp Ashbya aceri ([Ashbya] aceris), Exophiala
        limosa JF 03-4F (E. viscosa: its genome paper, Carr et al. 2023 G3 jkad110, names JF 03-4F / CBS 148802 an
        additional strain of E. viscosa; "limosa" is not in the paper), Pycnoporus and Melanogaster at the fungal
        genus (both names are also animal genera), MAST-03A/04A/04C (strains MAST-3A/4A/4C-sp1 from the EukProt
        IDs), Colponemidia sp split into Colp-10 and Colp-15 (two EukProt datasets), Acanthoecidae, Apusomonadida,
        Bicosoecida at the family/order. Garcia's misspellings Choanoeca perplea / flea merged into C. perplexa /
        C. flexa (`MANUAL_NAMES`; rows marked "reported as"). cf./afn. strains and "sp" protists stay at genus.
  - Taxonomic distribution count table (`src/components/phyletic-distribution/CountTable.tsx`, built 2026-10-23,
    pushed 2026-10-24 in `3bee107`): genomes in view with the selected lineage ranks, species (linked to its
    species page) and the selected families at the Source Data step selected; sortable; "Download counts" (TSV)
    and "Download FASTA" (Final step). Reviewed by the user; last column added: Taxonomy, the ranks picked (default
    kingdom to species, any of the page's ranks by checkbox) joined by ';' as in GTDB, '-' for a missing rank.

- 2026-12-13 (checked; the work itself was committed and pushed earlier)
  - ML trees page `/superfamily-trees`: live, in the Tools menu as a Beta entry (`3bee107`, 2026-10-24), Figure 3
    view "Circular (Simplified)" (`ba18569`, `8498e4e`), indexed by search engines (`eea8980`, 2026-12-08).
    Data from `release/.../09_superfamily_phylogeny/website/build_superfamily_trees_data.py --out
    <public/superfamily-trees>`.

- 2026-10-24 (committed and pushed in `3bee107`)
  - Renamed Phyletic distribution -> "Family Taxonomic Distribution", route `src/app/taxonomic-distribution/`
    (old `/phyletic-distribution` redirects there, `next.config.ts`); data folder `public/phyletic-distribution/`
    and component names unchanged. Tools menu in one column with three Beta entries (Superfamily Logo
    Comparison, Family Taxonomic Distribution, Superfamily Trees).
  - `src/app/api/curation-masks/route.ts` declared `OUTPUT_PATH`, `GET` and `POST` twice, so `tsc` (and a
    `next build`) failed on it; the duplicate block was removed (the committed file has one of each).

- 2026-10-22 (committed and pushed with the earlier superfamily-logo updates)
  - `transparency/family-assignment` page: `src/app/transparency/family-assignment/`,
    `src/components/family-assignment/`, `src/lib/family-assignment/draw.ts`, `src/types/family-assignment.ts`,
    data in `public/family-assignment/` (built from the paper's archive).
  - FAQ: transparency pages listed in `src/lib/transparency.ts`, one question each.
  - `transparency/topology-filter` page: `src/app/transparency/topology-filter/`,
    `src/components/topology-filter/`, `src/lib/topology-filter/viewer.ts`, `src/types/topology-filter.ts`, data in
    `public/topology-filter/` (19 alignments, 23 MB, largest 14 MB). Filter impact per family and the read-only
    topology viewer; its retained counts equal Table S1 for every family (Class C without Vomeronasal 2).
  - Phyletic distribution: final counts (`tax_counts_per_family_final.tsv`, after the GPR1 reassignment) as
    the only dataset; TM116 after GP143 in the family order.
  - Unused data removed: the three old phyletic count tables (`tax_counts_per_family_e0.1_BestEval*.tsv`,
    `tax_counts_per_family_unfiltered.tsv`, replaced by the single final count table) and
    `public/fullscreen.svg`, which nothing referenced. Every other item in `public/` is read by a page (the
    ten superfamily-logo mapping folders through the set, gap and guide-tree options of that page).
  - Superfamily logo: Class C logo data updated (`superfamily_logo_mappings_treein`,
    `superfamily_logo_mappings_lower_gap_treein`).
