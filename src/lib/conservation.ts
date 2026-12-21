import { newerVersionLine } from '@/lib/uniprot-version';
import type { ConservationData } from '@/types/comparison';

/** One residue of a receptor page: a row of public/conservation_files/<gene>_conservation.txt. */
export interface ConservationRow {
  residue: number;
  /** % */
  conservation: number;
  conservedAA: string;
  humanAA: string;
  region: string;
  gpcrdb: string;
  /** tooltip line on the residue in UniProt 2025_02, if it changed */
  newer: string;
}

export function parseConservation(text: string): ConservationRow[] {
  const rows: ConservationRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.trim().split(/\t/);
    const residue = Number(parts[0]);
    const conservation = parseFloat(parts[1]);
    if (parts.length < 6 || !Number.isInteger(residue) || Number.isNaN(conservation)) continue;
    const humanAA = parts[3] || '';
    rows.push({
      residue,
      conservation,
      conservedAA: parts[2] || '',
      humanAA,
      region: parts[4] || '',
      gpcrdb: parts[5] || '',
      newer: newerVersionLine(residue, humanAA, parts[6]),
    });
  }
  return rows;
}

/** The same rows as the comparison tools use them, by residue number. */
export function conservationByResidue(text: string): Record<string, ConservationData> {
  return Object.fromEntries(
    parseConservation(text).map(({ residue, conservation, conservedAA, humanAA, region, gpcrdb }) => [
      residue,
      { conservation, conservedAA, aa: humanAA, region, gpcrdb },
    ])
  );
}

/** Tooltip of a residue, the same on the snake plot and on the structure. */
export function residueTooltip(residue: string | number, row: ConservationRow, extra = '') {
  return [
    `<strong>Residue #:</strong> ${residue}`,
    `<strong>Conservation %:</strong> ${row.conservation}%`,
    `<strong>Conserved AA:</strong> ${row.conservedAA}`,
    `<strong>Human AA:</strong> ${row.humanAA}`,
    `<strong>Region:</strong> ${row.region}`,
    `<strong>GPCRdb #:</strong> ${row.gpcrdb}`,
    row.newer,
    extra,
  ]
    .filter(Boolean)
    .join('<br/>');
}
