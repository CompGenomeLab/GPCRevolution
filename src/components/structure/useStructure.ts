'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findReceptorChains, matchChain, type Chain, type ChainMatch } from '@/lib/structure/compare';
import type { Match } from '@/lib/structure/edit-map';
import { countSubstitutions } from '@/lib/structure/residue-map';
import { StructureError, type LoadedStructure } from '@/lib/structure/sources';
import type { DownloadImage } from './MolstarViewer';
import { defaultChainStyles, LIGAND_COLOR, type PartStyle } from './OtherChains';

/**
 * The structure shown for one receptor, and everything the reader chose about it: the chain that is the receptor, the
 * alignment changed by hand, and how the other chains and the ligands are shown. `human` is the human sequence of the receptor;
 * `prepare` runs while a structure is loaded, for data the page needs before the structure is shown. `partnerHuman`, the human
 * sequence of a second receptor, is looked for in the other chains: a chain more similar to it than to the receptor is the
 * partner, as in a heterodimer.
 */
export function useStructure(
  human: string,
  geneName: string,
  prepare?: (signal: AbortSignal) => Promise<unknown>,
  partnerHuman?: string
) {
  const [structure, setStructure] = useState<LoadedStructure | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  /** chains of the structure that are this receptor, and the one shown */
  const [matches, setMatches] = useState<ChainMatch[]>([]);
  const [chainId, setChainId] = useState('');
  /** alignments changed by hand, by chain */
  const [edits, setEdits] = useState<Record<string, Match>>({});
  const automatic = matches.find(m => m.chain.id === chainId) ?? null;
  const edited = automatic && edits[chainId] !== automatic.map.toPage ? edits[chainId] : undefined;
  const match = useMemo(
    () => (automatic && edited ? { ...automatic, map: { ...automatic.map, toPage: edited } } : automatic),
    [automatic, edited]
  );
  const setEdit = useCallback((changed: Match) => setEdits(old => ({ ...old, [chainId]: changed })), [chainId]);
  const substitutions = useMemo(
    () => (match ? countSubstitutions(human, match.chain.residues.map(r => r.aa).join(''), match.map.toPage) : 0),
    [match, human]
  );

  /** everything in the structure, and how the parts that are not the receptor are shown */
  const [chains, setChains] = useState<Chain[]>([]);
  const [chainStyles, setChainStyles] = useState<Record<string, PartStyle>>({});
  const [ligands, setLigands] = useState<string[]>([]);
  const [ligandStyle, setLigandStyle] = useState<PartStyle>({ shown: true, color: LIGAND_COLOR });
  /** the chain of the second receptor, the most similar one, matched to its human sequence by aligning the sequences */
  const partner = useMemo(() => {
    if (!partnerHuman || !chainId) return null;
    return (
      findReceptorChains(partnerHuman, chains).find(
        found => found.chain.id !== chainId && found.identical > matchChain(human, found.chain).identical
      ) ?? null
    );
  }, [partnerHuman, chains, chainId, human]);
  /** residue number of the second receptor by residue number in its chain, for residues with coordinates */
  const partnerPlaced = useMemo(() => placedResidues(partner), [partner]);
  const otherChains = useMemo(
    () => chains.filter(chain => chain.id !== chainId && chain.id !== partner?.chain.id),
    [chains, chainId, partner]
  );
  /** the other chains that are shown, with their colors, and the color of the ligands or null when they are hidden */
  const others = useMemo(
    () => otherChains.filter(({ id }) => chainStyles[id].shown).map(({ id }) => ({ chain: id, color: chainStyles[id].color })),
    [otherChains, chainStyles]
  );
  const ligandColor = ligandStyle.shown ? ligandStyle.color : null;

  /** residue number of the receptor (from 1) by residue number in the shown chain (label_seq_id), for residues with coordinates */
  const placed = useMemo(() => placedResidues(match), [match]);
  /** residues of the shown chain by their number in the structure */
  const chainResidues = useMemo(() => new Map(match?.chain.residues.map(r => [r.seqId, r] as const)), [match]);

  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);

  const load = async (get: (signal: AbortSignal) => Promise<LoadedStructure>) => {
    requestRef.current?.abort();
    const request = new AbortController();
    const { signal } = request;
    requestRef.current = request;
    setLoading(true);
    setMessage('');
    try {
      const [found] = await Promise.all([get(signal), prepare?.(signal)]);
      if (signal.aborted) return;
      setStructure(found);
    } catch (err) {
      if (signal.aborted) return;
      if (!(err instanceof StructureError)) console.error('Error loading the structure:', err);
      setMessage(err instanceof StructureError ? err.message : 'The structure could not be loaded.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  /** the structure whose chains were read: when it is shown again, as after showing another receptor, the reader's choices stay */
  const readRef = useRef<LoadedStructure | null>(null);

  const unload = useCallback((reason = '') => {
    readRef.current = null;
    setStructure(null);
    setMatches([]);
    setEdits({});
    setChains([]);
    setLigands([]);
    setChainId('');
    setMessage(reason);
  }, []);

  const onRead = useCallback(
    (read: Chain[], ligandNames: string[]) => {
      if (readRef.current === structure) return;
      // the chains of the second receptor are not offered as chains of this one
      const found = findReceptorChains(human, read).filter(
        chain => !partnerHuman || matchChain(partnerHuman, chain.chain).identical <= chain.identical
      );
      if (!found.length) {
        unload(`No chain of this structure resembles the human sequence of ${geneName}.`);
        return;
      }
      setChains(read);
      setChainStyles(defaultChainStyles(read));
      setLigands(ligandNames);
      setMatches(found);
      setChainId(found[0].chain.id);
      readRef.current = structure;
    },
    [human, partnerHuman, geneName, unload, structure]
  );

  const [downloadImage, setDownloadImage] = useState<DownloadImage | null>(null);
  // in a function, because React would call a function passed as the new state
  const onDownloadReady = useCallback((download: DownloadImage | null) => setDownloadImage(() => download), []);

  return {
    human,
    geneName,
    structure,
    loading,
    message,
    load,
    unload,
    onRead,
    matches,
    chainId,
    setChainId,
    automatic,
    match,
    edited,
    setEdit,
    substitutions,
    otherChains,
    chainStyles,
    setChainStyles,
    ligands,
    ligandStyle,
    setLigandStyle,
    others,
    ligandColor,
    placed,
    chainResidues,
    partner,
    partnerPlaced,
    downloadImage,
    onDownloadReady,
  };
}

/** residue number of the receptor (from 1) by residue number in the chain (label_seq_id), for residues with coordinates */
function placedResidues(match: ChainMatch | null) {
  if (!match) return new Map<number, number>();
  const { residues } = match.chain;
  return new Map(
    Array.from(match.map.toPage)
      .filter(([at]) => residues[at - 1].author)
      .map(([at, residue]) => [residues[at - 1].seqId, residue] as const)
  );
}

export type StructureState = ReturnType<typeof useStructure>;
