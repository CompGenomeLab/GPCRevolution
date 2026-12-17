'use client';

import type { Chain } from '@/lib/structure/compare';

/** Soft colors for what is not the receptor: near its white, but different from each other and from the conservation colors. */
const CHAIN_COLORS = ['#a9c1cf', '#c9b5a3', '#adc4a8', '#d4b3b8', '#a3c7c3', '#bcc0c9', '#cbc19c'];
export const LIGAND_COLOR = '#7fb58f';

export interface PartStyle {
  shown: boolean;
  color: string;
}

export const defaultChainStyles = (chains: Chain[]): Record<string, PartStyle> =>
  Object.fromEntries(
    chains.map((chain, i) => [chain.id, { shown: false, color: CHAIN_COLORS[i % CHAIN_COLORS.length] }])
  );

interface OtherChainsProps {
  /** chains other than the receptor that is shown */
  chains: Chain[];
  styles: Record<string, PartStyle>;
  onChange: (styles: Record<string, PartStyle>) => void;
  ligands: string[];
  ligandStyle: PartStyle;
  onLigandChange: (style: PartStyle) => void;
}

/** What else is in the structure, such as G proteins and ligands: each can be shown and has its own color. */
export default function OtherChains({ chains, styles, onChange, ligands, ligandStyle, onLigandChange }: OtherChainsProps) {
  const allShown = chains.every(chain => styles[chain.id].shown);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span>Also in this structure</span>
        {chains.length > 1 && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...styles,
                ...Object.fromEntries(chains.map(({ id }) => [id, { ...styles[id], shown: !allShown }])),
              })
            }
            className="rounded border bg-muted px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            {allShown ? 'Hide all chains' : 'Show all chains'}
          </button>
        )}
      </div>
      {chains.map(chain => (
        <Part
          key={chain.id}
          name={`Chain ${chain.author}`}
          description={chain.description}
          style={styles[chain.id]}
          onChange={style => onChange({ ...styles, [chain.id]: style })}
        />
      ))}
      {ligands.length > 0 && (
        <Part name="Ligands" description={ligands.join(', ')} style={ligandStyle} onChange={onLigandChange} />
      )}
    </div>
  );
}

function Part({
  name,
  description,
  style,
  onChange,
}: {
  name: string;
  description: string;
  style: PartStyle;
  onChange: (style: PartStyle) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <input
          type="checkbox"
          checked={style.shown}
          onChange={e => onChange({ ...style, shown: e.target.checked })}
          className="h-4 w-4 shrink-0"
        />
        <span className="shrink-0">{name}</span>
        <span className="truncate text-muted-foreground" title={description}>
          {description}
        </span>
      </label>
      <input
        type="color"
        value={style.color}
        // picking a color also shows the part
        onChange={e => onChange({ shown: true, color: e.target.value })}
        className="h-5 w-5 shrink-0 cursor-pointer rounded border"
        aria-label={`Color of ${name}`}
        title={`Color of ${name}`}
      />
    </div>
  );
}
