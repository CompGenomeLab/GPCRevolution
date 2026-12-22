import type { ReactNode } from 'react';
import { aminoAcidGroups } from '@/lib/amino-acid-colors';
import type useResidueColors from '@/hooks/useResidueColors';
import type { ResidueGroup } from '@/hooks/useResidueColors';

/** The legend of a sequence logo, with a color picker per amino-acid group; `children` follow the last one. */
export default function ResidueColorPickers({ groupColor, setGroupColor, children }:
  Pick<ReturnType<typeof useResidueColors>, 'groupColor' | 'setGroupColor'> & { children?: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-4 items-center justify-center">
      {(Object.keys(aminoAcidGroups) as ResidueGroup[]).map(group => (
        <div key={group} className="flex items-center gap-2">
          <input
            type="color"
            value={groupColor(group)}
            onChange={event => setGroupColor(group, event.target.value)}
            className="w-5 h-5 rounded cursor-pointer border"
            title={`Color for ${aminoAcidGroups[group].label}`}
          />
          <span className="text-base text-foreground">{aminoAcidGroups[group].label}</span>
        </div>
      ))}
      {children}
    </div>
  );
}
