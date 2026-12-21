function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function fontFaceSupportsUsedWeight(faceWeight: string, usedWeights: Set<number>) {
  const normalized = faceWeight.trim().toLowerCase();
  if (!normalized || normalized === 'normal') return usedWeights.has(400);
  if (normalized === 'bold') return usedWeights.has(700);

  const numericWeights = normalized.match(/\d+/g)?.map(Number) || [];
  if (numericWeights.length === 1) return usedWeights.has(numericWeights[0]);
  if (numericWeights.length >= 2) {
    const minimum = Math.min(numericWeights[0], numericWeights[1]);
    const maximum = Math.max(numericWeights[0], numericWeights[1]);
    return Array.from(usedWeights).some(weight => weight >= minimum && weight <= maximum);
  }

  return true;
}

/**
 * The page's @font-face rules for the fonts of a font-family list, with the font files stored inside them, for the <style>
 * of a downloaded SVG: the file then shows the same letters on a computer that does not have the fonts.
 */
export async function createEmbeddedFontCss(fontFamily: string, usedWeights: Set<number>) {
  const families = new Set(
    fontFamily
      .split(',')
      .map(family => family.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean)
  );
  const fontRules: Array<{ cssText: string; baseUrl: string }> = [];

  const collectRules = (rules: CSSRuleList, baseUrl: string) => {
    Array.from(rules).forEach(rule => {
      if (rule.type === CSSRule.FONT_FACE_RULE) {
        const fontRule = rule as CSSFontFaceRule;
        const ruleFamily = fontRule.style
          .getPropertyValue('font-family')
          .trim()
          .replace(/^['"]|['"]$/g, '');
        const ruleWeight = fontRule.style.getPropertyValue('font-weight');
        if (
          families.has(ruleFamily) &&
          fontFaceSupportsUsedWeight(ruleWeight, usedWeights)
        ) {
          fontRules.push({ cssText: rule.cssText, baseUrl });
        }
        return;
      }

      const nestedRules = (rule as CSSGroupingRule).cssRules;
      if (nestedRules) collectRules(nestedRules, baseUrl);
    });
  };

  Array.from(document.styleSheets).forEach(styleSheet => {
    try {
      collectRules(styleSheet.cssRules, styleSheet.href || document.baseURI);
    } catch {
      // Cross-origin stylesheets cannot be inspected; the computed fallback
      // font stack is still preserved on every exported text element.
    }
  });

  const embeddedRules = await Promise.all(fontRules.map(async ({ cssText, baseUrl }) => {
    let embedded = cssText;
    const urls = Array.from(cssText.matchAll(/url\((['"]?)([^'")]+)\1\)/g));

    for (const match of urls) {
      const originalUrl = match[2];
      if (originalUrl.startsWith('data:')) continue;

      try {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 4000);
        const response = await fetch(new URL(originalUrl, baseUrl), {
          signal: controller.signal,
        }).finally(() => window.clearTimeout(timeout));
        if (!response.ok) continue;
        const dataUrl = await blobToDataUrl(await response.blob());
        embedded = embedded.replace(match[0], `url("${dataUrl}")`);
      } catch {
        // Retain the original source and computed fallback if embedding fails.
      }
    }

    return embedded;
  }));

  return embeddedRules.join('\n');
}
