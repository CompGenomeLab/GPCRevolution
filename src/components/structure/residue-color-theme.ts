import { Bond, StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure';
import type { Location } from 'molstar/lib/mol-model/location';
import type { ColorTheme } from 'molstar/lib/mol-theme/color';
import { ColorThemeCategory } from 'molstar/lib/mol-theme/color/categories';
import type { ThemeDataContext } from 'molstar/lib/mol-theme/theme';
import { Color } from 'molstar/lib/mol-util/color';
import { ParamDefinition as PD } from 'molstar/lib/mol-util/param-definition';

const params = {
  /** color of the residues that have none of their own */
  base: PD.Color(Color(0xffffff)),
  /** raised when the colors change, so that Mol* colors again */
  version: PD.Numeric(0),
};
type Params = typeof params;

export const RESIDUE_COLOR_THEME = 'residue-color';

/** colors of residues, by chain (label_asym_id), then by residue number in the chain's sequence (label_seq_id) */
export type ChainColors = Map<string, Map<number, Color>>;

/**
 * Color theme with a color for each residue, read from `source`, where the colors can be replaced. Residues without a color
 * get the base color.
 */
export function residueColorTheme(source: { current: ChainColors }): ColorTheme.Provider<Params, typeof RESIDUE_COLOR_THEME> {
  const factory = (_: ThemeDataContext, props: PD.Values<Params>): ColorTheme<Params> => {
    const { chain, residue } = StructureProperties;
    const colorOf = (location: StructureElement.Location) =>
      source.current.get(chain.label_asym_id(location))?.get(residue.label_seq_id(location)) ?? props.base;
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
        return props.base;
      },
      props,
    };
  };
  return {
    name: RESIDUE_COLOR_THEME,
    label: 'Residue Color',
    category: ColorThemeCategory.Residue,
    factory,
    getParams: () => params,
    defaultValues: PD.getDefaultValues(params),
    isApplicable: () => true,
  };
}
