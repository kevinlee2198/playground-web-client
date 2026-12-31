import type { CodegenConfig } from "@graphql-codegen/cli";

const shared = {
  scalars: {
    ID: "string",
    DateTime: "string",
    Date: "string",
    LocalDateTime: "string",
    LocalTime: "string",
    Long: "number",
    PositiveInt: "number",
  },
  strictScalars: true,
  namingConvention: "keep",
};

const operations = {
  ...shared,
  useTypeImports: true,
  enumValues: "@/graphql/enums.generated",
};

const config: CodegenConfig = {
  schema: "schema.graphqls",
  documents: "{src,e2e}/**/*.graphql",
  config: { sortMode: "typesOnly" },
  generates: {
    "src/graphql/enums.generated.ts": {
      plugins: ["typescript"],
      config: { ...shared, onlyEnums: true, enumsAsConst: true },
    },
    "src/graphql/inputs.generated.ts": {
      plugins: ["typescript-operations"],
      config: { ...operations, generateOperationTypes: false },
    },
    "src/": {
      preset: "near-operation-file",
      presetConfig: { extension: ".generated.ts" },
      plugins: ["typescript-operations", "./codegen/typed-documents.mts"],
      config: {
        ...operations,
        importSchemaTypesFrom: "src/graphql/inputs.generated.ts",
      },
    },
  },
};

export default config;
