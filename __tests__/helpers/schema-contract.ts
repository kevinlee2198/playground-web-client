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
  type SelectionSetNode,
  validate,
} from "graphql";
import { jsonToGraphQLQuery } from "json-to-graphql-query";

const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));

/** Validate a GraphQL document string against the schema. Returns error messages; [] = valid. */
export function validateDocument(document: string): string[] {
  return validate(schema, parse(document)).map((e) => e.message);
}

/** Build a document from a json-to-graphql-query selection, as sent by the request helpers. */
export function documentOf(
  kind: "query" | "mutation" | "subscription",
  selection: Record<string, unknown>,
): string {
  return jsonToGraphQLQuery({ [kind]: selection });
}

/** Build a document from a selection and validate it. */
export function validateOperation(...operation: Parameters<typeof documentOf>): string[] {
  return validateDocument(documentOf(...operation));
}

/** The fields an operation, or the fragment with this name, asks for: `.chatRooms.edges.node<GroupChatRoom>.name`. */
export function fieldsOf(document: string, fragmentName?: string): string[] {
  const { definitions } = parse(document);
  const fragments = new Map<string, FragmentDefinitionNode>();
  for (const definition of definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) fragments.set(definition.name.value, definition);
  }
  const fields = new Set<string>();

  function collect({ selections }: SelectionSetNode, type: GraphQLObjectType, path: string) {
    for (const selection of selections) {
      if (selection.kind === Kind.FIELD) {
        const field = `${path}.${selection.name.value}`;
        fields.add(field);
        if (selection.selectionSet) {
          collectAll(selection.selectionSet, getNamedType(type.getFields()[selection.name.value].type), field);
        }
      } else {
        const { typeCondition, selectionSet } =
          selection.kind === Kind.INLINE_FRAGMENT ? selection : fragments.get(selection.name.value)!;
        const on = typeCondition ? schema.getType(typeCondition.name.value) : type;
        if (on === type || (isAbstractType(on) && schema.isSubType(on, type))) {
          collect(selectionSet, type, path);
        }
      }
    }
  }

  function collectAll(selectionSet: SelectionSetNode, type: GraphQLNamedType, path: string) {
    if (isObjectType(type)) collect(selectionSet, type, path);
    if (isAbstractType(type)) {
      for (const one of schema.getPossibleTypes(type)) collect(selectionSet, one, `${path}<${one.name}>`);
    }
  }

  if (fragmentName) {
    const { selectionSet, typeCondition } = fragments.get(fragmentName)!;
    collectAll(selectionSet, schema.getType(typeCondition.name.value)!, "");
  }
  for (const definition of fragmentName ? [] : definitions) {
    if (definition.kind === Kind.OPERATION_DEFINITION) {
      collect(definition.selectionSet, schema.getRootType(definition.operation)!, "");
    }
  }
  return [...fields];
}
