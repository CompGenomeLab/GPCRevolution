'use client';

import { useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import type { ImageLegend } from '@/lib/structure/legend';
import { fetchAlphaFoldModel, fetchGpcrdbModel, fetchPdbEntry, gpcrdbModel, readStructureFile } from '@/lib/structure/sources';
import type { HoveredResidue } from './MolstarViewer';
import type { ViewerStyle } from './show-structure';
import type { StructureState } from './useStructure';
import AlignmentEditor from './AlignmentEditor';
import OtherChains from './OtherChains';
import StructureLoader from './StructureLoader';

const MolstarViewer = dynamic(() => import('./MolstarViewer'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-foreground" />
    </div>
  ),
});

interface StructurePanelProps {
  title: string;
  state: StructureState;
  /** UniProt accession of the receptor, for its AlphaFold model */
  accession: string;
  style: ViewerStyle | null;
  /** HTML of the tooltip of a residue */
  tooltip: (residue: HoveredResidue) => string;
  /** end of the name of the PNG, after the gene and the structure */
  imageName: string;
  /** drawn below the structure in the PNG */
  legend?: ImageLegend;
  /** controls of the page, below the name of the structure */
  children: ReactNode;
  /** inside the card of another section: no card of its own, and a smaller title */
  embedded?: boolean;
}

/**
 * The section of a structure: the structure, or the buttons that load one, with the controls of the page next to it, then the
 * other chains, the sequence check, the alignment editor and the source of the structure. Mol* and the structure are only
 * loaded when the reader asks for them; until then the area of the structure holds the buttons, so that the section keeps its
 * size.
 */
export default function StructurePanel({
  title,
  state,
  accession,
  style,
  tooltip,
  imageName,
  legend,
  children,
  embedded = false,
}: StructurePanelProps) {
  const { human, geneName, structure, match, automatic, edited } = state;
  const stored = gpcrdbModel(accession);
  const [downloading, setDownloading] = useState(false);
  const savePNG = async () => {
    if (!state.downloadImage) return;
    setDownloading(true);
    try {
      await state.downloadImage(`${geneName}_${structure?.id.replace(/[^\w-]+/g, '_')}_${imageName}.png`, legend);
    } catch (err) {
      console.error('Error saving the structure image:', err);
      toast.error('The image could not be saved.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={embedded ? 'border-t border-border pt-2' : 'rounded-lg bg-card text-card-foreground shadow-md'}>
      <div className={`flex items-center justify-between gap-4 ${embedded ? 'pb-4 pt-4' : 'border-b border-border p-6'}`}>
        <h2 className="text-xl font-semibold text-foreground">{title}</h2>
        <button
          type="button"
          onClick={savePNG}
          disabled={!state.downloadImage || downloading}
          title={state.downloadImage ? 'Save the structure as it is shown, with a transparent background' : 'Load the structure first'}
          className="inline-flex shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> {downloading ? 'Saving…' : 'Download PNG'}
        </button>
      </div>
      <div className={`space-y-4 ${embedded ? '' : 'p-6'}`}>
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="relative aspect-square w-full shrink-0 self-start overflow-hidden rounded-lg border border-border lg:w-[680px]">
            {structure ? (
              <MolstarViewer
                structure={structure}
                onRead={state.onRead}
                style={style}
                tooltip={tooltip}
                onDownloadReady={state.onDownloadReady}
              />
            ) : (
              <StructureLoader
                loading={state.loading}
                message={state.message}
                onAlphaFold={() =>
                  state.load(signal =>
                    stored ? fetchGpcrdbModel(accession, signal) : fetchAlphaFoldModel(accession, signal)
                  )
                }
                modelName={stored ? 'Load GPCRdb Model' : 'Load AlphaFold Model'}
                onPdb={id => state.load(signal => fetchPdbEntry(id, signal))}
                onFile={file => state.load(() => readStructureFile(file))}
              />
            )}
          </div>

          {/* As high as the structure, so that the texts on the model do not change the size of the section. */}
          <div className="flex-1 space-y-5 lg:h-[680px] lg:overflow-y-auto lg:pr-2">
            {structure && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="max-w-56 truncate font-medium" title={structure.id}>
                  {structure.id}
                </span>
                {match && (
                  <label className="flex items-center gap-2">
                    <span>Chain</span>
                    <select
                      value={state.chainId}
                      onChange={e => state.setChainId(e.target.value)}
                      disabled={state.matches.length < 2}
                      className="rounded-md border bg-card px-2 py-1"
                    >
                      {state.matches.map(({ chain }) => (
                        <option key={chain.id} value={chain.id}>
                          {chain.author}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" onClick={() => state.unload()} className="rounded-md border px-3 py-1 hover:bg-accent">
                  Change Structure
                </button>
              </div>
            )}

            {children}

            {match && state.otherChains.length + state.ligands.length > 0 && (
              <div className="border-t border-border pt-5">
                <OtherChains
                  chains={state.otherChains}
                  styles={state.chainStyles}
                  onChange={state.setChainStyles}
                  ligands={state.ligands}
                  ligandStyle={state.ligandStyle}
                  onLigandChange={state.setLigandStyle}
                />
              </div>
            )}

            <div className="space-y-2 border-t border-border pt-5 text-sm text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">Sequence check: </span>
                {!match
                  ? 'shown when a structure is loaded.'
                  : match.map.identical && !edited
                    ? `the structure has the same human sequence as ${geneName} on this site (${human.length} residues).`
                    : `${match.map.toPage.size} of the ${human.length} residues of ${geneName} were matched to the structure ${edited ? 'in the alignment that you changed' : 'by aligning the sequences'}, ${state.substitutions} of them with a different amino acid. Residues of the structure without a match keep the receptor color. Check or change the alignment below.`}
              </p>
              {structure?.note && (
                <p>
                  {structure.note}
                  {structure.citation && (
                    <>
                      {' '}
                      <a href={structure.citation} target="_blank" rel="noopener noreferrer" className="underline">
                        Cite GPCRdb
                      </a>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>

        {match && automatic && structure && (
          <AlignmentEditor
            key={`${structure.id} ${state.chainId}`}
            human={human}
            chain={match.chain}
            match={match.map.toPage}
            automatic={automatic.map.toPage}
            onChange={state.setEdit}
            structureName={
              structure.source === 'alphafold'
                ? 'the AlphaFold model'
                : structure.source === 'gpcrdb'
                  ? 'the GPCRdb model'
                  : structure.id
            }
          />
        )}

        <p className="text-sm text-muted-foreground">
          {structure?.page ? (
            <>
              {structure.source === 'pdb' ? 'PDB entry' : 'Predicted structure'}{' '}
              <a href={structure.page} target="_blank" rel="noopener noreferrer" className="underline">
                {structure.id}
              </a>{' '}
              {structure.source === 'alphafold'
                ? `(version ${structure.version}, average pLDDT ${structure.confidence?.toFixed(1)}) from AlphaFold DB, CC BY 4.0.`
                : structure.source === 'gpcrdb'
                  ? (
                    // GPCRdb data are CC BY 4.0 and GPCRdb asks for this acknowledgment (docs.gpcrdb.org/legal_notice.html)
                    <>
                      from GPCRdb,{' '}
                      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="underline">
                        CC BY 4.0
                      </a>
                      . We acknowledge the use of the GPCRdb database (
                      <a href="https://www.gpcrdb.org" target="_blank" rel="noopener noreferrer" className="underline">
                        https://www.gpcrdb.org
                      </a>
                      ).
                    </>
                  )
                  : 'from the Protein Data Bank (RCSB PDB).'}{' '}
              Shown with Mol*.
            </>
          ) : stored ? (
            'This receptor has no full-length model in AlphaFold DB, so its model is retrieved from GPCRdb. PDB entries are loaded from RCSB PDB. Shown with Mol*.'
          ) : (
            'AlphaFold models are loaded from AlphaFold DB (EMBL-EBI) and PDB entries from RCSB PDB. Shown with Mol*.'
          )}
        </p>
      </div>
    </div>
  );
}
