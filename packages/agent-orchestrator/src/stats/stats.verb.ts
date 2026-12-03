/**
 * `nemia stats` (`statsRun`): the flow numbers of every run in the store (`statsOf`), off each run's record and the engine's view of every
 * task of every try, each viewed once, the calls each session was refused, the skills it loaded and the files it touched read off the
 * same views (`deniedCallsOf`, `skillsLoadedOf`, `filesTouchedOf`), each try's counts read off its own task's closeout (`taskCloseout`),
 * and the rules and paths each step's skills declare read off their frozen copies (`renderedSkillRules`, `renderedSkillApplies`, and
 * the run's frozen home's `homeSkillApplies`): no
 * session's log nor transcript, and no skill of the checkout. A verb, reaching the runtime through the client (`runtime-client.ts`):
 * an Effect program that requires the engine as a service (`EngineService`), run by a caller with `runWith`. It writes nothing. It keeps
 * nothing between
 * calls but in the memo a caller hands it (`StatsMemo`): each finished run's facts, while its inputs stand.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { addedFolderReadsOf } from 'agent-runtime/vocabulary';
import { Cause, Effect, Exit, Result } from 'effect';
import { EngineService, denialText, over, unreadableJournal, type Engine, type TaskView } from '../runtime-client.ts';
import { refusedCheck, type Run } from '../record/record.ts';
import { attemptVerdict } from '../check/index.ts';
import { Invalid, Missing } from '../refusal/refusal.ts';
import type { StepSpec } from '../step/step.ts';
import { timeline } from '../timeline/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { stepsOrWhy } from '../steps/steps.verb.ts';
import { closeoutReader, everyTryOf, taskCloseout, taskPhasesRead, viewedOnce } from '../views/views.verb.ts';
import { standingsOf, type BranchReader } from '../branches/branches.store.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { phaseOfView } from '../views/views-words.ts';
import { tryMemoryOf } from '../out-of-memory/index.ts';
import { agentFilesDir, renderedSkillApplies, renderedSkillRules, renderedSkillVersions } from '../agents/agents.store.ts';
import { pluginOf, skillTurnCost } from '../agents/agents.ts';
import { homeFilesDir, homeSkillApplies } from '../frozen/frozen.store.ts';
import { DEFAULT_HARNESS, declarationOf } from '../harness/harness.ts';
import { bareSkillOf } from '../keys/index.ts';
import { followedFeed } from '../rest/rest.verb.ts';
import type { SeriesMemo } from '../series/series.ts';
import { seriesHealth } from '../series/series.store.ts';
import { ungrantedOf } from '../role/ungranted.verb.ts';
import { dayOf, factsOf, keysOf, statsOf, type Facts, type RunFact, type StatsQuery, type TryFact } from './stats.ts';
import { frozenOf, type RunFrozen } from './marks.ts';
import { deniedCallsOf, filesTouchedOf, skillsLoadedOf, skillsOfferedOf } from './discipline.ts';
import { selectedRuns } from '../labels/labels.ts';
import type { Selectors } from '../watch/selector.ts';
import { StoreRoot } from '../config/root.store.ts';

/**
 * How a check's task ended (`CheckVerdict`): passed, refused (its exit code a verdict, `attemptVerdict`, and non-zero, `refusedCheck`), or
 * unfinished.
 */
function verdictOf(view: TaskView | undefined) {
  const phase = phaseOfView(view);
  if (phase === 'succeeded') return 'passed';
  const verdict = attemptVerdict(view?.state.attempts.at(-1));
  return refusedCheck(phase, verdict === 'unfinished' ? undefined : verdict) ? 'refused' : 'unfinished';
}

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
 * What `skill` costs a session of `step`, off the copy of its SKILL.md the run froze: the step's own plugin's, then its factory home's
 * (`run.homeFiles`), then the run's repository and each folder it mounted, read now, the description and `when_to_use` cut at
 * what the step's
 * harness caps one skill's listing at (`skillListing`). Null where none holds it.
 * @param home The store's root.
 * @param run The run.
 * @param step The step whose session was offered the skill.
 * @param skill The skill, as the step writes it.
 */
function skillCostOf(home: string, run: Run, step: StepSpec, skill: string) {
  const bare = bareSkillOf(skill);
  const under = step.agent === undefined ? [] : [path.join(agentFilesDir(home, run, step.name), pluginOf(step.agent.name), 'skills')];
  const folders = [
    ...(run.homeFiles === undefined ? [] : [homeFilesDir(home, run, run.homeFiles)]),
    ...(run.repo === undefined ? [] : [run.repo]),
    ...(run.mounts ?? []).map((m) => m.path),
  ];
  const own = addedFolderReadsOf(step.harness ?? DEFAULT_HARNESS)?.skills ?? [];
  for (const dir of [...under, ...folders.map((f) => path.join(f, ...own))]) {
    const file = path.join(dir, bare, 'SKILL.md');
    if (fs.existsSync(file))
      return skillTurnCost(bare, fs.readFileSync(file, 'utf8'), declarationOf(step.harness)?.skillListing?.descriptionChars);
  }
  return null;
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
 * tasks had settled, and its branches are not waiting on a merge: a person's merge writes no record, so what reads `merged: false`
 * is read again each call, and kept only once it is final. Rejects with what a view rejected with, a journal that does not read among it.
 */
const runFacts = Effect.fnUntraced(function* (e: Engine, run: Run, steps: StepSpec[]) {
  const home = yield* StoreRoot;
  const { views } = yield* taskPhasesRead(run).pipe(over(e));
  const everyTry = yield* everyTryOf(e, run, views);
  const merged = mergedRun(run, steps, standingReader(yield* standingSnapshot()));
  const homeApplies = homeSkillApplies(home, run);
  const settled = [...everyTry.values()].every((v) => Boolean(v.state.settled));
  const of = factsOf({
    run,
    steps,
    timeline: timeline(run, everyTry, steps),
    succeeded: (taskId) => phaseOfView(everyTry.get(taskId)) === 'succeeded',
    verdictOf: (taskId) => verdictOf(everyTry.get(taskId)),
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
  return { ...of, settled: settled && merged !== false };
});

/** One run's facts, as `statsOf` takes them: what it froze, and its tries and its run, none where a journal of it does not read. */
type RunFacts = { frozen: RunFrozen; tries: TryFact[]; runs: RunFact[] };

/**
 * What one run gives the stats: its facts; whether a journal of it did not read (`unreadable`); and whether they may be kept (`keeps`):
 * its workflow is frozen on its record, every task of every try had settled, and every journal read. Null for a run that gives nothing:
 * its record is gone or does not read, or its frozen steps do not read; such a run may be kept, as nothing.
 */
type RunRead = { id: string; facts: RunFacts; unreadable: boolean; keeps: boolean } | null;

/**
 * What a process keeps of each run's facts between calls of `stats`, in memory and nowhere else: for each run, what it gave (`RunRead`)
 * and the stamp of its files in the store it was read under (the Run door's `runs.stamps`); and `cursor`, where on the engine's feed the
 * memo has read to, since a task's journal appending takes its run out (`followedFeed`). A cache of a pure function, never a source of
 * truth: a fresh process starts with none and reads every run.
 */
export type StatsMemo = { cursor?: number; runs: Map<string, { stamp: string; read: RunRead }> };

/** A memo that holds nothing: what a serving process starts with. */
export const freshStatsMemo = () => ({ runs: new Map() }) satisfies StatsMemo as StatsMemo;

/**
 * How `stats` reads: `memo`, the memo it answers runs from and keeps them in, none by default, which reads every run; and `verify`, which
 * reads each run the memo answers afresh too and fails where the two differ (`WF_VERIFY_REST=1`); and `series`, the memo the system's
 * health reads the series' days through (`seriesHealth`).
 */
export type StatsOptions = { memo?: StatsMemo; verify?: boolean; series?: SeriesMemo };

/** A line said on the process's stderr. */
const sayOnStderr = (line: string) => process.stderr.write(`${line}\n`);

/**
 * What `run` gives the stats (`RunRead`). Fails with what a read of it failed with but a journal that does not read. A run whose unfrozen
 * folder does not load gives nothing, and says why on `said`, as a record that does not read is said.
 */
export const factsRead = Effect.fnUntraced(function* (e: Engine, run: Run, said: (line: string) => void = sayOnStderr) {
  const home = yield* StoreRoot;
  const frozenSteps = yield* stepsOrWhy(run);
  if ('unloaded' in frozenSteps) {
    said(`left out: run ${run.id}'s workflow does not load: ${frozenSteps.unloaded}`);
    return null;
  }
  const { steps } = frozenSteps;
  const frozen = frozenRun(home, run, steps);
  const read = yield* Effect.exit(runFacts(e, run, steps));
  if (Exit.isSuccess(read)) {
    const { tries, runs, settled } = read.value;
    return { id: run.id, facts: { frozen, tries, runs }, unreadable: false, keeps: settled && Boolean(run.workflow) } satisfies RunRead;
  }
  if (unreadableJournal(Cause.squash(read.cause)) === undefined) return yield* Effect.failCause(read.cause);
  return { id: run.id, facts: { frozen, tries: [], runs: [] }, unreadable: true, keeps: false } satisfies RunRead;
});

/**
 * What the run `id` gives the stats (`factsRead`), off its record read now, a record that does not read said on `said` as the store's
 * list says it.
 */
const runRead = Effect.fnUntraced(function* (e: Engine, id: string, said: (line: string) => void) {
  const read = yield* Effect.result((yield* RunDoor).runs.read(RunId.read(id)));
  if (Result.isSuccess(read)) return yield* factsRead(e, read.success, said);
  if (read.failure instanceof Invalid) said(`left out: ${read.failure.message}`);
  else if (!(read.failure instanceof Missing)) return yield* Effect.fail(read.failure);
  return null;
});

/**
 * Every run of the store as it gives the stats, read through `memo`: the memo brought up to the engine's feed and the store stamped
 * before any record is read, so a change between the two is read as changed on the next call. A run whose stamp is the one it was kept
 * under is answered from memory, and read afresh too under `verify`, which rejects where the two differ, naming the run. Any other run
 * is read, and kept where it may be (`RunRead`), the feed was read, and no other call has read it on past where this one read to. A run
 * gone from the stamps is gone from the memo; for an engine with no feed, nothing is answered from memory, nor kept.
 */
const memoReads = Effect.fnUntraced(function* (e: Engine, memo: StatsMemo, verify: boolean) {
  const fed = typeof e.feed === 'function' && (yield* followedFeed(e, memo));
  if (!fed) memo.runs.clear();
  const readTo = memo.cursor;
  const stamps = yield* (yield* RunDoor).runs.stamps();
  for (const id of memo.runs.keys()) if (!stamps.has(id)) memo.runs.delete(id);
  const reads: RunRead[] = [];
  for (const [id, stamp] of [...stamps].sort(([a], [b]) => a.localeCompare(b))) {
    const kept = memo.runs.get(id);
    if (kept?.stamp === stamp) {
      if (verify && !isDeepStrictEqual(yield* runRead(e, id, () => {}), kept.read))
        throw new Error(`the stats' memo answered the run ${id} unlike a read of it afresh: an input of its facts is not in its stamp`);
      reads.push(kept.read);
      continue;
    }
    memo.runs.delete(id);
    const read = yield* runRead(e, id, sayOnStderr);
    reads.push(read);
    if (fed && memo.cursor === readTo && (read === null || read.keeps)) memo.runs.set(id, { stamp, read });
  }
  return reads;
});

/** Every run in the store as the store lists it, each as it gives the stats (`factsRead`), read afresh. */
const listReads = Effect.fnUntraced(function* (e: Engine) {
  const reads: RunRead[] = [];
  for (const run of yield* (yield* RunDoor).runs.list()) reads.push(yield* factsRead(e, run));
  return reads;
});

/**
 * The stats of every run in the store for `query`, as of `now` (`statsOf`), over `e` viewed once, through `options.memo` where one is
 * handed (`memoReads`). A run a journal of which does not read is left out of the facts and named in `unreadable`, and what it froze is
 * still compared (`frozenRun`); a run whose frozen steps do not read gives nothing; a record that does not read is left out, said on
 * stderr. The system's health is read over the days answered (`seriesHealth`).
 */
const statsOver = Effect.fnUntraced(function* (e: Engine, query: StatsQuery, now: Date, { memo, verify = false, series }: StatsOptions) {
  const home = yield* StoreRoot;
  const facts: Facts = { tries: [], runs: [], frozen: [] };
  const unreadable: string[] = [];
  for (const read of memo ? yield* memoReads(e, memo, verify) : yield* listReads(e)) {
    if (!read) continue;
    facts.frozen.push(read.facts.frozen);
    facts.tries.push(...read.facts.tries);
    facts.runs.push(...read.facts.runs);
    if (read.unreadable) unreadable.push(read.id);
  }
  const taken = query.selectors?.length ? takenBy(yield* (yield* RunDoor).runs.list(), query.selectors) : undefined;
  const ungranted = yield* ungrantedOf.pipe(
    Effect.map((kept) => kept.map((one) => one.record)),
    Effect.orElseSucceed(() => []),
  );
  return statsOf(facts, query, now, unreadable, (from, to) => seriesHealth(home, from, to, series), taken, ungranted);
});

/**
 * Whether a run is one `selectors` takes, off the labels of every run the Run door lists (`selectedRuns`): read only where a selector was
 * given, since it reads every record the memo would not.
 */
function takenBy(listed: readonly Run[], selectors: Selectors) {
  const ids = new Set(selectedRuns(listed, selectors).map((run) => run.id));
  return ((run) => ids.has(run)) satisfies (run: string) => boolean;
}

/**
 * `nemia stats`: the flow numbers of every run in the store for `query`, as of `now`, through the memo `options` hands it, if any. Fails
 * with a refusal a read threw; dies of anything else.
 */
export const statsRun = Effect.fn('stats')(function* (query: StatsQuery, now: Date = new Date(), options: StatsOptions = {}) {
  const e = viewedOnce(yield* EngineService);
  return yield* statsOver(e, query, now, options);
});
