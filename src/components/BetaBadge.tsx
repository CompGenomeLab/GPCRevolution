import { cn } from '@/lib/utils';

/** The small "Beta" box beside a menu entry (search scope menu, Tools menu). */
export function BetaBadge({ className }: { className?: string }) {
  return (
    <span className={cn('rounded-sm bg-[#424874]/10 px-1 py-px text-[10px] font-semibold uppercase leading-none',
      'tracking-wide text-[#424874] dark:bg-[#E6E6FA]/15 dark:text-[#E6E6FA]', className)}>
      Beta
    </span>
  );
}
