import type { Receptor } from '@/types/receptor';
import receptorRows from '../../public/receptors.json';

/** Every human receptor with a page. The file is read when the site is built, so it is there at once, without a fetch. */
export const receptors: Receptor[] = receptorRows;
