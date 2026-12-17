import { Bond, StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure';
import type { Location } from 'molstar/lib/mol-model/location';
import type { ColorTheme } from 'molstar/lib/mol-theme/color';
import { ColorThemeCategory } from 'molstar/lib/mol-theme/color/categories';
import type { ThemeDataContext } from 'molstar/lib/mol-theme/theme';
import { Color } from 'molstar/lib/mol-util/color';
import { ParamDefinition as PD } from 'molstar/lib/mol-util/param-definition';

const params = {
  low: PD.Color(Color(0xffffff)),
  middle: PD.Color(Color(0xffffff)),
  high: PD.Color(Color(0xfcb315)),
  /** value of the middle color; the low color is at 0 and the high color at 100 */
  from: PD.Numeric(50, { min: 0, max: 99, step: 1 }),
  /** raised when the values change, so that Mol* colors again */
  version: PD.Numeric(0),
};
type Params = typeof params;

export const RESIDUE_VALUE_THEME = 'residue-value';

/** value (0 to 100) of a residue, by its number in the structure's sequence (label_seq_id) */
export type ResidueValues = Map<number, number>;

/**
 * Color theme over three colors by a value per residue. Residues without a value get the low color. The values are
 * read from `source`, where they can be replaced.
 */
export function residueValueTheme(source: { current: ResidueValues }): ColorTheme.Provider<Params, typeof RESIDUE_VALUE_THEME> {
  const factory = (_: ThemeDataContext, props: PD.Values<Params>): ColorTheme<Params> => {
    const colorOf = (location: StructureElement.Location) => {
      const value = source.current.get(StructureProperties.residue.label_seq_id(location));
      if (value === undefined) return props.low;
      if (value < props.from) return Color.interpolate(props.low, props.middle, Math.max(0, value / props.from));
      return Color.interpolate(props.middle, props.high, Math.min(1, (value - props.from) / (100 - props.from)));
    };
    const atom = StructureElement.Location.create(undefined);
    return {
      factory,
      granularity: 'group',
      color: (location: Location) => {
        if (StructureElement.Location.is(location)) return colorOf(location);
        if (Bond.isLocation(location)) {
          atom.structure = location.aStructure;
          atom.unit = location.aUnit;
          atom.element = location.aUnit.elements[location.aIndex];
          return colorOf(atom);
        }
        return props.low;
      },
      props,
    };
  };
  return {
    name: RESIDUE_VALUE_THEME,
    label: 'Residue Value',
    category: ColorThemeCategory.Residue,
    factory,
    getParams: () => params,
    defaultValues: PD.getDefaultValues(params),
    isApplicable: () => true,
  };
}
