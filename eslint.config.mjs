import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // The amino-acid colors, the site's navy and the conservation colors are typed only in their modules.
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/lib/amino-acid-colors.ts",
      "src/lib/figure-colors.ts",
      // the palette of its bars, chosen by the visitor
      "src/components/phyletic-distribution/VisualizationCanvas.tsx",
      // local tool, not in the repository
      "src/components/CurationCombinedTreeAlignment.tsx",
    ],
    rules: {
      "no-restricted-syntax": ["error", {
        selector: "Literal[value=/#(FCB315|FFD700|7D2985|DA70D6|231F20|DD6030|FF6347|7CAEC4|87CEEB|B4B4B4|424874|FFFACD|B7B7EB)\\b/i]",
        message: "This color has a name: import it from src/lib/amino-acid-colors.ts or src/lib/figure-colors.ts.",
      }],
    },
  },
];

export default eslintConfig;
