"""Show the human sequence of the ortholog alignment (UniProt 2021_03) on receptor pages whose conservation file and
snake plot hold a newer UniProt version, as GPCRdb does.

The conservation values are by residue number of the alignment sequence and stay as they are. The regions and GPCRdb
numbers move to the rows of the same residues, found by aligning the two versions, and a last column gives the residue
in UniProt 2025_02 for the tooltips of the page. The file ends with the newer version: the rows of the alignment residues
after it, if any, are calculated from the alignment.
CRFR1 (UniProt 2025_02 shows a shorter isoform) had the alignment sequence in its conservation file already, with numbers on
the wrong residues: its regions and numbers are those of the plot.
The snake plot gets the residues and numbers of the alignment sequence. It is drawn again with GPCRdb's code (see
draw_snake_plot.py) when residues inside the sequence are added or removed. A curation note explains the change.

Example, from the repository root:
    python scripts/use_alignment_sequence.py OPSB LPAR2 T2R42 --gpcrdb-code <folder>
"""
import argparse
import json
import re
import sys

from build_receptor_page import ELEMENT, PUBLIC, align, check_plot, conservation, parse_fasta, read_source
from draw_snake_plot import draw

HEADER = 'residue_number\tconservation\tconserved_aa\taa\tregion\tgpcrdb'
NEWER = 'uniprot_2025_02'
CIRCLE = re.compile(r'<circle class="([^"]+)"[^>]*\btitle="([A-Z])(\d+) ([^"]*)"')


def shifted_plot(plot, sequence, shift):
    """Every residue number + shift, and residues 1 to shift in the line of the first two residues drawn"""
    def element(position, kind):
        return next(m[0] for m in ELEMENT.finditer(plot) if re.search(rf'<{kind}\b[^>]*\bid="{position}t?"', m[0]))

    def relabel(match):
        text = re.sub(r'\bid="(\d+)(t?)"', lambda m: f'id="{int(m[1]) + shift}{m[2]}"', match[0], count=1)
        text = re.sub(r'(title=")([A-Z])(\d+) ', lambda m: f'{m[1]}{m[2]}{int(m[3]) + shift} ', text)
        text = re.sub(r'id="path_(\d+)"', lambda m: f'id="path_{int(m[1]) + shift}"', text)
        return re.sub(r'previous_res="([\d,]+)"', lambda m: 'previous_res="' + ','.join(
            str(int(n) + shift) for n in m[1].split(',')) + '"', text)

    x, y = ([float(re.search(rf'\bc{axis}="([^"]+)"', element(i, 'circle'))[1]) for i in (1, 2)] for axis in 'xy')
    if y[0] != y[1]:
        sys.exit('The first residues are not drawn in a straight line')
    added = []
    for position in range(1, shift + 1):
        for kind in ('circle', 'text'):
            new, aa = element(1, kind), sequence[position - 1]
            place = x[0] + (shift + 1 - position) * (x[0] - x[1])
            new = re.sub(r'\bid="1(t?)"', rf'id="{position}\1"', new)
            new = re.sub(r'(title=")[A-Z]1 ', rf'\g<1>{aa}{position} ', new)
            new = re.sub(r'\b(original_c?x|cx|x)="[^"]+"', rf'\1="{place:g}"', new)
            added.append(re.sub(r'> [A-Z] </text>', f'> {aa} </text>', new))
    first = relabel(re.match(r'.*', element(1, 'circle'), re.S))
    result = ELEMENT.sub(relabel, plot)
    if result.count(first) != 1:
        sys.exit('The first residue was not found')
    return result.replace(first, '\n'.join(added) + '\n' + first)


def replaced_letters(plot, changes):
    """changes: {residue number: amino acid}"""
    def relabel(match):
        found = re.search(r'\bid="(\d+)t?"', match[0])
        if not found or int(found[1]) not in changes:
            return match[0]
        aa = changes[int(found[1])]
        return re.sub(r'> [A-Z] </text>', f'> {aa} </text>', re.sub(r'(title=")[A-Z](\d)', rf'\g<1>{aa}\2', match[0]))

    return ELEMENT.sub(relabel, plot)


def with_residue_ids(plot):
    """GPCRdb gives some loop residues a coordinate as id."""
    return re.sub(r'\bid="-?\d+\.\d+(t?)"([^>]*?\btitle="[A-Z](\d+) )', r'id="\3\1"\2', plot)


def span(numbers):
    return f'residue {numbers[0]}' if len(numbers) == 1 else f'residues {numbers[0]}-{numbers[-1]}'


def curation_note(sequence, newer, pairs, left_out):
    note = (f'This page uses the human sequence of UniProt release 2021_03 ({len(sequence)} residues). The GPCRdb numbers '
            'and the snake plot were adapted to this version. ')
    shift = len(sequence) - len(newer)
    if shift > 0 and sequence.endswith(newer):
        first = f'first {shift} residues' if shift > 1 else 'first residue'
        note += f'UniProt 2025_02 and GPCRdb do not have the {first}, so their residue numbers are {shift} lower.'
    elif len(pairs) == len(sequence) == len(newer):
        changes = [f'{aa}{i + 1} → {newer[i]}{i + 1}' for i, aa in enumerate(sequence) if newer[i] != aa]
        note += f'Differences in UniProt 2025_02 and GPCRdb: {", ".join(changes)}.'
    else:
        note += (f'UniProt 2025_02 and GPCRdb have another version ({len(newer)} residues), so some residues and residue '
                 'numbers differ.')
    note += ' The tooltips of the plots show these differences (2021_03 → 2025_02).'
    if left_out:
        note += (f' The snake plot leaves out {span([i + 1 for i in left_out])}, which are not in UniProt 2025_02 and have no '
                 'GPCRdb number.')
    return note


def convert(gene, family, code):
    alignment = parse_fasta((PUBLIC / 'alignments' / f'{gene}_orthologs_MSA.fasta').read_text(encoding='utf-8'))
    human = next(row for name, row in alignment.items() if f'|{gene}_HUMAN|' in name)
    sequence = human.replace('-', '')
    table_path = PUBLIC / 'conservation_files' / f'{gene}_conservation.txt'
    plot_path = PUBLIC / 'snakeplots' / f'{gene}_snakeplot.html'
    rows, plot = read_source(gene), plot_path.read_text(encoding='utf-8')
    plot = with_residue_ids(plot)
    if NEWER in rows[0]:
        sys.exit(f'{gene}: done already')

    # The newer version: the conservation file, and the plot for the residues after its last row.
    drawn = sorted((int(m[3]), m[2], m[1].split()[0], re.sub(r'\.\d+x', 'x', m[4])) for m in CIRCLE.finditer(plot))
    newer = ''.join(aa for _, aa, _, _ in drawn)
    shown = ''.join(row['aa'] for row in rows)
    if newer.startswith(shown):
        segment = [row['region'] for row in rows] + [region for _, _, region, _ in drawn[len(rows):]]
        number = [row['gpcrdb'] for row in rows] + [label for _, _, _, label in drawn[len(rows):]]
    elif shown == sequence:                     # only the plot holds the newer version
        segment, number = [region for _, _, region, _ in drawn], [label for _, _, _, label in drawn]
    else:
        sys.exit(f'{gene}: the conservation file and the snake plot differ')

    shift = len(sequence) - len(newer)
    pairs = ({i: i - shift for i in range(shift, len(sequence))} if shift > 0 and sequence.endswith(newer) else
             align(sequence, newer))
    regions, numbers, other = [], [], []
    for i in range(len(sequence)):
        j = pairs.get(i)
        if j is not None:
            regions.append(segment[j])
        else:                                   # residues added between a helix and a loop belong to the loop
            following = next((segment[pairs[k]] for k in range(i, len(sequence)) if k in pairs), 'C-term')
            before = regions[-1] if regions else 'N-term'
            regions.append(following if before.startswith('TM') and not following.startswith('TM') else before)
        numbers.append(number[j] if j is not None and 'x' in number[j] else str(i + 1))
        other.append(f'{newer[j]}{j + 1}' if j is not None else '-')

    # Residues without a GPCRdb number cannot be drawn inside a helix.
    left_out = [i for i in range(len(sequence)) if i not in pairs and regions[i].startswith('TM')]

    values = [(row['conservation'], row['conserved_aa']) for row in rows]
    columns = [c for c, aa in enumerate(human) if aa != '-']
    values += [conservation([row[c] for row in alignment.values()]) for c in columns[len(rows):]]
    lines = [f'{HEADER}\t{NEWER}'] + ['\t'.join(map(str, row)) for row in zip(
        range(1, len(sequence) + 1), *zip(*values), sequence, regions, numbers, other)]
    if shift > 0 and sequence.endswith(newer):
        plot = shifted_plot(plot, sequence, shift)
    elif len(pairs) == len(sequence) == len(newer):
        plot = replaced_letters(plot, {i + 1: aa for i, aa in enumerate(sequence) if aa != newer[i]})
    else:
        residues = [dict(residue_number=i + 1, aa=aa, region=region, gpcrdb=label)
                    for i, (aa, region, label) in enumerate(zip(sequence, regions, numbers)) if i not in left_out]
        plot = with_residue_ids(draw(code, residues, gene, family))
    check_plot(plot, sequence, regions, left_out)

    for path, content in ((table_path, '\n'.join(lines) + '\n'), (plot_path, plot)):
        newline = '\r\n' if b'\r\n' in path.read_bytes() else '\n'
        path.write_text(content, encoding='utf-8', newline=newline)
    print(f'{gene}: {len(sequence)} residues, {max(0, len(sequence) - len(rows))} rows added, {len(newer)} in the newer version')
    return curation_note(sequence, newer, pairs, left_out)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('genes', nargs='+')
    parser.add_argument('--gpcrdb-code', required=True, help='folder with diagrams.py and diagrams_gpcr.py')
    args = parser.parse_args()

    families = {r['geneName']: r['class'] for r in json.loads((PUBLIC / 'receptors.json').read_text(encoding='utf-8'))}
    path = PUBLIC / 'manual_curation.json'
    text = path.read_bytes().decode('utf-8')
    curation = json.loads(text)
    if json.dumps(curation, indent=2, ensure_ascii=False) != text.replace('\r\n', '\n').rstrip('\n'):
        sys.exit('manual_curation.json has another layout')
    entries = {r['geneName']: r for r in curation['receptors']}
    for gene in args.genes:
        note = convert(gene, families[gene], args.gpcrdb_code)
        entries[gene]['curationNote'] = '\n'.join(filter(None, (entries[gene]['curationNote'], note)))
    path.write_text(json.dumps(curation, indent=2, ensure_ascii=False) + ('\n' if text.endswith('\n') else ''),
                    encoding='utf-8', newline='\r\n' if '\r\n' in text else '\n')


if __name__ == '__main__':
    main()
