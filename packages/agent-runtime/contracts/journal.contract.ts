/**
 * The Task door's rules for one append (agent-runtime, src/core/engine/append-refusal.ts, `appendRefusal`): what `Journal.layer`
 * asks before any store is written. A task is opened by its filing alone, once, under an id a file can be named by, and its attempts
 * number from 1 with no gap (the model's `Task`, `model.ts`). Words kept for an attempt (`ahead`) stand before its start, so the brief it
 * is spawned with holds every one of them: they are taken only while that attempt is the next to start. The laws speak of the task as the
 * door holds it, never of the code.
 *
 * Whether the id can name a file is given as `taskIdRefusal`'s answer (`model.ts`), which the door passes: the verifier cannot read
 * that function's byte count, so the decider is handed its words rather than trusting it. The walk `append.MalformedId`
 * (`test/journal-walks.ts`) holds that the door passes them.
 */
import { spec, type Implementation } from '@emyann/tsverify';

/**
 * Why the door refused an append, on `JournalError.reason`: an id no file can be named by (`MalformedId`), a second filing
 * (`FiledTwice`), an entry to a task never filed (`NotFiled`), a start out of its number, or words kept for an attempt that is not the
 * next to start (`AttemptOutOfOrder`). The contract's, which `APPEND_REFUSALS` (`src/core/engine/append-refusals.ts`) lists and the code
 * takes.
 */
export type AppendRefusalReason = 'MalformedId' | 'FiledTwice' | 'NotFiled' | 'AttemptOutOfOrder';

/** The most attempts a task may count, past which a count plus one would round: `Number.MAX_SAFE_INTEGER`. */
const MOST_STARTS = 9_007_199_254_740_991;

/** What the door holds of the task before the append: whether it has a journal, and how many attempts it started. */
type Held = { readonly journal: boolean; readonly started: number };
/** The append, as the door reads it: its kind, its attempt where it has one, and whether it is words kept for that attempt (`ahead`). */
type Appended = { readonly kind: string; readonly attempt?: number; readonly ahead?: true };

/** Whether the append is words kept for an attempt that has not started, never words a session was handed. */
const keptWords = (event: Appended) => event.kind === 'said' && event.ahead === true;

const appendSpec = spec<
  (
    idRefusal: string | undefined,
    event: Appended,
    held: Held,
  ) => { readonly reason: AppendRefusalReason; readonly message: string } | undefined
>({
  requires: ({ input: [_idRefusal, _event, held] }) =>
    held.started >= 0 && held.started < MOST_STARTS && Number.isInteger(held.started) && (held.journal || held.started === 0),
  ensures: {
    idCheckedOnFiling: {
      description: 'A filing is refused MalformedId exactly when its id is not one a file can be named by',
      condition: ({ input: [idRefusal, event], output }) =>
        event.kind === 'filed' ? (idRefusal !== undefined) === (output?.reason === 'MalformedId') : true,
    },
    filedOnce: {
      description: 'A filing under a good id, to a task that already has a journal, is refused FiledTwice',
      condition: ({ input: [idRefusal, event, held], output }) =>
        event.kind === 'filed' && held.journal && idRefusal === undefined ? output?.reason === 'FiledTwice' : true,
    },
    filingOpens: {
      description: 'A filing under a good id, to a task with no journal, is taken',
      condition: ({ input: [idRefusal, event, held], output }) =>
        event.kind === 'filed' && !held.journal && idRefusal === undefined ? output === undefined : true,
    },
    onlyFilingOpens: {
      description: 'Any entry but a filing, to a task with no journal, is refused NotFiled',
      condition: ({ input: [_idRefusal, event, held], output }) =>
        event.kind !== 'filed' && !held.journal ? output?.reason === 'NotFiled' : true,
    },
    attemptsInOrder: {
      description:
        'A start to a filed task numbered the count of starts plus one is taken, and any other start to it is refused AttemptOutOfOrder',
      condition: ({ input: [_idRefusal, event, held], output }) =>
        event.kind === 'starting' && held.journal
          ? event.attempt === held.started + 1
            ? output === undefined
            : output?.reason === 'AttemptOutOfOrder'
          : true,
    },
    keptWordsBeforeTheirAttempt: {
      description:
        'Words kept for an attempt of a filed task are taken while it is the next to start, and refused AttemptOutOfOrder once it has started or for any other',
      condition: ({ input: [_idRefusal, event, held], output }) =>
        keptWords(event) && held.journal
          ? event.attempt === held.started + 1
            ? output === undefined
            : output?.reason === 'AttemptOutOfOrder'
          : true,
    },
    otherwiseTaken: {
      description: 'An entry but a filing, a start or words kept for an attempt, to a filed task, is taken',
      condition: ({ input: [_idRefusal, event, held], output }) =>
        event.kind !== 'filed' && event.kind !== 'starting' && !keptWords(event) && held.journal ? output === undefined : true,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type AppendRefusal = Implementation<typeof appendSpec>;
