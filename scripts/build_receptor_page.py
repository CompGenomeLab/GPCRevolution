"""Build the data files of a new human receptor page from the ortholog pipeline results.

The GPCRdb numbers, regions and snake plot come from one of three places:
- GPCRdb itself, for the receptors it covers (no --sources);
- a table and a plot made for the receptor (--numbers and --plot, from vote_gpcrdb_numbers.py and draw_snake_plot.py);
- similar human receptors that already have a page (--sources, most similar first), for the others. Numbers and
  regions are copied across a pairwise alignment, and the snake plot is the one of the first source with its residues
  replaced. The segments of the first source must have the same lengths; only its N-terminus may be longer.

Examples, from the repository root:
    python scripts/build_receptor_page.py --results ortholog_pipeline/ortholog_results.zip --gene VN1R1 \
        --name "Vomeronasal type-1 receptor 1" --class Vomeronasal1 --release 2025_02
    python scripts/build_receptor_page.py --results ortholog_pipeline/ortholog_results.zip --gene OR9H1 \
        --name "Olfactory receptor 9H1" --class Olfactory --release 2025_02 --sources O5AP2 O5AR1 --note "..."

    python scripts/build_receptor_page.py --results ortholog_pipeline/ortholog_results.zip --gene TAS2R2 \
        --name "Taste receptor type 2 member 2" --class T --release 2025_02 --numbers ortholog_pipeline/TA2R2_numbers.tsv \
        --plot ortholog_pipeline/TA2R2_snakeplot.html --columns-of TA2R7 --note "..."

With --first-tree, for receptors with too few sequences for the second tree, the sequences named are taken from the
first alignment and the first tree of the pipeline.

Writes the alignment, tree, conservation file and snake plot in public/, adds the receptor to the human alignment of
its family (except for receptors that GPCRdb covers), and adds it to receptors.json and manual_curation.json. Running it again replaces the
receptor.
"""
import argparse
import collections
import csv
import datetime
import itertools
import json
import re
import sys
import urllib.request
import zipfile
from html import escape
from html.parser import HTMLParser
from pathlib import Path

from Bio import Align
from Bio.Align import substitution_matrices
from ete3 import NCBITaxa, Tree

PUBLIC = Path('public')
GPCRDB = 'https://gpcrdb.org/services'
# Amino acids counted with the most frequent one (BLOSUM80 score above 1, see the FAQ).
SIMILAR = {'I': 'V', 'V': 'I', 'L': 'M', 'M': 'L', 'K': 'R', 'R': 'K', 'E': 'Q', 'Q': 'E',
           'Y': 'HWF', 'F': 'Y', 'H': 'Y', 'W': 'Y'}
ELEMENT = re.compile(r'<(circle|text|rect|path|line)\b[^>]*>.*?</\1>', re.S)


def parse_fasta(text):
    sequences, name = {}, None
    for line in text.splitlines():
        if line.startswith('>'):
            name = line[1:].strip()
            sequences[name] = ''
        else:
            sequences[name] += line.strip()
    return sequences


def write(path, text):
    """The files of the receptor pages have Windows line ends."""
    path.write_text(text, encoding='utf-8', newline='\r\n')


def fasta_record(name, sequence, width=60):
    return f'>{name}\n' + ''.join(f'{sequence[i:i + width]}\n' for i in range(0, len(sequence), width))


def read_source(gene):
    with open(PUBLIC / 'conservation_files' / f'{gene}_conservation.txt', encoding='utf-8') as handle:
        rows = list(csv.DictReader(handle, delimiter='\t'))
    if [int(row['residue_number']) for row in rows] != list(range(1, len(rows) + 1)):
        sys.exit(f'{gene}: the conservation file skips residues')
    return rows


def align(sequence, other):
    """-> {position in sequence: position in other}, from 0"""
    aligner = Align.PairwiseAligner(mode='global')
    aligner.substitution_matrix = substitution_matrices.load('BLOSUM62')
    aligner.open_gap_score, aligner.extend_gap_score, aligner.end_gap_score = -11, -1, -0.5
    blocks = zip(*aligner.align(sequence, other)[0].aligned)
    return {a + i: b + i for (a, end), (b, _) in blocks for i in range(end - a)}


def conservation(column):
    """-> (percentage, amino acids counted) as described in the FAQ"""
    counts = collections.Counter(column)
    top = counts.most_common(1)[0][0]
    if top == '-':
        return 0.0, '-'
    group = [top] + [aa for aa in SIMILAR.get(top, '') if counts[aa]]
    return round(100 * sum(counts[aa] for aa in group) / (len(column) - counts['-']), 2), '/'.join(group)


def last_common_ancestor(taxa):
    ncbi = NCBITaxa()
    shared = [level[0] for level in zip(*(ncbi.get_lineage(int(tax)) for tax in taxa)) if len(set(level)) == 1]
    return ncbi.get_taxid_translator([shared[-1]])[shared[-1]]


def segments(regions):
    return [(region, len(list(group))) for region, group in itertools.groupby(regions)]


def snake_plot(gene, sequence, template, offset):
    """The plot of template with the residues of gene; residue n of gene is residue n + offset of template.

    The N-terminus is drawn from TM1 outwards, so a shorter one is the same drawing without its first residues.
    """
    def relabel(match):
        element = match[0]
        found = re.search(r'\bid="(\d+)(t?)"', element)
        if not found:
            return element
        position = int(found[1]) - offset
        if position < 1:
            return ''
        aa = sequence[position - 1]
        element = element.replace(found[0], f'id="{position}{found[2]}"')
        element = re.sub(r'(title=")[A-Z]\d+ ', rf'\g<1>{aa}{position} ', element)
        return re.sub(r'> [A-Z] </text>', f'> {aa} </text>', element)

    text = (PUBLIC / 'snakeplots' / f'{template}_snakeplot.html').read_text(encoding='utf-8')
    return ELEMENT.sub(relabel, text).replace(f'{template} Snake Plot', f'{gene} Snake Plot')


def check_plot(plot, sequence, regions, left_out=()):
    """Stop unless the plot shows every residue of the receptor, with its letter and region, and no others."""
    expected = {i + 1: (aa, region) for i, (aa, region) in enumerate(zip(sequence, regions)) if i not in left_out}
    circles = {int(m[2]): (m[3], m[1].split()[0]) for m in
               re.finditer(r'<circle class="([^"]+)"[^>]*?\bid="(\d+)"[^>]*?\btitle="([A-Z])', plot)}
    letters = {int(m[1]): m[2] for m in re.finditer(r'<text[^>]*?\bid="(\d+)t"[^>]*> ([A-Z]) </text>', plot)}
    if circles != expected or letters != {i: aa for i, (aa, _) in expected.items()}:
        sys.exit('The snake plot does not show the residues of the receptor')


def gpcrdb(path):
    with urllib.request.urlopen(f'{GPCRDB}/{path}/', timeout=60) as response:
        return json.load(response)


class PlotCleaner(HTMLParser):
    """Rewrites a GPCRdb snake plot as the plots of the site: the SVG only, with the loops drawn in full (GPCRdb also
    holds a collapsed copy of each loop, class "short") and without the notice icon (the circle without a number)."""

    def __init__(self):
        super().__init__()
        self.out, self.skip, self.inside = [], None, False

    def handle_starttag(self, tag, attrs, closed=False):
        attrs = dict(attrs)
        self.inside = self.inside or tag == 'svg'
        if not self.inside or self.skip:
            return
        if 'short' in attrs.get('class', '').split() or attrs.get('title', '').startswith('Transmembrane helix align'):
            self.skip = None if closed else tag
            return
        self.out.append(f'<{tag} ' + ' '.join(f'{k}="{escape(v or "", quote=False)}"' if '"' not in (v or '') else
                                              f"{k}='{v}'" for k, v in sorted(attrs.items())) + '>')
        if closed:
            self.out.append(f'</{tag}>')

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs, closed=True)

    def handle_data(self, data):
        if self.inside and not self.skip:
            self.out.append(data)

    def handle_endtag(self, tag):
        if self.inside and not self.skip:
            self.out.append(f'</{tag}>\n')
        if self.skip == tag:
            self.skip = None
        if tag == 'svg':
            self.inside = False


def plot_page(gene, drawing):
    cleaner = PlotCleaner()
    cleaner.feed(drawing)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>{gene} Snake Plot</title>
</head>
<body>

<h2 style="font-family: Arial, sans-serif;">{gene} Snake Plot</h2>
<div id="snakeplot-container">
  {''.join(cleaner.out).strip()}
</div>
</body>
</html>
"""


def gpcrdb_numbers(entry, sequence):
    """-> (GPCRdb number or residue number, region) of every residue"""
    residues = gpcrdb(f'residues/extended/{entry.lower()}')
    if ''.join(residue['amino_acid'] for residue in residues) != sequence:
        sys.exit(f'GPCRdb has another sequence for {entry}')
    numbers = []
    for residue in residues:
        label = residue['display_generic_number']            # 1.50x50
        numbers.append(re.sub(r'\.\d+x', 'x', label) if label else str(residue['sequence_number']))
    return numbers, [residue['protein_segment'] for residue in residues]


def columns_by_number(numbers, columns, width):
    """-> {residue: column}. Residues with a GPCRdb number take its column. The others fill the columns in between,
    one half from each side, so that the gap is in the middle of the loop."""
    placed = {i: columns[number] for i, number in enumerate(numbers) if 'x' in number and number in columns}
    known = [-1, *placed, len(numbers)]
    edges = {-1: -1, len(numbers): width, **placed}
    for left, right in zip(known, known[1:]):
        between, room = right - left - 1, edges[right] - edges[left] - 1
        if between > room:
            sys.exit(f'No room for residues {left + 2} to {right} in the family alignment')
        half = between if right == len(numbers) else 0 if left == -1 else (between + 1) // 2
        for k in range(between):
            placed[left + 1 + k] = edges[left] + 1 + k if k < half else edges[right] - between + k
    return placed


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--results', required=True, help='zip of the pipeline results')
    parser.add_argument('--gene', required=True, help='name in the pipeline results')
    parser.add_argument('--name', required=True, help='protein name shown on the page')
    parser.add_argument('--class', dest='family', required=True, help='class key in receptors.json')
    parser.add_argument('--release', required=True, help='UniProt release of the orthologs')
    parser.add_argument('--sources', nargs='+', default=[], help='similar receptors, most similar first')
    parser.add_argument('--numbers', help='table with residue_number, aa, region and gpcrdb')
    parser.add_argument('--plot', help='snake plot of the receptor, with --numbers')
    parser.add_argument('--columns-of', help='with --numbers, the receptor whose columns the numbers take in the human '
                                             'alignment of the family')
    parser.add_argument('--first-tree', nargs='+', metavar='ACCESSION', help='see above; the human receptor first')
    parser.add_argument('--note', help='note for manual_curation.json, with the date of the GPCRdb data')
    args = parser.parse_args()

    with zipfile.ZipFile(args.results) as archive:
        def result(suffix):
            return archive.read(f'receptors/{args.gene}/{args.gene}{suffix}').decode('utf-8')
        if args.first_tree:
            hits = parse_fasta(result('_fftns.fasta'))
            names = [next(name for name in hits if name.split('|')[1] == acc) for acc in args.first_tree]
            kept = [column for column in zip(*(hits[name] for name in names)) if set(column) != {'-'}]
            alignment = dict(zip(names, (''.join(row) for row in zip(*kept))))
            pruned = Tree(result('_first.tree'))
            pruned.prune(names, preserve_branch_length=True)
            newick = pruned.write(format=5)
        else:
            alignment = parse_fasta(result('_orthologs_MSA.fasta'))
            newick = result('_orthologs.nwk')
        # The labels of the inner nodes are placeholders (always 1), not support values.
        tree = re.sub(r'\)1:', '):', re.sub(r'\)1;', ');', newick.strip()))

    human = next(iter(alignment))
    _, accession, entry, taxon = human.split('|')
    if taxon != '9606':
        sys.exit('The first sequence of the alignment is not human')
    gene = entry.removesuffix('_HUMAN')
    sequence = alignment[human].replace('-', '')

    disagree = []
    if args.sources:
        sources = {source: read_source(source) for source in args.sources}
        maps = {source: align(sequence, ''.join(row['aa'] for row in rows)) for source, rows in sources.items()}
        first = args.sources[0]
        offsets = {b - a for a, b in maps[first].items()}
        if len(offsets) != 1 or len(maps[first]) != len(sequence):
            sys.exit(f'The alignment to {first} has gaps inside the receptor')
        offset = offsets.pop()
        if len(sequence) + offset != len(sources[first]):
            sys.exit(f'{first} has a C-terminus of a different length')
        numbers, regions = [], []
        for i in range(len(sequence)):
            row = sources[first][i + offset]
            numbers.append(row['gpcrdb'] if 'x' in row['gpcrdb'] else str(i + 1))
            regions.append(row['region'])
            for source in args.sources[1:]:
                j = maps[source].get(i)
                other = sources[source][j]['gpcrdb'] if j is not None else 'gap'
                if ('x' in row['gpcrdb'] or 'x' in other) and other != row['gpcrdb']:
                    disagree.append(f'{sequence[i]}{i + 1}: {first} {row["gpcrdb"]}, {source} {other}')
        plot = snake_plot(gene, sequence, first, offset)
    elif args.numbers:
        with open(args.numbers, encoding='utf-8') as handle:
            table = list(csv.DictReader(handle, delimiter='\t'))
        if ''.join(row['aa'] for row in table) != sequence:
            sys.exit(f'{args.numbers} has another sequence')
        numbers, regions = [row['gpcrdb'] for row in table], [row['region'] for row in table]
        plot = Path(args.plot).read_text(encoding='utf-8')
    else:
        numbers, regions = gpcrdb_numbers(entry, sequence)
        plot = plot_page(gene, ''.join(gpcrdb(f'plot/snake/{entry.lower()}')))
    check_plot(plot, sequence, regions)

    columns = [c for c, aa in enumerate(alignment[human]) if aa != '-']
    lines = ['residue_number\tconservation\tconserved_aa\taa\tregion\tgpcrdb']
    for i, c in enumerate(columns):
        percentage, group = conservation([row[c] for row in alignment.values()])
        lines.append(f'{i + 1}\t{percentage}\t{group}\t{sequence[i]}\t{regions[i]}\t{numbers[i]}')

    # human alignment of the family: the receptor takes the columns of its first source, or of --columns-of
    template = args.sources[0] if args.sources else args.columns_of
    if template:
        family_path = PUBLIC / 'alignments' / f'class{args.family}_humans_MSA.fasta'
        family_text = family_path.read_text(encoding='utf-8')
        family_text = re.sub(rf'^>sp\|{accession}\|[^>]*', '', family_text, flags=re.M)   # from an earlier run
        family = parse_fasta(family_text)
        source_row = next(row for name, row in family.items() if name.split('|')[2] == f'{template}_HUMAN')
        source_columns = [c for c, aa in enumerate(source_row) if aa != '-']
        source = read_source(template)
        if source_row.replace('-', '') != ''.join(row['aa'] for row in source):
            sys.exit(f'{template} differs between {family_path.name} and its conservation file')
        if args.sources:
            placed = {i: source_columns[i + offset] for i in range(len(sequence))}
        else:
            placed = columns_by_number(numbers, {row['gpcrdb']: c for row, c in zip(source, source_columns)},
                                       len(source_row))
        new_row = ['-'] * len(source_row)
        for i, c in placed.items():
            new_row[c] = sequence[i]
        if ''.join(new_row).replace('-', '') != sequence:
            sys.exit('The row of the family alignment does not hold the sequence')
        family_text = family_text.rstrip('\n') + '\n' + fasta_record(
            f'sp|{accession}|{entry}|9606/1-{len(sequence)}', ''.join(new_row), width=len(family_text.splitlines()[1]))

    receptors_path = PUBLIC / 'receptors.json'
    receptors = [r for r in json.loads(receptors_path.read_text(encoding='utf-8')) if r['geneName'] != gene]
    record = {
        'geneName': gene, 'class': args.family, 'numOrthologs': len(alignment),
        'lca': last_common_ancestor({name.split('|')[-1] for name in alignment}),
        'tree': f'receptor_trees/{gene}_orthologs_tree.nwk', 'alignment': f'alignments/{gene}_orthologs_MSA.fasta',
        'gpcrdbId': entry.lower(), 'accession': accession, 'conservationFile': f'conservation_files/{gene}_conservation.txt',
        'snakePlot': f'snakeplots/{gene}_snakeplot.html', 'name': args.name, 'release': args.release,
    }
    place = next((i for i, r in enumerate(receptors) if r['geneName'] > gene), len(receptors))
    receptors.insert(place, record)

    curation_path = PUBLIC / 'manual_curation.json'
    curation = json.loads(curation_path.read_text(encoding='utf-8'))
    entries = [r for r in curation['receptors'] if r['geneName'] != gene]
    place = next((i for i, r in enumerate(entries) if r['geneName'] > gene), len(entries))
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    entries.insert(place, {'geneName': gene, 'class': args.family, 'curated': False, 'maskedSequenceHeaders': [],
                           'curationNote': args.note, 'updatedAt': now})
    curation.update(receptors=entries, totalReceptors=len(entries), curatedCount=sum(r['curated'] for r in entries))

    write(PUBLIC / record['alignment'], ''.join(fasta_record(*item) for item in alignment.items()))
    write(PUBLIC / record['tree'], tree)
    write(PUBLIC / record['conservationFile'], '\n'.join(lines) + '\n')
    write(PUBLIC / record['snakePlot'], plot)
    if template:
        write(family_path, family_text)
    write(receptors_path, json.dumps(receptors, indent=2, ensure_ascii=False))
    curation_path.write_text(json.dumps(curation, indent=2, ensure_ascii=False), encoding='utf-8', newline='\n')

    print(f'{gene}: {len(alignment)} sequences, last common ancestor {record["lca"]}')
    print('Segments:', ', '.join(f'{region} {length}' for region, length in segments(regions)))
    print(f'{sum("x" in n for n in numbers)} numbered residues; sources disagree at {len(disagree)}:', *disagree)


if __name__ == '__main__':
    main()
