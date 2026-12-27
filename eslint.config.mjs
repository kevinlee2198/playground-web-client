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
  "__tests__/[locale]/user/[username]/actions.test.ts",
  "__tests__/helpers/schema-contract.ts",
  "__tests__/lib/graphql-fragments.test.ts",
  "__tests__/lib/graphql-request.test.ts",
  "src/app/[locale]/chat/actions.ts",
  "src/app/[locale]/user/[username]/actions.ts",
  "src/app/[locale]/user/[username]/page.tsx",
  "src/components/profile/follow-request-actions.ts",
  "src/hooks/use-chat-subscription.ts",
  "src/lib/graphql-request.ts",
].map((file) => file.replace(/[[\]]/g, "\\$&"));

const NAVIGATE_IN_THE_LANGUAGE = [
  { name: "next/link", importNames: ["default"] },
  { name: "next/navigation", importNames: ["redirect", "usePathname", "useRouter"] },
].map((path) => ({
  ...path,
  message: "Import it from @/i18n/navigation, which keeps the person's language.",
}));

const NO_OWN_UPLOAD = {
  group: ["**/s3-upload"],
  message: "Send a file with uploadFile from @/lib/upload-file.",
};

const NO_OWN_LIST_OBSERVER = {
  name: "IntersectionObserver",
  message:
    "Load more with useNextPages from @/hooks/use-next-pages, or useMoreOfLiveList from @/hooks/use-more-of-live-list when live events change the list, and end the list with EndOfList from @/components/playground/end-of-list.",
};

const USE_GAME_TIME =
  "Print a game's time with <GameTime> (src/components/game/game-time.tsx), or with formatGameDate (src/lib/game-date.ts) where only text fits. Print any other date with useFormatForViewer (src/hooks/use-format-for-viewer.ts), in the reader's own time. A number: format.number. A file joins MAY_PRINT_DATES only if other files print through it.";

const NO_OTHER_DATES = [
  { property: "dateTime" },
  { property: "dateTimeRange" },
  { property: "toDateString" },
  { property: "toTimeString" },
  { property: "toLocaleDateString" },
  { property: "toLocaleTimeString" },
  { property: "toLocaleString" },
  { object: "Intl", property: "DateTimeFormat" },
].map((restricted) => ({ ...restricted, message: USE_GAME_TIME }));

const NO_DATE_LIBRARY = { group: ["date-fns", "date-fns/*"], message: USE_GAME_TIME };

const MAY_PRINT_DATES = [
  "src/lib/game-date.ts",
  "src/hooks/use-viewer-time-zone.ts",
  "src/hooks/use-format-for-viewer.ts",
  "src/components/ui/calendar.tsx",
  "src/components/chat/chat-utils.ts",
];

const PRINT_DATES_UNTIL_CONVERTED = [
  "src/components/chat/day-separator.tsx",
  "src/components/chat/member-list-panel.tsx",
  "src/components/game/game-list-filters.tsx",
];

const NO_GET_SESSION = {
  property: "getSession",
  message:
    "Ask who is signed in with currentSession from @/lib/graphql/access-token, or in a client component with useSession from @/lib/auth-client.",
};

const USE_SUBSCRIBE_LIVE =
  "Subscribe with subscribeLive from @/lib/graphql/subscribe-live.";

const NO_OWN_SUBSCRIPTION = {
  selector:
    'CallExpression[callee.property.name="subscribe"] > ObjectExpression.arguments:first-child > Property[key.name="query"]',
  message: USE_SUBSCRIBE_LIVE,
};

const NO_SUBSCRIPTION_WITHOUT_RETRY = {
  group: ["**/graphql/subscribe", "./subscribe"],
  message: USE_SUBSCRIBE_LIVE,
};

const SENDING_THE_MESSAGE_CONFIRMS_THE_UPLOAD = "src/components/chat/conversation-view.tsx";
const FIRST_PAGE_IS_READ_IN_THE_BROWSER = "src/components/profile/follow-list-dialog.tsx";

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
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: NAVIGATE_IN_THE_LANGUAGE,
          patterns: [NO_OWN_UPLOAD, NO_SUBSCRIPTION_WITHOUT_RETRY, NO_DATE_LIBRARY],
        },
      ],
      "no-restricted-globals": [
        "error",
        { globals: [NO_OWN_LIST_OBSERVER], checkGlobalObject: true },
      ],
      "no-restricted-properties": ["error", NO_GET_SESSION, ...NO_OTHER_DATES],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [...STILL_ON_THE_OLD_REQUESTS, "src/lib/graphql/subscribe.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        NO_OLD_REQUESTS,
        NO_READ_IN_A_TRANSITION,
        NO_OWN_SUBSCRIPTION,
      ],
    },
  },
  {
    files: ["src/lib/upload-file.ts", SENDING_THE_MESSAGE_CONFIRMS_THE_UPLOAD],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { paths: NAVIGATE_IN_THE_LANGUAGE, patterns: [NO_SUBSCRIPTION_WITHOUT_RETRY, NO_DATE_LIBRARY] },
      ],
    },
  },
  {
    files: ["src/lib/graphql/subscribe-live.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { paths: NAVIGATE_IN_THE_LANGUAGE, patterns: [NO_OWN_UPLOAD, NO_DATE_LIBRARY] },
      ],
    },
  },
  {
    files: [
      "src/hooks/use-next-pages.ts",
      "src/hooks/use-more-of-live-list.ts",
      FIRST_PAGE_IS_READ_IN_THE_BROWSER,
    ],
    rules: { "no-restricted-globals": "off" },
  },
  {
    files: ["src/lib/auth-client.ts"],
    rules: { "no-restricted-properties": ["error", ...NO_OTHER_DATES] },
  },
  {
    files: [...MAY_PRINT_DATES, ...PRINT_DATES_UNTIL_CONVERTED],
    rules: { "no-restricted-properties": ["error", NO_GET_SESSION] },
  },
  {
    files: ["src/components/game/game-list-filters.tsx"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: NAVIGATE_IN_THE_LANGUAGE,
          patterns: [NO_OWN_UPLOAD, NO_SUBSCRIPTION_WITHOUT_RETRY],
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
      "@graphql-eslint/selection-set-depth": ["error", { maxDepth: 8 }],
    },
  },
]);

export default eslintConfig;
