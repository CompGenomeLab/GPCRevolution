'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { SortTh, downloadTsv } from '@/components/species/parts'
import { FastaDownloadButton } from '@/components/FastaDownloadButton'
import { SEQUENCE_FAMILIES, countSequences, downloadFastaZip } from '@/lib/sequence-download'
import { ControlHint } from './ControlPanel'
import { formatPhyleticGeneLabel } from '@/lib/phyletic-distribution-families'
import type { GeneCountData, TaxonomicLevel, TaxonomyRecord } from '@/types/phyletic-distribution'

const fmtInt = (n: number) => n.toLocaleString('en-US')

/** The genome's name as in the plot: the strain if there is one, otherwise the species. */
function genomeName(row: TaxonomyRecord) {
  const strain = String(row.Strain ?? 'NA')
  const species = String(row.species ?? row.Species ?? 'NA')
  return strain !== 'NA' ? strain : species !== 'NA' ? species : String(row.taxID)
}

const lineageValue = (row: TaxonomyRecord, level: string) => {
  const v = String(row[level] ?? '')
  return v === 'NA' ? '' : v
}

/** Ranks of the taxonomy column at first; the user picks among all the ranks the page offers. */
const DEFAULT_TAXONOMY_RANKS = ['kingdom', 'phylum', 'class', 'order', 'family', 'genus', 'species']

/** The genome's taxonomy as one string, ranks joined by ';' (as GTDB does); a missing rank is '-', so every row has
 * the same positions. */
const taxonomyString = (row: TaxonomyRecord, ranks: string[]) => ranks.map(l => lineageValue(row, l) || '-').join(';')

/** The genomes in view with their lineages and their counts for the shown families, in the order of the plot. */
export function CountTable({ data, selectedLevels, availableLevels, activeGenes, countMap, finalStep = true }: {
  data: TaxonomyRecord[]
  selectedLevels: TaxonomicLevel[]
  /** the ranks the page offers, in rank order: the choices of the taxonomy column */
  availableLevels: TaxonomicLevel[]
  activeGenes: string[]
  countMap: Map<string, GeneCountData>
  /** whether the counts shown are of the final step (the only one with sequence files) */
  finalStep?: boolean
}) {
  const [sort, setSort] = useState<{ col: string; dir: 1 | -1 } | null>(null)
  const onSort = (col: string) => setSort(cur =>
    !cur || cur.col !== col ? { col, dir: -1 } : cur.dir === -1 ? { col, dir: 1 } : null)
  // the species column is always shown, so the species rank is not repeated as a lineage column
  const levels = selectedLevels.filter(l => l !== 'species')
  // the last column: the full taxonomy over the ranks picked, in rank order; none picked, no column
  const [taxonomyPicked, setTaxonomyPicked] = useState<string[]>(
    () => DEFAULT_TAXONOMY_RANKS.filter(l => availableLevels.includes(l)))
  const taxonomyRanks = useMemo(() => availableLevels.filter(l => taxonomyPicked.includes(l)),
    [availableLevels, taxonomyPicked])
  const toggleRank = (l: string, on: boolean) =>
    setTaxonomyPicked(cur => (on ? [...cur, l] : cur.filter(x => x !== l)))
  const taxonomyHeader = taxonomyRanks.join(';')

  // Rows in the order of the clicked column; without one, in the order of the plot.
  const rows = useMemo(() => {
    if (!sort) return data
    const key = (r: TaxonomyRecord): string | number => {
      if (sort.col === 'species') return genomeName(r).toLowerCase()
      if (sort.col.startsWith('lin:')) return lineageValue(r, sort.col.slice(4)).toLowerCase()
      if (sort.col === 'taxonomy') return taxonomyString(r, taxonomyRanks).toLowerCase()
      return countMap.get(String(r.taxID))?.[sort.col.slice(4)] ?? 0
    }
    return [...data].sort((a, b) => {
      const ka = key(a), kb = key(b)
      // empty values stay at the end in both directions
      if ((ka === '') !== (kb === '')) return ka === '' ? 1 : -1
      return (ka < kb ? -1 : ka > kb ? 1 : 0) * sort.dir
    })
  }, [data, sort, countMap, taxonomyRanks])

  // the study's families among the shown columns (uploaded columns carry a '*' and have no sequences)
  const families = useMemo(() => activeGenes.filter(g => g.endsWith('_count')).map(g => g.slice(0, -'_count'.length))
    .filter(f => SEQUENCE_FAMILIES.has(f)), [activeGenes])
  const taxids = useMemo(() => data.map(r => String(r.taxID)), [data])
  const [fastaCount, setFastaCount] = useState<number | null>(null)
  useEffect(() => {
    let cancelled = false
    setFastaCount(null)
    countSequences(families, taxids).then(n => { if (!cancelled) setFastaCount(n) }).catch(() => {})
    return () => { cancelled = true }
  }, [families, taxids])

  if (!data.length) return null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          Counts per family{' '}
          <ControlHint id="hint-count-table" label="About the count table">
            The genomes shown in the plot, with the lineages and families selected above, at the Source Data step
            selected. Clicking a lineage in the plot narrows the table to it. Click a column header to sort.
          </ControlHint>{' '}
          <span className="text-sm font-normal text-muted-foreground">{fmtInt(data.length)} genomes</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" title="The ranks of the Taxonomy column, the last column of the table">
              Taxonomy column ({taxonomyRanks.length ? `${taxonomyRanks.length} ranks` : 'off'})
              <ChevronDown className="ml-1 h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56 p-2">
            <div className="mb-1 flex justify-between px-1 text-xs">
              <button type="button" className="cursor-pointer underline" onClick={() => setTaxonomyPicked(availableLevels)}>All</button>
              <button type="button" className="cursor-pointer underline" onClick={() => setTaxonomyPicked([])}>None</button>
            </div>
            {availableLevels.map(l => (
              <label key={l} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted">
                <Checkbox checked={taxonomyPicked.includes(l)} onCheckedChange={c => toggleRank(l, c === true)} />
                <span className="capitalize">{l}</span>
              </label>
            ))}
          </PopoverContent>
        </Popover>
        <FastaDownloadButton count={fastaCount}
          detail={`The sequences counted in the table: ${fastaCount === null ? '…' : fmtInt(fastaCount)} final members of ` +
            `${families.length} ${families.length === 1 ? 'family' : 'families'} in ${fmtInt(taxids.length)} genomes, ` +
            'full length (UniProtKB 2025_02), one FASTA per family in a ZIP file'}
          unavailable={!finalStep ? 'Sequences can be downloaded for the Final step (Source Data: 5. Final)'
            : !families.length ? 'No family of the study is shown' : undefined}
          download={onProgress => downloadFastaZip({ families, taxids, name: 'taxonomic_distribution', onProgress })} />
        <Button variant="outline" size="sm" title="The table as shown (genomes, lineages and families in view), as TSV" onClick={() => downloadTsv(
          'taxonomic_distribution_counts.tsv',
          ['taxID', 'species', ...levels, ...activeGenes.map(formatPhyleticGeneLabel),
           ...(taxonomyRanks.length ? [taxonomyHeader] : [])],
          rows.map(r => {
            const counts = countMap.get(String(r.taxID))
            return [String(r.taxID), genomeName(r), ...levels.map(l => lineageValue(r, l)),
                    ...activeGenes.map(g => counts?.[g] ?? 0),
                    ...(taxonomyRanks.length ? [taxonomyString(r, taxonomyRanks)] : [])]
          }))}>
          <Download className="mr-1 h-4 w-4" /> Download counts
        </Button>
        </div>
      </div>
      <div className="max-h-[640px] w-fit max-w-full overflow-auto rounded-lg border">
        <table className="whitespace-nowrap text-sm">
          <thead className="sticky top-0 z-10 bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              {levels.map(l => (
                <SortTh key={l} col={'lin:' + l} sort={sort} onSort={onSort}>{l}</SortTh>
              ))}
              <SortTh col="species" sort={sort} onSort={onSort}>Species</SortTh>
              {activeGenes.map(g => (
                <SortTh key={g} col={'fam:' + g} sort={sort} onSort={onSort} className="text-right">
                  {formatPhyleticGeneLabel(g)}
                </SortTh>
              ))}
              {taxonomyRanks.length > 0 && (
                <SortTh col="taxonomy" sort={sort} onSort={onSort}>
                  Taxonomy <span className="normal-case tracking-normal font-normal">({taxonomyHeader})</span>
                </SortTh>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const taxID = String(r.taxID)
              const counts = countMap.get(taxID)
              return (
                <tr key={taxID} className="border-t">
                  {levels.map(l => (
                    <td key={l} className="px-3 py-1 text-xs">{lineageValue(r, l) || <span className="text-muted-foreground">–</span>}</td>
                  ))}
                  <td className="px-3 py-1 text-xs italic">
                    <Link className="underline decoration-dotted" href={`/species?taxid=${encodeURIComponent(taxID)}`}>
                      {genomeName(r)}
                    </Link>
                  </td>
                  {activeGenes.map(g => {
                    const c = counts?.[g] ?? 0
                    return <td key={g} className={`px-3 py-1 text-right tabular-nums ${c ? '' : 'text-muted-foreground'}`}>{fmtInt(c)}</td>
                  })}
                  {taxonomyRanks.length > 0 && (
                    <td className="px-3 py-1 text-xs text-muted-foreground">{taxonomyString(r, taxonomyRanks)}</td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
