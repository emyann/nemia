/**
 * A step's failed check as a run's card and row say it (apps/web, src/lib/failedCheck.ts, `failedCheckOf`): which check (its name), and
 * why in a few words (`cause`, cut to `CAUSE_MAX`, the whole on hover as `whole`). The card's line is `<check>: <cause>` (`ci: e2e shard
 * 4 failed`, `local: out of memory`, `turn: a merge is left unfinished`). What gets the step out of it is the api's to say (`Blocker`),
 * and is no part of this.
 *
 * The cause is read from codes and the check's own words, in this order: the kernel's OOM killer ended a process of it (`oomKilled`,
 * either memory's), `out of memory`; it did not finish, `did not finish`; its condition's writer said why (`message`), the whole of that
 * message beside, and its first sentence (`lead`) as the cause; else the last line it refused with (`lastLine`: the last non-blank line
 * of its stderr, else of its stdout, picked and trimmed by `lastSaidLine`, held by test/failed-check.test.ts); else how it exited
 * (`exit 1`, `failed`). The function cuts, and never re-words: a cause is the start of what the store said.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The most characters a cause keeps on a card's line; the whole is on hover. The code's own constant says the same 48. */
const CAUSE_MAX = 48;

/**
 * A step's deciding check as the card reads it: its name, its verdict's result and exit, whether it blocks its step (`blocks`: the api
 * serves its `blocker`), the store's `oomKilled`, its condition writer's message (null for a check that runs a command, or one with no
 * message) and its first sentence (`lead`, the start of the message, null exactly where it has none), and the last line it refused with
 * (`lastSaidLine`), each text trimmed and null where blank.
 */
export type FailedCheckInput = {
  readonly name: string;
  readonly result: 'passed' | 'failed' | 'unfinished' | 'running' | 'unknown' | null;
  readonly exit: number | null;
  readonly blocks: boolean;
  readonly oomKilled: 'machine' | 'limit' | null;
  readonly message: string | null;
  readonly lead: string | null;
  readonly lastLine: string | null;
};

/** The card's reading of a failed check: its name, and its cause cut and whole. */
export type FailedCheck = { check: string; cause: string; whole: string };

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
    saidExactlyWhenItBlocks: {
      description: 'A check is said as failed exactly when the api says it blocks its step',
      condition: ({ input: [c], output }) => (output !== null) === (c !== null && c.blocks),
    },
    namesItsCheck: {
      description: 'The line names the check that failed',
      condition: ({ input: [c], output }) => output === null || c === null || output.check === c.name,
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
