---
name: json-to-graphql-query-guidelines
description: How the files not yet converted to .graphql operations build GraphQL queries with json-to-graphql-query. Use only when changing or reviewing a file that still imports graphql-request.ts, graphql-fragments.ts or json-to-graphql-query. New operations are .graphql files; see the GraphQL section of CLAUDE.md.
---

# json-to-graphql-query in This Project

**This applies only to files not yet converted.** They are listed in `eslint.config.mjs`, and the list only gets shorter. Write every new operation in a `.graphql` file, as the GraphQL section of `CLAUDE.md` describes.

The files on that list build GraphQL queries as plain JavaScript objects and convert them with `jsonToGraphQLQuery`.

## How Queries Are Sent

`src/lib/graphql-request.ts` provides four functions. Pass the inner query/mutation object — the wrapper (`{ query: ... }` or `{ mutation: ... }`) and `jsonToGraphQLQuery` conversion are handled internally.

```typescript
// Unauthenticated
const result = await query({
  user: { __args: { input: { username: "jo" } }, id: true, displayName: true },
});

// Authenticated (attaches Bearer token from Keycloak)
const result = await authQuery({ me: { id: true, email: true } });

// Mutations return a union, so select the success type and the errors with __on
const result = await authMutate({
  updateGame: {
    __args: { input },
    __typename: true,
    __on: [{ __typeName: "UpdateGameResponse", game: { id: true } }, errorFragment],
  },
});
```

## Query Object Syntax

For the full API reference, read `references/usage.md` or use the `context7` MCP to query the `json-to-graphql-query` library docs.

Key patterns used in this project:

| Pattern | Syntax | Example |
|---|---|---|
| Select field | `fieldName: true` | `id: true` |
| Nested object | `fieldName: { ... }` | `user: { id: true, displayName: true }` |
| Arguments | `__args: { ... }` | `__args: { id: "abc" }` |
| Single inline fragment | `__on: { __typeName: "Type", ... }` | See below |
| Multiple inline fragments | `__on: [{ __typeName: "A", ... }, { __typeName: "B", ... }]` | See below |
| Spread fragments | `__all_on: ["FragA", "FragB"]` | Named fragment spreads |
| Aliases | `__aliasFor: "fieldName"` | Rename a field in the result |
| Enum values | `new EnumType("VALUE")` | `status: new EnumType("ACTIVE")` |
| Variables | `new VariableType("varName")` | `id: new VariableType("userId")` |
| Variable declarations | `__variables: { varName: "Type!" }` | Top-level query variables |

## Inline Fragments (Important)

This is where `json-to-graphql-query` differs most from standard GraphQL syntax. The project uses inline fragments heavily for union/interface types.

**Single type:**
```typescript
__on: { __typeName: "ImageResource", width: true, height: true }
```

**Multiple types (use an array):**
```typescript
__on: [
  { __typeName: "TextChatMessage", content: true },
  { __typeName: "MediaChatMessage", caption: true, resource: resourceFragment },
]
```

The array form is essential when querying union types or interfaces with multiple concrete types. Using a single object when you need multiple fragments will silently drop all but the last one.

## Fragment Pattern

This project extracts reusable field selections into fragment objects in `src/lib/graphql-fragments.ts`. Spread them into queries to avoid duplication:

```typescript
import { participantNodeFragment, locationFragment } from "@/lib/graphql-fragments";

const result = await authQuery({
  game: {
    __args: { id: gameId },
    id: true,
    sportType: true,
    location: locationFragment,
    participants: { nodes: participantNodeFragment },
  },
});
```

When adding a new domain entity or query, check `graphql-fragments.ts` for existing fragments before writing field selections inline. Add new fragments there when a selection is reused across multiple queries.
