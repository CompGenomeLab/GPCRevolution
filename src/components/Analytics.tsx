'use client';

import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { GA_MEASUREMENT_ID, trackPageview } from '@/lib/gtag';

// only the production build reports to Google Analytics, so local dev-server visits are not counted
const ENABLED = process.env.NODE_ENV === 'production' && !!GA_MEASUREMENT_ID;

// Reports a page view at every move inside the site, including a change of the query alone (one receptor or species page to
// another: /receptor?gene=5HT1A to ?gene=5HT1B keeps the same path). The first page of a visit is reported by GA's own
// gtag('config') call below, so it is skipped here to avoid counting it twice.
function PageviewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    trackPageview(`${pathname}${query ? `?${query}` : ''}`);
  }, [pathname, query]);

  return null;
}

export function Analytics() {
  if (!ENABLED) return null;

  return (
    <>
      {/* useSearchParams needs a Suspense boundary in the static export */}
      <Suspense fallback={null}>
        <PageviewTracker />
      </Suspense>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${GA_MEASUREMENT_ID}');
        `}
      </Script>
    </>
  );
}
