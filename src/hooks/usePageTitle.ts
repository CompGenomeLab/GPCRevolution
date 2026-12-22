import { useLayoutEffect } from 'react';

/**
 * Names the browser tab after what a page shows (a gene, a species), for the pages that are one static page for all of them.
 * Next.js adds the page's own title to the document after the first render, so the name is put back when that happens.
 */
export default function usePageTitle(name: string | undefined) {
  useLayoutEffect(() => {
    if (!name) return;
    const title = `${name} | GPCR Evolution DB`;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [name]);
}
