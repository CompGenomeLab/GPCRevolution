'use client';

import Script from 'next/script';
import { GA_MEASUREMENT_ID } from '@/lib/gtag';

// only the production build reports to Google Analytics, so local dev-server visits are not counted
const ENABLED = process.env.NODE_ENV === 'production' && !!GA_MEASUREMENT_ID;

// Page views: gtag('config') counts the first page of a visit, and GA4 enhanced measurement ("Page changes based on
// browser history events", on for this stream) counts every move inside the site, including a change of the query alone
// (/receptor?gene=5HT1A to ?gene=5HT1B). The site sends no page views of its own, which would count those moves twice.
export function Analytics() {
  if (!ENABLED) return null;

  return (
    <>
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
