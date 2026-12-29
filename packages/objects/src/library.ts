/**
 * The LibraryAdd: one item of the store's library — an Agent or an McpServer — that a factory has added, served as an object in
 * the factory's namespace and named `<kind>.<name>`, as a Hire is named `<workflow>.<step>`. A factory resolves a library item once it
 * has added it. The add is a live reference, its kind and its name, but for a local MCP server: that is a program the factory's steps
 * start, so the add holds the server itself (`spec.server`), and what runs changes only when it is added again. Its `status` says what
 * the add is in the factory (`resolved`, `shadowed` by the factory's own, `missing` from the library, or `behind` it), and where the item
 * is read from.
 *
 * An add is written by its path (`PUT …/libraryadds/<kind>.<name>`), its body the local server the caller was shown, if any
 * (`LibraryAddWrite`). Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { McpServerSpec } from './mcp-server.ts';
import { DEFINITION_ORIGINS, LIBRARY_ADD_KINDS, LIBRARY_ADD_STATES } from './words.ts';

/** The library item added, by its kind and its name. */
export const LibraryAddSpec = Schema.Struct({
  kind: Schema.Literals(LIBRARY_ADD_KINDS).annotate({ description: 'The kind of the library item added: an Agent or an McpServer.' }),
  name: Schema.String.annotate({ description: "The library item's name." }),
  server: Schema.optionalKey(
    McpServerSpec.annotate({
      description:
        'The local MCP server the factory runs, as it was when it was added; absent on an agent and on a remote server, which are read from the library.',
    }),
  ),
}).annotate({ description: 'The library item added, by its kind and its name, with the local MCP server the factory runs.' });
export type LibraryAddSpec = typeof LibraryAddSpec.Type;

/** The body an add is written with: the server the caller was shown, where it was shown one. */
export const LibraryAddWrite = Schema.Struct({
  server: Schema.optionalKey(
    McpServerSpec.annotate({
      description:
        'The MCP server as the caller was shown it: a local one is refused where the library holds something else now, a remote one where the library holds a local one now. Absent to add what the library holds.',
    }),
  ),
}).annotate({ description: 'An add of a library item: the MCP server the caller was shown, if any.' });
export type LibraryAddWrite = typeof LibraryAddWrite.Type;

/** What the add is in its factory, the origin that shadows it, and where the library holds it. */
export const LibraryAddStatus = Schema.Struct({
  state: Schema.Literals(LIBRARY_ADD_STATES).annotate({
    description:
      "What the add is in its factory: resolved, shadowed by the factory's own, missing from the library, or behind, a local MCP server that is not what the library holds now.",
  }),
  shadowedBy: Schema.optionalKey(
    Schema.Literals(DEFINITION_ORIGINS).annotate({
      description: "The factory's own origin that holds the name first, the factory's tree or its repository; absent where none does.",
    }),
  ),
  origin: Schema.optionalKey(
    Schema.Literals(DEFINITION_ORIGINS).annotate({
      description: "Where the library holds the item: the person's (`user`) or a builtin; absent where it is missing.",
    }),
  ),
  recorded: Schema.Boolean.annotate({
    description:
      "Whether the factory's adds are recorded: false where none has been written yet, and its adds are those its workflows resolve today.",
  }),
  message: Schema.optionalKey(
    Schema.String.annotate({ description: 'What to do about an add that is missing or behind, naming the fix; absent otherwise.' }),
  ),
}).annotate({ description: 'What the add is in its factory, the origin that shadows it, and where the library holds it.' });
export type LibraryAddStatus = typeof LibraryAddStatus.Type;

/** A factory's add of a library item, as an object. */
export const LibraryAdd = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('LibraryAdd').annotate({
    description: "What the object is: a LibraryAdd, one item of the store's library a factory has added.",
  }),
  metadata: ObjectMeta,
  spec: LibraryAddSpec,
  status: LibraryAddStatus,
});
export type LibraryAdd = typeof LibraryAdd.Type;

/** A page of a factory's adds from the library. */
export const LibraryAddList = listOf('LibraryAdd', LibraryAdd);
export type LibraryAddList = typeof LibraryAddList.Type;
