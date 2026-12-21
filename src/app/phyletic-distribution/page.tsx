import type { Metadata } from 'next';
import Link from 'next/link';
import RootContainer from '@/components/RootContainer';
import ForwardToTaxonomicDistribution from './ForwardToTaxonomicDistribution';

// The Family Taxonomic Distribution page was called Phyletic Distribution, at /phyletic-distribution. The site is a static
// export (GitHub Pages), which ignores the redirects of next.config.ts, so this page forwards old links to the new address.
export const metadata: Metadata = {
  title: 'Family Taxonomic Distribution | GPCR Evolution DB',
  robots: { index: false, follow: true },
};

export default function PhyleticDistributionForward() {
  return (
    <RootContainer>
      {/* Without JavaScript: the browser follows this after a moment (React places it in the page head). */}
      <meta httpEquiv="refresh" content="0; url=/taxonomic-distribution" />
      <ForwardToTaxonomicDistribution />
      <p className="text-lg text-muted-foreground">
        This page has moved to{' '}
        <Link href="/taxonomic-distribution" className="text-foreground underline hover:text-foreground/80">
          Family Taxonomic Distribution
        </Link>
        .
      </p>
    </RootContainer>
  );
}
