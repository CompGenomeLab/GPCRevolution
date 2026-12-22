import { useCallback, useMemo, useState } from 'react';

export interface HoverTooltipState {
  visible: boolean;
  x: number;
  y: number;
  /** HTML */
  content: string;
}

/** The state of a tooltip that follows the pointer over a D3 drawing; HoverTooltip shows it. */
export default function useHoverTooltip() {
  const [tooltip, setTooltip] = useState<HoverTooltipState>({ visible: false, x: 0, y: 0, content: '' });

  const showTooltip = useCallback(
    (event: MouseEvent, content: string) => setTooltip({ visible: true, x: event.clientX, y: event.clientY, content }),
    []
  );
  const moveTooltip = useCallback(
    (event: MouseEvent) => setTooltip(previous => ({ ...previous, x: event.clientX, y: event.clientY })),
    []
  );
  const hideTooltip = useCallback(() => setTooltip(previous => ({ ...previous, visible: false })), []);

  /** the same object on every render, for the dependencies of a drawing effect */
  const actions = useMemo(() => ({ showTooltip, moveTooltip, hideTooltip }), [showTooltip, moveTooltip, hideTooltip]);
  return { tooltip, actions };
}
