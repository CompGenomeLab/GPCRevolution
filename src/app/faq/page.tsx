import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import RootContainer from '@/components/RootContainer';
import { TRANSPARENCY_PAGES } from '@/lib/transparency';

export const metadata: Metadata = { title: 'Frequently Asked Questions' };

const faqs: { question: string; answer: React.ReactNode }[] = [
  {
    question: 'How can I access the data?',
    answer: (
      <>
        Our website is located at our{' '}
        <Link
          href="https://github.com/CompGenomeLab/GPCRevolution"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground"
        >
          GitHub repository
        </Link>{' '}
        and all the data is freely available.
      </>
    ),
  },
  {
    question: 'Which UniProt release is each part of the database based on?',
    answer: (
      <>
        Each part keeps the UniProt release of the study it comes from. The receptor pages (orthologs,
        conservation, alignments and trees) and the receptor comparison tools are based on UniProtKB as retrieved
        on 14 July 2021 (release 2021_03), from{' '}
        <Link
          href="https://doi.org/10.1111/bph.70538"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground"
        >
          Selçuk et al. 2026, British Journal of Pharmacology
        </Link>
        . OR9H1, TA2R2 and VN1R1 to VN1R5 were added later, with orthologs from release 2025_02; each receptor page
        shows its release at the
        top. The species pages, Family Taxonomic Distribution, Superfamily Trees, Superfamily Logo Comparison and the
        transparency pages are based on the UniProtKB 2025_02 eukaryotic reference proteomes, from the GPCR
        superfamily study.
      </>
    ),
  },
  {
    question: 'How were the orthologs of each receptor identified?',
    answer: (
      <>
        We searched the human sequence against eukaryotic reference proteomes and built a tree of the hits down to the
        third human one. From this tree we took the clade of the receptor, up to the point where another human receptor
        joins. We then aligned the clade again, built a maximum likelihood tree and removed the paralogs that arose by
        gene duplication. The{' '}
        <Link
          href="https://github.com/CompGenomeLab/GPCR_Family_Divergence/tree/main/code_and_data/ortholog_pipeline"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground"
        >
          published pipeline
        </Link>{' '}
        made the orthologs of most receptors, with BLASTP. An{' '}
        <Link
          href="https://github.com/CompGenomeLab/GPCRevolution/tree/main/scripts/ortholog-pipeline"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground"
        >
          updated version
        </Link>{' '}
        with the same rules, which searches with MMseqs2, made those of OR9H1, TA2R2 and VN1R1 to VN1R5, and can be used
        for other receptors. Each receptor page links to the pipeline it was made with.
      </>
    ),
  },
  {
    question: 'How were conservation scores calculated?',
    answer:
      'We calculate conservation percentage by removing gaps and applying a similarity measure. For each position, we first calculate the gap percentage. If the gaps are the most frequent, we assign 0% conservation to the corresponding position. If not, we count the most frequent amino acid and add other amino acid(s) that give a BLOSUM80 score greater than 1. The count of similar amino acids is divided by the number of non-gap sequences.',
  },
  {
    question: 'How were divergent orthologs identified?',
    answer:
      'Divergent sequences were manually identified by examining features such as missing transmembrane regions and regions of extreme or unexpected sequence divergence. N- and C-terminal regions were mainly excluded from this analysis. We welcome community feedback to help improve the divergent ortholog set — if you have suggestions or corrections, please reach out to us.',
  },
  {
    question: 'What is the header format for protein sequences?',
    answer: 'sp: Swiss-Prot / tr: TrEMBL|UniProt Protein ID|Gene Name _ Species Name|Tax ID',
  },
  // One question per transparency page (src/lib/transparency.ts), linking to it.
  ...TRANSPARENCY_PAGES.map(page => ({
    question: page.question,
    answer: (
      <>
        {page.answer} The{' '}
        <Link href={page.href} className="underline hover:text-foreground">
          {page.linkText}
        </Link>{' '}
        page {page.linkNote}.
      </>
    ),
  })),
];

export default function FAQPage() {
  return (
    <RootContainer className="max-w-2xl">
      <h1 className="text-3xl font-bold text-foreground">Frequently Asked Questions</h1>
      <div className="space-y-3">
        {faqs.map(({ question, answer }) => (
          <details
            key={question}
            className="group rounded-lg bg-card text-card-foreground shadow-md"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-8 py-5 select-none">
              <h2 className="text-xl font-semibold text-foreground">{question}</h2>
              <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <div className="px-8 pb-6">
              <p className="text-muted-foreground">{answer}</p>
            </div>
          </details>
        ))}
      </div>
    </RootContainer>
  );
}
