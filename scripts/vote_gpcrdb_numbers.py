"""GPCRdb numbers for a receptor that GPCRdb does not cover, by a vote of the human receptors aligned with it.

1. Every residue takes the number (or loop) that most references have in its column, if at least 80% of them agree.
2. The other residues continue the numbers of the helix next to them, in order, up to the first or last number that
   the helix has in most references. Residues beyond that belong to the loop.

Example, from the repository root:
    python scripts/vote_gpcrdb_numbers.py --msa ortholog_pipeline/TAS2R_humans_linsi.fasta --target TA2R2 \
        --exclude T2R33 --out ortholog_pipeline/TA2R2_numbers.tsv

Writes residue_number, aa, region, gpcrdb, vote (most common label), share (of the references) and rule (vote or order).
"""
import argparse
import collections

from build_receptor_page import parse_fasta, read_source

AGREEMENT = 0.8


def label(row):
    return row['gpcrdb'] if 'x' in row['gpcrdb'] else row['region']


def region(name):
    """7x50 -> TM7, 8x50 -> H8, 34x50 -> ICL2"""
    if 'x' not in name:
        return name
    helix = name.split('x')[0]
    return {'8': 'H8', '12': 'ICL1', '23': 'ECL1', '34': 'ICL2', '45': 'ECL2'}.get(helix, f'TM{helix}')


def vote(rows, labels, target):
    """rows: name -> aligned sequence, labels: name -> label of every residue -> [(label, rule, vote, share)]"""
    columns = {}
    for name, names in labels.items():
        left = iter(names)
        columns[name] = [next(left) if aa != '-' else None for aa in rows[name]]
    top = []
    for c, aa in enumerate(rows[target]):
        if aa != '-':
            counts = collections.Counter(column[c] for column in columns.values() if column[c])
            best, votes = counts.most_common(1)[0] if counts else ('', 0)
            top.append((best, votes / len(labels)))

    # numbers of each helix in order, from its most common first number to its most common last number
    helices = collections.defaultdict(list)
    for names in labels.values():
        parts = collections.defaultdict(list)
        for name in names:
            if 'x' in name:
                parts[name.split('x')[0]].append(name)
        for helix, numbers in parts.items():
            helices[helix].append(numbers)
    after, before = {}, {}
    for versions in helices.values():
        first, last = (collections.Counter(v[end] for v in versions).most_common(1)[0][0] for end in (0, -1))
        numbers = collections.Counter(tuple(v[v.index(first):v.index(last) + 1]) for v in versions
                                      if first in v and last in v).most_common(1)[0][0]
        after.update(zip(numbers, numbers[1:]))
        before.update(zip(numbers[1:], numbers))

    result = [best if share >= AGREEMENT else None for best, share in top]
    agreed = [name is not None for name in result]
    size = len(result)
    for i in range(1, size):
        if result[i] is None and result[i - 1]:
            result[i] = after.get(result[i - 1])
    for i in range(size - 2, -1, -1):
        if result[i] is None and result[i + 1]:
            result[i] = before.get(result[i + 1])
    loops = collections.Counter()
    for names in labels.values():
        loops.update({(a, b) for a, b in zip([''] + [region(n) for n in names], [region(n) for n in names]) if a != b})
    for i in range(size):
        if result[i] is None:                   # the loop after the helix before it
            previous = region(result[i - 1]) if i else ''
            follows = [(n, b) for (a, b), n in loops.items() if a == previous and not b.startswith(('TM', 'H8'))]
            result[i] = previous if i and not previous.startswith(('TM', 'H8')) else max(follows)[1]
    return [(name, 'vote' if ok else 'order', *t) for name, ok, t in zip(result, agreed, top)]


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--msa', required=True, help='alignment of the receptor and the human receptors of its family')
    parser.add_argument('--target', required=True)
    parser.add_argument('--exclude', nargs='*', default=[], help='receptors whose own numbers were transferred')
    parser.add_argument('--out', required=True)
    args = parser.parse_args()

    with open(args.msa, encoding='utf-8') as handle:
        rows = {name.split('|')[2].split('_')[0]: row.upper() for name, row in parse_fasta(handle.read()).items()}
    labels = {name: [label(row) for row in read_source(name)] for name in rows if name not in [args.target, *args.exclude]}
    for name, names in labels.items():
        if len(names) != len(rows[name].replace('-', '')):
            raise SystemExit(f'{name} has another length in its conservation file')
    result = vote(rows, labels, args.target)
    numbers = [name for name, *_ in result if 'x' in name]
    if len(set(numbers)) != len(numbers):
        raise SystemExit('A number is used twice')
    sequence = rows[args.target].replace('-', '')
    with open(args.out, 'w', encoding='utf-8', newline='\n') as handle:
        handle.write('residue_number\taa\tregion\tgpcrdb\tvote\tshare\trule\n')
        for i, (aa, (name, rule, best, share)) in enumerate(zip(sequence, result), 1):
            handle.write(f'{i}\t{aa}\t{region(name)}\t{name if "x" in name else i}\t{best}\t{share:.2f}\t{rule}\n')
    print(f'{args.target}: {len(sequence)} residues, {len(numbers)} numbered; {len(labels)} references; '
          f'{sum(rule == "order" for _, rule, *_ in result)} residues set by order')


if __name__ == '__main__':
    main()
