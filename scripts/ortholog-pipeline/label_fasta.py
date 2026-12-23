"""Shorten UniProt headers to >sp|accession|NAME_SPECIES|taxID and put the sequences in search order."""
import argparse
import sys

from select_hits import label


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fasta", required=True)
    parser.add_argument("--accessions", required=True, help="accessions that must all be present")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    with open(args.accessions, encoding="utf-8") as handle:
        expected = handle.read().split()
    records, accession = {}, None
    with open(args.fasta, encoding="utf-8") as source:
        for line in source:
            if line.startswith(">"):
                accession, name, _ = label(line[1:])
                records[accession] = [f">{name}\n"]
            else:
                records[accession].append(line.replace("*", "").replace("\0", ""))
    if set(records) != set(expected):
        sys.exit(f"The FASTA has {len(records)} sequences, not the {len(expected)} hits")
    with open(args.out, "w", newline="\n") as out:
        for accession in expected:
            out.writelines(records[accession])
    print(f"{len(records)} sequences written to {args.out}")


if __name__ == "__main__":
    main()
