import type { ConservationRow } from '@/lib/conservation';

/**
 * Conservation and entropy of one position of a reference receptor across several groups, as in the family-wide analysis of the
 * manuscript (`family_wide_conservation_entropy_calculate.py`). A group is a receptor (its orthologs) in a family, or a family
 * in the superfamily: this code does not know which. What differs between the uses is only which residues count as the same,
 * the `same` function.
 */

/** What one group says about one position of the reference. */
export interface GroupCall {
  /** the group is conserved at this position */
  conserved: boolean;
  /** its conserved residue; '-' where the group has a gap at this position */
  residue: string;
}

export interface ColumnSummary {
  /** % of the groups that are conserved at this position; groups with a gap count as not conserved */
  percentConserved: number;
  /** Shannon entropy in bits of the residues of all groups, gaps and groups that are not conserved included */
  entropy: number;
  groups: number;
}

/** Residues that count as the same. The identity gives the analysis of the manuscript; a table of similar residues widens it. */
export type SameResidue = (residue: string) => string;
export const IDENTICAL: SameResidue = residue => residue;

/** Percent conserved and entropy of one position, from the call of each group. */
export function summarizeColumn(calls: GroupCall[], same: SameResidue = IDENTICAL): ColumnSummary {
  const groups = calls.length;
  if (groups === 0) return { percentConserved: 0, entropy: 0, groups };
  const counts = new Map<string, number>();
  let conserved = 0;
  for (const call of calls) {
    if (call.conserved) conserved++;
    const key = same(call.residue);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / groups;
    entropy -= p * Math.log2(p);
  }
  return { percentConserved: (conserved / groups) * 100, entropy, groups };
}

/**
 * The call of a group at a position, from its row of the conservation file, with a fixed threshold: conserved when the
 * conservation of its orthologs is at least `threshold` (%). Without a row, the group has a gap at this position. When several
 * residues are conserved ('M/L'), the first is taken, as in the manuscript.
 */
export function callGroup(
  row: Pick<ConservationRow, 'conservation' | 'conservedAA'> | undefined,
  threshold: number
): GroupCall {
  if (!row) return { conserved: false, residue: '-' };
  return { conserved: row.conservation >= threshold, residue: row.conservedAA.split('/')[0] || '-' };
}
