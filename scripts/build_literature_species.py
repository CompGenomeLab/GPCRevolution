"""Build the literature data of the species pages from the GPCR superfamily paper's Zenodo archive.

Every sequence of the literature comparison (Supplementary Table S3a, one row per receptor a published study
reported) is placed on the page of its genome: on our species page when the genome is one of our searched
proteomes, otherwise on a literature-only page made here, with its NCBI taxonomy from the archive's taxdump.
The literature rows stay apart from our counts (public/species/), which are not changed.

    python scripts/build_literature_species.py --archive <GPCR_Superfamily_data.zip> \
        --species-dir public/species --out public/species/literature

Writes into --out:
    index.json      the studies, and every genome with literature rows (key -> name, rows, in our set or not)
    search.json     the literature-only genomes, for the site search: [key, name, common, lineage, rows, 1]
    genomes/<key>.json   one genome: taxonomy (literature-only genomes) and its literature rows

A genome's key is its NCBI taxID; a genome the taxdump does not resolve to a species gets "lit-<name>".
"""
import argparse
import collections
import csv
import gzip
import io
import json
import re
import sys
import zipfile
from pathlib import Path

csv.field_size_limit(1 << 30)

S3A = 'supplementary_tables/Table_S3a_literature_receptors.tsv'
SEQUENCES = '05_literature_comparison/literature_sequences.tsv'
UNRESOLVED = '05_literature_comparison/literature_unresolved_genomes.tsv'
PROXIES = '05_literature_comparison/literature_genome_proxies.tsv'
# MMseqs2 best hits of the literature sequences: the identity of a loose match's best hit (Table S3a gives identity
# for direct matches only)
BEST_HITS = ['05_literature_comparison/literature_mmseqs_besthit_all.tsv',
             '05_literature_comparison/remaining_literature_mmseqs_besthit.tsv',
             '05_literature_comparison/unmatched_literature_mmseqs_besthit.tsv']
# the raw MMseqs2 outputs, read for the loose matches the best-hit tables miss (the LITS queries have no table)
RAW_HITS = ['05_literature_comparison/unsearched_literature_sequences.m8.gz',
            '05_literature_comparison/remaining_literature_sequences.m8.gz',
            '05_literature_comparison/unmatched_literature_sequences.m8.gz']
# what each family search retrieved (stage 01): folder -> family key; the controls' searches are left out
SEARCHES = {'classA': 'classA', 'Olfactory': 'Olfactory', 'classT': 'classT', 'Nematode': 'Nematode',
            'GPR1_YEAST': 'GPR1', 'cAMP': 'cAMP', 'classB': 'classB1/B2', 'Mth': 'Mth', 'classF': 'classF',
            'FSLB_DICDI': 'FSLB', 'GP143': 'GP143', 'TM116': 'TM116', 'GP157': 'GP157', 'STE3': 'STE3',
            'classC': 'classC', 'Vomeronasal2': 'Vomeronasal2', 'STE2': 'STE2'}
NAMES = '06_family_origins/taxonomy/ncbi_taxdump/names.dmp.gz'
NODES = '06_family_origins/taxonomy/ncbi_taxdump/nodes.dmp.gz'

# Genome names of the studies written out or corrected (checked by hand; listed in the build report): their
# abbreviations, and two misspellings in Garcia De Las Bayonas & King 2025, whose Supplementary Table 1 and most
# sequence IDs give Choanoeca perplexa (taxID 81531) and Choanoeca flexa (2572930).
MANUAL_NAMES = {
    'H. contortus': 'Haemonchus contortus',
    'H. melpomene': 'Heliconius melpomene',
    'Choanoeca perplea': 'Choanoeca perplexa',
    'Choanoeca flea': 'Choanoeca flexa',
}

# Literature-only genomes whose names do not resolve to one NCBI taxon, placed by hand (checked 2026-12-13 against
# the archive taxdump, the studies' own tables and the current NCBI Taxonomy). The study is the reference: each
# keeps its own page under the study's name, and the NCBI taxon only gives its lineage. Genome as reported ->
# (NCBI taxID the lineage goes down to, how NCBI records the genome: shown on the page). A dict splits one
# reported name by the start of the sequence ID (EukProt dataset): prefix -> (taxID, note, page name).
TAXON_OVERRIDES = {
    # Liu et al. 2026 (MycoCosm genomes)
    'Mortierella globulifera AD054': (
        979702, 'NCBI lists the species as Dissophora globulifera (from Mortierella globulifera O. Rostr. 1916)'),
    'Rhodosporidium glutinis ATCC 204091': (
        5535, 'NCBI lists the species as Rhodotorula glutinis, but files strain ATCC 204091 under '
              'Rhodotorula toruloides'),
    'Absidia padenii NRRL 2977': (
        90267, 'NCBI lists the strain (NRRL 2977, the type) as Chlamydoabsidia padenii'),
    'Pinnaticoemansia coranantispora CBS 131509 T': (
        417175, 'NCBI spells the species Pinnaticoemansia coronantispora (CBS 131509 is its type)'),
    'Phyllosticta citrichinaensis CBS 130529': (
        1130410, 'NCBI spells the species Phyllosticta citrichinensis (CBS 130529 is its type)'),
    'Phyllosticta citrichinaensis CBS 129764': (
        1130410, 'NCBI spells the species Phyllosticta citrichinensis'),
    'Saccharomycetaceae sp Ashbya aceri': (
        566037, 'NCBI lists it as [Ashbya] aceris (nom. inval.), in the genus Eremothecium'),
    # the genome paper Liu et al. cite (Carr et al. 2023, G3 13: jkad110) describes JF 03-4F Slimy (CBS 148802) as
    # an additional strain of Exophiala viscosa sp. nov. (holotype JF 03-3F, CBS 148801); NCBI includes the strain
    'Exophiala limosa JF 03-4F Slimy CBS 148802': (
        2486360, 'Its genome paper (Carr et al. 2023) and NCBI give this strain as Exophiala viscosa'),
    'Pycnoporus sanguineus CIRM-BRFM 1264': (
        5642, 'The species is not in NCBI; Pycnoporus is the fungal genus (NCBI also has a trematode genus of '
              'that name)'),
    'Melanogaster broomeianus MBLB.BST': (
        80614, 'The species is not in NCBI; Melanogaster is the fungal genus (NCBI also has a hoverfly genus of '
               'that name)'),
    # Garcia De Las Bayonas & King 2025 (EukProt datasets, named in the sequence IDs)
    'MAST-03A sp.': (2805721, 'EukProt dataset EP00938, strain MAST-3A-sp1; NCBI: Stramenopiles sp. MAST-3A-sp1'),
    'MAST-04A sp.': (2805725, 'EukProt dataset EP00942, strain MAST-4A-sp1; NCBI: Stramenopiles sp. MAST-4A-sp1'),
    'MAST-04C sp.': (2805727, 'EukProt dataset EP00944, strain MAST-4C-sp1; NCBI: Stramenopiles sp. MAST-4C-sp1'),
    'Colponemidia sp': {
        'EP00742_': (2717461, 'EukProt dataset EP00742; NCBI: Colponemidia sp. Colp-10', 'Colponemidia sp. Colp-10'),
        'EP00743_': (2717462, 'EukProt dataset EP00743; NCBI: Colponemidia sp. Colp-15', 'Colponemidia sp. Colp-15'),
    },
    'Acanthoecidae sp': (28010, 'EukProt dataset EP00036 (strain 10tr), not in NCBI below the family'),
    'Apusomonadida sp': (2925400, 'EukProt dataset EP00030 (strain AF-17), not in NCBI below the order'),
    'Bicosoecida sp': (33651, 'EukProt dataset EP00500 (strain ms1), not in NCBI below the order'),
}

# The studies of Table S3a: full reference and DOI, as in the superfamily manuscript's reference list.
CITATIONS = {
    'Garcia De Las Bayonas & King 2025': (
        'Garcia De Las Bayonas, A. & King, N. G-protein-coupled receptor diversity and evolution in the closest '
        'living relatives of Metazoa. eLife 14, RP107467 (2025).', '10.7554/eLife.107467'),
    'Krishnan et al. 2012': (
        'Krishnan, A., Almén, M. S., Fredriksson, R. & Schiöth, H. B. The Origin of GPCRs: Identification of '
        'Mammalian like Rhodopsin, Adhesion, Glutamate and Frizzled GPCRs in Fungi. PLoS ONE 7, e29817 (2012).',
        '10.1371/journal.pone.0029817'),
    'de Mendoza et al. 2016': (
        'De Mendoza, A., Jones, J. W. & Friedrich, M. Methuselah/Methuselah-like G protein-coupled receptors '
        'constitute an ancient metazoan gene family. Scientific Reports 6, 21801 (2016).', '10.1038/srep21801'),
    'Nordstrom et al. 2009': (
        'Nordstrom, K. J. V., Lagerstrom, M. C., Waller, L. M. J., Fredriksson, R. & Schioth, H. B. The Secretin '
        'GPCRs Descended from the Family of Adhesion GPCRs. Molecular Biology and Evolution 26, 71-84 (2008).',
        '10.1093/molbev/msn228'),
    'Nordstrom et al. 2011': (
        'Nordstrom, K. J. V., Sallman Almen, M., Edstam, M. M., Fredriksson, R. & Schioth, H. B. Independent '
        'HHsearch, Needleman-Wunsch-Based, and Motif Analyses Reveal the Overall Hierarchy for Most of the G '
        'Protein-Coupled Receptor Families. Molecular Biology and Evolution 28, 2471-2480 (2011).',
        '10.1093/molbev/msr061'),
    'Krishnan et al. 2014 (nematode)': (
        'Krishnan, A., Almén, M. S., Fredriksson, R. & Schiöth, H. B. Insights into the Origin of Nematode '
        'Chemosensory GPCRs: Putative Orthologs of the Srw Family Are Found across Several Phyla of Protostomes. '
        'PLoS ONE 9, e93048 (2014).', '10.1371/journal.pone.0093048'),
    'Krishnan et al. 2014 (sponge)': (
        'Krishnan, A. et al. The GPCR repertoire in the demosponge Amphimedon queenslandica: insights into the GPCR '
        'system at the early divergence of animals. BMC Evolutionary Biology 14 (2014).',
        '10.1186/s12862-014-0270-4'),
    'Grus & Zhang 2009': (
        'Grus, W. E. & Zhang, J. Origin of the Genetic Components of the Vomeronasal System in the Common Ancestor '
        'of all Extant Vertebrates. Molecular Biology and Evolution 26, 407-419 (2009).', '10.1093/molbev/msn262'),
    'Cardoso et al. 2014': (
        'Cardoso, J. C. R., Félix, R. C. & Power, D. M. Nematode and Arthropod Genomes Provide New Insights into '
        'the Evolution of Class 2 B1 GPCRs. PLoS ONE 9, e92220 (2014).', '10.1371/journal.pone.0092220'),
    'Prabhu & Eichinger 2006': (
        'Prabhu, Y. & Eichinger, L. The Dictyostelium repertoire of seven transmembrane domain receptors. European '
        'Journal of Cell Biology 85, 937-946 (2006).', '10.1016/j.ejcb.2006.04.003'),
    'Kowatschew & Korsching 2022': (
        'Kowatschew, D. & Korsching, S. I. Lamprey possess both V1R and V2R olfactory receptors, but only V1Rs are '
        'expressed in olfactory sensory neurons. Chemical Senses 47 (2022).', '10.1093/chemse/bjac007'),
    'Liu et al. 2026': (
        'Liu, Z., Salamov, A. & Grigoriev, I. V. Identification and Classification of Fungal GPCR Gene Families. '
        'Journal of Fungi 12, 30 (2026).', '10.3390/jof12010030'),
    'Fernandez-Figueroa et al. 2026': (
        'Fernandez-Figueroa, V., Quercia-Raty, C. A., Gallastegui-Ulloa, J., Robeson, L. & Brauchi, S. E. Canonical '
        'G-protein coupled receptors of vascular plants. Plant Physiology and Biochemistry 236, 111444 (2026).',
        '10.1016/j.plaphy.2026.111444'),
    'Gotkhindikar et al. 2025': (
        'Gotkhindikar, A., Chakravorty, D., Sengupta, D., Joshi, M. & Assmann, S. M. Is GCR1 the GPR157 of plants? '
        'Plant Physiology 197 (2025).', '10.1093/plphys/kiaf057'),
    'Niimura 2009': (
        'Niimura, Y. On the Origin and Evolution of Vertebrate Olfactory Receptor Genes: Comparative Genome '
        'Analysis Among 23 Chordate Species. Genome Biology and Evolution 1, 34-44 (2009).', '10.1093/gbe/evp003'),
}

# "assigned via" of Table S3a, shortened in the rows: m, direct match (a protein of ours in the same species or
# genus, >= 0.9 identity); i, loose match (only the best MMseqs2 hit, an indicator); '', no hit
VIA = {'matched protein': 'm', 'best MMseqs2 hit (indicator only)': 'i', '-': '', '': ''}


class Archive:
    """The Zenodo archive, as its zip file or as the unpacked folder."""

    def __init__(self, path: Path):
        self.zip = zipfile.ZipFile(path) if path.is_file() else None
        self.dir = path
        if self.zip:
            tops = {n.split('/', 1)[0] for n in self.zip.namelist()}
            self.prefix = 'zenodo_data/' if 'zenodo_data' in tops else ''
        else:
            self.prefix = ''
            if (path / 'zenodo_data').is_dir():
                self.dir = path / 'zenodo_data'

    def open(self, name: str):
        raw = self.zip.open(self.prefix + name) if self.zip else open(self.dir / name, 'rb')
        if name.endswith('.gz'):
            raw = gzip.open(raw)
        return io.TextIOWrapper(raw, encoding='utf-8', newline='')

    def tsv(self, name: str):
        with self.open(name) as f:
            return list(csv.DictReader(f, delimiter='\t'))


def read_taxdump(archive: Archive):
    parent, rank = {}, {}
    with archive.open(NODES) as f:
        for line in f:
            p = line.split('\t|\t')
            parent[int(p[0])] = int(p[1])
            rank[int(p[0])] = p[2]
    scientific, common, by_name = {}, {}, collections.defaultdict(set)
    with archive.open(NAMES) as f:
        for line in f:
            p = line.rstrip('\t|\n').split('\t|\t')
            tid, name, cls = int(p[0]), p[1], p[3]
            if cls == 'scientific name':
                scientific[tid] = name
            elif cls == 'genbank common name' or (cls == 'common name' and tid not in common):
                common[tid] = name
            if cls in ('scientific name', 'synonym', 'equivalent name', 'genbank synonym', 'includes',
                       'authority', 'type material'):
                by_name[name.lower()].add(tid)
    return parent, rank, scientific, common, by_name


def ncbi_path(tid: int, parent: dict) -> list[int]:
    path = [tid]
    while path[-1] in parent and parent[path[-1]] != path[-1]:
        path.append(parent[path[-1]])
    return path[::-1]


def slug(name: str) -> str:
    return 'lit-' + re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--archive', required=True, type=Path, help='GPCR_Superfamily_data.zip or its unpacked folder')
    ap.add_argument('--species-dir', required=True, type=Path, help='public/species of this site')
    ap.add_argument('--out', required=True, type=Path, help='public/species/literature')
    args = ap.parse_args()
    archive = Archive(args.archive)

    s3a = archive.tsv(S3A)
    seqs = archive.tsv(SEQUENCES)
    if len(s3a) != len(seqs) or any((a['study'], a['receptor_id']) != (b['study'], b['id']) for a, b in zip(s3a, seqs)):
        sys.exit('Table S3a and literature_sequences.tsv do not list the same rows in the same order')
    unresolved = {r['genome_as_reported']: r for r in archive.tsv(UNRESOLVED)}
    proxies = {(r['study'], r['our_genome']): r['genome_as_reported'] for r in archive.tsv(PROXIES)}
    best_identity = {}                                # (MMseqs2 query, best hit) -> identity over the alignment
    for name in BEST_HITS:
        for r in archive.tsv(name):
            if r['best_hit'] and r['best_fident']:
                best_identity[(r['query_id'], r['best_hit'])] = r['best_fident']
            # Table S3a may give the best hit among our GPCRs instead of the best hit overall
            if r.get('best_gpcr_hit') and r.get('best_gpcr_fident'):
                best_identity.setdefault((r['query_id'], r['best_gpcr_hit']), r['best_gpcr_fident'])
    # the rest from the raw outputs: query (its ID before the first |), target, description, pident, fident, ...
    # a sequence submitted more than once has several query IDs ("LITU00008,LITU27678"); any may hold its best hit
    wanted = {(q, a['best hit (loose match)']) for a in s3a
              if VIA.get(a['assigned via']) == 'i' and not a['identity_over_longer']
              for q in a['step2_mmseqs2_query'].split(',')} - set(best_identity)
    for name in RAW_HITS:
        if not wanted:
            break
        with archive.open(name) as f:
            for line in f:
                p = line.split('\t', 5)
                key = (p[0].split('|', 1)[0], p[1])
                if key in wanted:
                    best_identity[key] = p[4]
                    wanted.discard(key)

    print(f'{len(s3a)} literature rows', file=sys.stderr)

    # our species: names, Figure 2 lineages and taxonomy paths (with the groupings we added)
    search = json.loads((args.species_dir / 'search.json').read_text(encoding='utf-8'))
    ours = {s[0] for s in search}
    our_names = {s[1]: s[0] for s in search}
    index = json.loads((args.species_dir / 'index.json').read_text(encoding='utf-8'))
    lineage_of = {s['taxID']: (s['lineage'], s['sublineage']) for s in index['species']}
    prefix_at = {}                                    # NCBI node -> our taxonomy path down to it
    lineages_at = collections.defaultdict(collections.Counter)   # NCBI node -> lineages of our genomes below
    final_family = {}                                 # accession -> its final family, for the final members of ours
    removed_family = {}                               # accession -> (the family clade it was found in, the filter
                                                      # that removed it: '7tm' or 'topology')
    for tid in ours:
        genome = json.loads((args.species_dir / 'species' / f'{tid}.json').read_text(encoding='utf-8'))
        for r in genome['gpcr']:
            if r[4] in ('kept', 'dikarya'):
                final_family[r[0]] = r[5]
            elif r[4] in ('core', 'topology'):
                removed_family.setdefault(r[0], (r[1], '7tm' if r[4] == 'core' else 'topology'))
        tax = genome['taxonomy']
        for i, node in enumerate(tax):
            if node[0] > 0:
                prefix_at.setdefault(node[0], tax[:i + 1])
                lineages_at[node[0]][lineage_of[tid]] += 1

    # accession -> the family searches that retrieved it, from each search's list of hits
    found_by = collections.defaultdict(list)
    names = archive.zip.namelist() if archive.zip else [
        p.relative_to(archive.dir).as_posix() for p in (archive.dir / '01_homology_search').rglob('*') if p.is_file()]
    for folder, key in SEARCHES.items():
        lists = [n for n in names if n.startswith(f'{archive.prefix}01_homology_search/{folder}/') and '_headers' in n]
        if len(lists) != 1:
            sys.exit(f'expected one list of hits for the {folder} search, found {lists}')
        with archive.open(lists[0][len(archive.prefix):]) as f:
            for line in f:
                acc = line.strip().split('|')[1] if '|' in line else line.strip()
                if acc and key not in found_by[acc]:
                    found_by[acc].append(key)

    print('reading the NCBI taxdump', file=sys.stderr)
    parent, rank, scientific, common, by_name = read_taxdump(archive)

    # a genome name of the studies -> our taxIDs, from the rows the comparison matched to a protein of ours
    genome_taxids = collections.defaultdict(set)
    for a, b in zip(s3a, seqs):
        if b['our_taxid']:
            genome_taxids[a['genome']].add(b['our_taxid'])

    def our_taxids(genome: str) -> set[str]:
        if genome in genome_taxids:
            return genome_taxids[genome]
        if genome in our_names:
            return {our_names[genome]}
        strains = {t for n, t in our_names.items() if n.startswith(genome + ' ')}
        return strains

    report = collections.Counter()
    manual_used, unplaced = set(), collections.Counter()
    overrides_used = collections.Counter()

    def resolve(name: str):
        """A genome outside our set -> (taxID, how): species-level NCBI node, else its genus, else none."""
        u = unresolved.get(name)
        if u:
            m = re.match(r'species taxID (\d+)', u['ncbi'])
            if m:
                return int(m.group(1)), 'ncbi'
        tries = [MANUAL_NAMES.get(name, name)]
        if name in MANUAL_NAMES:
            manual_used.add(name)
        base = re.sub(r'\s*\(.*$', '', tries[0]).strip()
        words = base.split()
        tries += [base] + [' '.join(words[:k]) for k in range(len(words) - 1, 1, -1)]
        for t in tries:
            hits = [x for x in by_name.get(t.lower(), ()) if x in rank]
            if len(hits) == 1:
                return hits[0], 'ncbi'
        if words:
            genera = [x for x in by_name.get(words[0].lower(), ()) if rank.get(x) == 'genus']
            if len(genera) == 1:
                return genera[0], 'genus'
        return None, 'none'

    pages = {}

    def page(key: str, **meta):
        if key not in pages:
            pages[key] = {'key': key, 'rows': [], 'reported': collections.Counter(), **meta}
        return pages[key]

    studies = []
    study_ix = {}
    for a, b in zip(s3a, seqs):
        st = a['study']
        if st not in study_ix:
            study_ix[st] = len(studies)
            if st not in CITATIONS:
                print(f'warning: no citation for study {st!r}', file=sys.stderr)
            citation, doi = CITATIONS.get(st, ('', ''))
            studies.append({'short': st, 'sources': [], 'citation': citation, 'doi': doi})
        if a['sequence_source'] and a['sequence_source'] not in studies[study_ix[st]]['sources']:
            studies[study_ix[st]]['sources'].append(a['sequence_source'])

        genome = a['genome']
        # Our family: the final family of our protein (the direct match, else the best hit of a loose match); for a
        # protein our filters removed, the family clade it was found in, marked as removed. Table S3a gives "none
        # (best hit in no family of ours)" for every loose match, also where the hit is a final member of ours, so
        # its "assigned family" is used only for direct matches.
        via = VIA.get(a['assigned via'], a['assigned via'])
        protein = a['matched_protein'] if via == 'm' else a['best hit (loose match)'] if via == 'i' else ''
        family = '' if via != 'm' or a['assigned family'].startswith('none') else a['assigned family']
        family = family or final_family.get(protein, '')
        # the step of ours that our protein passed or stopped at: passed (a final member), 7tm or topology
        # (removed by that filter; the family is then the clade's), extraction (found by a family search but in
        # none of our family clades), search (found by none of our family searches), '' (no protein of ours)
        if not protein:
            step = ''
        elif protein in final_family or family:
            step = 'passed'
        elif protein in removed_family:
            family, step = removed_family[protein]
        elif protein in found_by:
            step = 'extraction'
        else:
            step = 'search'
        report[f"{'direct' if via == 'm' else 'loose' if via == 'i' else 'no'} matches, step {step or '-'}"] += 1
        row = [
            study_ix[st],
            a['study_family'],
            a['families corresponding to study label'],
            a['receptor_id'],
            a['matched_protein'] or '',
            family,
            via,
            a['best hit (loose match)'] or '',
            # direct match: identity over the longer sequence (Table S3a); loose match: MMseqs2 identity of the best hit
            a['identity_over_longer'] or (next((best_identity[(q, protein)] for q in a['step2_mmseqs2_query'].split(',')
                                                if (q, protein) in best_identity), '') if via == 'i' else ''),
            a['evalue'] or '',
            a['query_coverage'] or '',
            a['outcome'],
            a['explanation'],
            '',          # note: how the row came to this page, when it is not plain
            step,        # the step of ours our protein passed or stopped at (see above)
            # for a protein a family search found but no family clade took (extraction): the searches that found
            # it, from their lists of hits, e.g. "classC" or "Nematode,classC"
            ','.join(found_by[protein]) if step == 'extraction' else '',
        ]
        if a['genome_in_our_set'] == 'sister genome':
            row[13] = f"reported for {proxies.get((st, genome), 'a sister genome')}; compared with this genome (same genus)"

        if a['genome_in_our_set'] in ('yes', 'sister genome'):
            tids = {b['our_taxid']} if b['our_taxid'] else our_taxids(genome)
            if not tids:
                unplaced[genome] += 1
                continue
            if len(tids) > 1:
                row[13] = row[13] or f'reported for {genome}; shown on each of our {len(tids)} proteomes of it'
            for t in sorted(tids):
                p = page(t, ours=True)
                p['rows'].append(row)
                p['reported'][genome] += 1
            report['in our set'] += 1
            continue

        if not genome:
            unplaced['(no genome given)'] += 1
            continue
        override = TAXON_OVERRIDES.get(genome)
        if isinstance(override, dict):
            override = next((v for k, v in override.items() if a['receptor_id'].startswith(k)), None)
            if override is None:
                sys.exit(f'no override covers {a["receptor_id"]} of {genome}')
        if override:
            # the study's name, its own page; the NCBI taxon only for the lineage
            tid, note, name = override[0], override[1], (override[2] if len(override) > 2 else genome)
            if tid not in rank:
                sys.exit(f'override taxID {tid} for {genome} is not in the taxdump')
            # lineage down to a species (or a strain below it), a genus or a higher group
            how = ('ncbi' if any(rank.get(x) == 'species' for x in ncbi_path(tid, parent))
                   else 'genus' if rank[tid] == 'genus' else 'higher')
            overrides_used[genome] += 1
            if name != genome:
                row[13] = row[13] or f'reported as {genome}'
            p = page(slug(name), ours=False, how=how, taxid=tid, name=name, placement=note)
            report['literature-only, placed by hand'] += 1
            p['rows'].append(row)
            p['reported'][genome] += 1
            continue
        tid, how = resolve(genome)
        if genome in MANUAL_NAMES and MANUAL_NAMES[genome] != genome:
            row[13] = row[13] or f'reported as {genome}'
        if tid is not None and str(tid) in ours:
            p = page(str(tid), ours=True)
            row[13] = f'reported as {genome}'
            report['outside our set by name, resolved to one of our proteomes'] += 1
        elif how == 'ncbi':
            p = page(str(tid), ours=False, how='ncbi', taxid=tid)
            report['literature-only, NCBI species'] += 1
        else:
            p = page(slug(genome), ours=False, how=how, taxid=tid, name=genome)
            report[f'literature-only, resolved to {how}'] += 1
        p['rows'].append(row)
        p['reported'][genome] += 1

    # taxonomy of the literature-only genomes, in our form (with our added groupings above the nearest node of ours)
    def taxonomy(tid: int):
        path = ncbi_path(tid, parent)
        for i in range(len(path) - 1, -1, -1):
            if path[i] in prefix_at:
                below = [[x, scientific.get(x, str(x)), rank.get(x, '')] for x in path[i + 1:]]
                (lin, sub), _ = lineages_at[path[i]].most_common(1)[0]
                return prefix_at[path[i]] + below, lin, sub
        return [[x, scientific.get(x, str(x)), rank.get(x, '')] for x in path if x != 1], '', ''

    out = args.out
    (out / 'genomes').mkdir(parents=True, exist_ok=True)
    for old in (out / 'genomes').glob('*.json'):
        old.unlink()
    genomes_index, search_out = {}, []
    for key, p in sorted(pages.items()):
        doc = {'key': key, 'inOurSet': p['ours'], 'reported': sorted(p['reported'])}
        if p['ours']:
            doc['taxID'] = key
            doc['name'] = next(s[1] for s in search if s[0] == key)
        else:
            tid = p.get('taxid')
            tax, lin, sub = taxonomy(tid) if tid else ([], '', '')
            # a page placed by hand keeps the study's name; its taxonomy is that of the NCBI taxon it was placed at
            by_ncbi = p['how'] == 'ncbi' and 'placement' not in p
            doc.update({
                'taxID': str(tid) if by_ncbi else '',
                'name': scientific[tid] if by_ncbi else p['name'],
                'common': common.get(tid, '') if by_ncbi else '',
                'resolution': p['how'],
                'lineage': lin, 'sublineage': sub, 'taxonomy': tax,
            })
            if 'placement' in p:
                doc['placement'] = p['placement']
            search_out.append([key, doc['name'], doc['common'], lin, len(p['rows']), 1])
        doc['rows'] = p['rows']
        (out / 'genomes' / f'{key}.json').write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')),
                                                     encoding='utf-8')
        genomes_index[key] = [doc['name'], len(p['rows']), 1 if p['ours'] else 0]

    (out / 'index.json').write_text(json.dumps({
        'source': 'Supplementary Table S3a (GPCR superfamily paper, Zenodo archive)',
        'rowFields': ['study', 'their_family', 'our_families_for_their_label', 'their_id', 'our_accession',
                      'our_family', 'match', 'best_hit', 'identity', 'evalue', 'coverage', 'outcome',
                      'explanation', 'note', 'our_step', 'found_by_searches'],
        'studies': studies,
        'genomes': genomes_index,
    }, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (out / 'search.json').write_text(json.dumps(sorted(search_out, key=lambda s: s[1]), ensure_ascii=False,
                                                separators=(',', ':')), encoding='utf-8')

    ours_n = sum(1 for p in pages.values() if p['ours'])
    print(f'{len(pages)} genomes with literature rows: {ours_n} of ours, {len(pages) - ours_n} literature-only',
          file=sys.stderr)
    for k, v in report.most_common():
        print(f'  {v:6} rows {k}', file=sys.stderr)
    for k, v in collections.Counter(p.get('how') for p in pages.values() if not p['ours']).items():
        print(f'  literature-only genomes resolved to {k}: {v}', file=sys.stderr)
    if manual_used:
        print('  abbreviations written out by hand: ' + ', '.join(f'{k} -> {MANUAL_NAMES[k]}' for k in sorted(manual_used)),
              file=sys.stderr)
    print(f'  genomes placed by hand (TAXON_OVERRIDES): {len(overrides_used)} names, '
          f'{sum(overrides_used.values())} rows', file=sys.stderr)
    for name in sorted(set(TAXON_OVERRIDES) - set(overrides_used)):
        print(f'  warning: override not used, no literature-only rows for {name!r}', file=sys.stderr)
    if unplaced:
        print(f'  rows not placed: {sum(unplaced.values())} ({dict(unplaced)})', file=sys.stderr)


if __name__ == '__main__':
    main()
