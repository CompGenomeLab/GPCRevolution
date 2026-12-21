import { useEffect, useState } from 'react';

const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

/**
 * Whether the page is in dark mode, for drawings that choose their own colors. It is false on the first render, which has to
 * match the page built without a browser; `immediate` reads the real value at once, for components that only load in the
 * browser.
 */
export default function useIsDark({ immediate = false } = {}): boolean {
  const [dark, setDark] = useState(() => immediate && isDark());

  useEffect(() => {
    const update = () => setDark(isDark());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return dark;
}
