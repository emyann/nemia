/**
 * `nemia stats` (`statsRun`): the flow numbers of every run in the store (`statsOf`). A run whose tasks have all settled is answered from
 * its stats record (`run-stats.ts`, `/registry/runstats/<id>`) while the stamp of its files stands, and no journal of it is opened; any
 * other run is read off the engine's view of every task of every try, each viewed once, the calls each session was refused, the skills
 * it loaded and the files it touched read off the same views (`deniedCallsOf`, `skillsLoadedOf`, `filesTouchedOf`), each try's counts
 * read off its own task's closeout (`taskCloseout`), and the rules and paths each step's skills declare read off their frozen copies
 * (`renderedSkillRules`, `renderedSkillApplies`, and the run's frozen home's `homeSkillApplies`): no session's log nor transcript,
 * and no skill of the checkout. A run so read whose facts are final is recorded (`runStatsWritten`), once, so the next read, in this
 * process or another, answers it from the record. A verb, reaching the runtime through the client (`runtime-client.ts`): an Effect program
 * that requires the engine as a service (`EngineService`), run by a caller with `runWith`. It keeps nothing between calls in memory.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { addedFolderReadsOf } from 'agent-runtime/vocabulary';
import { Cause, Effect, Exit, Result } from 'effect';
import { EngineService, denialText, over, unreadableJournal, type Engine, type TaskView } from '../runtime-client.ts';
import type { Run } from '../record/record.ts';
import { checkEndingOfView } from '../check/index.ts';
import { Invalid, Missing } from '../refusal/refusal.ts';
import { GIVEN_FOLDER, type StepSpec } from '../step/step.ts';
import { timeline } from '../timeline/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { stepsOrWhy } from '../steps/steps.verb.ts';
import { closeoutReader, everyTryOf, taskCloseout, taskPhasesRead, viewedOnce } from '../views/views.verb.ts';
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
import {
  factsOfRecord,
  heldOf,
  isPartial,
  partialKeyOf,
  partialOf,
  recordOf,
  RUN_STATS_VERSION,
  statsSourceOf,
  type RunStatsRecord,
} from './run-stats.ts';
import { runStatusesHeld } from '../run-status/run-status.store.ts';
import { runStatsHeldOf, runStatsWritten, type StatsHeld, type StatsRecordHeld } from './run-stats.store.ts';

/**
 * What `frozenRun` reads of a run, as a key: its steps' digest, folder and what it pinned and copied of its files, so a run whose revisions
 * a refresh moved (`pinPass` writes its record) is no run a partial record of its old items stands for.
 * @param run The run.
 */
const frozenKey = (run: Run) =>
  createHash('sha1')
    .update(
      JSON.stringify([
        run.stepsFiles,
        run.workflowDir,
        run.pinned,
        run.workflowFiles,
        run.carriedFiles,
        run.frozenHome,
        run.homeFiles,
        run.createdAt,
      ]),
    )
    .digest('hex');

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
 * What one run gives the stats: its facts; whether a journal of it did not read (`unreadable`); and whether they may be kept
 * (`keeps`): its workflow is frozen on its record, every task of every try had settled, and every journal read: its facts are final,
 * and recorded. `freezes` says what it froze (`facts.frozen`) is fixed for good: its workflow is frozen on its record, so its steps and
 * their rendered skills do not change while it goes on. Null for a run that gives nothing: its record is gone or does not read, or its
 * frozen steps do not read.
 */
type RunRead = {
  id: string;
  facts: RunFacts;
  labels: Labels;
  unreadable: boolean;
  keeps: boolean;
  freezes: boolean;
  frozenKey?: string;
} | null;

/**
 * How `stats` reads: `verify`, which reads each run a record answers from its journals too and fails where the two differ
 * (`WF_VERIFY_REST=1`); and `series`, the memo the system's health reads the series' days through (`seriesHealth`).
 */
export type StatsOptions = { verify?: boolean; series?: SeriesMemo };

/** A line said on the process's stderr. */
const sayOnStderr = (line: string) => process.stderr.write(`${line}\n`);

/**
 * What `run` gives the stats (`RunRead`). Fails with what a read of it failed with but a journal that does not read. A run whose steps do
 * not read, an unfrozen folder or the steps it froze, gives nothing, and says why on `said`, as a record that does not read is said.
 */
export const factsRead = Effect.fnUntraced(function* (
  e: Engine,
  run: Run,
  said: (line: string) => void = sayOnStderr,
  overFor = false,
  frozenBefore?: { frozen: RunFrozen; key: string },
) {
  const home = yield* StoreRoot;
  const frozenSteps = yield* stepsOrWhy(run);
  if ('unloaded' in frozenSteps) {
    said(`left out: run ${run.id}'s steps do not read: ${frozenSteps.unloaded}`);
    return null;
  }
  const { steps } = frozenSteps;
  const key = frozenKey(run);
  const frozen = frozenBefore?.key === key ? frozenBefore.frozen : frozenRun(home, run, steps);
  const read = yield* Effect.exit(runFacts(e, run, steps, overFor));
  if (Exit.isSuccess(read)) {
    const { tries, runs, settled } = read.value;
    return {
      id: run.id,
      facts: { frozen, tries, runs },
      labels: run.labels ?? {},
      unreadable: false,
      keeps: settled && run.stepsFiles !== undefined,
      freezes: run.stepsFiles !== undefined,
      frozenKey: key,
    } satisfies RunRead;
  }
  if (unreadableJournal(Cause.squash(read.cause)) === undefined) return yield* Effect.failCause(read.cause);
  return {
    id: run.id,
    facts: { frozen, tries: [], runs: [] },
    labels: run.labels ?? {},
    unreadable: true,
    keeps: false,
    freezes: run.stepsFiles !== undefined,
    frozenKey: key,
  } satisfies RunRead;
});

/**
 * What the run `id` gives the stats (`factsRead`), off its record read now, a record that does not read said on `said` as the store's
 * list says it.
 */
const runRead = Effect.fnUntraced(function* (
  e: Engine,
  id: string,
  said: (line: string) => void,
  overFor: boolean,
  frozenBefore?: { frozen: RunFrozen; key: string },
) {
  const read = yield* Effect.result((yield* RunDoor).runs.read(RunId.read(id)));
  if (Result.isSuccess(read)) return yield* factsRead(e, read.success, said, overFor, frozenBefore);
  if (read.failure instanceof Invalid) said(`left out: ${read.failure.message}`);
  else if (!(read.failure instanceof Missing)) return yield* Effect.fail(read.failure);
  return null;
});

/**
 * The run's facts, one run as the stats read it: from its record where one stands under `stamp` (`statsSourceOf`), the record with its
 * merge read again now (`mergedNow`) where the run finished unmerged, else from its journals (`runRead`), after which its facts are
 * recorded if final, and a record the run no longer stands under is deleted. Under `verify` a run a record answers is read from its
 * journals too, and the two must be the same record.
 * @param e The engine, each task viewed once.
 * @param id The run's id.
 * @param stamp The stamp of its files now.
 * @param mine What the keyspace holds at its record's key, whatever its text reads as: a rewrite expects its revision.
 * @param git What reads where the run's branches stand, off the tick's last reading.
 * @param verify Whether to read a run a record answers afresh too.
 * @param said Where a record of the run that does not read is said.
 * @param overFor Whether the run's status says it is finished, so a task it never filed is no task to wait for: asked only where the run
 *   is read.
 */
export const runStatsOf = Effect.fnUntraced(function* (
  e: Engine,
  id: string,
  stamp: string,
  mine: StatsHeld | undefined,
  git: BranchReader,
  verify: boolean,
  said: (line: string) => void,
  overFor: Effect.Effect<boolean, never, StoreRoot>,
) {
  const held = mine?.record ?? null;
  const source = statsSourceOf(held === null ? null : heldOf(held), stamp, RUN_STATS_VERSION);
  const answered =
    mine === undefined || held === null || source === 'read'
      ? null
      : yield* answeredFrom(e, id, stamp, { ...mine, record: held }, source, git, verify, overFor);
  if (answered !== null)
    return {
      id,
      facts: factsOfRecord(id, answered),
      labels: answered.labels,
      unreadable: false,
      keeps: true,
      freezes: true,
    } satisfies RunRead;
  const frozenBefore =
    held !== null && isPartial(held) ? { frozen: factsOfRecord(id, held).frozen, key: partialKeyOf(held) ?? '' } : undefined;
  const read = yield* runRead(e, id, said, yield* overFor, frozenBefore);
  const record =
    read === null
      ? null
      : read.keeps
        ? recordOf(stamp, read.facts, read.labels)
        : read.freezes
          ? partialOf(read.facts.frozen, read.frozenKey ?? '', read.labels)
          : null;
  if (record !== null || mine !== undefined) yield* runStatsWritten(id, record, mine);
  return read;
});

/**
 * What a standing record answers of a run (`source`: the record, or the record with its merge read again), null where it cannot be
 * answered and the run is read from its journals; a record whose merge is read as merged is written so, and under `verify` the run is read
 * from its journals too and must give the same record.
 */
const answeredFrom = Effect.fnUntraced(function* (
  e: Engine,
  id: string,
  stamp: string,
  mine: StatsRecordHeld,
  source: 'record' | 'recordMergedNow',
  git: BranchReader,
  verify: boolean,
  overFor: Effect.Effect<boolean, never, StoreRoot>,
) {
  const answered = source === 'record' ? mine.record : yield* mergedNow(id, mine.record, git);
  if (answered === null) return null;
  if (verify) {
    const fresh = yield* runRead(e, id, () => {}, yield* overFor);
    if (fresh === null || !fresh.keeps || JSON.stringify(recordOf(stamp, fresh.facts, fresh.labels)) !== JSON.stringify(answered))
      throw new Error(
        `the stats of the run ${id} are not what a read of its journals gives: its record answered it under a stamp that does not cover an input of its facts`,
      );
  }
  if (source === 'recordMergedNow' && answered.runs.every((r) => r.merged === true)) yield* runStatsWritten(id, answered, mine);
  return answered;
});

/**
 * A run's record with its merge read again now, off the tick's last reading of its branches (`mergedRun`): a person's merge writes no
 * record of the run. Null where the run or its frozen steps do not read, and it is read from its journals.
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
 * Every run of the store as it gives the stats, in id order, each by `runStatsOf`: the store stamped before any run is read, so a change
 * after it is read as changed on the next call, and each run's stats record read by its key as the loop reaches that run, never every
 * record at once.
 */
const recordReads = Effect.fnUntraced(function* (e: Engine, verify: boolean) {
  const stamps = yield* (yield* RunDoor).runs.stamps();
  const statuses = yield* Effect.cached(runStatusesHeld());
  const git = standingReader(yield* standingSnapshot());
  const reads: RunRead[] = [];
  for (const [id, stamp] of [...stamps].sort(([a], [b]) => a.localeCompare(b))) {
    const finished = Effect.map(statuses, (all) => all.get(id)?.record.status.state === 'finished');
    reads.push(yield* runStatsOf(e, id, stamp, yield* runStatsHeldOf(id), git, verify, sayOnStderr, finished));
  }
  return reads;
});

/**
 * The stats of every run in the store for `query`, as of `now` (`statsOf`), over `e` viewed once, each run's facts by `recordReads`. A run
 * a journal of which does not read is left out of the facts and named in `unreadable`, and what it froze is still compared
 * (`frozenRun`); a run whose frozen steps do not read gives nothing; a record that does not read is left out, said on stderr. A selector
 * is judged on the labels each run's stats record keeps (`selectsLabels`), so no run's record is read for it.
 * The system's health is read over the days answered (`seriesHealth`).
 */
const statsOver = Effect.fnUntraced(function* (e: Engine, query: StatsQuery, now: Date, { verify = false, series }: StatsOptions) {
  const home = yield* StoreRoot;
  const facts: Facts = { tries: [], runs: [], frozen: [] };
  const unreadable: string[] = [];
  const selectors = query.selectors ?? [];
  const ids = new Set<string>();
  for (const read of yield* recordReads(e, verify)) {
    if (!read) continue;
    facts.frozen.push(read.facts.frozen);
    facts.tries.push(...read.facts.tries);
    facts.runs.push(...read.facts.runs);
    if (read.unreadable) unreadable.push(read.id);
    const { workflow, factory } = read.facts.frozen;
    if (selectors.length && selectsLabels(selectors, metadataLabels({ workflow, factory, labels: read.labels }))) ids.add(read.id);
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
 */
export const statsRun = Effect.fn('stats')(function* (query: StatsQuery, now: Date = new Date(), options: StatsOptions = {}) {
  const e = viewedOnce(yield* EngineService);
  return yield* statsOver(e, query, now, options);
});
