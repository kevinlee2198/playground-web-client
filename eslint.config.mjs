import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import graphql from "@graphql-eslint/eslint-plugin";

const USE_TYPED_OPERATIONS =
  "Write the operation in a .graphql file and send it with @/lib/graphql/request.";

const STILL_ON_THE_OLD_REQUESTS = [
  "__tests__/[locale]/chat/actions.test.ts",
  "__tests__/[locale]/feed/actions.test.ts",
  "__tests__/[locale]/game/actions.test.ts",
  "__tests__/[locale]/game/load-game.test.ts",
  "__tests__/[locale]/game/participant-actions.test.ts",
  "__tests__/[locale]/game/stats-save-selections.test.ts",
  "__tests__/[locale]/user/[username]/actions.test.ts",
  "__tests__/components/notification/actions.test.ts",
  "__tests__/helpers/schema-contract.ts",
  "__tests__/lib/graphql-fragments.test.ts",
  "__tests__/lib/graphql-request.test.ts",
  "src/app/[locale]/chat/actions.ts",
  "src/app/[locale]/chat/page.tsx",
  "src/app/[locale]/feed/actions.ts",
  "src/app/[locale]/game/[id]/load-game.ts",
  "src/app/[locale]/game/[id]/page.tsx",
  "src/app/[locale]/game/actions.ts",
  "src/app/[locale]/game/baseball-stats-actions.ts",
  "src/app/[locale]/game/basketball-stats-actions.ts",
  "src/app/[locale]/game/football-stats-actions.ts",
  "src/app/[locale]/game/invitation-actions.ts",
  "src/app/[locale]/game/media-actions.ts",
  "src/app/[locale]/game/participant-actions.ts",
  "src/app/[locale]/game/pickleball-stats-actions.ts",
  "src/app/[locale]/game/tennis-stats-actions.ts",
  "src/app/[locale]/game/volleyball-stats-actions.ts",
  "src/app/[locale]/games/page.tsx",
  "src/app/[locale]/page.tsx",
  "src/app/[locale]/upload/actions.ts",
  "src/app/[locale]/user/[username]/actions.ts",
  "src/app/[locale]/user/[username]/page.tsx",
  "src/components/auth/actions.ts",
  "src/components/notification/actions.ts",
  "src/components/profile/follow-request-actions.ts",
  "src/components/search/actions.ts",
  "src/hooks/use-chat-subscription.ts",
  "src/hooks/use-game-subscription.ts",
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
        {
          selector:
            "ImportExpression[source.value=/(^|\\u002F)(graphql-request|graphql-fragments|json-to-graphql-query)$/]",
          message: USE_TYPED_OPERATIONS,
        },
      ],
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
    },
  },
]);

export default eslintConfig;
