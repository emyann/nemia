/**
 * Which uses of a factory's Secrets await a value (agent-orchestrator, src/secret/awaited.ts, `awaitedUses`): the one judgement that a
 * read of a Secret, the answer of a removal, and the pass that holds a step back all ask. Pure.
 *
 * `set` is each key that has a value now. `uses` is each place a definition of the factory names a key, in the order met
 * (`secretUsers`), a key as often as it is named.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A key of a Secret of one factory: the Secret's name, and the key's. */
export type SecretKey = { readonly name: string; readonly key: string };

/**
 * A place that names a key: the kind of what names it, its name, and the variable, or the header, the value is given as. `McpServer` is a
 * server the factory records or added from the library, by its name; `Step` a step of a workflow it offers, its command where it runs one,
 * by `<workflow>/<step>`; `Check` one check of such a step, by `<workflow>/<step>/<check>`; `Program` a program its template declares, by
 * its name. A kind that comes to name a Secret is a word added here.
 */
export type SecretUse = SecretKey & {
  readonly by: { readonly kind: 'McpServer' | 'Step' | 'Check' | 'Program'; readonly name: string; readonly as: string };
};

/** Whether `one` and `other` are one key of one Secret. */
const sameKey = (one: SecretKey, other: SecretKey) => one.name === other.name && one.key === other.key;

/** Whether `one` and `other` are one use: the same key, named by the same thing as the same variable. */
const sameUse = (one: SecretUse, other: SecretUse) =>
  sameKey(one, other) && one.by.kind === other.by.kind && one.by.name === other.by.name && one.by.as === other.by.as;

/** Whether the use awaits a value: `set` holds no such key. */
const awaits = (set: readonly SecretKey[], use: SecretUse) => !set.some((key) => sameKey(key, use));

const awaitedUsesSpec = spec<(set: readonly SecretKey[], uses: readonly SecretUse[]) => SecretUse[]>({
  ensures: {
    aKeyWithAValueIsNeverAwaited: {
      description: 'No use of a key that has a value is said to wait, so a step is not held once its value is set',
      condition: ({ input: [set], output }) => output.every((use) => awaits(set, use)),
    },
    noAwaitedUseIsLeftOut: {
      description: 'Every use of a key with no value is said to wait, so no session starts without a value it names',
      condition: ({ input: [set, uses], output }) => uses.every((use) => !awaits(set, use) || output.some((said) => sameUse(said, use))),
    },
    onlyWhatIsNamed: {
      description: 'Only a use the factory holds is said to wait',
      condition: ({ input: [, uses], output }) => output.every((said) => uses.some((use) => sameUse(said, use))),
    },
  },
});

/** `awaitedUses`' type, which `src/secret/awaited.ts` takes: the uses of `uses` whose key `set` has not, in the order met. */
export type AwaitedUses = Implementation<typeof awaitedUsesSpec>;
