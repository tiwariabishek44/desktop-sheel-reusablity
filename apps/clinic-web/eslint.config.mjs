import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const compat = new FlatCompat({ baseDirectory: __dirname });
const config = compat.extends("next/core-web-vitals", "next/typescript");

const lintConfig = [
  {
    ignores: [
      ".next/**",
      "next-env.d.ts",
      "out/**",
      "node_modules/**",
      "hosting/**",
      "archive/**",
      "_archive/**",
      // Browser Edition app pages are separately built static bundles; lint
      // their editable shell and shared runtime, not the generated app output.
      "browser-edition/apps/**/*.v1.js",
      "browser-edition/apps/*/src/**",
      "browser-edition/apps/dental-apps/**",
      "browser-edition/vendor/**",
    ],
  },
  ...config,
  {
    // Existing finance presentation code is being migrated behind feature-owned
    // adapters. Keep its historical lint baseline scoped to that internal tree;
    // all public feature, shell, route, and shared code remains on strict rules.
    files: ["src/features/finance/internal/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/exhaustive-deps": "off",
    },
  },
];

export default lintConfig;
