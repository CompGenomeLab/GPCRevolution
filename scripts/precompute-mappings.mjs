import fs from 'fs';
import path from 'path';

// Optional arguments build an alternative superfamily alignment into its own folder:
//   node scripts/precompute-mappings.mjs --alignment <fasta> --helix-columns <tsv> --out <dir>
// (file names relative to public/superfamily_logo_source_files, --out relative to public).
// Without them the default alignment is built into public/superfamily_logo_mappings.
//
// This is only the first of the three steps behind the published folders (scripts/README.md, "Superfamily Logo data"),
// so it stops when the folder holds finished data, unless --overwrite is given.
function argValue(name) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const ROOT = path.resolve('.');
const SUPERFAMILY_LOGO_SOURCE_DIR = path.join(ROOT, 'public', 'superfamily_logo_source_files');
const CONSERVATION_DIR = path.join(ROOT, 'public', 'conservation_files');
const SUPERFAMILY_LOGO_MAPPINGS_DIR = path.join(ROOT, 'public', argValue('--out') || 'superfamily_logo_mappings');

// Families to process are driven by trim_info.tsv
const TRIM_INFO = path.join(SUPERFAMILY_LOGO_SOURCE_DIR, 'trim_info.tsv');
// Optional: anchors placed on the superfamily alignment by their helices alone
// (step10 place_by_topology.py). Only their helix columns carry a correspondence;
// their loop residues sit in loop columns just to keep residue numbering continuous,
// so every other column is left empty for those families.
const TOPOLOGY_PLACED = path.join(SUPERFAMILY_LOGO_SOURCE_DIR,
  argValue('--helix-columns') || 'topology_placed_helix_columns.tsv');
const SUP_REPS = argValue('--alignment') ? path.join(SUPERFAMILY_LOGO_SOURCE_DIR, argValue('--alignment')) : resolveFastaPath({
  label: 'representative combined alignment',
  preferredNames: [
    'representatives_all_Oct08_ginsi_ep0.123_plus_SLT_TRNS_topology.fasta',
    'representatives_all_Sep22_topo0.8_ginsi_ep0.123_plus_SLT_TRNS_topology.fasta',
    'representatives_all_Sep22_topo0.8_ginsi_ep0.123.fasta',
    'All_clust0.7_cov1_Oct25_minsize2_linsi_ep0.123_trimends_treein_ginsi_ep0.123_selected_reps.fasta',
    'sup_reps_noClassC_noSTE3_linsi_trimends_treein_einsi_ep0.123_missing_added_reps_only.fasta'
  ],
  predicate: (fileName) => fileName.endsWith('_familyreps_only.fasta') || fileName.startsWith('sup_reps_')
});

function readText(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function listCustomMsaFastas() {
  return fs
    .readdirSync(SUPERFAMILY_LOGO_SOURCE_DIR)
    .filter((fileName) => fileName.toLowerCase().endsWith('.fasta'))
    .sort();
}

function resolveFastaPath({ label, preferredNames = [], predicate }) {
  for (const fileName of preferredNames) {
    const filePath = path.join(SUPERFAMILY_LOGO_SOURCE_DIR, fileName);
    if (fs.existsSync(filePath)) return filePath;
  }

  const candidates = listCustomMsaFastas().filter(predicate);
  if (candidates.length === 0) {
    throw new Error(`Could not find ${label} in ${SUPERFAMILY_LOGO_SOURCE_DIR}`);
  }
  if (candidates.length > 1) {
    console.warn(`Multiple candidates for ${label}; using ${candidates[0]}`);
  }
  return path.join(SUPERFAMILY_LOGO_SOURCE_DIR, candidates[0]);
}

function resolveFamilyFasta(familyKey) {
  const preferredName = `${familyKey}_genes_filtered_db_FAMSA.ref_trimmed.fasta`;
  const preferredPath = path.join(SUPERFAMILY_LOGO_SOURCE_DIR, preferredName);
  if (fs.existsSync(preferredPath)) return preferredPath;

  const familyPrefix = familyKey.toLowerCase();
  const candidates = listCustomMsaFastas().filter((fileName) => {
    const baseName = path.basename(fileName, '.fasta').toLowerCase();
    if (baseName.endsWith('_familyreps_only') || baseName.startsWith('sup_reps_') || baseName.startsWith('all_')) {
      return false;
    }
    return baseName === familyPrefix || baseName.startsWith(`${familyPrefix}_`) || baseName.startsWith(`${familyPrefix}-`);
  });

  if (candidates.length === 0) return null;
  if (candidates.length > 1) {
    console.warn(`Multiple candidates for ${familyKey}; using ${candidates[0]}`);
  }
  return path.join(SUPERFAMILY_LOGO_SOURCE_DIR, candidates[0]);
}

function parseFasta(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const seqs = [];
  let header = '';
  let seq = '';
  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('>')) {
      if (header) seqs.push({ header, sequence: seq });
      header = line.substring(1).trim();
      seq = '';
    } else {
      seq += line.trim();
    }
  }
  if (header) seqs.push({ header, sequence: seq });
  return seqs;
}

function extractAccFromHeader(header) {
  // Supports both | and _ split patterns, prefer second token
  const partsPipe = header.split('|');
  if (partsPipe.length > 1) return partsPipe[1].trim();
  const partsUnd = header.split('_');
  if (partsUnd.length > 1) return partsUnd[1].trim();
  return header.trim();
}

function extractSeqRange(header) {
  // Match "/x-y" anywhere in the header, allowing optional spaces around numbers and dash
  const m = header.match(/\/\s*(\d+)\s*-\s*(\d+)/);
  if (m) return { start: parseInt(m[1], 10), end: parseInt(m[2], 10) };
  return null;
}

function loadConservationForAcc2Header(acc2Header) {
  const parts = acc2Header.split('|');
  if (parts.length < 3) return {};
  const gene = parts[2].trim().split('_')[0];
  const file = path.join(CONSERVATION_DIR, `${gene}_conservation.txt`);
  if (!fs.existsSync(file)) return {};
  const txt = readText(file);
  const map = {};
  txt.replace(/\r/g, '').split('\n').forEach(line => {
    const cols = line.split('\t');
    if (!cols[0] || cols[0].toLowerCase() === 'residue_number') return;
    if (cols.length < 6) return;
    const residue = cols[0].trim();
    const gpcrdb = cols[5].trim();
    if (residue) map[residue] = gpcrdb;
  });
  return map;
}

function computeInformationContent(columnResidues) {
  // columnResidues: array of single-character residues across all sequences at this column
  const total = columnResidues.length;
  const standardAA = 'ACDEFGHIKLMNPQRSTVWY';
  const counts = {};
  let nonGap = 0;
  for (const aa of columnResidues) {
    const r = (aa || '-').toUpperCase();
    if (standardAA.includes(r)) {
      counts[r] = (counts[r] || 0) + 1;
      nonGap++;
    }
  }
  if (nonGap === 0) {
    return { informationContent: 0, letterHeights: {}, residueCounts: {}, totalSequences: total };
  }
  // Frequencies and entropy computed over non-gap residues only
  const frequencies = {};
  Object.keys(counts).forEach(k => { frequencies[k] = counts[k] / nonGap; });
  let entropy = 0;
  Object.values(frequencies).forEach(f => { if (f > 0) entropy -= f * Math.log2(f); });
  const maxBits = Math.log2(20); // 20 amino acids, gaps excluded
  const informationContent = Math.max(0, maxBits - entropy);
  const letterHeights = {};
  Object.keys(counts).forEach(k => { letterHeights[k] = frequencies[k] * informationContent; });
  return { informationContent, letterHeights, residueCounts: counts, totalSequences: total };
}

function findSequenceByAcc(sequences, acc) {
  return sequences.find(s => {
    if (s.header.includes(acc)) return true;
    const p = s.header.split('|');
    if (p.length > 1 && p[1].trim() === acc) return true;
    const u = s.header.split('_');
    if (u.length > 1 && u[1].trim() === acc) return true;
    return false;
  });
}

function loadTopologyPlacedColumns() {
  const byAcc = {};
  if (!fs.existsSync(TOPOLOGY_PLACED)) return byAcc;
  const lines = readText(TOPOLOGY_PLACED).replace(/\r/g, '').split('\n').filter(l => l.trim());
  lines.shift();
  for (const line of lines) {
    const [acc, cols] = line.split('\t');
    if (acc && cols) byAcc[acc.trim()] = new Set(cols.split(',').map(Number));
  }
  return byAcc;
}

function precomputeForFamily({ familyKey, acc1, acc2, supRepMap, supRepSeqs, helixColumns }) {
  const familyFasta = resolveFamilyFasta(familyKey);
  if (!familyFasta) {
    console.warn(`Skipping ${familyKey}: missing family alignment FASTA`);
    return null;
  }

  const familySeqs = parseFasta(readText(familyFasta));
  const famAcc1 = findSequenceByAcc(familySeqs, acc1);
  if (!famAcc1) {
    console.warn(`Skipping ${familyKey}: acc1 ${acc1} not found in family alignment`);
    return null;
  }
  const famAcc2 = acc2 ? findSequenceByAcc(familySeqs, acc2) : null;

  // Build acc1 real residue -> family column map
  const famRange = extractSeqRange(famAcc1.header);
  const famOffset = famRange ? famRange.start - 1 : 0;
  const acc1ResiduePosToFamCol = {};
  {
    let famResCount = 0;
    for (let i = 0; i < famAcc1.sequence.length; i++) {
      const aa = famAcc1.sequence[i];
      if (aa !== '-') {
        famResCount++;
        const realRes = famOffset + famResCount;
        acc1ResiduePosToFamCol[realRes] = i;
      }
    }
  }

  // Build acc1 real residue -> acc2 real residue map (if acc2 exists), and acc2's residue
  // letters by number, so each position can name the reference residue it corresponds to.
  const acc1ToAcc2ResMap = {};
  const acc2ResidueAA = {};
  if (famAcc2) {
    const acc2Range = extractSeqRange(famAcc2.header);
    const acc2Offset = acc2Range ? acc2Range.start - 1 : 0;
    let acc1Run = 0;
    let acc2Run = 0;
    const maxLen = Math.max(famAcc1.sequence.length, famAcc2.sequence.length);
    for (let i = 0; i < maxLen; i++) {
      const a1 = famAcc1.sequence[i] || '-';
      const a2 = famAcc2.sequence[i] || '-';
      if (a1 !== '-') acc1Run++;
      if (a2 !== '-') {
        acc2Run++;
        acc2ResidueAA[acc2Offset + acc2Run] = a2.toUpperCase();
      }
      if (a1 !== '-' && a2 !== '-') {
        const r1 = famOffset + acc1Run;
        const r2 = acc2Offset + acc2Run;
        acc1ToAcc2ResMap[r1] = r2;
      }
    }
  }

  const conservationMap = famAcc2 ? loadConservationForAcc2Header(famAcc2.header) : {};

  // Sup_reps sequence for this acc1
  const supSeq = supRepMap[acc1];
  if (!supSeq) {
    console.warn(`Skipping ${familyKey}: acc1 ${acc1} not found in sup_reps`);
    return null;
  }
  const supRange = extractSeqRange(supSeq.header);
  const supOffset = supRange ? supRange.start - 1 : 0;

  // Build per sup_reps column logo and gpcrdb
  const positions = [];
  // Prepare family column cache per column to speed repeated reads. Rows tagged
  // 'anchor_only' (the family's anchors carried into a kingdom chunk they do not belong
  // to, by step11 split_trimmed_alignments_by_kingdom.py) map columns but are not counted.
  const allFamilySeqStrings = familySeqs
    .filter(s => !/\banchor_only\b/.test(s.header))
    .map(s => s.sequence);

  let supResCount = 0;
  for (let supCol = 0; supCol < supSeq.sequence.length; supCol++) {
    const aa = supSeq.sequence[supCol];
    if (aa === '-') {
      positions[supCol] = {
        residueCounts: {},
        totalSequences: allFamilySeqStrings.length,
        informationContent: 0,
        letterHeights: {},
        gpcrdb: undefined
      };
      continue;
    }
    supResCount++;
    const realResAcc1 = supOffset + supResCount;
    const famCol = acc1ResiduePosToFamCol[realResAcc1];
    if (famCol === undefined || (helixColumns && !helixColumns.has(supCol))) {
      // According to user: this should not happen; still guard
      positions[supCol] = {
        residueCounts: {},
        totalSequences: allFamilySeqStrings.length,
        informationContent: 0,
        letterHeights: {},
        gpcrdb: undefined
      };
      continue;
    }

    const columnResidues = allFamilySeqStrings.map(seq => seq[famCol] || '-');
    const ic = computeInformationContent(columnResidues);

    // GPCRdb lookup via acc1->acc2 map (preferred) or direct acc2 real residue at column.
    // The reference residue is acc2's where the family has a reference sequence, and the
    // anchor's own otherwise; where acc2 has no residue here it is left unset.
    let gpcrdb;
    let refResidue;
    let refAA;
    if (famAcc2) {
      const acc2Real = acc1ToAcc2ResMap[realResAcc1];
      if (acc2Real !== undefined) {
        gpcrdb = conservationMap[String(acc2Real)];
        refResidue = acc2Real;
        refAA = acc2ResidueAA[acc2Real];
      }
    } else {
      refResidue = realResAcc1;
      refAA = aa.toUpperCase();
    }

    positions[supCol] = {
      residueCounts: ic.residueCounts,
      totalSequences: ic.totalSequences,
      informationContent: ic.informationContent,
      letterHeights: ic.letterHeights,
      gpcrdb: gpcrdb,
      refResidue,
      refAA
    };
  }

  const refSeq = famAcc2 || famAcc1;
  const refFields = refSeq.header.split('|');
  return {
    familyKey,
    acc1,
    acc2: acc2 || null,
    reference: {
      accession: famAcc2 ? acc2 : acc1,
      entry: refFields.length > 2 ? refFields[2].split(/[/\s]/)[0] : null
    },
    supHeader: supSeq.header,
    length: supSeq.sequence.length,
    positions
  };
}

function holdsFinishedData(folder) {
  if (!fs.existsSync(folder)) return false;
  return fs.readdirSync(folder)
    .filter((fileName) => fileName.endsWith('.json') && fileName !== 'index.json')
    .some((fileName) => JSON.parse(readText(path.join(folder, fileName))).mapping === 'consensus');
}

function main() {
  if (holdsFinishedData(SUPERFAMILY_LOGO_MAPPINGS_DIR) && !process.argv.includes('--overwrite')) {
    console.error(`${path.relative(ROOT, SUPERFAMILY_LOGO_MAPPINGS_DIR)} holds the finished logo data, which this script alone `
      + 'does not make (see scripts/README.md, "Superfamily Logo data"). Nothing was written.');
    process.exit(1);
  }
  fs.mkdirSync(SUPERFAMILY_LOGO_MAPPINGS_DIR, { recursive: true });

  console.log(`Using representative alignment: ${path.relative(ROOT, SUP_REPS)}`);
  const supSeqs = parseFasta(readText(SUP_REPS));
  const supRepMap = {};
  for (const s of supSeqs) {
    const acc = extractAccFromHeader(s.header);
    if (acc) supRepMap[acc] = s;
  }

  const topologyPlaced = loadTopologyPlacedColumns();
  const lines = readText(TRIM_INFO).replace(/\r/g, '').split('\n').filter(l => l.trim());
  const header = lines.shift();
  const outSummaries = [];
  for (const line of lines) {
    const cols = line.split('\t');
    if (cols.length < 2) continue;
    const acc1 = cols[0].trim();
    const familyKey = cols[1].trim();
    const acc2 = (cols[2] || '').trim() || null;
    if (!acc1 || !familyKey) continue;

    const helixColumns = topologyPlaced[acc1];
    const result = precomputeForFamily({ familyKey, acc1, acc2, supRepMap, supRepSeqs: supSeqs, helixColumns });
    if (!result) continue;
    if (helixColumns) result.placement = 'topology';

    const outFile = path.join(SUPERFAMILY_LOGO_MAPPINGS_DIR, `${familyKey}.json`);
    fs.writeFileSync(outFile, JSON.stringify(result));
    outSummaries.push({ familyKey, length: result.length, acc1 });
    // Kingdom chunks (<family>_Animals, _Fungi, _Plants) are listed under their family so
    // the logo page can offer them as expandable rows.
    const chunk = familyKey.match(/^(.+)_(Animals|Fungi|Plants)$/);
    if (chunk) outSummaries[outSummaries.length - 1].kingdomOf = chunk[1];
    console.log(`Wrote ${path.relative(ROOT, outFile)} (len=${result.length})`);
  }

  // Write an index file
  const indexFile = path.join(SUPERFAMILY_LOGO_MAPPINGS_DIR, 'index.json');
  fs.writeFileSync(indexFile, JSON.stringify(outSummaries));
  console.log(`Wrote ${path.relative(ROOT, indexFile)} with ${outSummaries.length} entries`);
}

main(); 