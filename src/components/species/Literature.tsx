'use client';

/** The literature part of the species pages: the GPCRs published studies reported for a genome (Supplementary
 * Table S3a), each compared with our data. Shown under our own data on a species page, and as the whole page for
 * a genome known only from the literature (LiteratureGenomeView). Data: public/species/literature/, written by
 * scripts/build_literature_species.py. */

import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { LiteratureGenome, LiteratureIndex, LiteratureRow, LiteratureStep, LiteratureStudy } from '@/types/species';
import { LINK, PageBadge, Section, SortTh, Taxonomy, TipCell, downloadTsv, fmtInt } from './parts';

const RED = 'text-[#b3261e]';

/** How a sequence was matched to a protein of ours (field 6 of a row). */
const MATCH_LABEL: Record<LiteratureRow[6], string> = { m: 'Direct match', i: 'Loose match', '': 'No hit' };
/** Family labels of the studies that name one of our families under another name, shown with our name so both
 * columns use the same one; a subfamily keeps its own name in brackets. Broader or different groupings (Rhodopsin, Glutamate, Adhesion, the clusters C1-C17)
 * are kept as the studies gave them. The TSV keeps the study's own label. */
const LITERATURE_FAMILY_NAMES: Record<string, string> = {
  V1R: 'Vomeronasal 1',
  V2R: 'Vomeronasal 2',
  STE2: 'STE2 (Class D)',
  'Class D': 'STE2 (Class D)',
  GPR157: 'GP157',
  OA1: 'GP143',
  'Occular albinism': 'GP143',
  Secretin: 'Class B1',
  // a subfamily or member of one of our families: our family, with the study's name after it
  // clusters of Liu et al. 2026 whose sequences fall almost all (85% or more) in one family of ours
  C1: 'STE2 (Class D, C1)',
  C2: 'STE3 (C2)',
  C3: 'GPR1 (C3)',
  C5: 'cAMP (C5)',
  C7: 'FSL (C7)',
  C16: 'Class C (C16)',
  srw: 'Nematode (srw)',
  GABAB: 'Class C (GABAB)',
  Git3: 'GPR1 (Git3)',
};
const literatureFamily = (label: string) => LITERATURE_FAMILY_NAMES[label] || label;

/** The ID of a literature sequence without the description some studies put after it: a UniProt FASTA header
 * (sp|Q9JIP6|FZD2_MOUSE ...) gives its accession, a RefSeq header (XP_004998743.1 hypothetical protein ...) its
 * RefSeq ID, "AMAG_00698T0 | AMAG_00698 | ..." its first part, a TransDecoder header (..._m.143379 g.143379 ORF
 * ...) its first word. With a link where the ID is one of UniProt or RefSeq. The TSV keeps the whole string. */
function literatureId(raw: string): { id: string; href?: string } {
  const uniprot = (id: string) => ({ id, href: `https://www.uniprot.org/uniprotkb/${id}/entry` });
  const ncbi = (id: string) => ({ id, href: `https://www.ncbi.nlm.nih.gov/protein/${id}` });
  // The page already names the species, so an ID without a link loses a species name in front of it:
  // EP00045_Choanoeca_perplea_P011243 gives EP00045_P011243 (EukProt's data set and
  // protein number in it), Tethya_wilhelma_c14634_g1_i1_m.2977 c14634_g1_i1_m.2977,
  // T_wilhelma_c18289_g1_i1|m.4537 c18289_g1_i1|m.4537
  const local = (id: string) => {
    const e = id.match(/^(EP\d+)_.+_(P\d+)$/);
    if (e) return { id: `${e[1]}_${e[2]}` };
    // (JGI portal IDs such as Aurpu_var_mel1|21830 keep their portal name)
    const s = id.match(/^[A-Z][a-z]*_[a-z]+_(.+)$/);
    return { id: s && !/^[^|]*\|\d+$/.test(s[1]) ? s[1] : id };
  };
  let m = raw.match(/^(?:sp|tr)\|([^|]+)\|/);
  if (m) return uniprot(m[1]);
  // gi|326433839|gb|EGD79409.1| hypothetical protein ...
  m = raw.match(/^gi\|\d+\|(?:gb|ref|emb|dbj)\|([^|]+)\|/);
  if (m) return ncbi(m[1]);
  // A RefSeq ID at the start or after a species or EukProt prefix, followed by a description or nothing:
  // XP_063687983.1_uncharacterized_protein..., Corticium_candelabrum_XP_062521961.1_..., Dysidea_avara_XP_065905251.1G-protein...,
  // EP00074_Homo_sapiens_P042582 NP_079256.4 G-protein coupled receptor 157 [...]
  m = raw.match(/(?:^|[_\s|])([A-Z]{2}_\d+\.\d+)/);
  if (m) return ncbi(m[1]);
  // A GenBank protein ID with a description, alone or after a species prefix: EDO48665.1 predicted protein [...],
  // Oopsacas_minuta_KAI6661637.1_gamma-aminobutyric_acid..., AJE25512.1_frizzled_B_[Trichoplax_adhaerens]
  m = raw.match(/(?:^|_)([A-Z]{3}\d{5,}\.\d+)(?:[_\s]|$)/);
  if (m) return ncbi(m[1]);
  // A UniProt accession after a species prefix: Amphimedon_queenslandica_A0A1X7TUI1
  m = raw.match(/^[A-Z][a-z]+_[a-z]+_([OPQ]\d[A-Z\d]{3}\d|[A-NR-Z]\d(?:[A-Z][A-Z\d]{2}\d){1,2})$/);
  if (m) return uniprot(m[1]);
  // JGI: jgi|Brafl1|56727|fgenesh2_kg.scaffold_447000001 gives jgi|Brafl1|56727
  m = raw.match(/^(jgi\|[^|]+\|\d+)\|/);
  if (m) return { id: m[1] };
  // TransDecoder, with EukProt's prefix kept to its sequence ID: EP00045_Choanoeca_perplea_P011243_m.118130_g.118130__ORF...
  m = raw.match(/^(EP\d+_\S+?_P\d+)[_\s]/) || raw.match(/^(\S+?_m\.\d+)[_\s]+g\.\d+/)
    || raw.match(/^(TRINITY_\S+?\.p\d+)[_\s]/);
  if (m) return local(m[1]);
  // A name with its accession in brackets (5a (AASC01117380)) stays whole; otherwise the first word:
  // "AMAG_00698T0 | AMAG_00698 | ...", "Cowc_CAOG_00213T0 gene=...", "DDB0231963 grlA", "T_wilhelma_c18289_g1_i1|m.4537 type:..."
  if (/^\S+ \([A-Z]+\d+(?:\.\d+)?\)$/.test(raw)) return { id: raw };
  m = raw.match(/^(\S+)\s/);
  return local(m ? m[1] : raw);
}

/** Which rows the match filter keeps. */
const MATCHES: [string, string, (r: LiteratureRow) => boolean][] = [
  ['all', 'All matches', () => true],
  ['m', 'Direct matches', r => r[6] === 'm'],
  ['i', 'Loose matches', r => r[6] === 'i'],
  ['none', 'No hit', r => r[6] === ''],
];

/** Midpoints of the heat colours of identity and coverage. 0.5 for both: the query coverage an MMseqs2 hit needs
 * to count; a direct match needs 0.9 identity, which would leave almost all loose matches orange. */
const IDENTITY_CUTOFF = 0.5;
const COVERAGE_CUTOFF = 0.5;

/** Heat colour of a value from 0 to 1 around its cut-off: orange below, blue at or above (Okabe-Ito colours, told
 * apart with red-green colour blindness), stronger the farther from the cut-off. */
function heat(value: string, cutoff: number): React.CSSProperties | undefined {
  const v = parseFloat(value);
  if (!Number.isFinite(v)) return undefined;
  const above = v >= cutoff;
  const t = above ? (cutoff < 1 ? (v - cutoff) / (1 - cutoff) : 1) : (cutoff - v) / cutoff;
  const alpha = 0.12 + 0.5 * Math.min(1, Math.max(0, t));
  return { backgroundColor: above ? `rgba(0, 114, 178, ${alpha})` : `rgba(230, 159, 0, ${alpha})` };
}

/** The step of ours our protein passed or stopped at (field 14 of a row): label, colour, hover text, in the
 * order of the Methods. */
const STEPS: [LiteratureStep, string, string, string][] = [
  ['passed', 'Passed', '', 'Passed all our filters: a final member of the family'],
  ['topology', 'Topology', RED, 'Removed by the topology filter: a poor structural fit to its family (score below 0.8)'],
  ['7tm', '7TM', RED, 'Removed by the 7TM filter: no single seven-helix core'],
  ['extraction', 'Extraction', 'text-muted-foreground', 'In none of our family clades: not extracted from the search results'],
  ['search', 'Search', 'text-muted-foreground', 'Hit by none of our family searches'],
  ['', '–', 'text-muted-foreground', 'No protein of ours'],
];
const STEP = Object.fromEntries(STEPS.map(s => [s[0], s])) as Record<LiteratureStep, (typeof STEPS)[number]>;

type Col = 'study' | 'theirFamily' | 'theirId' | 'ours' | 'ourFamily' | 'identity' | 'evalue' | 'coverage' | 'step';

const num = (s: string) => {
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : Infinity;
};

/** The study as it should be cited: its full reference once filled in, else its short name. */
function Citation({ study }: { study: LiteratureStudy }) {
  const text = study.citation || study.short;
  return study.doi
    ? <a className={LINK} target="_blank" rel="noreferrer" href={`https://doi.org/${study.doi}`}>{text}</a>
    : <>{text}</>;
}

export function LiteratureSection({ index, data, familyName }: {
  index: LiteratureIndex; data: LiteratureGenome; familyName: (key: string) => string;
}) {
  const [study, setStudy] = useState('all');
  const [match, setMatch] = useState<string>('all');
  const [step, setStep] = useState<string>('all');
  const [text, setText] = useState('');
  const [sort, setSort] = useState<{ col: Col; dir: 1 | -1 } | null>(null);
  const onSort = (col: Col) => setSort(cur =>
    !cur || cur.col !== col ? { col, dir: 1 } : cur.dir === 1 ? { col, dir: -1 } : null);

  /** our family of a row (for a loose match, that of the best hit); empty when there is none */
  const ourFamily = (r: LiteratureRow) => (r[5] ? familyName(r[5]) : '');
  /** the family searches that found our protein when no family clade took it (field 15), as display names */
  const searchFamilies = (r: LiteratureRow) =>
    (r[15] ? r[15].split(',').map(k => (k === 'classB1/B2' ? 'Class B1/B2' : familyName(k))) : []);
  /** our protein of a row: the directly matched one, else the best hit (a loose match) */
  const ourProtein = (r: LiteratureRow) => r[4] || r[7];

  const studies = useMemo(() => {
    const n = new Map<number, number>();
    data.rows.forEach(r => n.set(r[0], (n.get(r[0]) || 0) + 1));
    return [...n].sort((a, b) => b[1] - a[1]);
  }, [data]);

  const rows = useMemo(() => {
    const q = text.trim().toLowerCase();
    const test = (MATCHES.find(m => m[0] === match) || MATCHES[0])[2];
    const shown = data.rows
      .filter(r => study === 'all' || String(r[0]) === study)
      .filter(test)
      .filter(r => step === 'all' || r[14] === (step === 'none' ? '' : step))
      .filter(r => !q || r[3].toLowerCase().includes(q) || literatureFamily(r[1]).toLowerCase().includes(q)
        || r[1].toLowerCase().includes(q)
        || ourProtein(r).toLowerCase().includes(q) || ourFamily(r).toLowerCase().includes(q));
    if (!sort) return shown;
    const key = (r: LiteratureRow): string | number => {
      switch (sort.col) {
        case 'study': return index.studies[r[0]].short;
        case 'theirFamily': return literatureFamily(r[1]).toLowerCase();
        case 'theirId': return literatureId(r[3]).id;
        case 'ours': return ourProtein(r);
        case 'ourFamily': return ourFamily(r);
        case 'identity': return num(r[8]);
        case 'evalue': return num(r[9]);
        case 'coverage': return num(r[10]);
        case 'step': return STEPS.findIndex(s => s[0] === r[14]);
      }
    };
    return [...shown].sort((a, b) => {
      const ka = key(a), kb = key(b);
      // empty values stay at the end in both directions
      const ea = ka === '' || ka === Infinity, eb = kb === '' || kb === Infinity;
      if (ea !== eb) return ea ? 1 : -1;
      return (ka < kb ? -1 : ka > kb ? 1 : 0) * sort.dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, index, study, match, step, text, sort, familyName]);

  const matched = data.rows.filter(r => r[6] === 'm').length;

  return (
    <Section title="Literature" hint={<>
      GPCRs that published studies reported for this genome, each compared with our data (Supplementary Table S3a):
      the closest protein of ours and its family. A direct match is a protein of ours in the same species or genus
      at 90% identity or more over the longer sequence; otherwise the best hit of an MMseqs2 search of all our
      proteomes is a loose match, an indicator of the family only. These sequences are not part of our counts.</>}>
      <p className="text-sm text-muted-foreground">
        {fmtInt(data.rows.length)} sequences from {studies.length} {studies.length === 1 ? 'study' : 'studies'};{' '}
        {fmtInt(matched)} matched directly to a protein of ours.
      </p>

      {/* the studies, each with its citation linked to its DOI; the study menu below lists one study's sequences */}
      <ul className="space-y-1 rounded-lg border px-4 py-3 text-sm">
        {studies.map(([i, n]) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-2">
            <span className={study === String(i) ? 'font-semibold' : ''}>
              <Citation study={index.studies[i]} />
            </span>
            <span className="text-muted-foreground">
              {fmtInt(n)} sequences · {index.studies[i].sources.join('; ')}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={study} onValueChange={setStudy}>
          <SelectTrigger className="w-[260px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All studies</SelectItem>
            {studies.map(([i]) => <SelectItem key={i} value={String(i)}>{index.studies[i].short}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={match} onValueChange={setMatch}>
          <SelectTrigger className="w-[240px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            {MATCHES.map(([k, label, test]) => (
              <SelectItem key={k} value={k}>{label} ({fmtInt(data.rows.filter(test).length)})</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={step} onValueChange={setStep}>
          <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All filter steps</SelectItem>
            {STEPS.filter(([k]) => data.rows.some(r => r[14] === k)).map(([k, label]) => (
              <SelectItem key={k || 'none'} value={k || 'none'}>
                {k ? label : 'No protein of ours'} ({fmtInt(data.rows.filter(r => r[14] === k).length)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input className="w-64" value={text} onChange={e => setText(e.target.value)}
               placeholder="ID, accession or family" />
        <Button variant="outline" size="sm" onClick={() => downloadTsv(
          `${data.name.replace(/\W+/g, '_')}_literature_GPCRs.tsv`,
          ['study', 'literature_family', 'literature_family_as_reported', 'literature_id', 'literature_id_as_reported', 'our_protein', 'our_family',
           'found_by_searches_only', 'filter', 'match', 'identity', 'evalue',
           'query_coverage', 'outcome', 'explanation', 'note'],
          rows.map(r => [index.studies[r[0]].short, literatureFamily(r[1]), r[1], literatureId(r[3]).id, r[3], ourProtein(r), ourFamily(r), searchFamilies(r).join(', '), r[14] ? STEP[r[14]][1] : '',
                         MATCH_LABEL[r[6]], r[8], r[9], r[10], r[11], r[12], r[13]]))}>
          <Download className="mr-1 h-4 w-4" /> TSV
        </Button>
        <span className="text-sm text-muted-foreground">showing {fmtInt(rows.length)} of {fmtInt(data.rows.length)}</span>
      </div>

      <div className="max-h-[640px] overflow-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <SortTh col="study" sort={sort} onSort={onSort} className="text-center" title="The published study that reported the sequence">Study</SortTh>
              <SortTh col="theirFamily" sort={sort} onSort={onSort} className="text-center" title={<>
                The family the study gave the sequence. Where the study names one of our families another way, our
                name is shown (V1R as Vomeronasal 1, GPR157 as GP157, Secretin as Class B1). A subfamily or member of
                one of our families is shown as our family with the study&apos;s name in brackets: Nematode (srw),
                Class C (GABAB), GPR1 (Git3). The clusters of Liu et al. that fall almost all in one family of ours
                are shown the same way, e.g. STE3 (C2). Broader groupings (Rhodopsin, Glutamate, Adhesion) and the
                other clusters are as the study gave them. The TSV also has each study&apos;s own label.</>}>Literature family</SortTh>
              <SortTh col="theirId" sort={sort} onSort={onSort} className="text-center" title="The identifier the study gave the sequence">Literature ID</SortTh>
              <SortTh col="ours" sort={sort} onSort={onSort} className="text-center" title="The closest protein of ours: the directly matched one, or the best hit of a loose match.">Our protein</SortTh>
              <SortTh col="ourFamily" sort={sort} onSort={onSort} className="text-center" title={<>
                The family of our protein: its final family, or for a protein a filter removed, the family clade it was
                found in. In red with a question mark: a protein found only by a family&apos;s search and in none of
                our family clades, shown as guidance without clear evidence.</>}>Our family</SortTh>
              <SortTh col="identity" sort={sort} onSort={onSort} className="text-center" title={<>
                Identity with our protein, from the MMseqs2 search of the literature sequences against our
                proteomes: over the longer sequence for a direct match (a protein of ours in the same
                species or genus), over the MMseqs2 alignment for a loose match (the best hit across all our
                proteomes, an indicator of the family only). The colour turns from orange to blue at{' '}
                {IDENTITY_CUTOFF} identity and deepens away from it; a direct match needs 0.9. 1.0 without
                an alignment: the study&apos;s own accession is our protein.</>}>Identity</SortTh>
              <SortTh col="evalue" sort={sort} onSort={onSort} className="text-center" title="E-value of the hit to our protein in the MMseqs2 search of the literature sequences against our proteomes. 0 without an alignment: the study's own accession is our protein.">E-value</SortTh>
              <SortTh col="coverage" sort={sort} onSort={onSort} className="text-center" title={<>
                Query coverage: the share of the literature sequence covered by its hit to our protein in the MMseqs2
                search of the literature sequences against our proteomes. The colour turns from orange to blue at{' '}
                {COVERAGE_CUTOFF}, the coverage a hit needs to count, and deepens away from it. 1.0 without
                an alignment: the study&apos;s own accession is our protein.</>}>Coverage</SortTh>
              <SortTh col="step" sort={sort} onSort={onSort} className="text-center" title="Where our protein stands in our pipeline. Passed: a final member of its family. Topology, 7TM: removed by that filter (its family is then the clade it was found in). Extraction: in none of our family clades. Search: hit by none of our family searches.">Filter</SortTh>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const ours = ourProtein(r);
              return (
                <tr key={i} className="border-t align-top">
                  <td className="text-center whitespace-nowrap px-3 py-1 text-xs">{index.studies[r[0]].short}</td>
                  <td className="text-center px-3 py-1 text-xs">
                    {literatureFamily(r[1])}
                  </td>
                  <td className="text-center max-w-[220px] break-all px-3 py-1 font-mono text-xs">
                    {(({ id, href }) => (href
                      ? <a className="underline decoration-dotted" target="_blank" rel="noreferrer" href={href}>{id}</a>
                      : id))(literatureId(r[3]))}
                  </td>
                  <td className="text-center px-3 py-1 font-mono text-xs">
                    {ours ? (
                      <a className="underline decoration-dotted"
                         target="_blank" rel="noreferrer" href={`https://www.uniprot.org/uniprotkb/${ours}/entry`}>
                        {ours}
                      </a>
                    ) : <span className="text-muted-foreground">–</span>}
                  </td>
                  {ourFamily(r) || !r[15] ? (
                    <td className="text-center px-3 py-1 text-xs">
                      {ourFamily(r) || <span className="text-muted-foreground">–</span>}
                    </td>
                  ) : (
                    // a protein only our searches found: the searches, in red, as guidance
                    <TipCell className={`text-center px-3 py-1 text-xs ${RED}`} tip={<>
                      Found only by the {searchFamilies(r).join(', ')} {searchFamilies(r).length > 1 ? 'searches' : 'search'}:
                      the protein is in none of our family clades, so there is no clear evidence that it belongs to
                      {searchFamilies(r).length > 1 ? ' any of these families' : ' this family'}. Shown as guidance only.</>}>
                      {searchFamilies(r).length > 2 ? `${searchFamilies(r).length} searches` : searchFamilies(r).join(', ')}?
                    </TipCell>
                  )}
                  <td className="text-center whitespace-nowrap px-3 py-1 tabular-nums text-xs"
                      style={heat(r[8] || (r[6] === 'm' ? '1' : ''), IDENTITY_CUTOFF)}>
                    {r[8] || (r[6] === 'm' ? '1.0' : <span className="text-muted-foreground">–</span>)}
                  </td>
                  <td className="text-center px-3 py-1 font-mono tabular-nums text-xs">
                    {r[9] || (r[6] === 'm' ? '0' : <span className="font-sans text-muted-foreground">–</span>)}
                  </td>
                  <td className="text-center whitespace-nowrap px-3 py-1 tabular-nums text-xs" style={heat(r[10] || (r[6] === 'm' ? '1' : ''), COVERAGE_CUTOFF)}>
                    {r[10] || (r[6] === 'm' ? '1.0' : <span className="text-muted-foreground">–</span>)}
                  </td>
                  <td className={`text-center whitespace-nowrap px-3 py-1 text-xs ${STEP[r[14]][2]}`}>
                    {STEP[r[14]][1]}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/** The whole page of a genome known only from published studies: not one of our searched proteomes. */
export function LiteratureGenomeView({ index, data, familyName }: {
  index: LiteratureIndex; data: LiteratureGenome; familyName: (key: string) => string;
}) {
  const otherNames = data.reported.filter(n => n !== data.name);
  return (
    <>
      <h1 className="flex flex-wrap items-center gap-3 text-3xl font-bold">
        {data.resolution === 'ncbi' ? <i>{data.name}</i> : data.name}
        <PageBadge kind="literature" />
      </h1>
      {data.common && <p className="-mt-4 text-muted-foreground">{data.common.charAt(0).toUpperCase() + data.common.slice(1)}</p>}

      <div className="space-y-1 rounded-lg border border-amber-400/60 bg-amber-50 px-4 py-3 text-sm dark:bg-amber-950/30">
        <p>
          This genome is not one of the proteomes we searched (UniProtKB 2025_02 reference proteomes). The page lists
          the GPCRs that published studies reported for it, compared with our data.
        </p>
        {otherNames.length > 0 && <p className="text-muted-foreground">Reported as: {otherNames.join('; ')}.</p>}
        {data.placement && (
          <p className="text-muted-foreground">
            Named as in the study; the lineage is taken from the NCBI Taxonomy. {data.placement}.
          </p>
        )}
        {(data.resolution === 'genus' || data.resolution === 'higher') && (
          <p className="text-muted-foreground">
            The NCBI Taxonomy does not list it as a species; its lineage is shown down to the{' '}
            {(([, name, rank]) => <>{rank || 'taxon'} {name}</>)(data.taxonomy?.at(-1) ?? [0, '', data.resolution])}.
          </p>
        )}
        {data.resolution === 'none' && (
          <p className="text-muted-foreground">The NCBI Taxonomy does not resolve it, so no lineage is shown.</p>
        )}
      </div>

      {data.taxonomy && data.taxonomy.length > 0 && <Taxonomy taxonomy={data.taxonomy} taxID={data.taxID} />}

      <LiteratureSection index={index} data={data} familyName={familyName} />
    </>
  );
}
