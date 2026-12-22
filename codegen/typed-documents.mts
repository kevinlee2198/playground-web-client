import type { PluginFunction } from "@graphql-codegen/plugin-helpers";
import {
  concatAST,
  type FragmentDefinitionNode,
  Kind,
  type OperationDefinitionNode,
  OperationTypeNode,
  print,
  stripIgnoredCharacters,
  visit,
} from "graphql";

interface TypedDocumentsConfig {
  externalFragments: { name: string; node: FragmentDefinitionNode }[];
}

const TYPE_SUFFIX = {
  [OperationTypeNode.QUERY]: "Query",
  [OperationTypeNode.MUTATION]: "Mutation",
  [OperationTypeNode.SUBSCRIPTION]: "Subscription",
};

function spreadFragments(
  operation: OperationDefinitionNode,
  fragments: Map<string, FragmentDefinitionNode>,
): FragmentDefinitionNode[] {
  const spread = new Map<string, FragmentDefinitionNode>();
  const collect = (node: OperationDefinitionNode | FragmentDefinitionNode) => {
    visit(node, {
      FragmentSpread({ name: { value } }) {
        if (spread.has(value)) return;
        const fragment = fragments.get(value);
        if (!fragment) throw new Error(`Unknown fragment ${value}`);
        spread.set(value, fragment);
        collect(fragment);
      },
    });
  };
  collect(operation);
  return [...spread.keys()].sort().map((name) => spread.get(name)!);
}

export const plugin: PluginFunction<TypedDocumentsConfig> = (
  _schema,
  files,
  { externalFragments },
) => {
  const { definitions } = concatAST(files.flatMap((file) => file.document ?? []));
  const fragments = new Map(
    externalFragments.map(({ name, node }) => [name, node]),
  );
  for (const definition of definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) {
      fragments.set(definition.name.value, definition);
    }
  }

  const documents = definitions
    .filter((definition) => definition.kind === Kind.OPERATION_DEFINITION)
    .map((operation) => {
      if (!operation.name) throw new Error("Every operation needs a name");
      const text = stripIgnoredCharacters(
        [operation, ...spreadFragments(operation, fragments)].map(print).join("\n"),
      );
      const name = operation.name.value;
      const type = name + TYPE_SUFFIX[operation.operation];
      return `export const ${name}Document = ${JSON.stringify(text)} as TypedDocument<${type}, ${type}Variables>;`;
    });

  return {
    prepend: documents.length
      ? ['import type { TypedDocument } from "@/lib/graphql/typed-document";']
      : [],
    content: documents.join("\n\n"),
  };
};
