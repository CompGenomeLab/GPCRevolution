import { mapResidues, type ResidueMap } from './residue-map';

/** One residue of a protein chain of a structure. */
export interface ChainResidue {
  /** number in the sequence of the chain (label_seq_id) */
  seqId: number;
  aa: string;
  /** number given by the authors of the structure, with insertion code; missing when the residue has no coordinates */
  author?: string;
}

export interface Chain {
  /** label_asym_id */
  id: string;
  /** chain name given by the authors */
  author: string;
  description: string;
  /** whole sequence; empty when the chain is not a protein */
  residues: ChainResidue[];
}

export interface ChainMatch {
  chain: Chain;
  map: ResidueMap;
  /** matched residues with the same amino acid */
  identical: number;
}

/** Fewer identical residues than this: the chain is not the receptor. */
const MIN_IDENTICAL = 40;

const sequenceOf = (chain: Chain) => chain.residues.map(r => r.aa).join('');

export function matchChain(human: string, chain: Chain): ChainMatch {
  const map = mapResidues(human, sequenceOf(chain));
  return { chain, map, identical: map.toPage.size - map.substitutions };
}

/** The chains that resemble the human sequence, the most similar first. */
export function findReceptorChains(human: string, chains: Chain[]): ChainMatch[] {
  const known = new Map<string, ChainMatch>(); // copies of a chain are aligned once
  return chains
    .filter(chain => chain.residues.length)
    .map(chain => {
      const sequence = sequenceOf(chain);
      const match = known.get(sequence) ?? matchChain(human, chain);
      known.set(sequence, match);
      return { ...match, chain };
    })
    .filter(match => match.identical >= MIN_IDENTICAL)
    .sort((a, b) => b.identical - a.identical);
}

/** A column of the comparison: positions in the human sequence and in the chain, from 0. One of them is null in a gap. */
export interface Column {
  human: number | null;
  chain: number | null;
}

export function comparisonColumns(humanLength: number, chainLength: number, toPage: Map<number, number>): Column[] {
  const columns: Column[] = [];
  let human = 0;
  let chain = 0;
  const fill = (toHuman: number, toChain: number) => {
    while (human < toHuman) columns.push({ human: human++, chain: null });
    while (chain < toChain) columns.push({ human: null, chain: chain++ });
  };
  for (const [residue, page] of Array.from(toPage).sort((a, b) => a[0] - b[0])) {
    fill(page - 1, residue - 1);
    columns.push({ human: human++, chain: chain++ });
  }
  fill(humanLength, chainLength);
  return columns;
}

export interface Differences {
  /** e.g. E122W: amino acid on the page, number on the page, amino acid in the structure */
  substitutions: string[];
  /** human residues with coordinates in the structure */
  covered: number;
  /** stretches of the other human residues: without a match, or matched to a residue without coordinates */
  missing: string[];
  /** some human residues have no match, so that the sequences themselves differ */
  unmatched: boolean;
}

export function listDifferences(human: string, chain: Chain, toPage: Map<number, number>): Differences {
  const substitutions: string[] = [];
  const covered = new Set<number>();
  for (const [residue, page] of toPage) {
    const { aa, author } = chain.residues[residue - 1];
    if (aa !== human[page - 1]) substitutions.push(`${human[page - 1]}${page}${aa}`);
    if (author) covered.add(page);
  }
  const missing: string[] = [];
  for (let first = 1; first <= human.length; first++) {
    if (covered.has(first)) continue;
    let last = first;
    while (last < human.length && !covered.has(last + 1)) last++;
    missing.push(first === last ? `${first}` : `${first}–${last}`);
    first = last;
  }
  return { substitutions, covered: covered.size, missing, unmatched: toPage.size < human.length };
}
