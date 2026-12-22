import { readFileSync } from "node:fs";
import {
  BREAK,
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
  type ValueNode,
  visit,
} from "graphql";

const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));

function objectTypes(type: GraphQLNamedType): readonly GraphQLObjectType[] {
  if (isObjectType(type)) return [type];
  return isAbstractType(type) ? schema.getPossibleTypes(type) : [];
}

interface SelectedArgument {
  path: string;
  name: string;
  value: ValueNode;
}

function containsVariable(value: ValueNode): boolean {
  let found = false;
  visit(value, {
    Variable() {
      found = true;
      return BREAK;
    },
  });
  return found;
}

function readSelection(text: string) {
  const { definitions } = parse(text);
  const fragments = new Map(
    definitions
      .filter((definition) => definition.kind === Kind.FRAGMENT_DEFINITION)
      .map((fragment) => [fragment.name.value, fragment]),
  );
  const paths = new Set<string>();
  const args = new Map<string, SelectedArgument>();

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
        const name = argument.name.value;
        args.set(`${path}(${name})`, { path, name, value: argument.value });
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
  return { paths, args };
}

function describeArgument({ path, name, value }: SelectedArgument): string {
  return `${path}(${name}: ${print(value)})`;
}

export function compareSelections(before: string, after: string) {
  const old = readSelection(before);
  const current = readSelection(after);
  const same = [...old.paths.intersection(current.paths)];
  const lost = [...old.paths.difference(current.paths)];
  const added = [...current.paths.difference(old.paths)];
  const nowVariable: string[] = [];

  for (const [key, oldArgument] of old.args) {
    const argument = current.args.get(key);
    const oldText = describeArgument(oldArgument);
    if (!argument) {
      lost.push(oldText);
    } else if (describeArgument(argument) === oldText) {
      same.push(oldText);
    } else if (containsVariable(argument.value) && !containsVariable(oldArgument.value)) {
      nowVariable.push(`${key}: ${print(oldArgument.value)} -> ${print(argument.value)}`);
    } else {
      lost.push(oldText);
      added.push(describeArgument(argument));
    }
  }
  for (const [key, argument] of current.args) {
    if (!old.args.has(key)) added.push(describeArgument(argument));
  }

  return { same, lost, added, nowVariable };
}
