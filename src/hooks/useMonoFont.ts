import { useEffect, useState } from 'react';
import { MONO_FALLBACKS, monoFont } from '@/lib/fonts';

/**
 * The site's monospace font as a font-family list, for drawings that measure their letters on a canvas (a canvas cannot
 * read the `font-mono` class or a CSS variable). The value changes once the font has loaded, so measurements that depend
 * on it are made again with the right letters.
 */
export default function useMonoFont(): string {
  const [fontFamily, setFontFamily] = useState(MONO_FALLBACKS);

  useEffect(() => {
    let cancelled = false;
    document.fonts
      .load(`bold 14px ${monoFont()}`)
      .then(() => {
        if (!cancelled) setFontFamily(monoFont());
      })
      .catch(() => {
        // The fallback fonts stay.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return fontFamily;
}
