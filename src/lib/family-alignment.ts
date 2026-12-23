const addedReceptors = (family: string) => (genes: string) =>
  `The position of ${genes} in the ${family} family alignment is temporary and may contain more errors than those of the other receptors. Please interpret the results with greater caution.`;

/**
 * Human family alignments (public/alignments/class<key>_humans_MSA.fasta) that are temporary, by `class` key of
 * public/receptors.json, with the warning the comparison tools show. With `genes`, only those receptors are temporary
 * additions to an older alignment. Remove an entry when its alignment is replaced (see TODO.md).
 */
const TEMPORARY_ALIGNMENTS: Record<string, { genes?: string[]; warning: (genes: string) => string }> = {
  Vomeronasal1: {
    warning: () =>
      'The alignment of the Vomeronasal 1 family is temporary. It was generated with FAMSA and may contain more errors than those of the other families. Please interpret the results with greater caution.',
  },
  A: { genes: ['FFAR1'], warning: addedReceptors('Class A') },
  Olfactory: { genes: ['OR9H1'], warning: addedReceptors('Olfactory') },
  T: { genes: ['TA2R2'], warning: addedReceptors('Taste-2') },
};

/**
 * Receptors with misaligned helices in the family alignments, by `class` key (found 2026-12-23, see TODO.md). Remove an
 * entry when its alignment is replaced.
 */
const MISALIGNED_HELICES: Record<string, Record<string, string>> = {
  A: {
    GP141: 'TM5',
    GP149: 'TM6 and TM7',
    GP152: 'TM5',
    GP153: 'TM5, TM6 and TM7',
    GP160: 'TM1, TM3, TM5 and TM7',
    GP162: 'TM5, TM6 and TM7',
    LT4R2: 'TM1',
    OXYR: 'TM4',
  },
  B2: { AGRV1: 'TM1' },
};

function temporaryWarning(family: string, genes: string[]) {
  const entry = TEMPORARY_ALIGNMENTS[family];
  if (!entry) return undefined;
  const affected = entry.genes?.filter(gene => genes.includes(gene));
  return affected?.length === 0 ? undefined : entry.warning((affected ?? []).join(' and '));
}

function misalignedWarning(family: string, genes: string[]) {
  const helices = MISALIGNED_HELICES[family] ?? {};
  const affected = genes.filter(gene => helices[gene]).map(gene => `${gene} (${helices[gene]})`);
  if (affected.length === 0) return undefined;
  return `Some helices are partly or fully misaligned in the family alignment: ${affected.join('; ')}. Please interpret the results for these helices with greater caution.`;
}

/** The warning for a comparison of `genes` of one family, if its alignment is temporary or misaligned for them. */
export function alignmentWarning(family: string | undefined, genes: string[]) {
  if (!family) return undefined;
  const warnings = [temporaryWarning(family, genes), misalignedWarning(family, genes)].filter(Boolean);
  return warnings.length > 0 ? warnings.join(' ') : undefined;
}

/** Error for receptors that have a page but are not in the human alignment of their family. */
export const notInAlignment = (genes: string[]) =>
  `${genes.join(', ')} ${genes.length > 1 ? 'are' : 'is'} not in the human alignment of the family, so ${
    genes.length > 1 ? 'they' : 'it'
  } cannot be used in this tool.`;
