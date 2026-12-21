import type { Receptor } from '@/types/receptor';

/** A residue of a conservation file, as the comparison tools read it (src/lib/receptorComparison.ts). */
export interface ConservationData {
  /** % */
  conservation: number;
  conservedAA: string;
  aa: string;
  region: string;
  gpcrdb: string;
}

/** A pair of aligned residues of two receptors, with its category in Differential Residue Conservation. */
export interface CategorizedResidue {
  category: string;
  resNum1: string;
  humanAa1: string;
  conservedAa1: string;
  perc1: number;
  resNum2: string;
  humanAa2: string;
  conservedAa2: string;
  perc2: number;
  region1: string;
  region2: string;
  gpcrdb1: string;
  gpcrdb2: string;
}

export interface ComparisonResult {
  receptor1: Receptor;
  receptor2: Receptor;
  categorizedResidues: CategorizedResidue[];
}

/** A row of the Multi-Receptor Comparison: <gene>_resNum, <gene>_AA, <gene>_gpcrdb, <gene>_region, ... */
export interface ResidueMapping {
  [key: string]: string;
}

/** Extra information of a column of the results tables. */
export interface ColumnMeta {
  parentColumn?: string;
}
