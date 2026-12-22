"""Snake plots of the 38 human receptors that had none in December 2026, because GPCRdb does not cover them. Several are
pseudogenes with incomplete helices. OR5BL is in GPCRdb under another entry name (RENAMED), and takes its data from there.

1. A receptor whose ortholog alignment holds another human receptor with a plot takes the numbers of the most similar one,
   through that alignment, and its drawing with the residues replaced where the two have the same length (the N-terminus
   may be shorter). Otherwise it is drawn anew.
2. For the others the GPCRdb numbers are a vote (vote_gpcrdb_numbers.py) of the 15 receptors most similar to each one in
   the human alignment of its family.

A receptor that ends early or is out of frame is drawn with the helices it has: see PARTIAL. Residues that
are inserted in a helix have no number. The drawing code is GPCRdb's own, see draw_snake_plot.py for the two files.

From the repository root:
    python scripts/draw_missing_snake_plots.py --gpcrdb-code <folder> --out public/snakeplots [--numbers-out <folder>] \
        [--note-date "22 December 2026"] [--conservation]

Writes the plots and, with --numbers-out, the numbers as tables. With --conservation, the regions and numbers are also
written into the conservation files, which the pages and tools read; their other columns stay as they are. With --note-date, the
curation note of each receptor in public/manual_curation.json names its (closest) reference; the rest of the note is
kept, and running it again replaces the part written here.
"""
import argparse
import datetime
import json
import re
from pathlib import Path

import draw_snake_plot
from build_receptor_page import (PUBLIC, check_plot, gpcrdb, gpcrdb_numbers, parse_fasta, plot_page, read_source, snake_plot,
                                 write)
from vote_gpcrdb_numbers import label, region, vote

REFERENCES = 15
RENAMED = {'OR5BL': 'o5b21_human'}
RECEPTORS = {
    'Olfactory': ('A0A286YEU6 A0A2R8Y4L6 A0A2R8YED5 A0A3B3IT45 O10D4 O10J6 O52A4 O52Z1 O56B2 O5AK3 O8G2P OR1F2 OR1FC OR2B8 '
                  'OR2I1 OR2W5 OR2W6 OR3A4 OR5BL OR7A2 OR83P OR9A1 A0A0G2JNH3 A0A126GWB0 A0A126GWI2 A0A2R8YEG4 '
                  'A0A2R8YEH3 A0A2R8YEV3 A0A4W9AIG4 O13C6 O52L2 OR4A4').split(),
    'A': ['G32P1', 'GNRR2', 'RGR', 'NPY42', 'OPSG2', 'OPSG3'],
}
FAMILY_NAMES = {'Olfactory': 'Class O2 (tetrapod specific odorant)', 'A': 'Class A (Rhodopsin)'}
# (last residue before the first helix, last residue of the last helix); None: as voted. After the last helix the sequence
# ends or is out of frame, so that the alignment there means nothing.
PARTIAL = {
    'GNRR2': (21, None),    # starts at the end of TM2: TM3 to TM7
    'OR2W5': (None, 'TM4'),  # out of frame from the start of TM5: TM1 to TM4, as in UniProt
    'O52A4': (None, 270),   # out of frame at the end of TM6
    'G32P1': (None, 265),   # out of frame in TM6
    'O13C6': (None, 'TM3'),  # out of frame from the start of TM4
    'OR9A1': (None, 'TM6'),  # ends after TM6
    'OR3A4': (None, 'TM7'),  # out of frame after TM7
}


# What the note says about the receptors drawn with incomplete helices.
INCOMPLETE = {
    'GNRR2': 'Only TM3 to TM7 are drawn: the sequence starts at the end of TM2.',
    'OR2W5': 'Only TM1 to TM4 are drawn: from the start of TM5 the sequence no longer aligns with its orthologs.',
    'O13C6': 'Only TM1 to TM3 are drawn: from the start of TM4 the sequence no longer aligns with its orthologs.',
    'O52A4': 'Only TM1 to TM6 are drawn: from the end of TM6 the sequence no longer aligns with its orthologs.',
    'OR9A1': 'Only TM1 to TM6 are drawn: the sequence ends after TM6.',
    'G32P1': 'TM6 is incomplete and TM7 is missing: the sequence ends in TM6.',
    'O10J6': 'TM7 is incomplete: the sequence ends in it.',
    'OR3A4': 'Helix 8 is not drawn: after TM7 the sequence no longer aligns with its orthologs.',
}
NOTE_START = 'GPCRdb did not cover {gene} as of '


def identity(a, b):
    """Percentage of identical residues among the aligned ones; 100 only if all are"""
    pairs = [(x, y) for x, y in zip(a, b) if x != '-' and y != '-']
    same = sum(x == y for x, y in pairs)
    return 100 if same == len(pairs) else min(99, round(100 * same / len(pairs)))


def closest(rows, labels, target):
    """The receptors with numbers, most similar first"""
    return sorted(labels, key=lambda name: sum(a == b != '-' for a, b in zip(rows[target], rows[name])), reverse=True)


def note(gene, date, relative, copied, rows, references):
    text = NOTE_START.format(gene=gene) + f'{date}. '
    if relative:
        text += (f'Its GPCRdb numbers and snake plot were transferred on that date from its human reference {relative}'
                 if copied else f'Its GPCRdb numbers were transferred on that date from its human reference {relative}')
        text += f' ({identity(rows[gene], rows[relative])}% identity).'
    else:
        text += (f'Its GPCRdb numbers and snake plot are based on the {len(references)} most similar human receptors in the '
                 f'family alignment, the closest being {references[0]} ({identity(rows[gene], rows[references[0]])}% identity).')
    return f'{text} {INCOMPLETE[gene]}' if gene in INCOMPLETE else text


def write_numbers(gene, table):
    path = PUBLIC / 'conservation_files' / f'{gene}_conservation.txt'
    header, *lines = path.read_text(encoding='utf-8').splitlines()
    if header.split('\t')[:6] != ['residue_number', 'conservation', 'conserved_aa', 'aa', 'region', 'gpcrdb']:
        raise SystemExit(f'{path.name} has other columns')
    rows = [line.split('\t') for line in lines]
    if [(int(row[0]), row[3]) for row in rows] != [(row['residue_number'], row['aa']) for row in table]:
        raise SystemExit(f'{path.name} has other residues')
    for row, new in zip(rows, table):
        row[4:6] = new['region'], new['gpcrdb']
    write(path, '\n'.join([header, *('\t'.join(row) for row in rows)]) + '\n')


def write_notes(notes):
    path = PUBLIC / 'manual_curation.json'
    curation = json.loads(path.read_text(encoding='utf-8'))
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    entries = {entry['geneName']: entry for entry in curation['receptors']}
    for gene, text in notes.items():
        if gene in RENAMED:
            text = None
        kept = (entries[gene]['curationNote'] or '').split(NOTE_START.format(gene=gene))[0].strip()
        changed = '\n'.join(filter(None, (kept, text))) or None
        if changed != entries[gene]['curationNote']:
            entries[gene].update(curationNote=changed, updatedAt=now)
    path.write_text(json.dumps(curation, indent=2, ensure_ascii=False), encoding='utf-8', newline='\n')


def number(rows, labels, target):
    """-> [(residue, region, GPCRdb number or '')]"""
    row, sequence = rows[target], rows[target].replace('-', '')
    first, last = PARTIAL.get(target, (None, None))
    nearest = closest(rows, labels, target)[:REFERENCES]
    if last == 'TM4':       # the part out of frame would disturb the vote
        columns = [c for c, aa in enumerate(row) if aa != '-']
        end = next(c for c in columns if sum(aa != '-' for aa in row[:c + 1]) == 200)
        row = row[:end + 1] + '-' * (len(row) - end - 1)
    result = vote({**rows, target: row}, {name: labels[name] for name in nearest}, target)

    # a number used twice stays with the residue that more references support
    best = {}
    for i, (name, _, voted, share) in enumerate(result):
        support = share if voted == name else 0
        if 'x' in name and (name not in best or support > best[name][1]):
            best[name] = (i, support)
    residues = [(region(name), name if 'x' in name and best[name][0] == i else '')
                for i, (name, *_) in enumerate(result)]
    residues += [('C-term', '')] * (len(sequence) - len(residues))

    if isinstance(last, str):
        last = max(i for i, (segment, _) in enumerate(residues, 1) if segment == last)
    return [(aa, 'N-term', '') if first and i <= first else (aa, 'C-term', '') if last and i > last else (aa, *residue)
            for i, (aa, residue) in enumerate(zip(sequence, residues), 1)]


def human_relative(target, labels):
    """The most similar human receptor with numbers in the ortholog alignment -> (name, {residue: its residue}), from 0"""
    text = (PUBLIC / 'alignments' / f'{target}_orthologs_MSA.fasta').read_text(encoding='utf-8')
    humans = {name.split('|')[2].removesuffix('_HUMAN'): row.upper() for name, row in parse_fasta(text).items()
              if '_HUMAN|' in name}
    found = []
    for name, row in humans.items():
        if name != target and name in labels and len(row.replace('-', '')) == len(labels[name]):
            pairs, i, j = {}, 0, 0
            for a, b in zip(humans[target], row):
                if a != '-' and b != '-':
                    pairs[i] = j
                i, j = i + (a != '-'), j + (b != '-')
            found.append((sum(a == b != '-' for a, b in zip(humans[target], row)), name, pairs))
    return max(found, key=lambda item: item[0])[1:] if found else (None, {})


def attach_tails(code):
    """The drawing code hangs the N-terminus on TM1 and the C-terminus on TM7 or H8. Here they hang on the first and last
    helix there is; after an even helix the C-terminus is outside the cell, and is drawn like the N-terminus. It also places a
    residue without a number by the one after it, which here works for several in a row, and draws a stray line in
    H8 where a number is skipped, which is left out."""
    anchor = '''                if 8 in self.TBCoords:
                    linked_helix = 8
'''
    fill = """                for i in range(0,len(rs)):
                    if not rs[i][2]:"""
    if code.count(anchor) != 1 or code.count(fill) != 1:
        raise SystemExit('The drawing code of GPCRdb has changed')
    code = code.replace(fill, fill.replace('range(0,len(rs))', 'reversed(range(0,len(rs)))'))
    before, helix8 = code.split('    def drawSnakePlotHelix8(self):')
    line = next(part for part in helix8.splitlines(keepends=True) if 'output_trace += "<line' in part)
    code = before + '    def drawSnakePlotHelix8(self):' + helix8.replace(line, '', 1)
    return code.replace(anchor, anchor + '''
            present = [n for n in range(1, 8) if 'TM' + str(n) in self.segments]
            if i == 'N':
                linked_helix = present[0]
            elif present[-1] != 7:
                linked_helix = present[-1]
                if linked_helix % 2 == 0:
                    orientation, position = -1, 'top'
                    y_max = self.maxY['top'] - between_residues * 4
                    x_max = max(self.maxX['right'], 780)    # rows up to the edge of the drawing
''')


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--gpcrdb-code', required=True, help='folder with diagrams.py and diagrams_gpcr.py')
    parser.add_argument('--out', required=True)
    parser.add_argument('--numbers-out')
    parser.add_argument('--note-date', help='date of the plots, to write the curation notes')
    parser.add_argument('--conservation', action='store_true', help='write the numbers into the conservation files')
    args = parser.parse_args()

    read_text = Path.read_text
    Path.read_text = lambda self, *a, **k: (attach_tails(read_text(self, *a, **k)) if self.name == 'diagrams_gpcr.py'
                                            else read_text(self, *a, **k))
    display_numbers, notes = draw_snake_plot.display_numbers, {}
    for family, receptors in RECEPTORS.items():
        text = (PUBLIC / 'alignments' / f'class{family}_humans_MSA.fasta').read_text(encoding='utf-8')
        rows = {name.split('|')[2].split('_')[0]: row.upper() for name, row in parse_fasta(text).items()}
        labels = {}
        for name in rows:
            source = read_source(name)
            if (name not in receptors and any('x' in row['gpcrdb'] for row in source)
                    and ''.join(row['aa'] for row in source) == rows[name].replace('-', '')):
                labels[name] = [label(row) for row in source]
        display = display_numbers(family)
        draw_snake_plot.display_numbers = lambda _, display=display: display      # read the plots of the family once
        for gene in receptors:
            relative, pairs = human_relative(gene, labels)
            length = len(rows[gene].replace('-', ''))
            offset = len(labels[relative]) - length if relative else None
            copied = relative and pairs == {i: i + offset for i in range(length)}
            if copied:
                source = read_source(relative)
                residues = [(aa, row['region'], row['gpcrdb'] if 'x' in row['gpcrdb'] else '')
                            for aa, row in zip(rows[gene].replace('-', ''), source[offset:])]
            else:
                residues = number(rows, labels, gene)
                if relative and gene not in PARTIAL:     # the vote only fills the residues that the relative lacks
                    for i, j in pairs.items():
                        name = labels[relative][j]
                        residues[i] = (residues[i][0], region(name), name if 'x' in name else '')
            if gene in RENAMED:
                residues = [(aa, segment, name if 'x' in name else '') for aa, name, segment in zip(
                    rows[gene].replace('-', ''), *gpcrdb_numbers(RENAMED[gene], rows[gene].replace('-', '')))]
            used = relative if copied or gene not in PARTIAL else None
            notes[gene] = note(gene, args.note_date, used, copied, rows, closest(rows, labels, gene)[:REFERENCES])
            sequence = ''.join(aa for aa, *_ in residues)
            if sequence != ''.join(row['aa'] for row in read_source(gene)):
                raise SystemExit(f'{gene} differs between the family alignment and its page')
            numbers = [n for *_, n in residues if n]
            order = [tuple(map(int, n.split('x'))) for n in numbers if re.match(r'[1-8]x\d\d$', n)]
            if len(set(numbers)) != len(numbers) or order != sorted(order):
                raise SystemExit(f'{gene}: numbers twice or out of order')
            table = [{'residue_number': i, 'aa': aa, 'region': segment, 'gpcrdb': n if n in display else str(i)}
                     for i, (aa, segment, n) in enumerate(residues, 1)]
            if gene in RENAMED:
                plot = plot_page(gene, ''.join(gpcrdb(f'plot/snake/{RENAMED[gene]}')))
            elif copied:
                plot = snake_plot(gene, sequence, relative, offset)
            else:
                plot = draw_snake_plot.draw(args.gpcrdb_code, table, gene, family, FAMILY_NAMES[family])
            check_plot(plot, sequence, [segment for _, segment, _ in residues])
            write(Path(args.out) / f'{gene}_snakeplot.html', plot)
            if args.conservation:
                write_numbers(gene, table)
            if args.numbers_out:
                write(Path(args.numbers_out) / f'{gene}_numbers.tsv', '\n'.join(
                    ['residue_number\taa\tregion\tgpcrdb', *('\t'.join(map(str, row.values())) for row in table)]) + '\n')
            helices = [f'{s}:{sum(r[1] == s for r in residues)}' for s in dict.fromkeys(r[1] for r in residues)]
            print(gene, len(sequence), f'drawing of {relative}' if copied else f'numbers of {relative}' if relative and gene not in PARTIAL else 'vote', *helices, '| not in other plots:', *[n for n in numbers if n not in display])

    if args.note_date:
        write_notes(notes)


if __name__ == '__main__':
    main()
