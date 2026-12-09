/**
 * What a factory's MCP page offers to add from your library (apps/web, src/lib/serverAdd.ts, `serverAddOfferOf`).
 *
 * The Add box lists the MCP servers of your library. For each it is:
 *
 * - `added`: the factory has added it already, so its row is under *From your library*;
 * - `shadowed`: the factory records a server of its own of that name, which a step's agent naming it is handed first, so the add would
 *   resolve nothing;
 * - `add`: offered.
 *
 * A library server always reads (the library refuses one it cannot hold), so no server is refused for its file. Every added server has
 * Remove, a missing one too: taking an add off breaks no record, and nothing is decided for it. Pure.
 */
import { spec, type Implementation } from '@emyann/tsverify';

/** An MCP server of your library as the Add box reads it: its name. */
export type LibraryServerChoice = {
  /** The server's name, the one an agent's `mcp:` line asks for. */
  readonly name: string;
};

/** What the Add box does with one MCP server of your library: offers it, or why not. */
export type ServerAddOffer = { readonly kind: 'add' } | { readonly kind: 'added' } | { readonly kind: 'shadowed' };

const serverAddOfferSpec = spec<(server: LibraryServerChoice, added: readonly string[], own: readonly string[]) => ServerAddOffer>({
  ensures: {
    addedExactlyWhereTheFactoryHasIt: {
      description: 'A server is said added exactly where the factory has added its name',
      condition: ({ input: [server, added], output }) => (output.kind === 'added') === added.includes(server.name),
    },
    shadowedExactlyWhereTheFactoryRecordsItsName: {
      description: 'A server not added is shadowed exactly where the factory records a server of its own of that name',
      condition: ({ input: [server, added, own], output }) =>
        (output.kind === 'shadowed') === (!added.includes(server.name) && own.includes(server.name)),
    },
    addExactlyWhereItIsNotAddedAndIsFoundFirst: {
      description: 'A server is offered exactly where it is not added and the factory records none of its own of that name',
      condition: ({ input: [server, added, own], output }) =>
        (output.kind === 'add') === (!added.includes(server.name) && !own.includes(server.name)),
    },
  },
});

/** `serverAddOfferOf`'s type, which src/lib/serverAdd.ts takes. */
export type ServerAddOfferOf = Implementation<typeof serverAddOfferSpec>;
