// Lists the files of public/ that nothing on the site reads, and the files of a receptor that are missing. Everything in
// public/ is published, so files left over from an analysis or a backup make the site larger for nothing. It changes nothing.
// Run it after adding or replacing data:  node scripts/check-public-files.mjs
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const files = readdirSync('public', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => `${entry.parentPath ?? entry.path}/${entry.name}`.replaceAll('\\', '/').replace(/^public\//, ''));
const receptors = JSON.parse(readFileSync('public/receptors.json', 'utf8'));

// Files of the human receptors, named in receptors.json. `svgTree` is only used by the local curation tool.
const receptorFiles = receptors.flatMap(r => [r.tree, r.alignment, r.conservationFile, r.snakePlot]).filter(Boolean);
const used = new Set([
  ...receptorFiles,
  ...receptors.map(r => `alignments/class${r.class}_humans_MSA.fasta`),
  'receptors.json', 'manual_curation.json', 'logo-light.png', 'logo-dark.png', 'sitemap.xml', 'robots.txt',
]);

// Folders whose files are all used: the pages find them through an index file or a name built from the family or genome.
// A new data folder needs a line here.
const WHOLE_FOLDERS = [
  /^species\/([^/]+\.json|species\/[^/]+\.json|literature\/([^/]+|genomes\/[^/]+)\.json)$/,
  /^sequences\/((removed|controls)\/)?[^/]+\.(fasta|index\.json)$/,
  /^family-assignment\/[^/]+\.json$/,
  /^topology-filter\/[^/]+\.json(\.gz)?$/,
  /^superfamily-trees\/[^/]+\.json$/,
  /^superfamily_logo_mappings[a-zA-Z0-9_]*\/[^/]+\.json$/,
  /^superfamily_logo_source_files\/[^/]+\.(tsv|fasta)$/, // read by precompute-mappings.mjs, not by the site
  /^superfamily-structures\/(structures\.pdb\.gz|motifs\.json)$/,
  /^phyletic-distribution\/(tax_counts_per_family|taxonomy)_\w+(\.tree-order)?\.(tsv|json|nwk)$/,
  /^structures\/gpcrdb\/[^/]+\.pdb$/,
  /^tight_caps\/[A-Z]\.svg$/,
];

const unused = files.filter(file => !used.has(file) && !WHOLE_FOLDERS.some(folder => folder.test(file)));
const missing = receptorFiles.filter(file => !existsSync(`public/${file}`));
const tooLarge = files.filter(file => statSync(`public/${file}`).size > 95e6 && !file.startsWith('superfamily_logo_source_files/'));

const report = (title, list) => {
  console.log(`${title}: ${list.length}`);
  for (const file of list) console.log(`  ${file}`);
};
report('Files that nothing reads', unused);
report('Receptor files that are missing', missing);
report('Files over 95 MB (GitHub refuses 100 MB)', tooLarge);
process.exitCode = unused.length || tooLarge.length ? 1 : 0;
