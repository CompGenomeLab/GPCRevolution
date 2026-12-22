import { cn } from '@/lib/utils';

export default function ResetColorsButton({ onClick, title = 'Reset colors to default', className }:
  { onClick: () => void; title?: string; className?: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(className, 'px-3 py-1 text-xs bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground rounded border transition-colors')}
      title={title}
    >
      Reset
    </button>
  );
}
