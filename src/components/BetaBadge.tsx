import { cn } from '@/lib/utils';

/** The small "Beta" box beside a menu entry (search scope menu, Tools menu). */
export function BetaBadge({ className }: { className?: string }) {
  return (
    <span className={cn('rounded-sm bg-brand/10 px-1 py-px text-[10px] font-semibold uppercase leading-none',
      'tracking-wide text-brand dark:bg-brand-soft/15 dark:text-brand-soft', className)}>
      Beta
    </span>
  );
}
