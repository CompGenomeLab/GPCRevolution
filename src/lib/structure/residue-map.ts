const MATCH = 3;
const MISMATCH = -3;
const GAP_OPEN = -10;
const GAP_EXTEND = -1;

/** Identical ends at least this long are matched without aligning them. */
const MIN_END = 20;
/** Positions on each side of a pair to compare, and the part of them that must be identical. */
const WINDOW = 5;
const MIN_WINDOW_IDENTITY = 0.5;
/** A stretch without gaps is kept when it has this many more identical than different pairs; others match by chance. */
const MIN_STRETCH_SCORE = 6;
/** Gaps of the same length in both sequences, up to this length, are taken as a region that changed and are paired. */
const MAX_EVEN_GAP = 15;

export interface ResidueMap {
  /** residue number in the structure's sequence -> residue number on the page */
  toPage: Map<number, number>;
  identical: boolean;
  /** matched residues with another amino acid in the structure */
  substitutions: number;
}

/**
 * Global alignment (affine gaps) of two sequences: pairs of aligned positions, from 0. `freeStart` and `freeEnd`: opening
 * a gap costs nothing extra at that end, because versions of a sequence often differ in where they start or end.
 */
function align(a: string, b: string, freeStart: boolean, freeEnd: boolean): Array<[number, number]> {
  const n = a.length;
  const m = b.length;
  if (!n || !m) return [];
  const width = m + 1;
  // Best score ending in a pair (M), a gap in b (X) or a gap in a (Y), for the previous row; where each came from.
  let M = new Float64Array(width).fill(-Infinity);
  let X = new Float64Array(width).fill(-Infinity);
  let Y = new Float64Array(width).fill(-Infinity);
  const from = new Uint8Array((n + 1) * width); // bits 0-1: M from, bits 2-3: X from, bits 4-5: Y from
  M[0] = 0;
  const startOpen = freeStart ? GAP_EXTEND : GAP_OPEN;
  const endOpen = freeEnd ? GAP_EXTEND : GAP_OPEN;
  for (let j = 1; j <= m; j++) {
    Y[j] = startOpen + (j - 1) * GAP_EXTEND;
    from[j] = (j === 1 ? 0 : 2) << 4;
  }
  const best = (x: number, y: number, z: number) => (x >= y && x >= z ? 0 : y >= z ? 1 : 2);
  for (let i = 1; i <= n; i++) {
    const M2 = new Float64Array(width).fill(-Infinity);
    const X2 = new Float64Array(width).fill(-Infinity);
    const Y2 = new Float64Array(width).fill(-Infinity);
    X2[0] = startOpen + (i - 1) * GAP_EXTEND;
    const openY = i === n ? endOpen : GAP_OPEN;
    from[i * width] = (i === 1 ? 0 : 1) << 2;
    for (let j = 1; j <= m; j++) {
      const openX = j === m ? endOpen : GAP_OPEN;
      const fromM = best(M[j - 1], X[j - 1], Y[j - 1]);
      M2[j] = Math.max(M[j - 1], X[j - 1], Y[j - 1]) + (a[i - 1] === b[j - 1] ? MATCH : MISMATCH);
      const x0 = M[j] + openX;
      const x1 = X[j] + GAP_EXTEND;
      const x2 = Y[j] + openX;
      X2[j] = Math.max(x0, x1, x2);
      const y0 = M2[j - 1] + openY;
      const y1 = X2[j - 1] + openY;
      const y2 = Y2[j - 1] + GAP_EXTEND;
      Y2[j] = Math.max(y0, y1, y2);
      from[i * width + j] = fromM | (best(x0, x1, x2) << 2) | (best(y0, y1, y2) << 4);
    }
    M = M2;
    X = X2;
    Y = Y2;
  }

  const pairs: Array<[number, number]> = [];
  let i = n;
  let j = m;
  let state = best(M[m], X[m], Y[m]);
  while (i > 0 || j > 0) {
    const cell = from[i * width + j];
    if (state === 0) {
      pairs.push([--i, --j]);
      state = cell & 3;
    } else if (state === 1) {
      i--;
      state = (cell >> 2) & 3;
    } else {
      j--;
      state = (cell >> 4) & 3;
    }
  }
  return pairs.reverse();
}

/**
 * Match the residues of a structure to those of the page by sequence. The two differ when AlphaFold DB or the PDB has
 * another version of the human sequence. Residues in stretches that do not resemble each other are left out.
 */
export function mapResidues(page: string, structure: string): ResidueMap {
  const toPage = new Map<number, number>();
  if (page === structure) {
    for (let i = 1; i <= page.length; i++) toPage.set(i, i);
    return { toPage, identical: true, substitutions: 0 };
  }

  // The ends are mostly the same: align only what is between them.
  const shortest = Math.min(page.length, structure.length);
  let start = 0;
  while (start < shortest && page[start] === structure[start]) start++;
  if (start < MIN_END) start = 0;
  let end = 0;
  while (end < shortest - start && page[page.length - 1 - end] === structure[structure.length - 1 - end]) end++;
  if (end < MIN_END) end = 0;

  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < start; i++) pairs.push([i, i]);
  const pageMiddle = page.slice(start, page.length - end);
  const structureMiddle = structure.slice(start, structure.length - end);
  for (const [i, j] of align(pageMiddle, structureMiddle, start === 0, end === 0)) {
    pairs.push([i + start, j + start]);
  }
  for (let i = end; i > 0; i--) pairs.push([page.length - i, structure.length - i]);

  const isSame = ([i, j]: [number, number]) => page[i] === structure[j];
  const kept: Array<[number, number]> = [];
  for (let first = 0; first < pairs.length; ) {
    let next = first + 1;
    while (next < pairs.length && pairs[next][0] === pairs[next - 1][0] + 1 && pairs[next][1] === pairs[next - 1][1] + 1) next++;
    const stretch = pairs.slice(first, next);
    first = next;
    const good = stretch.filter((_, at) => {
      const around = stretch.slice(Math.max(0, at - WINDOW), at + WINDOW + 1);
      return around.filter(isSame).length / around.length >= MIN_WINDOW_IDENTITY;
    });
    const same = good.filter(isSame).length;
    if (2 * same - good.length >= MIN_STRETCH_SCORE) kept.push(...good);
  }

  kept.forEach((pair, at) => {
    const before = kept[at - 1];
    const gap = before ? pair[0] - before[0] - 1 : 0;
    if (gap > 0 && gap <= MAX_EVEN_GAP && gap === pair[1] - before[1] - 1) {
      for (let k = 1; k <= gap; k++) toPage.set(before[1] + k + 1, before[0] + k + 1);
    }
    toPage.set(pair[1] + 1, pair[0] + 1);
  });
  return { toPage, identical: false, substitutions: countSubstitutions(page, structure, toPage) };
}

export function countSubstitutions(page: string, structure: string, toPage: Map<number, number>) {
  let count = 0;
  for (const [residue, number] of toPage) if (structure[residue - 1] !== page[number - 1]) count++;
  return count;
}
