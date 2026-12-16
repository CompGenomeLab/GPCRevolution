import { AlertTriangle } from 'lucide-react';

import { alignmentWarning } from '@/lib/family-alignment';

/** Warning above the results of a comparison tool when the family alignment is temporary; nothing otherwise. */
export default function AlignmentWarning({ family, genes }: { family?: string; genes: string[] }) {
  const warning = alignmentWarning(family, genes);
  if (!warning) return null;
  return (
    <div
      role="note"
      className="mx-auto flex max-w-3xl gap-3 rounded-lg border border-amber-400/60 bg-amber-50 px-4 py-3 text-sm dark:bg-amber-950/30"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
      <p>{warning}</p>
    </div>
  );
}
