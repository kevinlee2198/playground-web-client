import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    files: ["__tests__/**"],
    rules: {
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  // TanStack Table's `useReactTable()` is hardcoded in
  // eslint-plugin-react-hooks as `knownIncompatible` — it returns functions
  // that cannot be memoized, so React Compiler skips memoizing any component
  // that calls it. There is no code-level fix; the rule flags a genuine,
  // unresolvable library limitation. Suppress only in the stats-table files
  // that legitimately use it.
  {
    files: ["src/components/game/*-stats-table.tsx"],
    rules: {
      "react-hooks/incompatible-library": "off",
    },
  },
]);

export default eslintConfig;
