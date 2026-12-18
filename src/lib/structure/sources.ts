import { gunzipSync } from 'fflate';

/**
 * Where the structures of the receptor pages come from: AlphaFold DB, the PDB, a model stored on this site, or a file of the
 * reader. They are fetched when requested and not stored on the site, except the few GPCRdb models below; a file of the
 * reader is read in the browser and not sent anywhere.
 */
export interface LoadedStructure {
  source: 'alphafold' | 'gpcrdb' | 'pdb' | 'file';
  /** AlphaFold DB entry, PDB ID, model name or file name */
  id: string;
  /** text of a PDB or mmCIF file, or the bytes of a BinaryCIF file */
  data: string | Uint8Array<ArrayBuffer>;
  format: 'mmcif' | 'pdb';
  page?: string;
  /** version and average pLDDT of an AlphaFold model */
  version?: number;
  confidence?: number;
  /** what the reader should know about this structure */
  note?: string;
  /** the paper to cite for this structure */
  citation?: string;
}

/** A problem to show to the reader as it is. */
export class StructureError extends Error {}

interface AlphaFoldEntry {
  entryId: string;
  bcifUrl: string;
  latestVersion: number;
  globalMetricValue: number;
}

/** Receptors whose AlphaFold DB model is of another isoform, because the canonical sequence is too long for it. */
const ISOFORMS: Record<string, { accession: string; note: string }> = {
  Q8WXG9: {
    accession: 'Q8WXG9-2',
    note: 'Model of isoform 2, which covers residues 4360 to 6306 of this page. Its residue numbers differ from those of this page by 4339.',
  },
};

/**
 * The receptors whose full sequence AlphaFold DB has no model of, so that the model of GPCRdb is stored on this site
 * (`public/structures/gpcrdb/`). They are AlphaFold2-Multistate models of the inactive state, with the same sequence as the
 * page; the active ones are not used, because their chain is broken in many places. GPCRdb serves them as ZIP files and does
 * not allow requests from other websites, so they cannot be fetched when requested.
 */
const GPCRDB_MODELS: Record<string, { gene: string; entry: string }> = {
  Q9NYQ6: { gene: 'CELR1', entry: 'celr1_human_inactive' },
  Q9HCU4: { gene: 'CELR2', entry: 'celr2_human_inactive' },
  Q9NYQ7: { gene: 'CELR3', entry: 'celr3_human_inactive' },
  Q8IZF6: { gene: 'AGRG4', entry: 'agrg4_human_inactive' },
};

/** The stored GPCRdb model of a receptor, if there is one. */
export function gpcrdbModel(accession: string) {
  return GPCRDB_MODELS[accession];
}

/** The model of GPCRdb stored on this site, for the receptors without a full-length AlphaFold DB model. */
export async function fetchGpcrdbModel(accession: string, signal?: AbortSignal): Promise<LoadedStructure> {
  const model = GPCRDB_MODELS[accession];
  if (!model) throw new StructureError('No model of this receptor is stored on this site.');
  const file = `/structures/gpcrdb/${model.gene}_inactive_AFMS_2024-05-15_GPCRdb.pdb`;
  const response = await fetch(file, { signal });
  if (!response.ok) throw new Error(`${file}: status ${response.status}`);
  return {
    source: 'gpcrdb',
    id: `${model.gene} inactive (GPCRdb)`,
    data: await response.text(),
    format: 'pdb',
    page: `https://gpcrdb.org/structure/structure_models/receptor/${model.entry}`,
    note:
      'AlphaFold DB has no full-length model of this receptor, so the GPCRdb model is used.',
    citation: 'https://doi.org/10.1093/nar/gkac1013',
  };
}

/** `missing`: what to tell the reader when there is no such file. */
async function fetchBytes(url: string, signal?: AbortSignal, missing?: string) {
  const response = await fetch(url, { signal });
  if (response.status === 404 && missing) throw new StructureError(missing);
  if (!response.ok) throw new Error(`${url}: status ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** The AlphaFold DB model of a UniProt accession. */
export async function fetchAlphaFoldModel(accession: string, signal?: AbortSignal): Promise<LoadedStructure> {
  const none = 'AlphaFold DB has no model of the full sequence of this receptor. You can load a PDB entry or your own file.';
  const isoform = ISOFORMS[accession];
  const wanted = isoform?.accession ?? accession;
  const response = await fetch(`https://alphafold.ebi.ac.uk/api/prediction/${wanted}`, { signal });
  if (response.status === 404) throw new StructureError(none);
  if (!response.ok) throw new Error(`AlphaFold DB answered with status ${response.status}`);

  // The answer also lists the models of other isoforms. The file address contains the model version, so take it from here.
  const entries = (await response.json()) as AlphaFoldEntry[];
  const entry = entries.find(e => e.entryId === `AF-${wanted}-F1`);
  if (!entry) throw new StructureError(none);
  return {
    source: 'alphafold',
    id: entry.entryId,
    data: await fetchBytes(entry.bcifUrl, signal),
    format: 'mmcif',
    page: `https://alphafold.ebi.ac.uk/entry/${entry.entryId}`,
    version: entry.latestVersion,
    confidence: entry.globalMetricValue,
    note: isoform?.note,
  };
}

/** An entry of the PDB, by its ID. */
export async function fetchPdbEntry(text: string, signal?: AbortSignal): Promise<LoadedStructure> {
  const id = text.trim().toUpperCase();
  if (!/^([0-9][A-Z0-9]{3}|PDB_[0-9A-Z]{8})$/.test(id)) {
    throw new StructureError(`"${text.trim()}" is not a PDB ID. A PDB ID looks like 2RH1.`);
  }
  const data = await fetchBytes(`https://models.rcsb.org/${id.toLowerCase()}.bcif`, signal, `The PDB has no entry ${id}.`);
  return { source: 'pdb', id, data, format: 'mmcif', page: `https://www.rcsb.org/structure/${id}` };
}

/** A structure file of the reader: PDB, mmCIF or BinaryCIF, also compressed with gzip. */
export async function readStructureFile(file: File): Promise<LoadedStructure> {
  let bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name.replace(/\.gz$/i, '');
  if (name !== file.name) bytes = new Uint8Array(gunzipSync(bytes));
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  const base = { source: 'file' as const, id: file.name };
  if (extension === 'bcif') return { ...base, data: bytes, format: 'mmcif' };
  const text = new TextDecoder().decode(bytes);
  if (extension === 'cif' || extension === 'mmcif') return { ...base, data: text, format: 'mmcif' };
  if (extension === 'pdb' || extension === 'ent') return { ...base, data: text, format: 'pdb' };
  throw new StructureError('This file type is not supported. Use a .pdb, .ent, .cif, .mmcif or .bcif file.');
}
