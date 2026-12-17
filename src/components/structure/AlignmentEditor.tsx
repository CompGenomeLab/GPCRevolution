'use client';

import { useMemo, useRef, useState } from 'react';
import { comparisonColumns, listDifferences, type Chain, type Column } from '@/lib/structure/compare';
import { matchStretch, shiftLimits, shiftStretch, unmatchStretch, type Match, type Stretch } from '@/lib/structure/edit-map';

interface AlignmentEditorProps {
  human: string;
  chain: Chain;
  /** the match that is shown on the structure, and the one found by aligning the sequences */
  match: Match;
  automatic: Match;
  onChange: (match: Match) => void;
  structureName: string;
}

// the theme's font-mono names a font that the site does not load
const MONO = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
const ROW = 80;
/** Longer stretches that only one of the two sequences has are written out when the reader asks for them. */
const LONGEST_GAP = 2 * ROW;
const BUTTON = 'rounded-md border px-3 py-1 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50';

type Part = { columns: Column[] } | { key: string; skipped: string };

/** Split the alignment into rows, leaving out long stretches of one sequence, except those opened or selected. */
function toParts(columns: Column[], chain: Chain, opened: Set<string>, selected: Stretch | null): Part[] {
  const parts: Part[] = [];
  let open: Column[] = [];
  const close = () => {
    for (let i = 0; i < open.length; i += ROW) parts.push({ columns: open.slice(i, i + ROW) });
    open = [];
  };
  for (let at = 0; at < columns.length; ) {
    const side = columns[at].chain === null ? 'human' : columns[at].human === null ? 'chain' : null;
    let end = at + 1;
    if (side) while (end < columns.length && columns[end][side === 'human' ? 'chain' : 'human'] === null) end++;
    if (side && end - at > LONGEST_GAP) {
      const first = columns[at][side]!;
      const last = columns[end - 1][side]!;
      const key = `${side} ${first}`;
      const holdsSelected = side === 'chain' && selected && selected.first <= last + 1 && selected.last >= first + 1;
      if (opened.has(key) || holdsSelected) {
        open.push(...columns.slice(at, end));
      } else {
        close();
        const named = chain.residues.slice(first, last + 1).filter(r => r.author);
        parts.push({
          key,
          skipped:
            side === 'human'
              ? `${end - at} residues, ${first + 1} to ${last + 1} of the human sequence, are not in the structure`
              : `${end - at} residues of the structure${named.length ? ` (${named[0].author} to ${named[named.length - 1].author})` : ''} are not in the human sequence`,
        });
      }
    } else {
      open.push(...columns.slice(at, end));
    }
    at = end;
  }
  close();
  return parts;
}

/** What the pointer is doing: selecting residues, or dragging the selected ones. */
type Gesture =
  | { kind: 'select'; anchor: number }
  | { kind: 'move'; x: number; letterWidth: number; residue: number; moved: boolean };

/**
 * The differences between the human sequence of the page and the structure, and their alignment, in which stretches of the
 * structure can be shifted, matched and unmatched.
 */
export default function AlignmentEditor({ human, chain, match, automatic, onChange, structureName }: AlignmentEditorProps) {
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Stretch | null>(null);
  const [target, setTarget] = useState('');
  const [history, setHistory] = useState<Match[]>([]);
  /**
   * The shift of the selected stretch, counted from the match before its first shift. Shifting back therefore also brings
   * back the pairs that were pushed away, and all shifts of a stretch are undone together.
   */
  const [shift, setShift] = useState<{ base: Match; by: number } | null>(null);
  /** while dragging: the structure is only colored again when the stretch is released */
  const [dragged, setDragged] = useState<{ match: Match; by: number } | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const area = useRef<HTMLDivElement>(null);

  const shown = dragged?.match ?? match;
  const differences = useMemo(() => listDifferences(human, chain, shown), [human, chain, shown]);
  const parts = useMemo(
    () => (open ? toParts(comparisonColumns(human.length, chain.residues.length, shown), chain, opened, selected) : []),
    [open, human, chain, shown, opened, selected]
  );

  const select = (stretch: Stretch | null) => {
    setSelected(stretch);
    setShift(null);
  };
  const commit = (next: Match) => {
    setHistory(old => [...old, match]);
    setShift(null);
    onChange(next);
  };
  const undo = () => {
    if (!history.length) return;
    onChange(history[history.length - 1]);
    setHistory(history.slice(0, -1));
    setShift(null);
  };

  const base = shift?.base ?? match;
  const [least, most] = selected ? shiftLimits(base, selected, human.length, chain.residues.length) : [0, 0];
  const already = shift?.by ?? 0;
  const limited = (by: number) => Math.max(least, Math.min(most, by));
  const shiftTo = (by: number) => {
    if (!selected || limited(by) === already) return;
    if (!shift) setHistory(old => [...old, match]);
    setShift({ base, by: limited(by) });
    onChange(shiftStretch(base, selected, limited(by), human.length, chain.residues.length));
  };
  const unmatch = () => selected && commit(unmatchStretch(match, selected));
  const targetNumber = Number(target);
  const validTarget = Number.isInteger(targetNumber) && targetNumber >= 1 && targetNumber <= human.length;

  /** residue of the structure, from 1, under the pointer */
  const residueAt = (e: React.PointerEvent) => {
    const letter = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-residue]');
    return letter && area.current?.contains(letter) ? { letter, residue: Number(letter.dataset.residue) } : null;
  };
  const onPointerDown = (e: React.PointerEvent) => {
    const found = e.button === 0 ? residueAt(e) : null;
    if (!found) return;
    const { letter, residue } = found;
    area.current?.setPointerCapture(e.pointerId);
    if (selected && e.shiftKey) {
      gesture.current = null;
      select({ first: Math.min(selected.first, residue), last: Math.max(selected.last, residue) });
    } else if (selected && residue >= selected.first && residue <= selected.last) {
      gesture.current = { kind: 'move', x: e.clientX, letterWidth: letter.getBoundingClientRect().width, residue, moved: false };
    } else {
      gesture.current = { kind: 'select', anchor: residue };
      select({ first: residue, last: residue });
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const now = gesture.current;
    if (!now) return;
    if (now.kind === 'select') {
      const residue = residueAt(e)?.residue;
      if (residue === undefined) return;
      const next = { first: Math.min(now.anchor, residue), last: Math.max(now.anchor, residue) };
      if (next.first !== selected?.first || next.last !== selected?.last) select(next);
    } else if (selected) {
      const by = limited(already + Math.round((e.clientX - now.x) / now.letterWidth));
      if (Math.abs(e.clientX - now.x) > now.letterWidth / 2) now.moved = true;
      if (by !== (dragged?.by ?? already)) setDragged({ match: shiftStretch(base, selected, by, human.length, chain.residues.length), by });
    }
  };
  const onPointerUp = () => {
    const now = gesture.current;
    gesture.current = null;
    if (dragged) shiftTo(dragged.by);
    // a click inside the selected stretch selects that residue
    else if (now?.kind === 'move' && !now.moved) select({ first: now.residue, last: now.residue });
    setDragged(null);
  };
  const onPointerCancel = () => {
    gesture.current = null;
    setDragged(null);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (gesture.current) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') undo();
    else if (e.ctrlKey || e.metaKey || e.altKey || !selected) return;
    else if (e.key === 'ArrowLeft') shiftTo(already - 1);
    else if (e.key === 'ArrowRight') shiftTo(already + 1);
    else if (e.key === 'Delete' || e.key === 'Backspace') unmatch();
    else if (e.key === 'Escape') select(null);
    else return;
    e.preventDefault();
  };

  const { substitutions, covered, missing, unmatched } = differences;
  const coverage = `${covered} of ${human.length} human residues (${Math.floor((100 * covered) / human.length)}%) are present in ${structureName}.`;
  const lines: Array<[string, string]> = [
    ['Coverage', missing.length ? `${coverage} Missing ${human.length - covered}: ${missing.join(', ')}.` : coverage],
    ['Different amino acid', substitutions.join(', ') || 'none'],
  ];

  return (
    <details
      className="rounded-lg border border-border"
      open={open}
      onToggle={e => setOpen((e.target as HTMLDetailsElement).open)}
    >
      <summary className="cursor-pointer px-4 py-3 font-medium">Compare and edit the alignment</summary>
      {open && (
        <div className="space-y-4 border-t border-border p-4">
          <dl className="space-y-1 text-sm">
            {lines.map(([name, value]) => (
              <div key={name} className="flex flex-col gap-x-2 sm:flex-row">
                <dt className="shrink-0 font-medium sm:w-48">{name}</dt>
                <dd className="min-w-0 break-words text-muted-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          {unmatched && (
            <p className="text-sm text-muted-foreground">
              Coverage is counted on the human sequence of this page. The structure may be based on another UniProt version, so
              a missing residue is not always one that was removed or not resolved.
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Select the region of the structure that you want to edit, then drag it left or right to its correct position.
            Drag it into a gap to unmatch it.
          </p>
          <p className="text-sm text-muted-foreground">
            Orange: different amino acid. Light: no coordinates. Underlined: edited.
          </p>

          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={BUTTON} disabled={!selected || already <= least} onClick={() => shiftTo(already - 1)}>
                ← Left
              </button>
              <button type="button" className={BUTTON} disabled={!selected || already >= most} onClick={() => shiftTo(already + 1)}>
                Right →
              </button>
              <button
                type="button"
                className={BUTTON}
                disabled={!selected || !Array.from(match.keys()).some(r => r >= selected.first && r <= selected.last)}
                onClick={unmatch}
              >
                Unmatch
              </button>
              <form
                className="flex items-center gap-2"
                onSubmit={e => {
                  e.preventDefault();
                  if (selected && validTarget) commit(matchStretch(match, selected, targetNumber, human.length));
                }}
              >
                <label className="flex items-center gap-2">
                  <span>Start at human residue</span>
                  <input
                    type="number"
                    min={1}
                    max={human.length}
                    value={target}
                    onChange={e => setTarget(e.target.value)}
                    className="w-20 rounded-md border bg-card px-2 py-1"
                  />
                </label>
                <button
                  type="submit"
                  className={BUTTON}
                  disabled={!selected || !validTarget}
                  title="Match the whole selected stretch without gaps, starting at this human residue"
                >
                  Match
                </button>
              </form>
              <span className="flex-1" />
              <button type="button" className={BUTTON} disabled={!history.length} onClick={undo}>
                Undo
              </button>
              <button type="button" className={BUTTON} disabled={match === automatic} onClick={() => commit(automatic)}>
                Restore automatic alignment
              </button>
            </div>
            <p className="text-muted-foreground" aria-live="polite">
              {selected ? describe(selected, human, chain, shown) : 'Nothing is selected.'}
            </p>
          </div>

          <div
            ref={area}
            tabIndex={0}
            role="group"
            aria-label="Alignment of the human sequence and the structure"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onKeyDown={onKeyDown}
            className="max-h-96 select-none space-y-4 overflow-auto rounded-md p-1 text-sm leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            style={{ fontFamily: MONO, fontVariantLigatures: 'none' }}
          >
            {parts.map((part, i) =>
              'skipped' in part ? (
                <p key={part.key} className="font-sans text-sm italic text-muted-foreground">
                  … {part.skipped}{' '}
                  <button
                    type="button"
                    className="underline hover:text-foreground"
                    onClick={() => setOpened(old => new Set(old).add(part.key))}
                  >
                    Show
                  </button>{' '}
                  …
                </p>
              ) : (
                <Row
                  key={i}
                  columns={part.columns}
                  human={human}
                  chain={chain}
                  match={shown}
                  automatic={automatic}
                  selected={selected}
                />
              )
            )}
          </div>
        </div>
      )}
    </details>
  );
}

/** The selected stretch in words, with how well it fits where it is now. */
function describe({ first, last }: Stretch, human: string, chain: Chain, match: Match): string {
  const name = (residue: number) => {
    const { aa, author } = chain.residues[residue - 1];
    return author ? `${aa}${author}` : `${aa} (without coordinates)`;
  };
  const count = last - first + 1;
  const pairs = Array.from(match).filter(([residue]) => residue >= first && residue <= last);
  const same = pairs.filter(([residue, page]) => chain.residues[residue - 1].aa === human[page - 1]).length;
  const which = count === 1 ? name(first) : `${name(first)} to ${name(last)}, ${count} residues`;
  if (!pairs.length) return `Selected: ${which}. Not matched to the human sequence.`;
  const start = pairs[0][1];
  const end = pairs[pairs.length - 1][1];
  const where = start === end ? `human residue ${start}` : `human residues ${start} to ${end}`;
  return `Selected: ${which}. ${count === 1 ? 'Matched' : `${pairs.length} matched`} to ${where}, ${same} of ${pairs.length} with the same amino acid.`;
}

interface RowProps {
  columns: Column[];
  human: string;
  chain: Chain;
  match: Match;
  automatic: Match;
  selected: Stretch | null;
}

function Row({ columns, human, chain, match, automatic, selected }: RowProps) {
  const numbers = columns.flatMap(c => (c.human === null ? [] : [c.human + 1]));
  const authors = columns.flatMap(c => (c.chain === null ? [] : [chain.residues[c.chain].author ?? []].flat()));
  const line = (name: string, first: string | number, last: string | number, letters: React.ReactNode) => (
    <div className="flex whitespace-pre">
      <span className="w-24 shrink-0 text-muted-foreground">{name}</span>
      <span className="w-14 shrink-0 pr-2 text-right text-muted-foreground">{first}</span>
      <span>{letters}</span>
      <span className="pl-2 text-muted-foreground">{last}</span>
    </div>
  );
  return (
    <div>
      {line(
        'Human',
        numbers[0] ?? '',
        numbers[numbers.length - 1] ?? '',
        columns.map(c => (c.human === null ? '-' : human[c.human])).join('')
      )}
      {line(
        'Structure',
        authors[0] ?? '',
        authors[authors.length - 1] ?? '',
        columns.map((c, i) => {
          if (c.chain === null) return '-';
          const { aa, author } = chain.residues[c.chain];
          const residue = c.chain + 1;
          const isSelected = selected !== null && residue >= selected.first && residue <= selected.last;
          const differs = c.human !== null && human[c.human] !== aa;
          const changed = match.get(residue) !== automatic.get(residue);
          const background = isSelected
            ? `cursor-grab bg-[#424874] ${differs ? 'text-orange-300' : 'text-white'}`
            : `cursor-text ${differs ? 'bg-orange-400/50' : ''} ${author ? '' : 'opacity-40'}`;
          return (
            <span key={i} data-residue={residue} className={`${background} ${changed ? 'underline' : ''}`}>
              {aa}
            </span>
          );
        })
      )}
    </div>
  );
}
