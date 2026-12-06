/**
 * What "Turn on Nemia" writes (`nemiaTurnOn`, src/lib/nemia.ts): Nemia is bound per factory, never store-wide, so turning her on writes
 * one RoleBinding named `nemia` in each factory the person chose, naming the agent `nemia` with no namespace, to the role they chose for
 * her there: `edit`, she works there and asks the person for every answer (what semi-auto was), or `admin`, she also answers what waits
 * on a person under the rules they confirmed (what auto was). A factory with no binding is left alone (what manual was). With no factory
 * chosen nothing is written, and the button says to choose one. Each binding goes through the roles api (`rolebindings.put`), as any
 * agent's would. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The role the person binds her to in the chosen factories: `edit`, she acts and asks; `admin`, she also answers. */
export type TurnOnRole = 'edit' | 'admin';

/** One binding to write: the factory it is written in and the ClusterRole it binds her to there. */
export type TurnOnBinding = { readonly factory: string; readonly role: TurnOnRole };

/**
 * What a press of Turn on does: `none-chosen`, nothing written, the person told to choose a factory; or `write`, the bindings to put,
 * one per chosen factory, in the order chosen.
 */
export type TurnOn = { readonly kind: 'none-chosen' } | { readonly kind: 'write'; readonly bindings: readonly TurnOnBinding[] };

/** The factories `bindings` are in, in order. */
const factoriesOf = (bindings: readonly TurnOnBinding[]) => bindings.map((b) => b.factory);

/** Whether `factory` is among `chosen`. */
const isChosen = (chosen: readonly string[], factory: string) => chosen.includes(factory);

const nemiaTurnOnSpec = spec<(chosen: readonly string[], role: TurnOnRole) => TurnOn>({
  ensures: {
    nothingChosenWritesNothing: {
      description: 'With no factory chosen, nothing is written and the person is told to choose one: she is never bound store-wide',
      condition: ({ input: [chosen], output }) => chosen.length > 0 || output.kind === 'none-chosen',
    },
    aChoiceWrites: {
      description: 'With a factory chosen, Turn on writes',
      condition: ({ input: [chosen], output }) => chosen.length === 0 || output.kind === 'write',
    },
    onlyChosenFactories: {
      description: 'Every binding written is in a factory the person chose',
      condition: ({ input: [chosen], output }) => output.kind !== 'write' || output.bindings.every((b) => isChosen(chosen, b.factory)),
    },
    everyChosenFactoryIsBound: {
      description: 'Each chosen factory gets a binding',
      condition: ({ input: [chosen], output }) => output.kind !== 'write' || chosen.every((f) => factoriesOf(output.bindings).includes(f)),
    },
    noFactoryTwice: {
      description: 'No factory is written twice, a factory chosen twice included',
      condition: ({ output }) =>
        output.kind !== 'write' || output.bindings.every((b, i) => !factoriesOf(output.bindings.slice(0, i)).includes(b.factory)),
    },
    theRoleChosen: {
      description: 'Every binding binds her to the role the person chose',
      condition: ({ input: [, role], output }) => output.kind !== 'write' || output.bindings.every((b) => b.role === role),
    },
  },
});

/** `nemiaTurnOn`'s type, which src/lib/nemia.ts takes: what a press of Turn on writes. */
export type NemiaTurnOn = Implementation<typeof nemiaTurnOnSpec>;
