import { familyName } from '@/lib/superfamily-trees/draw';

/**
 * The family of a human receptor as shown on the site, from its `class` key in public/receptors.json. The keys stay
 * short (A, B1, B2, C, F, T, Olfactory, Vomeronasal1, GP143, GP157) because the comparison tools load
 * public/alignments/class<key>_humans_MSA.fasta with them; the names are the families of the superfamily analysis.
 */
const CLASS_KEYS = new Set(['A', 'B1', 'B2', 'C', 'F', 'T']);

export const receptorFamily = (key: string) => familyName(CLASS_KEYS.has(key) ? `class${key}` : key);
