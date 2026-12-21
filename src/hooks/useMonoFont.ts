import { useEffect, useState } from 'react';

// Used until Source Code Pro has loaded, and by a downloaded SVG on a computer that does not have it.
const FALLBACK_FONTS =
  "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

/**
 * The site's monospace font as a font-family list, for drawings that measure their letters on a canvas (a canvas cannot
 * read the `font-mono` class or a CSS variable). The value changes once the font has loaded, so measurements that depend
 * on it are made again with the right letters.
 */
export default function useMonoFont(): string {
  const [fontFamily, setFontFamily] = useState(FALLBACK_FONTS);

  useEffect(() => {
    // next/font gives the font its own name, stored in this variable (see src/app/layout.tsx).
    const name = getComputedStyle(document.documentElement).getPropertyValue('--font-source-code-pro').trim();
    if (!name) return;
    let cancelled = false;
    document.fonts
      .load(`bold 14px ${name}`)
      .then(() => {
        if (!cancelled) setFontFamily(`${name}, ${FALLBACK_FONTS}`);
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
