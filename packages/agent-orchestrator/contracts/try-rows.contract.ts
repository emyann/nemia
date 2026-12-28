/**
 * Which of a run's rows in the `tries` and `checks` tables are written (agent-orchestrator, src/stats/try-rows.ts), each decision pure,
 * so a pass and a restart write each row once it is due and never twice for the same fact:
 *
 * - `filedDue`: the tries and checks the run's record names that the tables hold no row of, or hold under another task: written in the
 *   transaction that writes the record, so a try or a check has its row from the write that files it.
 * - `settleDue`: the tries whose figures the pass writes, off the views it read: a try whose session (or answered turn) ended while its
 *   row does not say so, a try one of whose checks settled while its check's row has no verdict, and a try whose gate the pass times now.
 *   Level-triggered: a try settled while no daemon ran, or before the rows existed, is due on the first pass that reads it.
 * - `runFactsDue`: whether the pass writes the run's `run_facts` row: once the run is over, on the first pass that reads it, and again
 *   with each later write of its tries, or where its row does not hold the clock the run now has, so the stats average the time the
 *   list says; never again for a run whose row holds its clock and whose tries are quiet, so a finished run is read once.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A try or a check the run's record names, by its row's key (`<step>/<try>`, or `<step>/<try>/<check>`), with the task it filed. */
export type FiledNamed = { readonly key: string; readonly task: string | null };

/** A row the tables hold of the run, by the same key, with the task it names. */
export type FiledHeld = { readonly key: string; readonly task: string | null };

/** Whether no two entries share a key. */
const distinctKeys = (entries: ReadonlyArray<{ readonly key: string }>) =>
  entries.every((e, i) => entries.slice(0, i).every((f) => f.key !== e.key));

const filedDueSpec = spec<(named: readonly FiledNamed[], held: readonly FiledHeld[]) => readonly FiledNamed[]>({
  requires: ({ input: [named, held] }) => distinctKeys(named) && distinctKeys(held),
  ensures: {
    unheldIsDue: {
      description: 'A try or a check the record names that the tables hold no row of is written',
      condition: ({ input: [named, held], output }) =>
        named.every((n) => held.some((h) => h.key === n.key) || output.some((o) => o.key === n.key && o.task === n.task)),
    },
    anotherTaskIsDue: {
      description: "A row that names another task than the record does is written again with the record's",
      condition: ({ input: [named, held], output }) =>
        named.every(
          (n) => !held.some((h) => h.key === n.key && h.task !== n.task) || output.some((o) => o.key === n.key && o.task === n.task),
        ),
    },
    heldAsNamedIsNotDue: {
      description: 'A row the tables hold under the key and the task the record names is not written again',
      condition: ({ input: [, held], output }) => output.every((o) => !held.some((h) => h.key === o.key && h.task === o.task)),
    },
    onlyNamed: {
      description: 'Only a try or a check the record names is written, as it names it',
      condition: ({ input: [named], output }) => output.every((o) => named.some((n) => n.key === o.key && n.task === o.task)),
    },
  },
});

/** `filedDue`'s type, which `src/stats/try-rows.ts` takes: asked by the Run door in each transaction that writes a run's record. */
export type FiledDue = Implementation<typeof filedDueSpec>;

/** One check of a try, as the pass reads it: whether its task settled, and whether its row holds its verdict. */
export type CheckSettle = { readonly settled: boolean; readonly written: boolean };

/**
 * One try of a run, as the pass reads it: its row's key, whether its session or the turn it answered ended in the views, whether its
 * row holds that end, each of its checks, and whether the pass times its gate now (the meter's `gatesTimed`).
 */
export type TrySettle = {
  readonly key: string;
  readonly ended: boolean;
  readonly written: boolean;
  readonly checks: readonly CheckSettle[];
  readonly gateTimedNow: boolean;
};

/** Whether `t` holds a fact its rows do not: an end unwritten, a check's verdict unwritten, or a gate timed now. */
const owed = (t: TrySettle) => (t.ended && !t.written) || t.checks.some((c) => c.settled && !c.written) || t.gateTimedNow;

const settleDueSpec = spec<(tries: readonly TrySettle[]) => readonly string[]>({
  requires: ({ input: [tries] }) => distinctKeys(tries),
  ensures: {
    endUnwrittenIsDue: {
      description: 'A try whose session or answered turn ended while its row does not say so has its figures written',
      condition: ({ input: [tries], output }) => tries.every((t) => !t.ended || t.written || output.includes(t.key)),
    },
    verdictUnwrittenIsDue: {
      description: "A try one of whose checks settled while that check's row holds no verdict has its figures written",
      condition: ({ input: [tries], output }) =>
        tries.every((t) => !t.checks.some((c) => c.settled && !c.written) || output.includes(t.key)),
    },
    gateTimedIsDue: {
      description: 'A try whose gate the pass times now has its figures written, its wait among them',
      condition: ({ input: [tries], output }) => tries.every((t) => !t.gateTimedNow || output.includes(t.key)),
    },
    writtenIsNotDue: {
      description: 'A try whose rows hold every fact the views give, and whose gate is not timed now, is not written again',
      condition: ({ input: [tries], output }) => tries.every((t) => owed(t) || !output.includes(t.key)),
    },
    onlyGivenOnce: {
      description: 'Only a try the pass read is written, and each once',
      condition: ({ input: [tries], output }) =>
        output.every((k, i) => tries.some((t) => t.key === k) && output.slice(0, i).every((j) => j !== k)),
    },
  },
});

/** `settleDue`'s type, which `src/stats/try-rows.ts` takes: asked by the pass of each run it advances. */
export type SettleDue = Implementation<typeof settleDueSpec>;

/**
 * One run as the pass reads it for its `run_facts` row: whether its status says it is over, whether the table holds its row, whether that
 * row holds the run's clock as it is now read (`clockHeld`, false with no row), and how many of its tries the pass writes now
 * (`settleDue`'s answer).
 */
export type RunFactsRead = { readonly over: boolean; readonly held: boolean; readonly clockHeld: boolean; readonly triesDue: number };

const runFactsDueSpec = spec<(run: RunFactsRead) => boolean>({
  requires: ({ input: [run] }) => Number.isInteger(run.triesDue) && run.triesDue >= 0 && (run.held || !run.clockHeld),
  ensures: {
    overUnheldIsDue: {
      description: 'A run that is over and has no row has its row written, whether or not every task of it settled',
      condition: ({ input: [run], output }) => !run.over || run.held || output,
    },
    overTriesWrittenIsDue: {
      description: 'A run that is over has its row written again with each write of its tries, so a try that ends late reaches it',
      condition: ({ input: [run], output }) => !run.over || run.triesDue === 0 || output,
    },
    overAnotherClockIsDue: {
      description: 'A run that is over has its row written again where the row does not hold the clock the run now has',
      condition: ({ input: [run], output }) => !run.over || run.clockHeld || output,
    },
    notOverIsNotDue: {
      description: 'A run that is not over has no row written',
      condition: ({ input: [run], output }) => run.over || !output,
    },
    heldQuietIsNotDue: {
      description: 'A run whose row holds its clock and none of whose tries is written now is not read again',
      condition: ({ input: [run], output }) => !run.held || !run.clockHeld || run.triesDue > 0 || !output,
    },
  },
});

/** `runFactsDue`'s type, which `src/stats/try-rows.ts` takes: asked by the pass of each run it advances, after `settleDue`. */
export type RunFactsDue = Implementation<typeof runFactsDueSpec>;
