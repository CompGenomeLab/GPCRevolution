import { readFileSync } from 'node:fs';
import { HomePage, type SuperfamilyCounts } from '@/components/HomePage';
import type { SpeciesIndex } from '@/types/species';

/**
 * Counted from the species index when the site is built, so the home page does not load that 0.7 MB file. Genomes known
 * only from the literature are not in it, and so not counted.
 */
function superfamilyCounts(): SuperfamilyCounts {
  const { species, families } = JSON.parse(readFileSync('public/species/index.json', 'utf8')) as SpeciesIndex;
  const sum = (count: (genome: SpeciesIndex['species'][number]) => number) =>
    species.reduce((total, genome) => total + count(genome), 0);
  return {
    species: species.length,
    gpcrs: sum(genome => genome.total),
    gProteins: sum(({ controls }) => (controls.Galpha ?? 0) + (controls.Gbeta ?? 0) + (controls.Ggamma ?? 0)),
    families: families.length,
  };
}

export default function Home() {
  return <HomePage counts={superfamilyCounts()} />;
}
