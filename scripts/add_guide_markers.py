# Add named guide sequences to the trees of the family-assignment page (public/family-assignment/<search>.json).
# A guide is drawn in every search tree that holds it, labelled before the human sequences (marker code 2), as
# GPR1_YEAST and GIT3_SCHPO already are. Rerunnable: a guide already there is not added twice.
# Run from the repository root with the paper's archive:
# python scripts/add_guide_markers.py <path>/GPCR_Superfamily_data.zip

import glob
import json
import re
import sys
import zipfile

ARCHIVE = sys.argv[1]

# known, annotated sequences that guided the clade extraction (UniProt entry names)
GUIDES = [
    "STE2_YEAST",   # STE2, alpha-factor receptor, Saccharomyces cerevisiae
    "STE3_YEAST",   # STE3, a-factor receptor, Saccharomyces cerevisiae
    "PRA1_MYCMD",   # STE3, pheromone receptor of the a1 mating locus, Ustilago maydis
    "CAR1_DICDI",   # cAMP, cAMP receptor 1, Dictyostelium discoideum
    "GCR1_ARATH",   # cAMP, GCR1, Arabidopsis thaliana
    "FSLB_DICDI",   # FSL, frizzled/smoothened-like sans CRD protein B, Dictyostelium discoideum
    "MTH_DROME",    # Mth, Methuselah, Drosophila melanogaster
    "ODR10_CAEEL",  # Nematode, odorant receptor ODR-10, Caenorhabditis elegans
    "V2R26_MOUSE",  # Vomeronasal 2, vomeronasal type-2 receptor 26, Mus musculus (middle of the clade)
    "RGS1_ARATH",   # Class C, RGS1 (seven helices and an RGS domain), Arabidopsis thaliana
]

# guides shown on one page only, to mark its subfamilies without crowding the other trees:
# page -> [UniProt accession]; labelled with the UniProt entry name, as every other marker
PAGE_GUIDES = {
    # the Nematode clade holds the C. elegans chemoreceptor subfamilies in this order: str (ODR10_CAEEL above),
    # srj, srm, srd, srh, sri, srn
    "Nematode": [
        "O16975",  # SRJ38_CAEEL
        "Q23059",  # srm-2 (C. elegans)
        "Q19992",  # SRD1_CAEEL
        "P91536",  # SRH72_CAEEL
        "O45476",  # sri-1 (C. elegans)
        "O16383",  # srn-1 (C. elegans)
    ],
    # the Vomeronasal 2 clade: zebrafish OlfC receptors (the fish V2Rs, none named V2R) first, then Xenopus and the mouse and rat
    # receptors, with the conserved Vmn2r1 at its end. Marked with sequences named V2R in their gene or entry name only
    # (user); V2R26_MOUSE above is in the mammalian part
    "Vomeronasal2": [
        "A0A8J1IPY6",  # v2ra1, Xenopus tropicalis
        "A0A8J1LK43",  # v2rb-1.L, Xenopus laevis
        "E9Q6I0",  # V2116_MOUSE
        "A0A8J0SQG7",  # xv2r1, Xenopus tropicalis
        "A0A8J1IT25",  # v2ra26, Xenopus tropicalis
        "O70410",  # V2R1_MOUSE
    ],
    # the FSL clade starts with the dictyostelid FSL proteins (FSLB_DICDI above and all the reviewed ones, within 76 leaves,
    # so only one more is marked there) and continues with the fungal FSL receptors, Mucoromycota then Pezizomycotina
    "FSLB_DICDI": [
        "Q54P68",  # FSLA_DICDI
        "A0A9P6XHR3",  # Rhizopus oryzae
        "Q7SEH4",  # Neurospora crassa
        "A0A1C3YHS8",  # Fusarium graminearum
        "A0A384JKP3",  # Botrytis cinerea
        "Q4WGK0",  # Aspergillus fumigatus
    ],
}

archive = zipfile.ZipFile(ARCHIVE)
names = archive.namelist()

for path in sorted(glob.glob("public/family-assignment/*.json")):
    if path.endswith("index.json"):
        continue
    data = json.load(open(path, encoding="utf-8"))
    tree_name = data["sources"]["tree"]
    member = [n for n in names if n.endswith("/" + tree_name)]
    if not member:
        print(path, "tree not in the archive:", tree_name)
        continue
    # leaves in the order of the Newick text, as the page numbers them
    leaves = re.findall(r"[(,]\s*([^(),:;]+)", archive.read(member[0]).decode())
    if len(leaves) != data["n_leaves"]:
        sys.exit(f"{path}: {len(leaves)} leaves in the tree, {data['n_leaves']} in the page data")
    entry = {label.split("|")[2]: i for i, label in enumerate(leaves) if label.count("|") >= 2}
    accession = {label.split("|")[1]: i for i, label in enumerate(leaves) if label.count("|") >= 2}

    found = [(entry[g], g) for g in GUIDES if g in entry]
    for acc in PAGE_GUIDES.get(data["gene"], []):
        if acc not in accession:
            sys.exit(f"{path}: page guide {acc} is not a leaf of the tree")
        found.append((accession[acc], leaves[accession[acc]].split("|")[2]))
    lists = [data["human"]] + list(data.get("human_sets", {}).values())
    for markers in lists:
        for leaf, guide in found:
            same = [m for m in markers if m[1] == guide]
            if same:
                same[0][2] = 2
            else:
                markers.append([leaf, guide, 2])
        markers.sort(key=lambda m: m[0])

    # one name for the marker track on every page: the human sequences and the guides together are the guide sequences
    data["human_noun"], data["human_group_title"], data["human_track_label"] = "guide", "Guide sequences", "Guide\nSequences"

    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{path}: {', '.join(g for leaf, g in found) or 'no guide in this tree'}")
