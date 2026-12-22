import { createPortal } from 'react-dom';
import type { HoverTooltipState } from '@/hooks/useHoverTooltip';

/** The tooltip of useHoverTooltip, `above` pixels over the pointer. */
export default function HoverTooltip({ tooltip, above = 60 }: { tooltip: HoverTooltipState; above?: number }) {
  if (!tooltip.visible) return null;
  return createPortal(
    <div
      className="fixed z-50 pointer-events-none bg-white text-black dark:bg-black dark:text-white text-xs sm:text-sm rounded border border-gray-300 dark:border-gray-600 px-1 py-0.5 sm:px-2 sm:py-1 max-w-xs sm:max-w-sm break-words leading-tight sm:leading-normal shadow-lg"
      style={{
        left: Math.min(tooltip.x + 10, window.innerWidth - 200),
        top: Math.max(tooltip.y - above, 10),
      }}
    >
      <div dangerouslySetInnerHTML={{ __html: tooltip.content }} />
    </div>,
    document.body
  );
}
