import { useCallback, useState } from 'react';
import { aminoAcidGroups } from '@/lib/amino-acid-colors';
import useIsDark from '@/hooks/useIsDark';

export type ResidueGroup = keyof typeof aminoAcidGroups;

const GROUPS = Object.keys(aminoAcidGroups) as ResidueGroup[];
const defaultColors = () =>
  Object.fromEntries(GROUPS.map(group => [group, aminoAcidGroups[group].color])) as Record<ResidueGroup, string>;

/** The amino-acid colors of a sequence logo, which the visitor can change per group (ResidueColorPickers). The near-black
 * default of P, G and A is drawn white in dark mode. */
export default function useResidueColors() {
  const dark = useIsDark();
  const [colors, setColors] = useState(defaultColors);

  const groupColor = useCallback(
    (group: ResidueGroup) =>
      dark && group === 'small' && colors.small === aminoAcidGroups.small.color ? '#FFFFFF' : colors[group],
    [colors, dark]
  );
  const residueColor = useCallback(
    (residue: string) => {
      const group = GROUPS.find(name => aminoAcidGroups[name].residues.includes(residue.toUpperCase()));
      return group ? groupColor(group) : '#000000';
    },
    [groupColor]
  );
  const setGroupColor = (group: ResidueGroup, color: string) => setColors(previous => ({ ...previous, [group]: color }));
  const resetColors = () => setColors(defaultColors());

  return { groupColor, residueColor, setGroupColor, resetColors };
}
