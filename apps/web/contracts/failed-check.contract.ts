/**
 * A step's failed check as a run's card and row say it (apps/web, src/lib/failedCheck.ts, `failedCheckOf`): which check (its name),
 * why in a few words (`cause`, cut to `CAUSE_MAX`, the whole on hover as `whole`), whose failure it is in one word (`word`: `machine`,
 * `change` or `person`, `CHECK_CAUSES` of src/lib/words.ts), and the move that unblocks it (`move`, the store's `unblock`, never decided
 * here again). The card's line is `<check>: <cause>` (`ci: e2e shard 4 failed`, `local: out of memory`, `turn: a merge is left
 * unfinished`).
 *
 * The cause is read from codes and the check's own words, in this order: the kernel's OOM killer ended a process of it (`oomKilled`,
 * either memory's), `out of memory`; it did not finish, `did not finish`; its condition's writer said why (`message`), the whole of that
 * message beside, and its first sentence (`lead`) as the cause; else the last line it refused with (`lastLine`: the last non-blank line
 * of its stderr, else of its stdout, picked and trimmed by `lastSaidLine`, held by test/failed-check.test.ts); else how it exited (`exit 1`, `failed`). The function cuts, and never
 * re-words: a cause is the start of what the store said.
 *
 * `CheckUnblock` is objects' `CHECK_UNBLOCKS` word.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CheckUnblock } from 'objects';

/** Whose failure a check's is, in one word, by its move: the machine's (recheck), the change's (retry), a person's (person). */
export type CheckCause = 'machine' | 'change' | 'person';

/** The most characters a cause keeps on a card's line; the whole is on hover. The code's own constant says the same 48. */
const CAUSE_MAX = 48;

/**
 * A step's deciding check as the card reads it: its name, its verdict's result and exit, the store's `unblock` and `oomKilled`, its
 * condition writer's message (null for a check that runs a command, or one with no message) and its first sentence (`lead`, the start of
 * the message, null exactly where it has none), and the last line it refused with
 * (`lastSaidLine`), each text trimmed and null where blank.
 */
export type FailedCheckInput = {
  readonly name: string;
  readonly result: 'passed' | 'failed' | 'unfinished' | 'running' | 'unknown' | null;
  readonly exit: number | null;
  readonly unblock: CheckUnblock | null;
  readonly oomKilled: 'machine' | 'limit' | null;
  readonly message: string | null;
  readonly lead: string | null;
  readonly lastLine: string | null;
};

/** The card's reading of a failed check: its name, its cause cut and whole, whose it is, and its move. */
export type FailedCheck = { check: string; cause: string; whole: string; word: CheckCause; move: CheckUnblock };

/** The one word of whose a failure is, by the move that unblocks it. */
const wordOf = (move: CheckUnblock) => (move === 'recheck' ? 'machine' : move === 'retry' ? 'change' : 'person');

/** Neither a memory kill nor an unfinished check, whose causes are the board's own words. */
const saidByItsWords = (c: FailedCheckInput) => c.oomKilled === null && c.result !== 'unfinished';

const failedCheckSpec = spec<(check: FailedCheckInput | null) => FailedCheck | null>({
  requires: ({ input: [c] }) =>
    c === null ||
    (c.name.length > 0 &&
      (c.message === null
        ? c.lead === null
        : c.message.length > 0 && c.lead !== null && c.lead.length > 0 && c.message.startsWith(c.lead)) &&
      (c.lastLine === null || c.lastLine.length > 0)),
  ensures: {
    saidExactlyWhenTheStoreUnblocks: {
      description: 'A check is said as failed exactly when the store says what unblocks it',
      condition: ({ input: [c], output }) => (output !== null) === (c !== null && c.unblock !== null),
    },
    namesItsCheck: {
      description: 'The line names the check that failed',
      condition: ({ input: [c], output }) => output === null || c === null || output.check === c.name,
    },
    theMoveIsTheStores: {
      description: 'The move offered is the one the store says unblocks the check',
      condition: ({ input: [c], output }) => output === null || c === null || output.move === c.unblock,
    },
    theWordFollowsTheMove: {
      description: "The cause's word is the machine's for a recheck, the change's for a try, a person's for a person's fix",
      condition: ({ output }) => output === null || output.word === wordOf(output.move),
    },
    causeIsShortAndSaid: {
      description: 'A cause is never empty, and never longer than a card line keeps',
      condition: ({ output }) => output === null || (output.cause.length > 0 && output.cause.length <= CAUSE_MAX),
    },
    theWholeIsOnHover: {
      description: 'The cause is the start of the whole, which hover shows',
      condition: ({ output }) => output === null || output.whole.startsWith(output.cause),
    },
    memoryIsSaid: {
      description: "A check the OOM killer ended a process of says it ran out of memory, whoever's memory it was",
      condition: ({ input: [c], output }) => output === null || c === null || c.oomKilled === null || output.cause === 'out of memory',
    },
    anUnfinishedCheckSaysSo: {
      description: 'A check that did not finish, with no memory kill, says it did not finish',
      condition: ({ input: [c], output }) =>
        output === null || c === null || c.oomKilled !== null || c.result !== 'unfinished' || output.cause === 'did not finish',
    },
    theWritersWordsLead: {
      description: "A condition's writer who said why is quoted whole on hover, and its first sentence leads the line",
      condition: ({ input: [c], output }) =>
        output === null ||
        c === null ||
        !saidByItsWords(c) ||
        c.message === null ||
        (output.whole === c.message && c.lead !== null && c.lead.startsWith(output.cause)),
    },
    elseItsLastLine: {
      description: "With no writer's words, the cause is the start of the last line the failed check printed",
      condition: ({ input: [c], output }) =>
        output === null || c === null || !saidByItsWords(c) || c.message !== null || c.lastLine === null || output.whole === c.lastLine,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type FailedCheckOf = Implementation<typeof failedCheckSpec>;
