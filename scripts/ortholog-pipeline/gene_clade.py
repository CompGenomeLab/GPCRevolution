"""Cut the gene clade of the target receptor out of the first tree.

Same rule as gene_clade_find.py of the published pipeline. The tree is rooted on the outgroup
(the third human hit) and climbed from the target. At each step the sister group joins the clade
if it brings only species that are not there yet, and is skipped if any species repeats. The climb
ends where a human sequence repeats. Human sequences that are alone with the target are kept, as
duplications within human.

Writes <out>_clade.fasta          unaligned sequences of the clade
       <out>_clade.tree           the clade in the first tree
       <out>_clade_outgroup.txt   last group that joined, the root of the second tree
"""
import argparse
import sys

from ete3 import Tree

HUMAN = "9606"


def taxon(name):
    return name.rsplit("|", 1)[-1]


def find_clade(tree, target, outgroup):
    """-> (leaf names of the clade, names of the last group that joined)"""
    tree.set_outgroup(tree & outgroup)
    node = tree & target
    clade, species, visited, last_joined = [], set(), set(), []
    while node.up is not None:
        node = node.up
        new = [name for name in node.get_leaf_names() if name not in visited]
        visited.update(new)
        repeated = {taxon(name) for name in new} & species
        if HUMAN in repeated and not (species == {HUMAN} and repeated == {HUMAN}):
            return clade, last_joined
        if repeated and HUMAN not in repeated:
            continue
        clade += new
        species.update(taxon(name) for name in new)
        last_joined = new
    sys.exit("Reached the root without meeting another human paralog")


def read_fasta(path):
    sequences, name = {}, None
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            if line.startswith(">"):
                name = line[1:].strip()
                sequences[name] = []
            else:
                sequences[name].append(line.strip())
    return {name: "".join(parts) for name, parts in sequences.items()}


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--tree", required=True)
    parser.add_argument("--fasta", required=True, help="unaligned sequences of the hits")
    parser.add_argument("--target-outgroup", required=True, help="table written by select_hits.py")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    with open(args.target_outgroup, encoding="utf-8") as handle:
        roles = dict(line.rstrip("\n").split("\t") for line in handle)
    tree = Tree(args.tree)
    clade, last_joined = find_clade(tree, roles["target"], roles["outgroup"])
    if len(clade) < 4:
        sys.exit(f"Only {len(clade)} sequences in the gene clade, too few for a tree: {clade}")

    # As in the published pipeline, the second alignment gets the sequences in the order of this tree.
    tree.prune(clade)
    tree.write(outfile=f"{args.out}_clade.tree", format=2)
    sequences = read_fasta(args.fasta)
    with open(f"{args.out}_clade.fasta", "w", newline="\n") as handle:
        handle.writelines(f">{name}\n{sequences[name]}\n" for name in Tree(f"{args.out}_clade.tree").get_leaf_names())
    with open(f"{args.out}_clade_outgroup.txt", "w", newline="\n") as handle:
        handle.writelines(f"{name}\n" for name in last_joined)
    human = [name for name in clade if taxon(name) == HUMAN]
    print(f"{len(clade)} sequences in the gene clade; human: {', '.join(human)}; "
          f"root group of {len(last_joined)}")


if __name__ == "__main__":
    main()
