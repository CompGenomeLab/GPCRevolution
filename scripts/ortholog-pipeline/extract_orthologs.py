"""Remove the paralogs from the second tree and write the final orthologs.

Same rule as ete3trimmer.py of the published pipeline. The tree is rooted on the group recorded by
gene_clade.py and read from the root. Where the two sides of a node share a species, the gene was
duplicated there and one side is removed:
  - if both sides have fewer than 3 sequences, the side less similar to the human receptor;
  - otherwise the side significantly less similar to it (Welch t-test, p <= 0.1), unless its
    species are significantly closer to human (p <= 0.01). If neither is, both stay.
Similarity is the global BLOSUM62 score without gap penalties.

With --keep-human-side, a side without human is always removed when the other has it. That rule is in
the script on GitHub, but the logs of the published runs show it was not used (GP158 would lose mouse
and rat), so it is off by default.

Writes <out>_orthologs.nwk           ortholog tree, human receptor at the top
       <out>_orthologs.fasta         unaligned sequences, in the order of the tree
       <out>_orthologs_MSA.fasta     their rows of the second alignment, without all-gap columns
       <out>_removed_paralogs.tsv    every sequence removed and the reason
"""
import argparse
import sys
import warnings
from math import isnan

from Bio import Align
from Bio.Align import substitution_matrices
from ete3 import NCBITaxa, Tree
from scipy.stats import ttest_ind

from gene_clade import HUMAN, read_fasta, taxon


def root_tree(tree, root_group):
    """Root on the group; it can be split across the current root, so first move the root out."""
    members = set(root_group)
    outside = [leaf for leaf in tree if leaf.name not in members]
    if not outside:
        sys.exit("The whole gene clade joined in one step, so nothing is left to root the second tree")
    tree.set_outgroup(outside[0])
    group = [tree & name for name in root_group]
    tree.set_outgroup(group[0] if len(group) == 1 else tree.get_common_ancestor(group))


def similarity_scores(target_sequence, sequences):
    aligner = Align.PairwiseAligner(mode="global")
    aligner.substitution_matrix = substitution_matrices.load("BLOSUM62")
    aligner.open_gap_score = 0
    aligner.extend_gap_score = 0
    known = set(aligner.substitution_matrix.alphabet)

    def clean(sequence):
        return "".join(aa if aa in known else "X" for aa in sequence.upper())

    target = clean(target_sequence)
    return {name: aligner.score(target, clean(sequence)) for name, sequence in sequences.items()}


def shared_with_human(taxa, ncbi):
    """Taxon ID -> how many levels of its NCBI lineage are those of human."""
    human = ncbi.get_lineage(int(HUMAN))
    shared, unknown = {}, []
    for tax in sorted(taxa):
        try:
            lineage = ncbi.get_lineage(int(tax))
        except ValueError:
            lineage = None
        if not lineage:
            unknown.append(tax)
            continue
        shared[tax] = sum(a == b for a, b in zip(human, lineage))
    if unknown:
        sys.exit(f"Taxon IDs missing from the ete3 taxonomy database: {', '.join(unknown)}. Update it with: "
                 "python3 -c \"from ete3 import NCBITaxa; NCBITaxa().update_taxonomy_database()\"")
    return shared


def welch(first, second):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")      # single values and equal values give nan
        result = ttest_ind(first, second, equal_var=False)
    return result[0], result[1]


def side_to_remove(first, second, score, closeness, keep_human_side=False):
    """Leaf names of the two sides of a duplication -> (side to remove or None, reason)"""
    human_first = any(taxon(name) == HUMAN for name in first)
    human_second = any(taxon(name) == HUMAN for name in second)
    if keep_human_side and human_first != human_second:
        return (second if human_first else first), "sister of the human clade"

    scores = [[score[name] for name in side] for side in (first, second)]
    if len(first) < 3 and len(second) < 3:
        means = [sum(values) / len(values) for values in scores]
        if means[0] == means[1]:
            return None, ""
        return (second if means[0] > means[1] else first), "lower mean similarity"

    score_t, score_p = welch(scores[1], scores[0])
    if not score_p <= 0.1 or score_t == 0:
        return None, ""
    taxa_t, taxa_p = welch(*([closeness[taxon(name)] for name in side] for side in (first, second)))
    worse, taxa_agree = (first, taxa_t < 0) if score_t > 0 else (second, taxa_t > 0)
    if (taxa_agree and taxa_p < 0.1) or taxa_p > 0.01 or isnan(taxa_p):
        return worse, f"lower similarity, p={score_p:.2g}"
    return None, ""


def find_paralogs(tree, score, closeness, keep_human_side=False):
    """-> {name: reason} of the sequences to remove from a rooted tree"""
    removed = {}
    for node in tree.traverse("levelorder"):
        if len(node.children) < 2:
            continue
        first, second = (child.get_leaf_names() for child in node.children[:2])
        if first[0] in removed or second[0] in removed:
            continue                         # inside a clade that is already removed
        shared = {taxon(name) for name in first} & {taxon(name) for name in second}
        if not shared or shared == {HUMAN}:
            continue
        side, reason = side_to_remove(first, second, score, closeness, keep_human_side)
        if side:
            removed.update((name, reason) for name in side)
    return removed


def human_first(tree):
    """Turn the branches so that human comes first, as ete3order.py of the published pipeline."""
    for node in tree.traverse():
        if len(node.children) >= 2 and any(taxon(name) == HUMAN for name in node.children[1].get_leaf_names()):
            node.swap_children()


def write_fasta(path, names, sequences):
    with open(path, "w", newline="\n") as handle:
        handle.writelines(f">{name}\n{sequences[name]}\n" for name in names)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--tree", required=True, help="second tree, RAxML-NG")
    parser.add_argument("--msa", required=True, help="second alignment")
    parser.add_argument("--fasta", required=True, help="unaligned sequences of the gene clade")
    parser.add_argument("--root", required=True, help="<out>_clade_outgroup.txt of gene_clade.py")
    parser.add_argument("--target-outgroup", required=True, help="table written by select_hits.py")
    parser.add_argument("--keep-human-side", action="store_true", help="see above")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    with open(args.target_outgroup, encoding="utf-8") as handle:
        target = dict(line.rstrip("\n").split("\t") for line in handle)["target"]
    with open(args.root, encoding="utf-8") as handle:
        root_group = handle.read().split()
    sequences, aligned = read_fasta(args.fasta), read_fasta(args.msa)
    tree = Tree(args.tree, format=1)
    names = tree.get_leaf_names()
    if set(names) != set(sequences) or set(names) != set(aligned):
        sys.exit("The tree, the alignment and the FASTA do not hold the same sequences")

    root_tree(tree, root_group)
    score = similarity_scores(sequences[target], sequences)
    closeness = shared_with_human({taxon(name) for name in names}, NCBITaxa())
    removed = find_paralogs(tree, score, closeness, args.keep_human_side)
    if target in removed:
        sys.exit(f"The target {target} was removed: {removed[target]}")

    # As published: ete3 does not add the lengths of the nodes it drops to the remaining branches.
    tree.prune([name for name in tree.get_leaf_names() if name not in removed])
    human_first(tree)
    orthologs = tree.get_leaf_names()
    tree.write(outfile=f"{args.out}_orthologs.nwk")
    write_fasta(f"{args.out}_orthologs.fasta", orthologs, sequences)
    columns = [i for i in range(len(aligned[target])) if any(aligned[name][i] != "-" for name in orthologs)]
    write_fasta(f"{args.out}_orthologs_MSA.fasta", orthologs,
                {name: "".join(aligned[name][i] for i in columns) for name in orthologs})
    with open(f"{args.out}_removed_paralogs.tsv", "w", newline="\n") as handle:
        handle.write("sequence\treason\n")
        handle.writelines(f"{name}\t{reason}\n" for name, reason in removed.items())
    species = {taxon(name) for name in orthologs}
    print(f"{len(orthologs)} orthologs in {len(species)} species; {len(removed)} paralogs removed")


if __name__ == "__main__":
    main()
