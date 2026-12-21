// GA4 helper utilities

// Prefer env var; fallback to known public Measurement ID if not provided
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-Q8RWWFCV20';

declare global {
  interface Window {
    dataLayer: Array<unknown>;
    gtag: (...args: Array<unknown>) => void;
  }
}

export function trackPageview(url: string): void {
  if (!GA_MEASUREMENT_ID) return;
  if (typeof window === 'undefined') return;
  if (typeof window.gtag !== 'function') return;

  // GA4 page view with the full address, so reports can split /receptor?gene=... by receptor
  window.gtag('event', 'page_view', {
    page_location: `${window.location.origin}${url}`,
    page_path: url,
  });
}

export function trackEvent(
  action: string,
  params: Record<string, unknown> = {}
): void {
  if (!GA_MEASUREMENT_ID) return;
  if (typeof window === 'undefined') return;
  if (typeof window.gtag !== 'function') return;

  window.gtag('event', action, params);
}


