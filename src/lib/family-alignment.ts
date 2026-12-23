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

/** The warning for a comparison of `genes` of one family, if its alignment is temporary. */
export function alignmentWarning(family: string | undefined, genes: string[]) {
  const entry = family ? TEMPORARY_ALIGNMENTS[family] : undefined;
  if (!entry) return undefined;
  const affected = entry.genes?.filter(gene => genes.includes(gene));
  return affected?.length === 0 ? undefined : entry.warning((affected ?? []).join(' and '));
}

/** Error for receptors that have a page but are not in the human alignment of their family. */
export const notInAlignment = (genes: string[]) =>
  `${genes.join(', ')} ${genes.length > 1 ? 'are' : 'is'} not in the human alignment of the family, so ${
    genes.length > 1 ? 'they' : 'it'
  } cannot be used in this tool.`;
