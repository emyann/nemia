/**
 * What the pass writes of a run's tries, checks and the run itself, and what the stats read back (`tries`, `checks` and `run_facts`,
 * the baseline `0013_tables`): which rows are due (`filedDue`, `settleDue`, as `contracts/try-rows.contract.ts` proves), a run's record as
 * the
 * tries and checks it names (`filedOf`), and a fact as its rows and back (`tryRowOf`, `checkRowsOf`, `runFactsRowOf`, `factsOfRows`).
 * A figure with a column of its own is a column; the rest of a fact is JSON in `doc`. Pure.
 */
import type { FiledDue, RunFactsDue, SettleDue } from '../../contracts/try-rows.contract.ts';
import type { CheckEnding } from '../check/index.ts';
import { checkTasksOf, type CheckRow, type Run, type RunFactsRow, type TryRow } from '../record/record.ts';
import type { RunFrozen } from './marks.ts';
import type { CheckFact, RunFact, RunKeys, TryFact } from './stats.ts';
import type { TryMemoryFact } from './memory.ts';
import type { RunClock } from '../timeline/index.ts';

/**
 * The tries and checks the run's record names that the tables hold no row of, or hold under another task, as the contract proves.
 * @param named The tries and checks the record names, by key.
 * @param held The rows the tables hold of the run, by key.
 */
export const filedDue: FiledDue = (named, held) =>
  named.filter((n) => {
    const there = held.find((h) => h.key === n.key);
    return there === undefined || there.task !== n.task;
  });

/**
 * The keys of the tries whose rows the pass writes, as the contract proves.
 * @param tries Each try the pass read, with what its rows hold.
 */
export const settleDue: SettleDue = (tries) =>
  tries.filter((t) => (t.ended && !t.written) || t.checks.some((c) => c.settled && !c.written) || t.gateTimedNow).map((t) => t.key);

/**
 * Whether the pass writes the run's `run_facts` row: once the run is over, and again with each later write
 * of its tries or where the row holds another clock, as the contract proves.
 * @param run The run as the pass read it: over, its row held and with the clock the run has, and how many of its tries are written now.
 */
export const runFactsDue: RunFactsDue = (run) => run.over && (!run.held || !run.clockHeld || run.triesDue > 0);

/**
 * Whether two clocks are one, part by part.
 * @param held The clock a run's row holds, null where it holds none.
 * @param now The clock the run now has.
 */
export const sameClock = (held: RunClock | null, now: RunClock) =>
  held !== null &&
  held.wallMs === now.wallMs &&
  held.sessionsMs === now.sessionsMs &&
  held.checksMs === now.checksMs &&
  held.personMs === now.personMs &&
  held.slotMs === now.slotMs &&
  held.runsMs === now.runsMs &&
  held.cardsMs === now.cardsMs &&
  held.restMs === now.restMs;

/**
 * The key of a try's row.
 * @param step The step's name.
 * @param n The try's number among the step's, from 1.
 */
export const tryKey = (step: string, n: number) => `${step}/${n}`;

/**
 * The key of a check's row.
 * @param step The step's name.
 * @param n The number of the try the check ran for.
 * @param name The check's name.
 */
const checkKey = (step: string, n: number, name: string) => `${step}/${n}/${name}`;

/**
 * Every try and check a run's record names, by row key, with the task each filed: a step's tries in the record's order (its earlier tries,
 * then the one it is on), numbered from 1, and each try's checks by name.
 * @param run The run.
 */
export const filedOf = (run: Run) =>
  Object.entries(run.steps).flatMap(([step, record]) => {
    const tries = [
      ...(record.tries ?? []).map((t) => ({ taskId: t.taskId, check: t.check })),
      ...(record.taskId ? [{ taskId: record.taskId, check: record.check }] : []),
    ];
    return tries.flatMap((t, i) => [
      { key: tryKey(step, i + 1), task: t.taskId },
      ...(t.check === undefined ? [] : checkTasksOf(t.check).map(([name, task]) => ({ key: checkKey(step, i + 1, name), task }))),
    ]);
  });

/** The part of a try's fact that has no column. */
export type TryDoc = Pick<
  TryFact,
  'denied' | 'deniedCommands' | 'offered' | 'listingBudget' | 'skills' | 'due' | 'rules' | 'tallies' | 'pictures' | 'memory'
>;

/**
 * A try's fact as its row: its figures in columns, the rest in `doc`.
 * @param fact The fact of a try that ended.
 */
export const tryRowOf = (fact: TryFact) =>
  ({
    step: fact.step,
    try: fact.try,
    ended: true,
    agent: fact.agent,
    day: fact.day,
    ranMs: fact.ranMs,
    checkMs: fact.checkMs,
    costUsd: fact.costUsd,
    inputTokens: fact.inputTokens ?? null,
    outputTokens: fact.outputTokens ?? null,
    cacheReadTokens: fact.cacheReadTokens ?? null,
    cacheWriteTokens: fact.cacheWriteTokens ?? null,
    uncachedTokens: fact.uncachedTokens ?? null,
    toolCalls: fact.toolCalls ?? null,
    verdict: fact.check,
    gateWaitMs: fact.gateWaitMs,
    denials: fact.denied === null ? null : fact.denied.length,
    doc: JSON.stringify({
      denied: fact.denied,
      deniedCommands: fact.deniedCommands,
      offered: fact.offered,
      listingBudget: fact.listingBudget,
      skills: fact.skills,
      due: fact.due,
      rules: fact.rules,
      tallies: fact.tallies,
      pictures: fact.pictures ?? null,
      memory: fact.memory,
    } satisfies TryDoc),
  }) satisfies TryRow;

/** What a try's fact holds beyond its columns where its row holds no `doc`: nothing was measured. */
const NO_DOC: TryDoc = {
  denied: null,
  deniedCommands: null,
  offered: null,
  listingBudget: null,
  skills: null,
  due: null,
  rules: [],
  tallies: [],
};

/**
 * The rows of a try's checks.
 * @param fact The fact of a try that ended.
 */
export const checkRowsOf = (fact: TryFact) =>
  (fact.checks ?? []).map((c) => ({ step: fact.step, try: fact.try, name: c.name, ms: c.ms, verdict: c.verdict }) satisfies CheckRow);

/** What a run froze and finished that has no column of `run_facts`, and its clock, held for a run with no fact too. */
export type RunDoc = {
  frozen: Omit<RunFrozen, keyof RunKeys | 'day' | 'at'>;
  run: Omit<RunFact, keyof RunKeys | 'costUsd' | 'clock' | 'merged'> | null;
  clock: RunClock | null;
};

/**
 * A run's facts as its row.
 * @param keys The run's keys.
 * @param frozen What it froze.
 * @param run Its fact where it finished, null where it ended without finishing or a journal of it did not read.
 * @param unreadable Whether a journal of it did not read.
 * @param clock Its clock where its work stopped, null where it was not measured.
 */
export const runFactsRowOf = (keys: RunKeys, frozen: RunFrozen, run: RunFact | null, unreadable: boolean, clock: RunClock | null) => {
  const { run: _r, factory: _f, workflow: _w, repo: _p, day: _d, at: _a, ...own } = frozen;
  const doc: RunDoc = {
    frozen: own,
    run: run === null ? null : { day: run.day, steps: run.steps, agents: run.agents, rounds: run.rounds },
    clock,
  };
  return {
    factory: keys.factory,
    workflow: keys.workflow,
    repo: keys.repo,
    createdAt: frozen.at,
    day: frozen.day,
    unreadable,
    costUsd: run?.costUsd ?? null,
    merged: run?.merged ?? null,
    doc: JSON.stringify(doc),
  } satisfies RunFactsRow;
};

/**
 * A try's `doc` as the table holds it: a row written before v1.92.0 holds its `memory` with no `inUsePeakBytes`, the figure not yet
 * recorded then, which reads back as not measured (`memoryHeld`).
 */
export type TryDocHeld = Omit<TryDoc, 'memory'> & {
  memory?: Omit<TryMemoryFact, 'inUsePeakBytes'> & { inUsePeakBytes?: number | null };
};

/** A try's row as the table holds it, with its run. */
export type TryRowHeld = Omit<TryRow, 'ended' | 'doc'> & { readonly run: string; readonly ended: number; readonly doc: TryDocHeld | null };

/** A check's row as the table holds it, with its run. */
export type CheckRowHeld = CheckRow & { readonly run: string };

/** A run's row as the table holds it, with its run. */
export type RunFactsHeld = Omit<RunFactsRow, 'unreadable' | 'doc'> & {
  readonly run: string;
  readonly unreadable: number;
  readonly doc: RunDoc;
};

/**
 * A try's memory as its row holds it, the in-use figure a row written before it was recorded lacks read as not measured.
 * @param memory The memory the row's `doc` holds, none where the try ran no session of its own.
 */
const memoryHeld = (memory: TryDocHeld['memory']) =>
  memory === undefined ? {} : { memory: { ...memory, inUsePeakBytes: memory.inUsePeakBytes ?? null } satisfies TryMemoryFact };

/**
 * A run's facts as its rows hold them, the run's keys put back on each: the inverse of `tryRowOf`, `checkRowsOf` and `runFactsRowOf`.
 * @param run The run's row.
 * @param tries Its rows of the tries that ended.
 * @param checks Its check rows.
 */
export const factsOfRows = (run: RunFactsHeld, tries: readonly TryRowHeld[], checks: readonly CheckRowHeld[]) => {
  const keys = { run: run.run, factory: run.factory, workflow: run.workflow, repo: run.repo } satisfies RunKeys;
  const doc = run.doc;
  const frozen = { ...doc.frozen, ...keys, day: run.day, at: run.createdAt } satisfies RunFrozen;
  const facts = tries.map((t) => {
    const { memory, ...own } = t.doc ?? NO_DOC;
    return {
      ...keys,
      day: t.day ?? '',
      step: t.step,
      try: t.try,
      agent: t.agent,
      ranMs: t.ranMs,
      checkMs: t.checkMs,
      costUsd: t.costUsd,
      inputTokens: t.inputTokens,
      outputTokens: t.outputTokens,
      cacheReadTokens: t.cacheReadTokens,
      cacheWriteTokens: t.cacheWriteTokens,
      uncachedTokens: t.uncachedTokens,
      toolCalls: t.toolCalls,
      check: t.verdict as CheckEnding | null,
      gateWaitMs: t.gateWaitMs,
      ...own,
      ...memoryHeld(memory),
      checks: checks
        .filter((c) => c.step === t.step && c.try === t.try)
        .map((c) => ({ name: c.name, ms: c.ms, verdict: c.verdict as CheckEnding | null }) satisfies CheckFact),
    } satisfies TryFact;
  });
  const fact =
    doc.run === null ? [] : [{ ...doc.run, ...keys, costUsd: run.costUsd, clock: doc.clock, merged: run.merged } satisfies RunFact];
  return { frozen, tries: facts, runs: fact };
};
