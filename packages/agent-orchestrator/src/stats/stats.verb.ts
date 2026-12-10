/**
 * `nemia stats` (`statsRun`): the flow numbers of every run in the store (`statsOf`), each answered from its stats record
 * (`run-stats.ts`, `/registry/runstats/<id>`), which the daemon's recording writes once when the run comes to rest and a migration brings
 * to a new shape at its start. The read only reads: it opens no journal and writes nothing, so a run with no record of the current shape
 * is not counted yet, and a person's labels are read where they live (`labels.of`), never from the record. The facts a run gives are read
 * off the engine's view of every task of every try by the recording (`factsRead`): each viewed once, the calls each session was refused,
 * the skills it loaded and the files it touched read off the same views (`deniedCallsOf`, `skillsLoadedOf`, `filesTouchedOf`), each try's
 * counts read off its own task's closeout (`taskCloseout`), and the rules and paths each step's skills declare read off their frozen copies
 * (`renderedSkillRules`, `renderedSkillApplies`, and the run's frozen home's `homeSkillApplies`): no session's log nor transcript, and no
 * skill of the checkout. A verb: an Effect program that reads the stores, run by a caller with `runWith`. It keeps nothing between calls
 * in memory.
 */
import fs from 'node:fs';
import path from 'node:path';
import { addedFolderReadsOf } from 'agent-runtime/vocabulary';
import { Cause, Effect, Exit, Result } from 'effect';
import { denialText, over, unreadableJournal, type Engine, type TaskView } from '../runtime-client.ts';
import type { Run } from '../record/record.ts';
import { checkEndingOfView } from '../check/index.ts';
import { GIVEN_FOLDER, type StepSpec } from '../step/step.ts';
import { timeline } from '../timeline/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { stepsOrWhy } from '../steps/steps.verb.ts';
import { closeoutReader, everyTryOf, taskCloseout, taskPhasesRead } from '../views/views.verb.ts';
import { standingsOf, type BranchReader } from '../branches/branches.store.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { phaseOfView } from '../views/views-words.ts';
import { tryMemoryOf } from '../out-of-memory/index.ts';
import { agentFilesAt, renderedSkillApplies, renderedSkillRules, renderedSkillVersions } from '../agents/agents.store.ts';
import { pluginOf, skillTurnCost } from '../agents/agents.ts';
import { homeSkillApplies, runHomeAt } from '../frozen/frozen.store.ts';
import { frozenDir } from '../record/places.store.ts';
import { DEFAULT_HARNESS, declarationOf } from '../harness/harness.ts';
import { bareSkillOf } from '../keys/index.ts';
import type { SeriesMemo } from '../series/series.ts';
import { seriesHealth } from '../series/series.store.ts';
import { ungrantedOf } from '../role/ungranted.verb.ts';
import { dayOf, factsOf, keysOf, statsOf, type Facts, type RunFact, type StatsQuery, type TryFact } from './stats.ts';
import { frozenOf, type RunFrozen } from './marks.ts';
import { deniedCallsOf, filesTouchedOf, skillsLoadedOf, skillsOfferedOf } from './discipline.ts';
import { metadataLabels, type Labels } from '../labels/labels.ts';
import { selectsLabels } from '../watch/selector.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factsOfRecord, heldOf, RUN_STATS_VERSION, statsSourceOf, type RunStatsRecord } from './run-stats.ts';
import { runStatsHeldOf, runStatsIds } from './run-stats.store.ts';

/**
 * What a run froze (`frozenOf`): its steps, and each skill by the version of its rendered copy (`renderedSkillVersions`), where the copy
 * is there.
 */
const frozenRun = (home: string, run: Run, steps: readonly StepSpec[]) =>
  frozenOf(
    { ...keysOf(run), day: dayOf(run.createdAt), at: run.createdAt, workflowDir: run.workflowDir },
    steps,
    new Map(steps.map((step) => [step.name, renderedSkillVersions(home, run, step)])),
  ) satisfies RunFrozen;

/**
 * Whether every result branch of a run is on its base, as the tick's last reading of where the branches stand says (`standing.json`):
 * null for a run with no result branch, a folder run's among them, and where any of its branches was not read.
 * @param run The run.
 * @param steps Its steps.
 * @param git What reads the branches off the tick's last reading.
 */
export const mergedRun = (run: Run, steps: readonly StepSpec[], git: BranchReader) => {
  const standings = standingsOf(run, steps, git);
  if (!standings.length || standings.some((s) => s.where === 'unread')) return null;
  return standings.every((s) => s.where === 'on');
};

/**
 * The SKILL.md a session of `step` finds `skill` at, by name: the step's own plugin's copy, then the run's dependencies', then its
 * factory home's (`runHomeAt`), then the run's repository and each folder it mounted, read now. Undefined where none holds it.
 * @param home The store's root.
 * @param run The run.
 * @param step The step whose session was offered the skill.
 * @param skill The skill, as the step writes it.
 */
export function skillFolderOf(home: string, run: Run, step: StepSpec, skill: string) {
  const bare = bareSkillOf(skill);
  const rendered = step.agent === undefined ? undefined : agentFilesAt(home, run, step.name);
  const under = [
    ...(step.agent === undefined || rendered === undefined ? [] : [path.join(rendered, pluginOf(step.agent.name), 'skills')]),
    ...(run.dependencyFiles === undefined
      ? []
      : [
          path.join(frozenDir(home, run.dependencyFiles), 'skills'),
          path.join(frozenDir(home, run.dependencyFiles), GIVEN_FOLDER, 'skills'),
        ]),
  ];
  const folders = [
    ...[runHomeAt(home, run)].flatMap((at) => (at === undefined ? [] : [at])),
    ...(run.repo === undefined ? [] : [run.repo]),
    ...(run.volumes ?? []).map((m) => m.path),
  ];
  const own = addedFolderReadsOf(step.harness ?? DEFAULT_HARNESS)?.skills ?? [];
  return [...under, ...folders.map((f) => path.join(f, ...own))]
    .map((dir) => path.join(dir, bare, 'SKILL.md'))
    .find((file) => fs.existsSync(file));
}

/**
 * What `skill` costs a session of `step`, off the copy of its SKILL.md the run froze: the step's own plugin's, then its factory home's
 * (`runHomeAt`), then the run's repository and each folder it mounted, read now, the description and `when_to_use` cut at
 * what the step's
 * harness caps one skill's listing at (`skillListing`). Null where none holds it.
 * @param home The store's root.
 * @param run The run.
 * @param step The step whose session was offered the skill.
 * @param skill The skill, as the step writes it.
 */
function skillCostOf(home: string, run: Run, step: StepSpec, skill: string) {
  const file = skillFolderOf(home, run, step, skill);
  return file === undefined
    ? null
    : skillTurnCost(bareSkillOf(skill), fs.readFileSync(file, 'utf8'), declarationOf(step.harness)?.skillListing?.descriptionChars);
}

/**
 * The tokens `step`'s harness lets the skill listing fill: its declared share of the context window the task was filed with
 * (`skillListing.budgetFraction` of `contextTokens`). Null where the harness declares none or the task was filed with no window.
 * @param step The step.
 * @param view The task's view, or undefined where there is none.
 */
function listingBudgetOf(step: StepSpec, view: TaskView | undefined) {
  const fraction = declarationOf(step.harness)?.skillListing?.budgetFraction;
  const window = view?.state.config?.contextTokens;
  return fraction === undefined || window === undefined ? null : Math.floor(fraction * window);
}

/**
 * One run's facts (`factsOf`) off its frozen `steps` and the engine's view of every task of every try, and whether every one of those
 * tasks had settled: a task never filed (a condition a program writes, no session) counts once the run is over: it finished, was called
 * off, or `overFor` says the pass found it finished.
 * Rejects with what a view rejected with, a journal that does not read among it.
 */
const runFacts = Effect.fnUntraced(function* (e: Engine, run: Run, steps: StepSpec[], overFor: boolean) {
  const home = yield* StoreRoot;
  const { views } = yield* taskPhasesRead(run).pipe(over(e));
  const everyTry = yield* everyTryOf(e, run, views);
  const merged = mergedRun(run, steps, standingReader(yield* standingSnapshot()));
  const homeApplies = homeSkillApplies(home, run);
  const of = factsOf({
    run,
    steps,
    timeline: timeline(run, everyTry, steps),
    succeeded: (taskId) => phaseOfView(everyTry.get(taskId)) === 'succeeded',
    verdictOf: (taskId) => checkEndingOfView(everyTry.get(taskId)),
    closeoutOf: closeoutReader(views, run, steps),
    deniedOf: (taskId) => deniedCallsOf(everyTry.get(taskId))?.map(denialText) ?? null,
    deniedCommandsOf: (taskId) =>
      (deniedCallsOf(everyTry.get(taskId)) ?? []).flatMap((d) =>
        d.command === undefined ? [] : [{ call: denialText(d), command: d.command }],
      ),
    offeredOf: (taskId, given) => skillsOfferedOf(everyTry.get(taskId), given),
    costOf: (step, skill) => skillCostOf(home, run, step, skill),
    budgetOf: (step, taskId) => listingBudgetOf(step, everyTry.get(taskId)),
    skillsOf: (taskId, given) => skillsLoadedOf(everyTry.get(taskId), given),
    filesOf: (taskId) => filesTouchedOf(everyTry.get(taskId)),
    rulesOf: (step) => renderedSkillRules(home, run, step),
    appliesOf: (step) => renderedSkillApplies(home, run, step),
    homeApplies,
    closeoutOfTask: (taskId) => taskCloseout(everyTry, taskId),
    merged,
    memoryOf: (taskId) => tryMemoryOf(everyTry.get(taskId)?.state.attempts ?? []),
  });
  const ended = of.runs.length > 0 || Boolean(run.cancelledAt) || overFor;
  const settled = [...everyTry.values()].every((v) => Boolean(v.state.settled) || (ended && v.state.filedAt === undefined));
  return { ...of, settled };
});

/** One run's facts, as `statsOf` takes them: what it froze, and its tries and its run, none where a journal of it does not read. */
type RunFacts = { frozen: RunFrozen; tries: TryFact[]; runs: RunFact[] };

/**
 * What one run gives the stats: its facts; whether a journal of it did not read (`unreadable`); and whether they may be kept (`keeps`): its
 * workflow is frozen on its record, every task of every try had settled, and every journal read: its facts are final, and recorded.
 */
type RunRead = { id: string; facts: RunFacts; unreadable: boolean; keeps: boolean };

/** How `stats` reads: `series`, the memo the system's health reads the series' days through (`seriesHealth`). */
export type StatsOptions = { series?: SeriesMemo };

/**
 * A line said on the process's stderr.
 * @param line The line said.
 */
export const sayOnStderr = (line: string) => process.stderr.write(`${line}\n`);

/**
 * What `run` gives the stats (`RunRead`). Fails with what a read of it failed with but a journal that does not read. A run whose steps do
 * not read, an unfrozen folder or the steps it froze, gives nothing, and says why on `said`.
 * @param e The engine, each task viewed once.
 * @param run The run.
 * @param said Where a run left out is said.
 * @param overFor Whether the run's status says it is finished, so a task it never filed is no task to wait for.
 */
export const factsRead = Effect.fnUntraced(function* (e: Engine, run: Run, said: (line: string) => void = sayOnStderr, overFor = false) {
  const home = yield* StoreRoot;
  const frozenSteps = yield* stepsOrWhy(run);
  if ('unloaded' in frozenSteps) {
    said(`left out: run ${run.id}'s steps do not read: ${frozenSteps.unloaded}`);
    return null;
  }
  const { steps } = frozenSteps;
  const frozen = frozenRun(home, run, steps);
  const read = yield* Effect.exit(runFacts(e, run, steps, overFor));
  if (Exit.isSuccess(read)) {
    const { tries, runs, settled } = read.value;
    return {
      id: run.id,
      facts: { frozen, tries, runs },
      unreadable: false,
      keeps: settled && run.stepsFiles !== undefined,
    } satisfies RunRead;
  }
  if (unreadableJournal(Cause.squash(read.cause)) === undefined) return yield* Effect.failCause(read.cause);
  return { id: run.id, facts: { frozen, tries: [], runs: [] }, unreadable: true, keeps: false } satisfies RunRead;
});

/**
 * A run's record with its merge read again now, off the tick's last reading of its branches (`mergedRun`): a person's merge writes no
 * record of the run. Null where the run or its frozen steps do not read, and the record is then answered as it stands.
 */
const mergedNow = Effect.fnUntraced(function* (id: string, record: RunStatsRecord, git: BranchReader) {
  const read = yield* Effect.result((yield* RunDoor).runs.read(RunId.read(id)));
  if (!Result.isSuccess(read)) return null;
  const steps = yield* stepsOrWhy(read.success);
  if ('unloaded' in steps) return null;
  const merged = mergedRun(read.success, steps.steps, git);
  return { ...record, runs: record.runs.map((r) => ({ ...r, merged })) } satisfies RunStatsRecord;
});

/**
 * Every run's stats record the keyspace holds, answered as `statsSourceOf` says (`recordReads`), in id order, each read by its key as the
 * loop reaches it, never every record at once: a run with no record of the current shape is left out, a record of a run finished unmerged
 * has its merge read now, and each run's labels are read where they live. No journal is opened and nothing is written.
 */
const recordReads = Effect.fnUntraced(function* () {
  const door = yield* RunDoor;
  const git = standingReader(yield* standingSnapshot());
  const reads: Array<{ id: string; record: RunStatsRecord; labels: Labels }> = [];
  for (const id of yield* runStatsIds()) {
    const held = yield* runStatsHeldOf(id);
    const record = held?.record ?? null;
    const source = statsSourceOf(record === null ? null : heldOf(record), RUN_STATS_VERSION);
    if (record === null || source === 'none') continue;
    const answered = source === 'record' ? record : ((yield* mergedNow(id, record, git)) ?? record);
    reads.push({ id, record: answered, labels: yield* door.labels.of(RunId.read(id)) });
  }
  return reads;
});

/**
 * The stats of every run in the store for `query`, as of `now` (`statsOf`), each run's facts by `recordReads`. A run whose record says a
 * journal of it did not read is left out of the facts and named in `unreadable`, and what it froze is still compared. A selector is judged
 * on the labels each run holds (`selectsLabels`). The system's health is read over the days answered (`seriesHealth`).
 */
const statsOver = Effect.fnUntraced(function* (query: StatsQuery, now: Date, { series }: StatsOptions) {
  const home = yield* StoreRoot;
  const facts: Facts = { tries: [], runs: [], frozen: [] };
  const unreadable: string[] = [];
  const selectors = query.selectors ?? [];
  const ids = new Set<string>();
  for (const { id, record, labels } of yield* recordReads()) {
    const own = factsOfRecord(id, record);
    facts.frozen.push(own.frozen);
    facts.tries.push(...own.tries);
    facts.runs.push(...own.runs);
    if (record.unreadable) unreadable.push(id);
    const { workflow, factory } = own.frozen;
    if (selectors.length && selectsLabels(selectors, metadataLabels({ workflow, factory, labels }))) ids.add(id);
  }
  const taken = selectors.length ? (((run: string) => ids.has(run)) satisfies (run: string) => boolean) : undefined;
  const ungranted = yield* ungrantedOf.pipe(
    Effect.map((kept) => kept.map((one) => one.record)),
    Effect.orElseSucceed(() => []),
  );
  return statsOf(facts, query, now, unreadable, (from, to) => seriesHealth(home, from, to, series), taken, ungranted);
});

/**
 * `nemia stats`: the flow numbers of every run in the store for `query`, as of `now`. Fails
 * with a refusal a read threw; dies of anything else.
 * @param query What to count.
 * @param now The time the days are counted back from.
 * @param options How it reads (`StatsOptions`).
 */
export const statsRun = Effect.fn('stats')(function* (query: StatsQuery, now: Date = new Date(), options: StatsOptions = {}) {
  return yield* statsOver(query, now, options);
});
