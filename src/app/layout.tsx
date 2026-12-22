import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { ThemeProvider } from 'next-themes';
import { Suspense } from 'react';
import './globals.css';
import { TheHeader } from '@/components/TheHeader';
import { Toaster } from '@/components/ui/sonner';
import { Analytics } from '@/components/Analytics';

// Open Sans is stored in the repository (src/app/fonts, SIL Open Font License) rather than fetched from Google Fonts,
// so the build does not depend on Google: a bad answer from Google Fonts once made a deploy fail.
const openSans = localFont({
  src: './fonts/OpenSans-latin-wght.woff2',
  weight: '300 800',
  display: 'swap',
  variable: '--font-open-sans',
});

// The monospace font (Tailwind's font-mono, <code> and <pre>), stored the same way. Only a few pages use it, so it is not
// preloaded on every page.
const sourceCodePro = localFont({
  src: './fonts/SourceCodePro-latin-wght.woff2',
  weight: '200 900',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  variable: '--font-source-code-pro',
});

export const metadata: Metadata = {
  // Every page gives its own name: "<page> | GPCR Evolution DB"
  title: { default: 'GPCR Evolution DB', template: '%s | GPCR Evolution DB' },
  description: 'Comprehensive database for evolution of human G protein-coupled receptors',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={sourceCodePro.variable} suppressHydrationWarning>
      <body
        className={`${openSans.className} ${openSans.variable} bg-background text-foreground flex flex-col min-h-screen relative`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <TheHeader className="flex-none sticky top-0 z-50" />
          <main className="grow">{children}</main>
        </ThemeProvider>
        <Toaster />
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
