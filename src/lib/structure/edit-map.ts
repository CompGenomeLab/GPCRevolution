/**
 * Changes by hand of the match between a chain and the human sequence. A match is a map of residues of the chain to residues
 * of the page, both counted from 1, in which both always increase. All functions return a new map.
 */
export type Match = Map<number, number>;

/** A stretch of the chain, from 1, both ends included. */
export interface Stretch {
  first: number;
  last: number;
}

/** Give residues of a stretch new positions. Pairs outside the stretch that they would cross are removed. */
function place(match: Match, { first, last }: Stretch, moved: Match): Match {
  const result: Match = new Map();
  const pages = Array.from(moved.values());
  const lowest = pages.length ? Math.min(...pages) : Infinity;
  const highest = pages.length ? Math.max(...pages) : -Infinity;
  for (const [residue, page] of match) {
    if ((residue < first && page < lowest) || (residue > last && page > highest)) result.set(residue, page);
  }
  for (const [residue, page] of moved) result.set(residue, page);
  return new Map(Array.from(result).sort((a, b) => a[0] - b[0]));
}

const matchedIn = (match: Match, { first, last }: Stretch) =>
  Array.from(match).filter(([residue]) => residue >= first && residue <= last);

/** Human residues without a match between the neighbors of a stretch: the numbers just before and after them. */
function freeAround(match: Match, { first, last }: Stretch, humanLength: number): [number, number] {
  let before = 0;
  let after = humanLength + 1;
  for (const [residue, page] of match) {
    if (residue < first) before = Math.max(before, page);
    if (residue > last) after = Math.min(after, page);
  }
  return [before, after];
}

/**
 * Human residues that the matched residues of a stretch cannot pass: those before and after it, where residues of the chain
 * without a match (a gap in the human sequence) lie in between. Without such a gap, neighbors are pushed away instead.
 */
function heldAround(match: Match, stretch: Stretch, humanLength: number, chainLength: number) {
  const residues = matchedIn(match, stretch).map(([residue]) => residue);
  const [before, after] = freeAround(match, stretch, humanLength);
  const gapBefore = residues[0] > 1 && !match.has(residues[0] - 1);
  const last = residues[residues.length - 1];
  const gapAfter = last < chainLength && !match.has(last + 1);
  return { before: gapBefore ? before : null, after: gapAfter ? after : null };
}

/** How far a stretch can be shifted to the left (negative) and to the right. */
export function shiftLimits(match: Match, stretch: Stretch, humanLength: number, chainLength: number): [number, number] {
  const pages = matchedIn(match, stretch).map(([, page]) => page);
  if (pages.length) {
    const { before, after } = heldAround(match, stretch, humanLength, chainLength);
    const lowest = Math.min(...pages);
    const highest = Math.max(...pages);
    return [before === null ? 1 - lowest : before - highest, after === null ? humanLength - highest : after - lowest];
  }
  // Residues without a match stand to the right of the free human residues, and can only move over those.
  const [before, after] = freeAround(match, stretch, humanLength);
  const free = after - before - 1;
  return [free ? -(free + stretch.last - stretch.first) : 0, 0];
}

/**
 * Shift a stretch along the human sequence. Its matched residues move. Those that get into a gap of the human sequence lose
 * their match; where there is no gap, they push others out of their way. Residues without a match between them stay without
 * one. When none is matched, the stretch moves over the free human residues on its left.
 */
export function shiftStretch(
  match: Match,
  stretch: Stretch,
  by: number,
  humanLength: number,
  chainLength: number
): Match {
  const [least, most] = shiftLimits(match, stretch, humanLength, chainLength);
  const shift = Math.max(least, Math.min(most, by));
  if (!shift) return match;
  const matched = matchedIn(match, stretch);
  const moved: Match = new Map();
  if (matched.length) {
    const { before, after } = heldAround(match, stretch, humanLength, chainLength);
    for (const [residue, page] of matched) {
      const to = page + shift;
      if ((before === null || to > before) && (after === null || to < after)) moved.set(residue, to);
    }
  } else {
    const [before, after] = freeAround(match, stretch, humanLength);
    for (let residue = stretch.first; residue <= stretch.last; residue++) {
      const page = after + shift + residue - stretch.first;
      if (page > before && page < after) moved.set(residue, page);
    }
  }
  return place(match, stretch, moved);
}

/** Match a whole stretch without gaps, its first residue to the given human residue. */
export function matchStretch(match: Match, stretch: Stretch, page: number, humanLength: number): Match {
  const moved: Match = new Map();
  for (let residue = stretch.first; residue <= stretch.last; residue++) {
    const at = page + residue - stretch.first;
    if (at >= 1 && at <= humanLength) moved.set(residue, at);
  }
  return place(match, stretch, moved);
}

export function unmatchStretch(match: Match, { first, last }: Stretch): Match {
  return new Map(Array.from(match).filter(([residue]) => residue < first || residue > last));
}
