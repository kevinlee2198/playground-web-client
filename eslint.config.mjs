import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import graphql from "@graphql-eslint/eslint-plugin";

const NO_READ_IN_A_TRANSITION = {
  selector:
    "CallExpression[callee.name=/^start[A-Z]/] CallExpression[callee.name=/^read[A-Z]/]",
  message:
    "Show a read's loading with plain state. A read awaited in a transition holds back what a person presses.",
};

const NAVIGATE_IN_THE_LANGUAGE = [
  { name: "next/link", importNames: ["default"] },
  { name: "next/navigation", importNames: ["redirect", "usePathname", "useRouter"] },
].map((path) => ({
  ...path,
  message: "Import it from @/i18n/navigation, which keeps the person's language.",
}));

const NO_OWN_UPLOAD = {
  group: ["**/s3-upload"],
  message: "Send a file with uploadFile from @/lib/upload/upload-file.",
};

const NO_OWN_LIST_OBSERVER = {
  name: "IntersectionObserver",
  message:
    "Load more with useNextPages from @/hooks/use-next-pages, or useMoreOfLiveList from @/hooks/use-more-of-live-list when live events change the list, and end the list with EndOfList from @/components/playground/end-of-list.",
};

const USE_GAME_TIME =
  "Print a game's time with <GameTime> (src/features/game/game-time.tsx), or with formatGameDate (src/lib/game-date.ts) where only text fits. Print any other date with useFormatForViewer (src/hooks/use-format-for-viewer.ts), in the reader's own time. A number: format.number. A file joins MAY_PRINT_DATES only if other files print through it.";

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
  "src/features/chat/chat-utils.ts",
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

const SHARED = [
  "./src/components",
  "./src/hooks",
  "./src/lib",
  "./src/graphql",
  "./src/i18n",
];

const APP_THEN_FEATURES_THEN_SHARED = [
  {
    target: SHARED,
    from: "./src/features",
    message:
      "Shared code does not import a feature. Move the file into the feature that owns it.",
  },
  {
    target: [...SHARED, "./src/features"],
    from: "./src/app",
    except: ["./api"],
    message: "Only app/ imports from app/. Put the file into its feature.",
  },
  ...["game", "people"].map((name) => ({
    target: `./src/features/${name}`,
    from: "./src/features",
    except: [`./${name}`],
    message: `Other features stand on ${name}, so it imports none of them.`,
  })),
];

function refuseImports(...patterns) {
  return {
    "@typescript-eslint/no-restricted-imports": [
      "error",
      { paths: NAVIGATE_IN_THE_LANGUAGE, patterns },
    ],
  };
}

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
    rules: {
      "no-restricted-syntax": ["error", NO_READ_IN_A_TRANSITION],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      ...refuseImports(NO_OWN_UPLOAD, NO_SUBSCRIPTION_WITHOUT_RETRY, NO_DATE_LIBRARY),
      "no-restricted-globals": [
        "error",
        { globals: [NO_OWN_LIST_OBSERVER], checkGlobalObject: true },
      ],
      "no-restricted-properties": ["error", NO_GET_SESSION, ...NO_OTHER_DATES],
      "import/no-restricted-paths": ["error", { zones: APP_THEN_FEATURES_THEN_SHARED }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/graphql/subscribe.ts"],
    rules: {
      "no-restricted-syntax": ["error", NO_READ_IN_A_TRANSITION, NO_OWN_SUBSCRIPTION],
    },
  },
  {
    files: ["src/lib/upload/upload-file.ts"],
    rules: refuseImports(NO_SUBSCRIPTION_WITHOUT_RETRY, NO_DATE_LIBRARY),
  },
  {
    files: ["src/lib/graphql/subscribe-live.ts"],
    rules: refuseImports(NO_OWN_UPLOAD, NO_DATE_LIBRARY),
  },
  {
    files: ["src/hooks/use-next-pages.ts", "src/hooks/use-more-of-live-list.ts"],
    rules: { "no-restricted-globals": "off" },
  },
  {
    files: ["src/lib/auth-client.ts"],
    rules: { "no-restricted-properties": ["error", ...NO_OTHER_DATES] },
  },
  {
    files: MAY_PRINT_DATES,
    rules: { "no-restricted-properties": ["error", NO_GET_SESSION] },
  },
  {
    files: ["{src,e2e}/**/*.graphql"],
    languageOptions: {
      parser: graphql.parser,
      parserOptions: {
        graphQLConfig: {
          schema: "schema.graphqls",
          documents: "{src,e2e}/**/*.graphql",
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
