'use client';

import { useRef, useState } from 'react';

interface StructureLoaderProps {
  loading: boolean;
  /** why the last structure is not shown */
  message: string;
  onAlphaFold: () => void;
  onPdb: (id: string) => void;
  onFile: (file: File) => void;
  /** label of the first button, e.g. "Load GPCRdb model" where AlphaFold DB has no full-length model */
  modelName?: string;
}

const BUTTON =
  'rounded-md border border-border bg-card px-4 py-2 font-medium shadow-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50';

/** Fills the area of the structure until one is shown: the AlphaFold model, a PDB entry, or a file of the reader. */
export default function StructureLoader({
  loading,
  message,
  onAlphaFold,
  onPdb,
  onFile,
  modelName = 'Load AlphaFold Model',
}: StructureLoaderProps) {
  const [pdb, setPdb] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-muted/60 p-6 text-center">
      {loading ? (
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-foreground" />
      ) : (
        <>
          {message && <p className="max-w-md text-destructive">{message}</p>}
          <button type="button" onClick={onAlphaFold} className={BUTTON}>
            {modelName}
          </button>
          <p className="text-sm text-muted-foreground">or</p>
          <form
            className="flex items-center gap-2"
            onSubmit={e => {
              e.preventDefault();
              onPdb(pdb);
            }}
          >
            <input
              type="text"
              value={pdb}
              onChange={e => setPdb(e.target.value)}
              placeholder="PDB ID, e.g. 2RH1"
              aria-label="PDB ID"
              className="w-44 rounded-md border border-border bg-card px-3 py-2"
            />
            <button type="submit" disabled={!pdb.trim()} className={BUTTON}>
              Load from PDB
            </button>
          </form>
          <p className="text-sm text-muted-foreground">or</p>
          <button type="button" onClick={() => fileRef.current?.click()} className={BUTTON}>
            Open Your Own File
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdb,.ent,.cif,.mmcif,.bcif,.gz"
            className="hidden"
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = ''; // so that the same file can be chosen again
              if (file) onFile(file);
            }}
          />
          <p className="text-sm text-muted-foreground">
            PDB or mmCIF. Your file is read in your browser and is not uploaded.
          </p>
        </>
      )}
    </div>
  );
}
