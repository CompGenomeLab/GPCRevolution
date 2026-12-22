"""Draw the snake plot of a receptor that GPCRdb does not cover, with GPCRdb's own drawing code.

The code is not part of this repository. Download these two files of github.com/protwis/protwis into one folder:
common/diagrams.py and common/diagrams_gpcr.py. They are written for GPCRdb's database, so the database modules they
import are replaced with empty ones here, and the residues come from a table (see vote_gpcrdb_numbers.py).

Example, from the repository root:
    python scripts/draw_snake_plot.py --gpcrdb-code <folder> --numbers ortholog_pipeline/TA2R2_numbers.tsv \
        --gene TA2R2 --class T --family "Class T (Taste 2)" --out ortholog_pipeline/TA2R2_snakeplot.html
"""
import argparse
import collections
import csv
import json
import re
import sys
import types
from pathlib import Path
from types import SimpleNamespace

from build_receptor_page import PUBLIC, plot_page


def load_drawing_code(folder):
    def module(name, **contents):
        sys.modules[name] = types.ModuleType(name)
        sys.modules[name].__dict__.update(contents)
        return sys.modules[name]

    for name in ('common', 'residue', 'django', 'django.utils'):
        module(name)
    module('residue.models', Residue=None, ResidueGenericNumber=None, ResidueNumberingScheme=None)
    module('django.utils.safestring', mark_safe=lambda text: text)
    for name, file in (('common.diagrams', 'diagrams.py'), ('diagrams_gpcr', 'diagrams_gpcr.py')):
        code = (Path(folder) / file).read_text(encoding='utf-8-sig')
        # ICL1 is drawn as a short helix, with any other residues in a straight line to it. A long one (CRFR1, 33 residues)
        # would double the height of the plot, so it is drawn as a round loop, as ECL2 is.
        if file == 'diagrams_gpcr.py':
            short = 'if name=="ICL1" and len(res_helix)>3:'
            if code.count(short) != 1:
                sys.exit('The drawing code of GPCRdb has changed')
            code = code.replace(short, 'if name=="ICL1" and len(res_helix)>3 and len(rs)<20:')
        exec(compile(code, file, 'exec'), module(name).__dict__)
    return sys.modules['diagrams_gpcr'].DrawSnakePlot


def display_numbers(family):
    """7x50 -> 7.50x50, as in most plots of the family on the site"""
    counts = collections.defaultdict(collections.Counter)
    for receptor in json.loads((PUBLIC / 'receptors.json').read_text(encoding='utf-8')):
        plot = PUBLIC / receptor['snakePlot'] if receptor.get('snakePlot') else None
        if receptor['class'] == family and plot and plot.is_file():
            for helix, rest in re.findall(r'title="[A-Z]\d+ (\d+)\.(\d+x\d+)"', plot.read_text(encoding='utf-8')):
                counts[f'{helix}x{rest.split("x")[1]}'][f'{helix}.{rest}'] += 1
    return {number: names.most_common(1)[0][0] for number, names in counts.items()}


def draw(code, rows, gene, family_key, family=''):
    """The plot page of the residues in rows (residue_number, aa, region and gpcrdb)"""
    display = display_numbers(family_key)
    residues = [SimpleNamespace(
        protein_segment=SimpleNamespace(slug=row['region']), sequence_number=int(row['residue_number']),
        amino_acid=row['aa'],
        generic_number=SimpleNamespace(label=row['gpcrdb']) if 'x' in row['gpcrdb'] else None,
        display_generic_number=SimpleNamespace(label=display[row['gpcrdb']]) if 'x' in row['gpcrdb'] else None,
    ) for row in rows]
    return plot_page(gene, str(load_drawing_code(code)(residues, family, gene, nobuttons=True)))


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--gpcrdb-code', required=True, help='folder with diagrams.py and diagrams_gpcr.py')
    parser.add_argument('--numbers', required=True, help='table with residue_number, aa, region and gpcrdb')
    parser.add_argument('--gene', required=True)
    parser.add_argument('--class', dest='family_key', required=True, help='class key in receptors.json')
    parser.add_argument('--family', required=True, help='name of the class in GPCRdb')
    parser.add_argument('--out', required=True)
    args = parser.parse_args()

    with open(args.numbers, encoding='utf-8') as handle:
        rows = list(csv.DictReader(handle, delimiter='\t'))
    plot = draw(args.gpcrdb_code, rows, args.gene, args.family_key, args.family)
    Path(args.out).write_text(plot, encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
