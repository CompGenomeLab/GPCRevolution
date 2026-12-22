# Contributing to the GPCR Evolution Database

How this repository is organized and the rules for changing it. It is written for everyone who edits the site: people,
and AI coding agents (agent-specific files such as `CLAUDE.md` only point here). For what the database is, how to
download the data and how to cite it, see [README.md](README.md).

The site was built over time by several people and agents, so parts of it still do the same thing in different ways.
Older code that does not follow these rules is being brought in line step by step; new code follows them from the start.

## The most important rule

**A change must not break or silently alter what the site does.** Pages, data, numbers, downloads and exported
figures stay exactly as they were unless the change is meant to alter them, and such a change is agreed with the
maintainer first. This holds most of all for clean-up and refactoring: same output, smaller or clearer code.

- Before a change, find every place that uses what you change (search the whole repository, including paths that are
  built from strings, such as `superfamily_logo_mappings${suffix}`).
- Most exported figures (SVG/PNG) copy their colors and fonts from what is on screen, so changing a color or font in a
  chart usually changes the files readers download too.
- Do one change at a time and check it before the next.
- Do not delete a file or a data folder because it looks unused: confirm that nothing reads it.

## How the site runs

- **Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4.** The theme lives in
  `src/app/globals.css`; there is no `tailwind.config.ts` (Tailwind v4 does not read one by default).
- **Static export to GitHub Pages.** Every push to `main` builds the site (`next build`, output in `out/`) and
  publishes it (`.github/workflows/deploy.yml`, Node 24). There is no server:
  - API routes do not work online. The only one, `src/app/api/curation-masks/`, is local-only.
  - `redirects()` in `next.config.ts` is ignored. To keep an old address working, add a small page at that address
    that forwards, as `src/app/phyletic-distribution/` does.
  - Every page is a static HTML file; receptor and species pages are one page each, selected by the query
    (`/receptor?gene=5HT1A`, `/species?taxid=9606`).
- **Size.** Everything tracked in `public/` is published. GitHub Pages documents a 1 GB limit for a site; keep large
  intermediate files out of `public/`.
- **Local-only parts** (git-ignored, never deployed): `/database-curation` (the maintainer's tool for flagging divergent
  orthologs, which writes `public/manual_curation.json`), its API route, `CurationCombinedTreeAlignment.tsx`,
  `ortholog_pipeline/` and `plans/` (local notes, e.g. reviews).
- **Google Analytics** reports only from the production build (`src/components/Analytics.tsx`, `src/lib/gtag.ts`).

## Repository map

| Folder | What is in it |
|---|---|
| `src/app/` | One folder per page (route). `layout.tsx` is the frame of every page. |
| `src/components/` | Page sections and shared widgets. Newer features have their own folder (`structure/`, `species/`, `superfamily-trees/`, `topology-filter/`, `family-assignment/`, `phyletic-distribution/`, `combine-orthologs/`); `ui/` holds the basic shadcn components. |
| `src/lib/` | Logic without UI: parsing, calculations, drawing code, colors. Feature folders mirror `components/`. |
| `src/hooks/` | React hooks (`useX.ts`). |
| `src/types/` | Shared TypeScript types, one file per feature. |
| `src/data/` | Site content written by hand: `publications.ts` (Cite Us), `updates.ts` (Updates). |
| `public/` | Data files the pages load, served as they are. |
| `scripts/` | Scripts that build data in `public/` (see *Scripts*). None runs during the site build. |

## Pages and their names

Page addresses do not always match the tool names. That is fine as long as this table says which is which.
**Existing addresses and `public/` folders are never renamed**: the manuscript, emails, bookmarks and search engines
link to them.

| Address | Name shown | Code |
|---|---|---|
| `/` | Home | `src/app/page.tsx` |
| `/receptor?gene=<gene>` | Receptor page | `src/app/receptor/` |
| `/tools/receptor-comparison` | Differential Residue Conservation | `src/app/tools/receptor-comparison/` |
| `/tools/multi-receptor-comparison` | Multi-Receptor Comparison | `src/app/tools/multi-receptor-comparison/` |
| `/tools/combine-orthologs` | Combine Orthologs | `src/app/tools/combine-orthologs/` |
| `/superfamily-logo` | Superfamily Logo Comparison (Beta) | `src/app/superfamily-logo/` |
| `/taxonomic-distribution` | Family Taxonomic Distribution (Beta) | `src/app/taxonomic-distribution/`; code and data still called `phyletic-distribution` (its former name) |
| `/phyletic-distribution` | Forwards to `/taxonomic-distribution` | `src/app/phyletic-distribution/` |
| `/superfamily-trees` | Superfamily Trees (Beta) | `src/app/superfamily-trees/` |
| `/species?taxid=<taxID>` | Species page (Beta), reached through the site search | `src/app/species/` |
| `/transparency/family-assignment` | Family Assignment (linked from the FAQ) | `src/app/transparency/family-assignment/` |
| `/transparency/topology-filter` | Topology Filter (linked from the FAQ) | `src/app/transparency/topology-filter/` |
| `/cl-analysis` | Custom Logo Analysis: unlisted on purpose, linked from nowhere | `src/app/cl-analysis/` |
| `/updates`, `/faq`, `/cite-us`, `/contact` | Updates, FAQ, Cite Us, Contact | `src/app/<name>/` |
| `/database-curation` | Local-only, not deployed | `src/app/database-curation/` |

New pages get a kebab-case address that describes them, an entry in this table, and an entry in
`scripts/build-sitemap.mjs` if search engines should find them.

## Where things live

- **Types.** Types used by more than one file go in `src/types/`. The core receptor data (`receptors.json`, the
  conservation files, the comparison results) have no shared types yet and are still defined inside several pages;
  when you touch them, move them to `src/types/` rather than adding another copy.
- **Data loading.** Pages load data from `public/` with `fetch`. `receptors.json` is imported at build time. Put
  reading and parsing code in `src/lib/`, not inside a page, and reuse what is there before writing a new parser
  (there are several FASTA and conservation-file readers today; they are being merged).
- **Colors.** Interface colors are the theme variables in `src/app/globals.css`, with light and dark versions; use the
  Tailwind theme classes (`bg-card`, `text-muted-foreground`, `bg-primary`, ...) rather than raw colors such as
  `bg-white` or `#424874`. Scientific color scales live in one module each. The amino-acid group colors are in
  `src/lib/amino-acid-colors.ts`; the older copies in the logos and other alignments are to be replaced by it. When a
  color must stay exactly as it is because figures or data depend on it (the superfamily tree family colors, the
  comparison category colors, the amino-acid colors), keep the exact value.
- **Fonts.** Open Sans is the site font, stored in the repository (`src/app/fonts/`), never fetched from Google at build
  time. Source Code Pro, stored the same way, is the monospace font (`font-mono`, `<code>`, `<pre>`): use it for
  sequence alignments and for citation or code text, not for tables, which stay in Open Sans (numbers, accessions and
  residue columns too). Drawings that measure letters on a canvas get it from `src/hooks/useMonoFont.ts`, and a
  downloaded SVG stores its font with `src/lib/svg-fonts.ts`. The topology viewer still names its own monospace fonts.
  Deliberate exceptions: the Superfamily Trees figures and the labels of the receptor page's tree + alignment view use
  Arial (the trees match Figure 3 of the superfamily manuscript, and both views measure text to lay out labels); the sequence logos
  draw letters from the glyph files in `public/tight_caps/`, with Helvetica only as a fallback. Change fonts one
  visualization at a time and check the screen and the download.
- **Tooltips, info hints and downloads.** Use the existing components and helpers (`ControlHint` for the (i) hints,
  `src/lib/sequence-download.ts` for FASTA downloads, the TSV download of `src/components/species/parts.tsx`) instead of
  writing new ones. A shared download helper is planned.

## Data in `public/`

- Folder names mix `snake_case` and `kebab-case`. Existing names stay; new folders use kebab-case.
- Each data folder is made by a script or copied from an analysis archive; see *Scripts* and README *Updating the
  data*.
- Do not add backup copies (`.bak`), test files or build inputs to `public/`: everything there is published.
- Some files reach readers directly by their address (sequence FASTA downloads, structures). Removing or renaming one
  breaks those links.

## Scripts

[scripts/README.md](scripts/README.md) says which script to run after which change, and how the Superfamily Logo data are
made.

- **Python** for scripts that read data from outside this repository or need bioinformatics libraries (the superfamily
  analysis archive, `ortholog_pipeline/`, GPCRdb, PyMOL): `build_receptor_page.py`, `draw_snake_plot.py`,
  `vote_gpcrdb_numbers.py`, `use_alignment_sequence.py`, `build_literature_species.py`, `add_guide_markers.py`,
  `build_motif_structures.py`, `ncbi_taxonomy_create.py`.
- **Node (`.mjs`)** for scripts that reshape files already in `public/`: `build-sitemap.mjs`, `index-sequence-fasta.mjs`,
  `precompute-mappings.mjs`, `generate-ncbi-taxonomy-newick.mjs`, `build_molstar_dark.mjs`.
- Run scripts from the repository root. A script starts with a comment saying what it makes, from which input, and
  how to run it (most newer scripts do; add it when you touch an older one), and that comment is kept current.
- Write down the exact command that produced a data folder (in the script's comment or the README), so it can be
  rebuilt.

## Page text

- The resource is the **GPCR Evolution Database** in text. "GPCR Evolution DB" is the short form in the header and in
  browser tab titles. "GPCRevolution" is only the repository name.
- Every page gets its own tab title: `<page name> | GPCR Evolution DB` (receptor and species pages: the gene or species).
- Headings, buttons and tab titles in **Title Case**.
- Download buttons: "Download SVG", "Download PNG", "Download TSV", "Download FASTA".
- "G protein-coupled receptor" (no hyphen after G). American spelling.
- Sequence-logo tooltips call the letter-stack height "Conservation" with its unit, bits.
- Numbers about the data (species, receptors, sequences) are read from the data files where possible, not typed into
  the text; a typed number carries a comment saying where it comes from.
- The tool descriptions in the menu and the cards on the home page may differ: the card summarizes its page.
- Explain how a number is made in the page's (i) hints, as the Superfamily Logo page does.

## Code naming

- Components: PascalCase files that export the component of the same name (`SnakePlot.tsx` exports `SnakePlot`).
- `lib/`, `types/` and route folders: kebab-case (`conservation-entropy.ts`).
- Hooks: `useX.ts` in `src/hooks/`, or next to their feature component if only it uses them.
- No unexplained suffixes or abbreviations in new names, no empty files, no commented-out blocks left behind.

## Checks before committing

1. `npx tsc --noEmit` (types) and `npx eslint <changed files>` (lint) pass.
2. You looked at the changed page and its downloads in the browser (`npm run dev`, then <http://localhost:3000>), or
   asked the maintainer to.
3. `npm run build` passes for changes to configuration, layout or anything that affects every page; the deploy runs
   the same build.

## Commits and the Updates page

- One topic per commit, with a message that says what changed for the reader of the site.
- Do not commit someone else's unfinished work along with yours: stage only your own changes.
- `src/data/updates.ts` (the Updates page and the home page) lists **new content and features** only. Bug fixes,
  refactoring and clean-up are not announced there.
- Pushing to `main` publishes the site.
