import { Structure, StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure';
import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder';
import type { Expression } from 'molstar/lib/mol-script/language/expression';
import { StateTransforms } from 'molstar/lib/mol-plugin-state/transforms';
import type { PluginContext } from 'molstar/lib/mol-plugin/context';
import { Color } from 'molstar/lib/mol-util/color';
import type { Chain } from '@/lib/structure/compare';
import type { LoadedStructure } from '@/lib/structure/sources';
import { RESIDUE_COLOR_THEME, residueColorTheme, type ChainColors } from './residue-color-theme';

/** A receptor chain, colored residue by residue. */
export interface ColoredChain {
  /** label_asym_id */
  chain: string;
  /** colors as #rrggbb, by residue number (label_seq_id); the other residues get the base color */
  colors: Map<number, string>;
  /** residue numbers (label_seq_id) shown as spheres, or as `residuesAs` of the style says; only residues with coordinates */
  spheres: number[];
}

/** How residues are picked out: spheres of all their atoms, one sphere at the C-alpha atom, or sticks of the side chain. */
export type ResidueShape = 'spheres' | 'alpha-spheres' | 'sticks';

export interface ViewerStyle {
  /** the receptor chains; the view is centered on the first one */
  receptors: ColoredChain[];
  /** color (#rrggbb) of the residues of the receptors without a color of their own */
  base: string;
  /** the other chains that are shown, and their colors */
  others: Array<{ chain: string; color: string }>;
  /** color of the carbon atoms of the ligands, or null to hide them */
  ligands: string | null;
  /** opacity of the spheres or sticks, 0 to 1 */
  opacity: number;
  /** 'spheres' if not given */
  residuesAs?: ResidueShape;
}

const hexColor = (hex: string) => Color(parseInt(hex.slice(1), 16));

/** names of the parts in the state of Mol* */
const PART = { receptor: 'receptor', ligands: 'ligands', spheres: 'conserved-residues' };
const DRAWN = { receptor: 'receptor-cartoon', ligands: 'ligands-drawn', spheres: 'conserved-spheres' };
const otherPart = (chain: string) => `chain-${chain}`;
const otherDrawn = (chain: string) => `chain-${chain}-cartoon`;

const inChain = (chain: string) => MS.core.rel.eq([MS.ammp('label_asym_id'), chain]);
const inChains = (chains: string[]) => MS.core.set.has([MS.set(...chains), MS.ammp('label_asym_id')]);
const receptorChains = (style: ViewerStyle) => style.receptors.map(r => r.chain);
const hasSpheres = (style: ViewerStyle) => style.receptors.some(r => r.spheres.length);

const part = (label: string, expression: Expression) => ({
  type: { name: 'expression' as const, params: expression },
  nullIfEmpty: false,
  label,
});

const shapeOf = (style: ViewerStyle) => style.residuesAs ?? 'spheres';
const atomIn = (...names: string[]) => MS.core.set.has([MS.set(...names), MS.ammp('label_atom_id')]);
/** The atoms drawn of a residue. Sticks start at the C-alpha atom, on the cartoon; the ring of proline includes its N. */
const shapeAtoms = (shape: ResidueShape) => {
  if (shape === 'alpha-spheres') return { 'atom-test': atomIn('CA') };
  if (shape === 'sticks') {
    const proline = MS.core.rel.eq([MS.ammp('label_comp_id'), 'PRO']);
    return {
      'atom-test': MS.core.logic.or([
        MS.core.logic.not([atomIn('N', 'C', 'O', 'OXT')]),
        MS.core.logic.and([proline, atomIn('N')]),
      ]),
    };
  }
  return {};
};

const sphereResidues = (style: ViewerStyle) =>
  part(
    shapeOf(style) === 'sticks' ? 'Residues as sticks' : 'Residues as spheres',
    MS.struct.combinator.merge(
      style.receptors
        .filter(r => r.spheres.length)
        .map(r =>
          MS.struct.generator.atomGroups({
            'chain-test': inChain(r.chain),
            'residue-test': MS.core.set.has([MS.set(...r.spheres), MS.ammp('label_seq_id')]),
            ...shapeAtoms(shapeOf(style)),
          })
        )
    )
  );

const uniformColor = (color: string) => ({ name: 'uniform', params: { value: hexColor(color) } });
const ligandColor = (color: string) => ({ name: 'element-symbol', params: { carbonColor: uniformColor(color) } });

/** Names of the ligands of a structure, without water. */
function ligandNames(structure: Structure): string[] {
  const names = new Set<string>();
  const location = StructureElement.Location.create(structure);
  for (const unit of structure.units) {
    location.unit = unit;
    location.element = unit.elements[0];
    if (StructureProperties.entity.type(location) !== 'non-polymer') continue;
    for (let i = 0; i < unit.elements.length; i++) {
      location.element = unit.elements[i];
      names.add(StructureProperties.atom.label_comp_id(location));
    }
  }
  return Array.from(names);
}

/** The protein and nucleic acid chains of a structure; proteins with their sequence, including residues without coordinates. */
function polymerChains(structure: Structure): Chain[] {
  const chains = new Map<string, { chain: Chain; authors: Map<number, string> }>();
  const { chain: ofChain, residue: ofResidue, entity } = StructureProperties;
  const location = StructureElement.Location.create(structure);
  for (const unit of structure.units) {
    location.unit = unit;
    location.element = unit.elements[0];
    if (entity.type(location) !== 'polymer') continue;
    const sequence = unit.model.sequence.byEntityKey[entity.key(location)]?.sequence;

    const id = ofChain.label_asym_id(location);
    let entry = chains.get(id);
    if (!entry) {
      const chain = {
        id,
        author: ofChain.auth_asym_id(location),
        description: entity.pdbx_description(location).join(', '),
        residues: [],
      };
      entry = { chain, authors: new Map() };
      chains.set(id, entry);
    }
    for (let i = 0; i < unit.elements.length; i++) {
      location.element = unit.elements[i];
      const seqId = ofResidue.label_seq_id(location);
      if (!entry.authors.has(seqId)) {
        entry.authors.set(seqId, `${ofResidue.auth_seq_id(location)}${ofResidue.pdbx_PDB_ins_code(location)}`);
      }
    }
    if (sequence?.kind === 'protein' && !entry.chain.residues.length) {
      for (let i = 0; i < sequence.length; i++) {
        entry.chain.residues.push({ seqId: sequence.seqId.value(i), aa: sequence.code.value(i) });
      }
    }
  }
  return Array.from(chains.values(), ({ chain, authors }) => ({
    ...chain,
    residues: chain.residues.map(r => ({ ...r, author: authors.get(r.seqId) })),
  }));
}

/**
 * Read a structure. Returns its chains and ligands, and the function that draws it: a cartoon of the receptor chains, spheres for a set
 * of their residues, and the ligands and other chains that are wanted. Call it again with another style to change the drawing.
 */
export async function openStructure(plugin: PluginContext, file: LoadedStructure) {
  const { builders } = plugin;
  const data = await builders.data.rawData({ data: file.data, label: file.id });
  const trajectory = await builders.structure.parseTrajectory(data, file.format);
  const model = await builders.structure.createModel(trajectory);
  // as deposited: the biological assembly can repeat the receptor
  const structure = await builders.structure.createStructure(model, { name: 'model', params: {} });
  if (!structure.data) throw new Error('The file has no structure');

  const source: { current: ChainColors } = { current: new Map() };
  let version = 0;
  plugin.representation.structure.themes.colorThemeRegistry.add(residueColorTheme(source));
  const theme = (style: ViewerStyle) => ({
    name: RESIDUE_COLOR_THEME,
    params: { base: hexColor(style.base), version },
  });
  /** the colors of the receptors as Mol* colors, when they are not those already given to the theme */
  const setColors = (style: ViewerStyle, before: ViewerStyle | null) => {
    const same =
      before?.receptors.length === style.receptors.length &&
      style.receptors.every((r, i) => r.chain === before.receptors[i].chain && r.colors === before.receptors[i].colors);
    if (same) return false;
    source.current = new Map(
      style.receptors.map(r => [r.chain, new Map(Array.from(r.colors, ([seqId, color]) => [seqId, hexColor(color)]))])
    );
    version++;
    return true;
  };

  const { registry } = plugin.representation.structure;
  const { StructureComponent } = StateTransforms.Model;
  const { StructureRepresentation3D } = StateTransforms.Representation;
  const cartoon = { name: 'cartoon', params: registry.get('cartoon').defaultValues };
  const cartoonSize = { name: 'uniform', params: { value: 1 } };
  const sphereType = (style: ViewerStyle) =>
    shapeOf(style) === 'sticks'
      ? {
          name: 'ball-and-stick',
          // atoms as wide as the bonds
          params: { ...registry.get('ball-and-stick').defaultValues, sizeFactor: 0.3, sizeAspectRatio: 1, alpha: style.opacity },
        }
      : { name: 'spacefill', params: { ...registry.get('spacefill').defaultValues, alpha: style.opacity } };
  const sphereSize = (style: ViewerStyle) =>
    shapeOf(style) === 'sticks' ? { name: 'uniform', params: { value: 1 } } : { name: 'physical', params: { scale: 1 } };

  type Update = ReturnType<typeof plugin.state.data.build>;
  // Parts without atoms are not added: on an empty part Mol* replaces the type of the drawing by another.
  const addSpheres = (update: Update, style: ViewerStyle) =>
    update
      .to(structure)
      .apply(StructureComponent, sphereResidues(style), { ref: PART.spheres })
      .apply(
        StructureRepresentation3D,
        { type: sphereType(style), colorTheme: theme(style), sizeTheme: sphereSize(style) },
        { ref: DRAWN.spheres }
      );

  const exists = (ref: string) => plugin.state.data.cells.has(ref);
  const contents = { chains: polymerChains(structure.data), ligands: ligandNames(structure.data) };
  let previous: ViewerStyle | null = null;

  const draw = async (style: ViewerStyle) => {
    const newColors = setColors(style, previous);
    // the same receptor chains: the drawing is changed; other chains: it is made again
    const before = previous && receptorChains(previous).join() === receptorChains(style).join() ? previous : null;
    const update = plugin.state.data.build();

    if (!before) {
      const others = previous?.others.map(o => otherPart(o.chain)) ?? [];
      for (const ref of [...Object.values(PART), ...others]) if (exists(ref)) update.delete(ref);
      update
        .to(structure)
        .apply(StructureComponent, part('Receptor', MS.struct.generator.atomGroups({ 'chain-test': inChains(receptorChains(style)) })), {
          ref: PART.receptor,
        })
        .apply(
          StructureRepresentation3D,
          { type: cartoon, colorTheme: theme(style), sizeTheme: cartoonSize },
          { ref: DRAWN.receptor }
        );
      if (hasSpheres(style)) addSpheres(update, style);
    }

    const othersBefore = new Map(before?.others.map(o => [o.chain, o.color]));
    for (const { chain, color } of style.others) {
      if (!othersBefore.has(chain)) {
        update
          .to(structure)
          .apply(StructureComponent, part(`Chain ${chain}`, MS.struct.generator.atomGroups({ 'chain-test': inChain(chain) })), {
            ref: otherPart(chain),
          })
          .apply(
            StructureRepresentation3D,
            { type: cartoon, colorTheme: uniformColor(color), sizeTheme: cartoonSize },
            { ref: otherDrawn(chain) }
          );
      } else if (othersBefore.get(chain) !== color) {
        update.to(otherDrawn(chain)).update(StructureRepresentation3D, old => ({ ...old, colorTheme: uniformColor(color) }));
      }
      othersBefore.delete(chain);
    }
    for (const chain of othersBefore.keys()) update.delete(otherPart(chain));

    const ligandsBefore = before?.ligands ?? null;
    const ligands = contents.ligands.length ? style.ligands : null;
    if (ligands && !ligandsBefore) {
      const type = { name: 'static' as const, params: 'ligand' as const };
      update
        .to(structure)
        .apply(StructureComponent, { type, nullIfEmpty: true, label: 'Ligands' }, { ref: PART.ligands })
        .apply(
          StructureRepresentation3D,
          {
            type: { name: 'ball-and-stick', params: registry.get('ball-and-stick').defaultValues },
            colorTheme: ligandColor(ligands),
            sizeTheme: { name: 'physical', params: { scale: 1 } },
          },
          { ref: DRAWN.ligands }
        );
    } else if (!ligands && ligandsBefore) {
      if (exists(PART.ligands)) update.delete(PART.ligands);
    } else if (ligands && ligands !== ligandsBefore) {
      update.to(DRAWN.ligands).update(StructureRepresentation3D, old => ({ ...old, colorTheme: ligandColor(ligands) }));
    }

    if (before) {
      const recolor = newColors || style.base !== before.base;
      if (recolor) {
        update.to(DRAWN.receptor).update(StructureRepresentation3D, old => ({ ...old, colorTheme: theme(style) }));
      }
      const spheres = (s: ViewerStyle) => s.receptors.map(r => `${r.chain}:${r.spheres.join()}`).join(';');
      if (!hasSpheres(style)) {
        if (hasSpheres(before)) update.delete(PART.spheres);
      } else if (!hasSpheres(before)) {
        addSpheres(update, style);
      } else if (shapeOf(style) !== shapeOf(before)) {
        update.delete(PART.spheres);
        addSpheres(update, style);
      } else {
        if (recolor || style.opacity !== before.opacity) {
          update
            .to(DRAWN.spheres)
            .update(StructureRepresentation3D, old => ({ ...old, type: sphereType(style), colorTheme: theme(style) }));
        }
        if (spheres(style) !== spheres(before)) {
          update.to(PART.spheres).update(StructureComponent, () => sphereResidues(style));
        }
      }
    }
    await update.commit();
    previous = style;
  };

  return { ...contents, draw };
}
