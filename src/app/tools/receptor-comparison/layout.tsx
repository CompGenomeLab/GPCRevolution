import type { Metadata } from 'next';

// The page itself runs in the browser, and such a page cannot name its tab.
export const metadata: Metadata = { title: 'Differential Residue Conservation' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
