'use client';

import { Fragment, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import receptors from '../../public/receptors.json';
import RootContainer from '@/components/RootContainer';
import { SiteSearch, type SearchScope } from '@/components/SiteSearch';
import { BarChart3, Table, Combine, Type, Globe, Network, type LucideIcon } from 'lucide-react';
import { BetaBadge } from '@/components/BetaBadge';
import { ComingNext, UpdateList } from '@/components/Updates';
import { navigationItems } from '@/components/TheHeader';

/** Genomes with a species page and their final GPCRs (public/species/index.json; Table S1 total), written out
 * here so the home page does not load that 0.7 MB index. The literature-only genomes are not counted. */
const SPECIES_COUNT = 2760;
const GPCR_COUNT = 391856;
/** G alpha, G beta and G gamma sequences summed over the species pages (controls of index.json: 24,107 + 6,243 +
 * 9,579; found in 2,609 of the species). */
const G_PROTEIN_COUNT = 39929;
/** The entries of the Tools menu. */
const TOOLS = navigationItems.find(i => i.title === 'Tools')?.items ?? [];
const TOOL_COUNT = TOOLS.length;
/** Icon and home-page description of each tool of the Tools menu; a tool missing here gets the menu's description. */
const TOOL_CARDS: Record<string, { icon: LucideIcon; description?: string }> = {
  '/tools/receptor-comparison': {
    icon: BarChart3, description: 'Pinpoint positions that contribute to common and receptor-specific functions',
  },
  '/tools/multi-receptor-comparison': {
    icon: Table, description: 'Generate conservation tables to compare multiple receptors side-by-side',
  },
  '/tools/combine-orthologs': {
    icon: Combine, description: 'Merge ortholog alignments to reveal divergence across paralogous lineages',
  },
  '/superfamily-logo': { icon: Type },
  '/taxonomic-distribution': { icon: Globe },
  '/superfamily-trees': { icon: Network },
};
/** The GPCR families of the superfamily analysis. */
const FAMILY_COUNT = 19;

const TILE = 'flex-1 bg-white/10 backdrop-blur-sm rounded-lg py-3 sm:py-6 border border-white/20 flex flex-col items-center justify-center text-center';
const VALUE = 'text-2xl sm:text-3xl font-bold text-white';
const LABEL = 'text-xs sm:text-sm text-white/80';

/** The key part of a tile title: bolder than the rest. */
const Key = ({ children }: { children: ReactNode }) => <span className="font-bold">{children}</span>;

/** One or more numbers, each with an optional label, side by side in a box with a title above it, divided by a
 * faint line. `narrow`: less space at the box's left and right, for a box with several numbers. */
function StatTile({ stats, title, narrow }: {
  stats: { value: string; label?: string }[];
  title: ReactNode;
  narrow?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-2.5 sm:mb-3 text-center text-[11px] sm:text-sm font-medium uppercase leading-tight tracking-[0.12em] text-white">
        {title}
      </div>
      <div className={`${TILE} ${narrow ? 'px-1.5 sm:px-3' : 'px-3 sm:px-6'}`}>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-5">
          {stats.map((s, i) => (
            <Fragment key={s.value}>
              {i > 0 && <div aria-hidden className="h-px w-3/4 sm:h-auto sm:w-px sm:self-stretch bg-white/15" />}
              <div>
                <div className={VALUE}>{s.value}</div>
                {s.label && <div className={LABEL}>{s.label}</div>}
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

const fmt = (n: number) => n.toLocaleString('en-US');

export default function Home() {
  const [scope, setScope] = useState<SearchScope>('receptors');

  const totalOrthologs = receptors.reduce((sum, receptor) => sum + receptor.numOrthologs, 0);

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#424874] via-[#434E71] to-[#424874] text-white py-12 sm:py-20 px-4 sm:px-0">
        <RootContainer className="text-center">
          <div className="max-w-4xl mx-auto">
            {/* Search Section */}
            <div className="max-w-3xl mx-auto mb-8 sm:mb-12">
              <h2 className="text-2xl sm:text-4xl font-semibold mb-4 sm:mb-6">
                {scope === 'species' ? 'Find your species' : 'Find your receptor'}
              </h2>
              <SiteSearch className="sm:hidden" scope={scope} onScopeChange={setScope} />
              <SiteSearch variant="hero" className="hidden sm:flex" scope={scope} onScopeChange={setScope} />
            </div>

            {/* Key Statistics */}
            <div className="grid grid-cols-3 sm:grid-cols-[1fr_1.6fr_1fr] gap-4 sm:gap-8">
              <StatTile title={<><Key>{fmt(receptors.length)}</Key> Human GPCRs</>}
                        stats={[{ value: fmt(totalOrthologs), label: 'Orthologs' }]} />
              <StatTile title={<><Key>{fmt(SPECIES_COUNT)}</Key> Eukaryotes</>} narrow
                        stats={[{ value: fmt(GPCR_COUNT), label: 'GPCRs' },
                                { value: fmt(G_PROTEIN_COUNT), label: 'G proteins' }]} />
              <StatTile title="Integrated Tools" stats={[{ value: String(TOOL_COUNT) }]} />
            </div>
          </div>
        </RootContainer>
      </section>

      {/* About Section */}
      <section className="py-12 sm:py-16 bg-muted/50 px-4 sm:px-0">
        <RootContainer>
          <div className="max-w-4xl mx-auto text-center">
            <h1 className="text-3xl sm:text-5xl font-bold mb-4 sm:mb-6 text-foreground">
              GPCR Evolution Database
            </h1>
            <p className="text-lg sm:text-xl mb-6 sm:mb-8 text-muted-foreground">
              Evolutionary insights into G protein-coupled receptors, from human receptors to the GPCR superfamily
              across eukaryotes
            </p>
            <p className="text-sm sm:text-lg mb-8 sm:mb-12 text-muted-foreground max-w-3xl mx-auto hidden sm:block">
              Explore how each human GPCR is conserved across its orthologs, and follow all {FAMILY_COUNT} GPCR families
              through {fmt(SPECIES_COUNT)} eukaryotic species.
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold mb-6 sm:mb-8 text-foreground">Accelerating GPCR Research Through Evolution</h2>
            <p className="text-base sm:text-lg text-muted-foreground mb-6 sm:mb-8 hidden sm:block">
              G-protein-coupled receptors (GPCRs) represent the largest protein family in the human genome 
              and the most lucrative class of drug targets. Our database fills a critical gap by providing 
              evolutionary trajectories that clarify ligand and G protein specificity, accelerate 
              deorphanization, and identify pathogenic variants.
            </p>
            <p className="text-sm text-muted-foreground mb-6 sm:hidden">
              GPCRs are the largest protein family and most lucrative drug targets. Our database provides 
              evolutionary trajectories to clarify specificity and identify pathogenic variants.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 text-left">
              <div className="space-y-3 sm:space-y-4">
                <h3 className="text-lg sm:text-xl font-semibold text-foreground">Why GPCRs Matter</h3>
                <ul className="space-y-1 sm:space-y-2 text-sm sm:text-base text-muted-foreground">
                  <li>• Largest family of membrane receptors in humans</li>
                  <li>• Targets of about a third of approved drugs</li>
                  <li className="hidden sm:block">• Present across eukaryotes</li>
                  <li className="hidden sm:block">• Frequently implicated in diseases</li>
                </ul>
              </div>
              <div className="space-y-3 sm:space-y-4">
                <h3 className="text-lg sm:text-xl font-semibold text-foreground">Our Approach</h3>
                <ul className="space-y-1 sm:space-y-2 text-sm sm:text-base text-muted-foreground">
                  <li>• Residue-level evolutionary information</li>
                  <li>• High-quality multiple-sequence alignments</li>
                  <li>• Phylogenetic trees of human GPCR orthologs</li>
                </ul>
              </div>
            </div>
          </div>
        </RootContainer>
      </section>

      {/* Tools Section */}
      <section className="py-12 sm:py-16 bg-background">
        <RootContainer>
          <div className="text-center mb-8 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold mb-3 sm:mb-4 text-foreground">Integrated Analysis Tools</h2>
            <p className="text-base sm:text-lg text-muted-foreground hidden sm:block">
              Tools for evolution-guided analysis, from single receptors to the whole superfamily
            </p>
            <p className="text-sm text-muted-foreground sm:hidden">
              Tools for evolution-guided analysis
            </p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {TOOLS.map(tool => {
              const card = TOOL_CARDS[tool.href];
              const Icon = card?.icon ?? BarChart3;
              return (
                <Link key={tool.href} href={tool.href} className="group block rounded-xl">
                  <Card className="h-full hover:shadow-lg transition-all duration-300 border-2 hover:border-[#424874]/20 dark:hover:border-[#E6E6FA]/20">
                    <CardHeader className="pb-3 sm:pb-6">
                      <div className="flex items-center gap-2">
                        <Icon className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 group-hover:scale-110 transition-transform text-[#424874] dark:text-[#E6E6FA]" />
                        <CardTitle className="text-foreground text-base sm:text-lg">{tool.title}</CardTitle>
                        {tool.beta && <BetaBadge />}
                      </div>
                      <CardDescription className="text-sm">{card?.description ?? tool.description}</CardDescription>
                    </CardHeader>
                  </Card>
                </Link>
              );
            })}
          </div>
        </RootContainer>
      </section>

      {/* Updates Section */}
      <section className="py-12 sm:py-16 bg-muted/50 px-4 sm:px-0">
        <RootContainer>
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-10 text-left">
            <div className="space-y-5">
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Latest Updates</h2>
              <UpdateList limit={3} />
            </div>
            <div className="space-y-5">
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Coming Next</h2>
              <ComingNext />
            </div>
          </div>
        </RootContainer>
      </section>
    </div>
  );
}
