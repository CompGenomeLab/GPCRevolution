'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { useTheme } from 'next-themes';
import { AlignmentBlocks } from '@/components/combine-orthologs/AlignmentBlocks';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { aminoAcidColor } from '@/lib/amino-acid-colors';
import { DEFAULT_FONT, DEFAULT_ZOOM, ZOOM_STEPS, cellSize, lineHeight, zoomPercent } from '@/lib/combine-orthologs/alignment-view';
import type { AlignedSequence } from '@/types/combine-orthologs';

/** The sequence cut into runs of one color (a run without color: gaps and letters such as X). */
const colorRuns = (sequence: string, dark: boolean) => {
  const runs: { color?: string; text: string }[] = [];
  for (const residue of sequence.toUpperCase()) {
    const color = aminoAcidColor(residue, dark);
    const last = runs[runs.length - 1];
    if (last && last.color === color) last.text += residue;
    else runs.push({ color, text: residue });
  }
  return runs;
};

const ColoredSequence = React.memo(({ sequence, dark }: { sequence: string; dark: boolean }) => {
  return (
    <span className="leading-none tracking-normal">
      {colorRuns(sequence, dark).map(({ color, text }, index) => (
        <span key={index} style={{ color }}>{text}</span>
      ))}
    </span>
  );
});

ColoredSequence.displayName = 'ColoredSequence';

const getShortHeader = (header: string) => {
  const parts = header.split('|');
  return parts.length >= 3 ? parts[2] : header;
};

/** The combined alignment: letters in the amino-acid colors, or colored blocks when zoomed out. */
export function AlignmentViewer({ sequences }: { sequences: AlignedSequence[] }) {
  const dark = useTheme().resolvedTheme === 'dark';
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const step = ZOOM_STEPS[zoom];
  const letters = 'font' in step;
  const font = letters ? step.font : DEFAULT_FONT;
  const lettersRef = useRef<HTMLDivElement>(null);
  const blocksRef = useRef<HTMLDivElement>(null);
  const [namesWidth, setNamesWidth] = useState(0);
  /** the residue at the top left of the view, kept there when the zoom changes */
  const corner = useRef({ column: 0, row: 0 });

  const changeZoom = (next: number) => {
    const box = (letters ? lettersRef : blocksRef).current;
    const cell = cellSize(step);
    if (box) corner.current = { column: box.scrollLeft / cell.width, row: box.scrollTop / cell.height };
    // the view with blocks keeps the width of the names, so that the alignment stays in place
    const names = lettersRef.current?.querySelector('td');
    if (letters && names) setNamesWidth(names.offsetWidth);
    setZoom(next);
  };

  useLayoutEffect(() => {
    const box = ('font' in ZOOM_STEPS[zoom] ? lettersRef : blocksRef).current;
    const cell = cellSize(ZOOM_STEPS[zoom]);
    box?.scrollTo(corner.current.column * cell.width, corner.current.row * cell.height);
  }, [zoom]);

  return (
    <div className="w-full rounded-md">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-muted-foreground">Showing {sequences.length} sequences</p>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" aria-label="Zoom Out" title="Zoom Out"
                  disabled={zoom === 0} onClick={() => changeZoom(zoom - 1)}>
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Slider className="w-32 sm:w-40" min={0} max={ZOOM_STEPS.length - 1} step={1} value={[zoom]}
                  onValueChange={([value]) => changeZoom(value)} aria-label="Zoom" />
          <Button variant="ghost" size="sm" aria-label="Zoom In" title="Zoom In"
                  disabled={zoom === ZOOM_STEPS.length - 1} onClick={() => changeZoom(zoom + 1)}>
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" className="w-16 tabular-nums" title="Reset Zoom"
                  onClick={() => changeZoom(DEFAULT_ZOOM)}>
            {zoomPercent(step)}%
          </Button>
        </div>
      </div>
      {!letters && (
        <AlignmentBlocks sequences={sequences} width={step.width} height={step.height} namesWidth={namesWidth}
                         dark={dark} scrollRef={blocksRef} />
      )}
      {/* the letters stay on the page while the blocks show: drawing them again would be slow */}
      <div
        ref={lettersRef}
        className={`h-[360px] sm:h-[640px] overflow-y-scroll overflow-x-auto relative ${letters ? '' : 'hidden'}`}
      >
        <table className="w-full bg-white text-black dark:bg-background dark:text-foreground">
          <TableBody>
            {sequences.map((sequence, index) => (
              <TableRow
                key={index}
                className="font-semibold border-0 h-4 hover:bg-transparent"
              >
                <TableCell className="sticky left-0 w-[120px] sm:w-[200px] p-0 px-1 bg-white dark:bg-background z-30 border-r">
                  <div className="text-xs text-right leading-none font-semibold py-0.5">
                    <span className="sm:hidden">{getShortHeader(sequence.header)}</span>
                    <span className="hidden sm:inline">{sequence.header}</span>
                  </div>
                </TableCell>
                <TableCell className="p-0 px-1">
                  <div
                    className="py-0.5 font-mono"
                    style={{
                      fontSize: font,
                      lineHeight: `${lineHeight(font)}px`,
                      // rows out of view are not laid out (they stay searchable), which keeps zooming fast; this needs
                      // the size of the row: 1ch is the width of one letter (slightly more, as browsers round it)
                      contentVisibility: 'auto',
                      width: `${sequence.sequence.length * 1.001}ch`,
                      height: cellSize({ font }).height,
                    }}
                  >
                    <ColoredSequence sequence={sequence.sequence} dark={dark} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </table>
      </div>
    </div>
  );
}
