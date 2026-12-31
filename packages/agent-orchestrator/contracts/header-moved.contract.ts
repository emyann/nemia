/**
 * What the upgrade makes of a header's value kept in a record of a release before (agent-orchestrator, src/secret/header-moved.ts):
 * whether it goes to a Secret (`headerMove`), and the key it goes to (`movedKey`). Pure: the values are read and written by the one
 * module that knows a Secret's files.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A header met in a record: `Reference`, it names a Secret already, `Empty`, it is given no text, `Public`, its value is one Nemia or a
 * plugin publishes, or `Text`, any other; and whether a session may still be started from the record (`inUse`): none is from a library's
 * server no factory adds, a settled task or a decided proposal.
 */
export type HeaderMet = { readonly value: 'Reference' | 'Empty' | 'Public' | 'Text'; readonly inUse: boolean };

/** What is done: `leave` it as it is, `move` its value to a Secret and name it, or `name` a key alone, its value kept nowhere. */
export type HeaderMove = 'leave' | 'move' | 'name';

const headerMoveSpec = spec<(met: HeaderMet) => HeaderMove>({
  ensures: {
    onlyAPersonsTextLeavesTheRecord: {
      description: 'A header is left as it is exactly where it holds no text of a person: a reference, nothing, or a published value',
      condition: ({ input: [met], output }) => (output === 'leave') === (met.value !== 'Text'),
    },
    noValueInUseIsLost: {
      description: 'A value a session may still be started with is moved, never dropped',
      condition: ({ input: [met], output }) => met.value !== 'Text' || !met.inUse || output === 'move',
    },
    noValueIsKeptForNothing: {
      description: 'A value nothing may use again is written to no Secret',
      condition: ({ input: [met], output }) => met.inUse || output !== 'move',
    },
  },
});

/** `headerMove`'s type, which `src/secret/header-moved.ts` takes. */
export type HeaderMoveOf = Implementation<typeof headerMoveSpec>;

/** A key a Secret holds now, in one of the factories the value is for, with its value. */
export type KeyHeld = { readonly key: string; readonly value: string };

/** Whether `key` may be given `value`: no factory holds another value under it. */
const mayHold = (held: readonly KeyHeld[], key: string, value: string) => held.every((one) => one.key !== key || one.value === value);

const movedKeySpec = spec<(candidates: readonly string[], held: readonly KeyHeld[], value: string) => string | null>({
  ensures: {
    aHeldValueIsNeverReplaced: {
      description: 'The key chosen holds no other value in any of the factories, so no value a person set is lost',
      condition: ({ input: [, held, value], output }) => output === null || mayHold(held, output, value),
    },
    theKeyIsOneOffered: {
      description: 'The key chosen is one of those offered',
      condition: ({ input: [candidates], output }) => output === null || candidates.includes(output),
    },
    theFirstThatMayIsChosen: {
      description: 'The first key offered that may hold the value is chosen, so a second start chooses the key the first one wrote',
      condition: ({ input: [candidates, held, value], output }) => (candidates.find((key) => mayHold(held, key, value)) ?? null) === output,
    },
  },
});

/** `movedKey`'s type, which `src/secret/header-moved.ts` takes: the key, or null where every one offered holds another value. */
export type MovedKeyOf = Implementation<typeof movedKeySpec>;
