import { Structure, StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure';
import { MolScriptBuilder as MS } from 'molstar/lib/mol-script/language/builder';
import type { Expression } from 'molstar/lib/mol-script/language/expression';
import { StateTransforms } from 'molstar/lib/mol-plugin-state/transforms';
import type { PluginContext } from 'molstar/lib/mol-plugin/context';
import { Color } from 'molstar/lib/mol-util/color';
import type { Chain } from '@/lib/structure/compare';
import type { LoadedStructure } from '@/lib/structure/sources';
import { RESIDUE_VALUE_THEME, residueValueTheme, type ResidueValues } from './residue-value-theme';

export interface ViewerStyle {
  /** the receptor (label_asym_id) */
  chain: string;
  /** the other chains that are shown, and their colors */
  others: Array<{ chain: string; color: string }>;
  /** color of the carbon atoms of the ligands, or null to hide them */
  ligands: string | null;
  values: ResidueValues;
  /** colors as #rrggbb */
  low: string;
  middle: string;
  high: string;
  /** value of the middle color; the low color is at 0 and the high color at 100 */
  from: number;
  /** opacity of the spheres, 0 to 1 */
  opacity: number;
  /** residue numbers (label_seq_id) of the receptor shown as spheres; only residues with coordinates */
  spheres: number[];
}

const hexColor = (hex: string) => Color(parseInt(hex.slice(1), 16));

/** names of the parts in the state of Mol* */
const PART = { receptor: 'receptor', ligands: 'ligands', spheres: 'conserved-residues' };
const DRAWN = { receptor: 'receptor-cartoon', ligands: 'ligands-drawn', spheres: 'conserved-spheres' };
const otherPart = (chain: string) => `chain-${chain}`;
const otherDrawn = (chain: string) => `chain-${chain}-cartoon`;

const inChain = (chain: string) => MS.core.rel.eq([MS.ammp('label_asym_id'), chain]);

const part = (label: string, expression: Expression) => ({
  type: { name: 'expression' as const, params: expression },
  nullIfEmpty: false,
  label,
});

const sphereResidues = (style: ViewerStyle) =>
  part(
    'Conserved residues',
    MS.struct.generator.atomGroups({
      'chain-test': inChain(style.chain),
      'residue-test': MS.core.set.has([MS.set(...style.spheres), MS.ammp('label_seq_id')]),
    })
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
 * Read a structure. Returns its chains and ligands, and the function that draws it: a cartoon of the receptor, spheres for a set
 * of its residues, and the ligands and other chains that are wanted. Call it again with another style to change the drawing.
 */
export async function openStructure(plugin: PluginContext, file: LoadedStructure) {
  const { builders } = plugin;
  const data = await builders.data.rawData({ data: file.data, label: file.id });
  const trajectory = await builders.structure.parseTrajectory(data, file.format);
  const model = await builders.structure.createModel(trajectory);
  // as deposited: the biological assembly can repeat the receptor
  const structure = await builders.structure.createStructure(model, { name: 'model', params: {} });
  if (!structure.data) throw new Error('The file has no structure');

  const source: { current: ResidueValues } = { current: new Map() };
  let version = 0;
  plugin.representation.structure.themes.colorThemeRegistry.add(residueValueTheme(source));
  const theme = (style: ViewerStyle) => ({
    name: RESIDUE_VALUE_THEME,
    params: {
      low: hexColor(style.low),
      middle: hexColor(style.middle),
      high: hexColor(style.high),
      from: style.from,
      version,
    },
  });

  const { registry } = plugin.representation.structure;
  const { StructureComponent } = StateTransforms.Model;
  const { StructureRepresentation3D } = StateTransforms.Representation;
  const cartoon = { name: 'cartoon', params: registry.get('cartoon').defaultValues };
  const cartoonSize = { name: 'uniform', params: { value: 1 } };
  const sphereType = (style: ViewerStyle) => ({
    name: 'spacefill',
    params: { ...registry.get('spacefill').defaultValues, alpha: style.opacity },
  });

  type Update = ReturnType<typeof plugin.state.data.build>;
  // Parts without atoms are not added: on an empty part Mol* replaces the type of the drawing by another.
  const addSpheres = (update: Update, style: ViewerStyle) =>
    update
      .to(structure)
      .apply(StructureComponent, sphereResidues(style), { ref: PART.spheres })
      .apply(
        StructureRepresentation3D,
        { type: sphereType(style), colorTheme: theme(style), sizeTheme: { name: 'physical', params: { scale: 1 } } },
        { ref: DRAWN.spheres }
      );

  const exists = (ref: string) => plugin.state.data.cells.has(ref);
  const contents = { chains: polymerChains(structure.data), ligands: ligandNames(structure.data) };
  let previous: ViewerStyle | null = null;

  const draw = async (style: ViewerStyle) => {
    if (style.values !== source.current) {
      source.current = style.values;
      version++;
    }
    const before = previous?.chain === style.chain ? previous : null;
    const update = plugin.state.data.build();

    if (!before) {
      const others = previous?.others.map(o => otherPart(o.chain)) ?? [];
      for (const ref of [...Object.values(PART), ...others]) if (exists(ref)) update.delete(ref);
      update
        .to(structure)
        .apply(StructureComponent, part('Receptor', MS.struct.generator.atomGroups({ 'chain-test': inChain(style.chain) })), {
          ref: PART.receptor,
        })
        .apply(
          StructureRepresentation3D,
          { type: cartoon, colorTheme: theme(style), sizeTheme: cartoonSize },
          { ref: DRAWN.receptor }
        );
      if (style.spheres.length) addSpheres(update, style);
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
      const recolor =
        style.values !== before.values ||
        style.low !== before.low ||
        style.middle !== before.middle ||
        style.high !== before.high ||
        style.from !== before.from;
      if (recolor) {
        update.to(DRAWN.receptor).update(StructureRepresentation3D, old => ({ ...old, colorTheme: theme(style) }));
      }
      if (!style.spheres.length) {
        if (before.spheres.length) update.delete(PART.spheres);
      } else if (!before.spheres.length) {
        addSpheres(update, style);
      } else {
        if (recolor || style.opacity !== before.opacity) {
          update
            .to(DRAWN.spheres)
            .update(StructureRepresentation3D, old => ({ ...old, type: sphereType(style), colorTheme: theme(style) }));
        }
        if (style.spheres.join() !== before.spheres.join()) {
          update.to(PART.spheres).update(StructureComponent, () => sphereResidues(style));
        }
      }
    }
    await update.commit();
    previous = style;
  };

  return { ...contents, draw };
}
