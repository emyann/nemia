/**
 * Whether a node file's keys are the keys its kind takes (agent-orchestrator, src/workflow/node-keys.ts, `nodeKeysRefusal`): read at load,
 * before any key's value is judged, so a node says what it is by `kind:` and never by which keys it happens to hold. Each kind takes its
 * own keys (`NODE_KIND_KEYS`, objects' table, which the loader hands in): a key its kind does not take is refused, naming the key and
 * every kind that takes it, in the table's order of kinds, so the message says where the line belongs. A file with no `kind:` is refused
 * before its keys are read.
 *
 * - `takes`: every key written is one its kind takes.
 * - `unkinded`: the file says no `kind:`.
 * - `refused`: the first key written, in the file's order, that its kind does not take, and the kinds that do take it (none for a key no
 *   kind takes).
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { NodeKind } from 'objects';

/** The keys each kind of node takes, by kind: `kind` itself is taken by every kind and listed by none. */
export type KindKeys = Readonly<Record<NodeKind, readonly string[]>>;

/** What a node file's keys come to: all taken, no kind said, or the first key its kind refuses with the kinds that take it. */
export type NodeKeys =
  | { readonly kind: 'takes' }
  | { readonly kind: 'unkinded' }
  | { readonly kind: 'refused'; readonly key: string; readonly takenBy: readonly NodeKind[] };

/** The seven kinds, in objects' `NODE_KINDS` order: the order the kinds that take a key are named in. */
const KINDS: readonly NodeKind[] = ['step', 'condition', 'workflow', 'card', 'command', 'wait', 'join'];

/** Whether `kind` takes `key` in the table. */
const taken = (table: KindKeys, kind: NodeKind, key: string) => table[kind].includes(key);

/** Whether `kind` takes `key` of a file: `kind` is taken by every kind and listed by none. */
const takesKey = (table: KindKeys, kind: NodeKind, key: string) => key === 'kind' || taken(table, kind, key);

/** The kinds that take `key`, in `KINDS`' order. */
const takers = (table: KindKeys, key: string) => KINDS.filter((k) => taken(table, k, key));

/** Whether two lists of kinds are the same kinds in the same order. */
const sameKinds = (a: readonly NodeKind[], b: readonly NodeKind[]) => a.length === b.length && a.every((k, i) => b.at(i) === k);

const nodeKeysRefusalSpec = spec<(table: KindKeys, kind: NodeKind | undefined, keys: readonly string[]) => NodeKeys>({
  ensures: {
    noKindIsUnkinded: {
      description: 'A node file that says no kind is refused for that, whatever keys it holds',
      condition: ({ input: [, kind], output }) => (kind === undefined) === (output.kind === 'unkinded'),
    },
    takesExactlyWhenEveryKeyIsTaken: {
      description: 'A node file with a kind is accepted exactly when its kind takes every key it writes',
      condition: ({ input: [table, kind, keys], output }) =>
        kind === undefined || (output.kind === 'takes') === keys.every((key) => takesKey(table, kind, key)),
    },
    refusesAKeyItWrote: {
      description: 'The key refused is one the file writes and its kind does not take',
      condition: ({ input: [table, kind, keys], output }) =>
        output.kind !== 'refused' || (kind !== undefined && keys.includes(output.key) && !takesKey(table, kind, output.key)),
    },
    refusesTheFirstSuchKey: {
      description: "The key refused is the first, in the file's order, that its kind does not take",
      condition: ({ input: [table, kind, keys], output }) =>
        output.kind !== 'refused' || kind === undefined || output.key === keys.find((key) => !takesKey(table, kind, key)),
    },
    namesEveryKindThatTakesIt: {
      description: 'A refusal names every kind that takes the key, in the order of the kinds, and no other',
      condition: ({ input: [table], output }) => output.kind !== 'refused' || sameKinds(output.takenBy, takers(table, output.key)),
    },
  },
});

/** `nodeKeysRefusal`'s type, which `src/workflow/node-keys.ts` takes: it then imports nothing of tsverify. */
export type NodeKeysRefusal = Implementation<typeof nodeKeysRefusalSpec>;
