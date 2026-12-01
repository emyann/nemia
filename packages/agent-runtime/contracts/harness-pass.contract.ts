/**
 * What a harness takes passed through to it as it is (agent-runtime, src/harness/pass.ts, `passRefusal`): a variable of its environment
 * (`env`) or a flag of its own (`option`), named by an author on an agent or a step that Nemia's code never names. The runtime says which
 * of them it refuses, and why, from the harness's knobs alone (`HarnessKnobs.env`, `HarnessKnobs.flags`), so a layer above refuses at
 * load what the runtime would refuse at filing, in the runtime's words.
 *
 * Refused, in this order: what the runtime gives the session itself (`owned`) — a variable it sets, or of a family it sets (its
 * telemetry, `OTEL_…`), and a flag it gives; a flag that would widen the session's fence or load what the session runs (`fence`) — a
 * plugin, settings, subagents; and, for a harness that reads only some of its flags, any other (`unread`). Every other variable and flag
 * passes, unread by the runtime.
 *
 * The types (`PassKnobs`, `PassKind`, `PassRefused`) are this contract's, which `src/harness/declaration.ts` and `src/harness/pass.ts`
 * take. A message's words are the caller's to check by reading, never by a law.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A harness's knobs for what passes through to it: the variables the runtime sets on its sessions, by name and by family (a prefix), and
 * (`fixes` saying, for a group of them, what to write instead), its flags the runtime gives itself (`owned`), those that would widen
 * its fence (`fenced`), and, for a harness that reads only some of its flags, those (`only`).
 */
export type PassKnobs = {
  readonly env: {
    readonly owned: readonly string[];
    readonly ownedPrefixes: readonly string[];
    readonly fixes?: ReadonlyArray<{ readonly names: readonly string[]; readonly prefixes?: readonly string[]; readonly fix: string }>;
  };
  readonly flags: { readonly owned: readonly string[]; readonly fenced: readonly string[]; readonly only?: readonly string[] };
};

/** What is passed through: a variable of the harness's environment, or a flag of its own. */
export type PassKind = 'env' | 'option';

/** Why a passed-through name is refused: the runtime gives it itself, it would widen the fence, or the harness reads no such flag. */
export type PassRefused = { readonly reason: 'owned' | 'fence' | 'unread'; readonly message: string };

/** Whether the runtime sets the variable `name` on the harness's sessions: one it names, or one of a family it sets. */
const ownsVariable = (knobs: PassKnobs, name: string) =>
  knobs.env.owned.includes(name) || knobs.env.ownedPrefixes.some((prefix) => name.startsWith(prefix));

/** Whether the runtime gives the flag `name` itself. */
const ownsFlag = (knobs: PassKnobs, name: string) => knobs.flags.owned.includes(name);

/** Whether the flag `name`, which the runtime does not give, would widen the session's fence. */
const fencesFlag = (knobs: PassKnobs, name: string) => !ownsFlag(knobs, name) && knobs.flags.fenced.includes(name);

/** Whether the harness reads only some of its flags and `name`, neither owned nor fenced, is none of them. */
const unreadFlag = (knobs: PassKnobs, name: string) =>
  !ownsFlag(knobs, name) && !knobs.flags.fenced.includes(name) && knobs.flags.only !== undefined && !knobs.flags.only.includes(name);

const passRefusalSpec = spec<(knobs: PassKnobs, kind: PassKind, name: string) => PassRefused | undefined>({
  requires: ({ input: [, , name] }) => name.length > 0,
  ensures: {
    anOwnedVariableIsTheRuntimes: {
      description: 'A variable the runtime sets on the sessions, by name or by its family, is refused as the runtime’s own',
      condition: ({ input: [knobs, kind, name], output }) => !(kind === 'env' && ownsVariable(knobs, name)) || output?.reason === 'owned',
    },
    anyOtherVariablePasses: {
      description: 'Every variable the runtime does not set passes through as it is',
      condition: ({ input: [knobs, kind, name], output }) => !(kind === 'env' && !ownsVariable(knobs, name)) || output === undefined,
    },
    anOwnedFlagIsTheRuntimes: {
      description: 'A flag the runtime gives the harness itself is refused as the runtime’s own',
      condition: ({ input: [knobs, kind, name], output }) => !(kind === 'option' && ownsFlag(knobs, name)) || output?.reason === 'owned',
    },
    aFlagThatWidensTheFenceIsRefused: {
      description: 'A flag that would widen the session’s fence or load what it runs is refused as the fence’s',
      condition: ({ input: [knobs, kind, name], output }) => !(kind === 'option' && fencesFlag(knobs, name)) || output?.reason === 'fence',
    },
    aFlagTheHarnessDoesNotReadIsRefused: {
      description: 'Where the harness reads only some of its flags, any other is refused as unread',
      condition: ({ input: [knobs, kind, name], output }) => !(kind === 'option' && unreadFlag(knobs, name)) || output?.reason === 'unread',
    },
    anyOtherFlagPasses: {
      description: 'A flag neither owned, nor fenced, nor unread passes through as it is',
      condition: ({ input: [knobs, kind, name], output }) =>
        !(kind === 'option' && !ownsFlag(knobs, name) && !fencesFlag(knobs, name) && !unreadFlag(knobs, name)) || output === undefined,
    },
    theRefusalNamesWhatItRefuses: {
      description: 'A refusal names the variable or the flag it refuses, so its author finds the line',
      condition: ({ input: [, , name], output }) => output === undefined || output.message.includes(name),
    },
  },
});

/** `passRefusal`'s type, which src/harness/pass.ts takes. */
export type PassRefusal = Implementation<typeof passRefusalSpec>;
