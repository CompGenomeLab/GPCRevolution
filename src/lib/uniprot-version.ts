/**
 * Tooltip line for a residue that has another amino acid or number in UniProt 2025_02 than on the page, or is not in it.
 * `newer` is the last column of some conservation files (e.g. R129, or - when the residue is not there), see
 * scripts/use_alignment_sequence.py. Empty when there is nothing to show.
 */
export function newerVersionLine(residue: string | number, aa: string, newer?: string) {
  if (!newer || newer === `${aa}${residue}`) return '';
  return `<strong>UniProt 2021_03 → 2025_02:</strong> ${aa}${residue} → ${newer === '-' ? 'not present' : newer}`;
}
