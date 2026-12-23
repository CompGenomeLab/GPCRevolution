"""Keep the hits of one receptor down to its Nth human hit.

Same rule as FastaObtainerV2.py of the published pipeline: hits are read from the best down,
consecutive human hits count as one, and reading stops at the Nth human hit, which is the
outgroup of the first tree.

Writes <out>_accessions.txt   hits kept, one accession per line
       <out>_human_hits.tsv   every human hit read, for checking close paralogs by eye
       <out>_target_outgroup.tsv   labels of the target and the outgroup, for the next stage
"""
import argparse
import re
import sys

HUMAN = "9606"
# Columns of the m8 file (see --format-output in run_pipeline.sh).
HEADER, BITS, EVALUE = 2, 11, 14


def label(header):
    """'sp|P1|A_HUMAN ... OX=9606 ...' -> ('P1', 'sp|P1|A_HUMAN|9606', '9606')"""
    name = header.split()[0]
    taxon = re.search(r"\bOX=(\d+)", header)
    if name.count("|") != 2 or not taxon:
        sys.exit(f"Not a UniProt header: {header}")
    return name.split("|")[1], f"{name}|{taxon.group(1)}", taxon.group(1)


def select(hits, human_hits):
    """hits: (accession, label, taxon) from best to worst -> (kept, human rows, outgroup or None)"""
    kept, human, seen = [], [], set()
    count, previous = 0, None
    for accession, name, taxon in hits:
        if accession not in seen:
            seen.add(accession)
            kept.append(accession)
        if taxon == HUMAN:
            if previous != HUMAN:
                count += 1
            human.append((count, len(kept), name))
            if count == human_hits:
                return kept, human, name
        previous = taxon
    return kept, human, None


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--m8", required=True)
    parser.add_argument("--query", required=True)
    parser.add_argument("--human-hits", type=int, default=3)
    parser.add_argument("--max-hits", type=int, default=10000)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    with open(args.query, encoding="utf-8") as handle:
        query_accession = handle.readline().split("|")[1]
    with open(args.m8, encoding="utf-8") as handle:
        rows = [line.rstrip("\n").split("\t") for line in handle if line.strip()]
    if not rows:
        sys.exit("The search found no hits")
    rows.sort(key=lambda row: (float(row[EVALUE]), -float(row[BITS])))
    hits = [label(row[HEADER]) for row in rows[:args.max_hits]]

    target = next((name for accession, name, _ in hits if accession == query_accession), None)
    if target is None:
        sys.exit(f"The query {query_accession} is not among its own hits: is it in the database?")
    kept, human, outgroup = select(hits, args.human_hits)
    if query_accession not in kept:
        sys.exit(f"{query_accession} ranks below human hit {args.human_hits}; check {args.m8}")

    with open(f"{args.out}_accessions.txt", "w", newline="\n") as handle:
        handle.writelines(f"{accession}\n" for accession in kept)
    with open(f"{args.out}_human_hits.tsv", "w", newline="\n") as handle:
        handle.write("human_hit\trank\tsequence\n")
        handle.writelines(f"{count}\t{rank}\t{name}\n" for count, rank, name in human)
    print(f"{len(kept)} of {len(hits)} hits kept; target {target}; outgroup {outgroup}")
    if outgroup is None:
        sys.exit(f"Fewer than {args.human_hits} human hits, so there is no outgroup; "
                 f"see {args.out}_human_hits.tsv")
    with open(f"{args.out}_target_outgroup.tsv", "w", newline="\n") as handle:
        handle.write(f"target\t{target}\noutgroup\t{outgroup}\n")


if __name__ == "__main__":
    main()
