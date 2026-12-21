'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { drawBlocks, receptorBlocks } from '@/lib/combine-orthologs/alignment-view';
import type { AlignedSequence } from '@/types/combine-orthologs';

interface AlignmentBlocksProps {
  sequences: AlignedSequence[];
  /** size of the block of one residue, in px */
  width: number;
  height: number;
  /** width of the column with the receptor names, in px: that of the sequence names in the view with letters */
  namesWidth: number;
  dark: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}

/** Space between the names and the alignment, as in the view with letters. */
const GAP = 4;

/** The zoomed-out alignment: a colored block per residue, with the sequence and residue shown on hovering it, and the
 * name of each combined receptor beside its sequences. The canvas is as large as the view and stays in place while scrolling; the part in view is drawn on it. */
export function AlignmentBlocks({ sequences, width, height, namesWidth, dark, scrollRef }: AlignmentBlocksProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; header: string; text: string } | null>(null);
  const [view, setView] = useState({ top: 0, height: 0 });
  const receptors = useMemo(() => receptorBlocks(sequences), [sequences]);
  const columns = sequences.reduce((max, s) => Math.max(max, s.sequence.length), 0);

  useEffect(() => {
    const box = scrollRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    let frame = 0;
    const redraw = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // at once, so that the names move together with the drawing
        flushSync(() => setView({ top: box.scrollTop, height: box.clientHeight }));
        drawBlocks(canvas, {
          left: box.scrollLeft, top: box.scrollTop,
          width: Math.max(0, box.clientWidth - namesWidth - GAP), height: box.clientHeight,
        }, sequences, width, height, dark);
      });
    };
    const onScroll = () => {
      setTip(null);
      redraw();
    };
    redraw();
    box.addEventListener('scroll', onScroll);
    const observer = new ResizeObserver(redraw);
    observer.observe(box);
    return () => {
      cancelAnimationFrame(frame);
      box.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [sequences, width, height, namesWidth, dark, scrollRef]);

  const onMouseMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const box = scrollRef.current;
    if (!box) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const column = Math.floor((event.clientX - rect.left + box.scrollLeft) / width);
    const row = sequences[Math.floor((event.clientY - rect.top + box.scrollTop) / height)];
    const residue = row?.sequence[column];
    setTip(residue ? {
      x: event.clientX,
      y: event.clientY,
      header: row.header,
      text: `Column ${column + 1}: ${residue === '-' ? 'gap' : residue.toUpperCase()}`,
    } : null);
  };

  return (
    <div ref={scrollRef} className="h-[360px] sm:h-[640px] overflow-y-scroll overflow-x-auto relative bg-white text-black dark:bg-background dark:text-foreground">
      <div className="flex items-start"
           style={{ width: namesWidth + GAP + columns * width, height: sequences.length * height }}>
        <div className="sticky left-0 top-0 z-10 shrink-0 overflow-hidden border-r bg-white text-center dark:bg-background"
             style={{ width: namesWidth, height: view.height }}>
          {receptors.map(({ receptor, start, count }) => {
            // the part of the block in view: the name is centered in it
            const top = Math.max(0, start * height - view.top);
            const visible = Math.min(view.height, (start + count) * height - view.top) - top;
            if (visible <= 0) return null;
            const lineInView = start > 0 && start * height >= view.top;
            return (
              <div key={start}
                   className={`absolute inset-x-0 flex flex-col items-center justify-center overflow-hidden px-1 ${lineInView ? 'border-t border-t-current' : ''}`}
                   style={{ top, height: visible }}>
                <div className={visible < 28 ? 'text-xs font-semibold leading-none' : 'text-lg font-semibold sm:text-xl'}>{receptor}</div>
                {visible >= 52 && <div className="text-sm text-muted-foreground">{count} sequences</div>}
              </div>
            );
          })}
        </div>
        <canvas ref={canvasRef} className="sticky top-0 block shrink-0" style={{ left: namesWidth + GAP, marginLeft: GAP }} role="img" aria-label="Alignment as colored blocks"
                onMouseMove={onMouseMove} onMouseLeave={() => setTip(null)} />
      </div>
      {tip && (
        <div className="pointer-events-none fixed z-50 max-w-[380px] rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
             style={{ top: tip.y + 14, ...(tip.x > window.innerWidth / 2 ? { right: window.innerWidth - tip.x + 14 } : { left: tip.x + 14 }) }}>
          <div className="font-semibold">{tip.header}</div>
          <div>{tip.text}</div>
        </div>
      )}
    </div>
  );
}
