import { readFileSync } from "node:fs";
import {
  buildSchema,
  type FragmentDefinitionNode,
  getNamedType,
  type GraphQLNamedType,
  type GraphQLObjectType,
  isAbstractType,
  isObjectType,
  Kind,
  parse,
  print,
  type SelectionSetNode,
} from "graphql";

const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));

function objectTypes(type: GraphQLNamedType): readonly GraphQLObjectType[] {
  if (isObjectType(type)) return [type];
  return isAbstractType(type) ? schema.getPossibleTypes(type) : [];
}

function selectedPaths(text: string): Set<string> {
  const { definitions } = parse(text);
  const fragments = new Map(
    definitions
      .filter((definition) => definition.kind === Kind.FRAGMENT_DEFINITION)
      .map((fragment) => [fragment.name.value, fragment]),
  );
  const paths = new Set<string>();

  function fragmentOf(name: string): FragmentDefinitionNode {
    const fragment = fragments.get(name);
    if (!fragment) throw new Error(`Unknown fragment ${name}`);
    return fragment;
  }

  function walk(
    { selections }: SelectionSetNode,
    type: GraphQLObjectType,
    parentPath: string,
  ): void {
    for (const selection of selections) {
      if (selection.kind !== Kind.FIELD) {
        const { typeCondition, selectionSet } =
          selection.kind === Kind.FRAGMENT_SPREAD
            ? fragmentOf(selection.name.value)
            : selection;
        const applies =
          !typeCondition ||
          objectTypes(schema.getType(typeCondition.name.value)!).includes(type);
        if (applies) walk(selectionSet, type, parentPath);
        continue;
      }

      const name = selection.name.value;
      const key = selection.alias ? `${selection.alias.value}:${name}` : name;
      const path = `${parentPath}/${type.name}.${key}`;
      for (const argument of selection.arguments ?? []) {
        paths.add(`${path}(${print(argument)})`);
      }
      if (!selection.selectionSet) {
        paths.add(path);
        continue;
      }
      const field = type.getFields()[name];
      if (!field) throw new Error(`${type.name} has no field ${name}`);
      for (const next of objectTypes(getNamedType(field.type))) {
        walk(selection.selectionSet, next, path);
      }
    }
  }

  for (const definition of definitions) {
    if (definition.kind === Kind.OPERATION_DEFINITION) {
      walk(definition.selectionSet, schema.getRootType(definition.operation)!, "");
    }
  }
  return paths;
}

export function compareSelections(before: string, after: string) {
  const old = selectedPaths(before);
  const current = selectedPaths(after);
  return {
    same: [...old.intersection(current)],
    lost: [...old.difference(current)],
    added: [...current.difference(old)],
  };
}
