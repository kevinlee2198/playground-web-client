import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import graphql from "@graphql-eslint/eslint-plugin";

const USE_TYPED_OPERATIONS =
  "Write the operation in a .graphql file and send it with @/lib/graphql/request.";

const NO_OLD_REQUESTS = {
  selector:
    "ImportExpression[source.value=/(^|\\u002F)(graphql-request|graphql-fragments|json-to-graphql-query)$/]",
  message: USE_TYPED_OPERATIONS,
};

const NO_READ_IN_A_TRANSITION = {
  selector:
    "CallExpression[callee.name=/^start[A-Z]/] CallExpression[callee.name=/^read[A-Z]/]",
  message:
    "Show a read's loading with plain state. A read awaited in a transition holds back what a person presses.",
};

const STILL_ON_THE_OLD_REQUESTS = [
  "__tests__/[locale]/chat/actions.test.ts",
  "__tests__/[locale]/user/[username]/actions.test.ts",
  "__tests__/components/notification/actions.test.ts",
  "__tests__/helpers/schema-contract.ts",
  "__tests__/lib/graphql-fragments.test.ts",
  "__tests__/lib/graphql-request.test.ts",
  "src/app/[locale]/chat/actions.ts",
  "src/app/[locale]/chat/page.tsx",
  "src/app/[locale]/upload/actions.ts",
  "src/app/[locale]/user/[username]/actions.ts",
  "src/app/[locale]/user/[username]/page.tsx",
  "src/components/notification/actions.ts",
  "src/components/profile/follow-request-actions.ts",
  "src/components/search/actions.ts",
  "src/hooks/use-chat-subscription.ts",
  "src/hooks/use-notification-subscription.ts",
  "src/lib/graphql-request.ts",
].map((file) => file.replace(/[[\]]/g, "\\$&"));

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
    "**/*.generated.ts",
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
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts}"],
    ignores: STILL_ON_THE_OLD_REQUESTS,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/graphql-request",
                "**/graphql-fragments",
                "json-to-graphql-query",
              ],
              message: USE_TYPED_OPERATIONS,
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        NO_OLD_REQUESTS,
        NO_READ_IN_A_TRANSITION,
      ],
    },
  },
  {
    files: STILL_ON_THE_OLD_REQUESTS,
    rules: {
      "no-restricted-syntax": ["error", NO_READ_IN_A_TRANSITION],
    },
  },
  {
    files: ["src/**/*.graphql"],
    languageOptions: {
      parser: graphql.parser,
      parserOptions: {
        graphQLConfig: {
          schema: "schema.graphqls",
          documents: "src/**/*.graphql",
        },
      },
    },
    plugins: { "@graphql-eslint": graphql },
    rules: {
      ...graphql.configs["flat/operations-recommended"].rules,
      "@graphql-eslint/require-selections": "off",
      "@graphql-eslint/selection-set-depth": ["error", { maxDepth: 8 }],
    },
  },
]);

export default eslintConfig;
