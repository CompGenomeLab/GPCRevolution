'use client';

/** Pieces shared by the species page (SpeciesViewer) and its literature part (Literature): section frame,
 * taxonomy, sortable table header and TSV download. */

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { ControlHint } from '@/components/phyletic-distribution/ControlPanel';
import type { TaxonomyNode } from '@/types/species';

export const fmtInt = (n: number) => n.toLocaleString('en-US');

export const LINK = 'underline decoration-dotted hover:text-foreground';

/** Ranks shown before the lineage is expanded; the genome itself and the added groupings are always shown. */
const CANONICAL_RANKS = new Set(['domain', 'superkingdom', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species']);

/** The lineage from Eukaryota down to the genome, in our taxonomy: NCBI with the
 * groupings it lacks (Unikonta, Archaeplastida, Holozoa, Holomycota) added. Without a taxID (a genome of the
 * literature not resolved to an NCBI species) the ID and the links to NCBI and UniProt are left out. */
export function Taxonomy({ taxonomy, taxID }: { taxonomy: TaxonomyNode[]; taxID: string }) {
  const [expanded, setExpanded] = useState(false);
  const path = taxonomy;
  // the groupings we added (negative taxIDs) are always shown
  const canonical = path.filter((n, i) => CANONICAL_RANKS.has(n[2]) || n[0] < 0 || i === path.length - 1);
  const collapsible = canonical.length < path.length;
  const hidden = collapsible && !expanded ? path.length - canonical.length : 0;
  const shown = hidden ? canonical : path;
  const added = path.some(n => n[0] < 0);
  const toggle = (
    <button type="button" onClick={() => setExpanded(e => !e)}
            className="rounded border border-dashed px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
      {hidden ? `show all ${path.length} levels` : 'show main ranks only'}
    </button>
  );
  return (
    <Section title="Taxonomy" hint={<>
      The lineage of this genome, from Eukaryota down to the species, as in the NCBI Taxonomy. Only the main ranks
      are shown until the lineage is expanded. Groupings marked * were added by us and are not NCBI nodes.</>}>
      <div className="space-y-2 rounded-lg border px-4 py-3">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-1.5 text-sm">
        {shown.map(([id, name, rank], i) => {
          const last = i === shown.length - 1;
          const synthetic = id < 0;
          const label = rank && rank !== 'no rank' ? rank : '';
          return (
            <li key={id} className="inline-flex items-center gap-1">
              {synthetic ? (
                <span className="rounded border border-dashed border-amber-500 px-1.5 py-0.5 text-amber-800 dark:text-amber-300"
                      title={`${name}: a grouping we added; it is not an NCBI Taxonomy node`}>
                  {name}*
                </span>
              ) : (
                <a target="_blank" rel="noreferrer" title={label || undefined}
                   href={`https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=${id}`}
                   className={`rounded px-1.5 py-0.5 hover:bg-muted ${last ? 'font-semibold' : ''}`}>
                  {['genus', 'species', 'subspecies', 'strain', 'subgenus'].includes(rank) ? <i>{name}</i> : name}
                  {label && <span className="ml-1 text-[10px] uppercase tracking-wide text-muted-foreground">{label}</span>}
                </a>
              )}
              {!last && <span className="text-muted-foreground">›</span>}
            </li>
          );
        })}
        {collapsible && <li className="ml-1">{toggle}</li>}
      </ol>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pt-1">
        <p className="text-xs text-muted-foreground">
          {added ? '* Grouping we added to the NCBI Taxonomy; it is not an NCBI node.' : ''}
        </p>
        {taxID && <div className="ml-auto flex flex-wrap justify-end gap-x-4 text-sm text-muted-foreground">
          <span>Taxonomy ID: <span className="tabular-nums text-foreground">{taxID}</span></span>
          <a className={LINK} target="_blank" rel="noreferrer"
             href={`https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=${taxID}`}>NCBI Taxonomy</a>
          <a className={LINK} target="_blank" rel="noreferrer"
             href={`https://www.uniprot.org/taxonomy/${taxID}`}>UniProt taxonomy</a>
          <a className={LINK} target="_blank" rel="noreferrer"
             href={`https://www.uniprot.org/proteomes?query=organism_id:${taxID}`}>UniProt proteome</a>
        </div>}
      </div>
      </div>
    </Section>
  );
}

/** A titled part of the page: the title above, any links beside it, the content below. */
export function Section({ title, hint, aside, children }: {
  title: string; hint?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-1 text-lg font-bold">
          {title}
          {hint && <ControlHint id={'hint-' + title.replace(/\W+/g, '-')} label={`About ${title}`}>{hint}</ControlHint>}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const TIP_WIDTH = 320;

/** The info box of ControlHint (phyletic-distribution/ControlPanel), shown on hovering an element itself rather
 * than an icon: put `ref` and the handlers on the element and render `box` inside it. */
function useHoverTip<T extends HTMLElement>(content: React.ReactNode) {
  const ref = useRef<T>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    // centred under the element, kept inside the window
    const half = Math.min(TIP_WIDTH, window.innerWidth - 16) / 2;
    setPos({ top: Math.round(r.bottom + 6), left: Math.round(Math.min(window.innerWidth - 8 - half, Math.max(8 + half, r.left + r.width / 2))) });
  };
  const handlers = content ? { onMouseEnter: show, onMouseLeave: () => setPos(null) } : {};
  const box = content && pos ? createPortal(
    <span role="tooltip"
          className="pointer-events-none fixed z-[100110] w-max -translate-x-1/2 rounded-md border border-border bg-popover px-2 py-1.5 text-left text-[11px] font-normal normal-case leading-snug tracking-normal text-popover-foreground shadow-lg"
          style={{ top: pos.top, left: pos.left, maxWidth: `min(${TIP_WIDTH}px, calc(100vw - 1rem))` }}>
      {content}
    </span>,
    document.body,
  ) : null;
  return { ref, handlers, box };
}

/** A table cell that shows `tip` in the info box on hovering it. */
export function TipCell({ tip, className = '', children }: {
  tip?: React.ReactNode; className?: string; children: React.ReactNode;
}) {
  const { ref, handlers, box } = useHoverTip<HTMLTableCellElement>(tip);
  return <td ref={ref} className={className} {...handlers}>{box}{children}</td>;
}

/** A column header that sorts the table: first click ascending, second descending, third back to the default. */
export function SortTh<C extends string = string>({ col, sort, onSort, className = '', hint, title, children }: {
  col: C; sort: { col: C; dir: 1 | -1 } | null; onSort: (col: C) => void; className?: string;
  /** an info icon beside the title; `title` instead shows its text in the same box on hovering the header */
  hint?: React.ReactNode; title?: React.ReactNode; children: React.ReactNode;
}) {
  const on = sort?.col === col;
  const Icon = !on ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
  const { ref, handlers, box } = useHoverTip<HTMLTableCellElement>(title);
  return (
    <th ref={ref} className={`px-3 py-2 ${className}`} aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
        {...handlers}>
      {box}
      <span className="inline-flex items-center gap-1">
        <button type="button" onClick={() => onSort(col)}
                className={`inline-flex cursor-pointer items-center gap-1 uppercase tracking-wide hover:text-foreground ${on ? 'text-foreground' : ''}`}>
          {children}
          <Icon className={`h-3 w-3 ${on ? '' : 'opacity-40'}`} aria-hidden />
        </button>
        {hint}
      </span>
    </th>
  );
}

export function downloadTsv(name: string, header: string[], rows: (string | number | null)[][]) {
  const text = [header, ...rows].map(r => r.map(v => (v === null ? '' : String(v))).join('\t')).join('\n') + '\n';
  const url = URL.createObjectURL(new Blob([text], { type: 'text/tab-separated-values' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** The small label beside a page title or a search hit: Beta for our pages, Literature for genomes known only
 * from published studies. */
export function PageBadge({ kind, className = '' }: { kind: 'beta' | 'literature'; className?: string }) {
  const style = kind === 'beta'
    ? 'bg-[#424874]/10 text-[#424874] dark:bg-[#E6E6FA]/15 dark:text-[#E6E6FA]'
    : 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300';
  return (
    <span className={`rounded-sm px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${style} ${className}`}>
      {kind === 'beta' ? 'Beta' : 'Literature'}
    </span>
  );
}
