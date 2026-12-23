import { AlertTriangle } from 'lucide-react';

import { alignmentWarning } from '@/lib/family-alignment';
import { receptors } from '@/lib/receptors';

/**
 * Warning in the form of a comparison tool as soon as a receptor with a temporary or misaligned position is entered; nothing
 * otherwise. `input`: gene names, comma-separated.
 */
export default function AlignmentWarning({ input }: { input: string }) {
  const names = new Set(input.split(',').map(name => name.trim().toLowerCase()));
  const selected = receptors.filter(r => names.has(r.geneName.toLowerCase()));
  const warnings = [...new Set(selected.map(r => r.class))]
    .map(family => alignmentWarning(family, selected.filter(r => r.class === family).map(r => r.geneName)))
    .filter(warning => warning !== undefined);
  return warnings.map(warning => (
    <div
      key={warning}
      role="note"
      className="mx-auto flex max-w-3xl gap-3 rounded-lg border border-amber-400/60 bg-amber-50 px-4 py-3 text-sm dark:bg-amber-950/30"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
      <p>{warning}</p>
    </div>
  ));
}
