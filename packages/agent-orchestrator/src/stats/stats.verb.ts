/**
 * `nemia stats` (`statsRun`): the flow numbers of every run in the store (`statsOf`), each answered from the rows of its tries, checks
 * and own figures (`tries`, `checks`, `run_facts`, `rows.store.ts`), which the daemon's pass writes as each try settles and once the
 * run is over (`try-rows.verb.ts`). The read only reads: it opens no journal and writes nothing, so a run with no `run_facts` row is
 * not counted yet, and a person's labels are read where they live (`labels.of`), never from the rows. The facts a run gives are read
 * off the engine's view of every task of every try by the pass (`factsRead`): each viewed once, the calls each session was refused, the
 * skills it loaded and the files it touched read off the same views (`deniedCallsOf`, `skillsLoadedOf`, `filesTouchedOf`), each try's
 * counts read off its own task's closeout (`taskCloseout`), and the rules and paths each step's skills declare read off their frozen
 * copies (`renderedSkillRules`, `renderedSkillApplies`, and the run's frozen home's `homeSkillApplies`): no session's log nor
 * transcript, and no skill of the checkout. A verb: an Effect program that reads the stores, run by a caller with `runWith`. It keeps
 * nothing between calls in memory.
 */
import fs from 'node:fs';
import path from 'node:path';
import { addedFolderReadsOf } from 'agent-runtime/vocabulary';
import { Cause, Effect, Exit, Result } from 'effect';
import { denialText, over, unreadableJournal, type Engine, type TaskView } from '../runtime-client.ts';
import type { Run } from '../record/record.ts';
import { checkEndingOfView } from '../check/index.ts';
import { GIVEN_FOLDER, type StepSpec } from '../step/step.ts';
import { taskSpend } from '../status/status.ts';
import { clockAtEndOf, timeline, type RunClock } from '../timeline/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { stepsOrWhy } from '../steps/steps.verb.ts';
import { closeoutReader, everyTryOf, taskCloseout, taskPhasesRead } from '../views/views.verb.ts';
import { mergedOf, standingsOf, type BranchReader } from '../branches/branches.store.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { phaseOfView } from '../views/views-words.ts';
import { tryMemoryOf } from '../out-of-memory/index.ts';
import { renderedSkillApplies, renderedSkillRules, renderedSkillVersions } from '../agents/agents.store.ts';
import { pluginOf, skillTurnCost } from '../agents/agents.ts';
import { homeSkillApplies } from '../frozen/frozen.store.ts';
import { DEFAULT_HARNESS, declarationOf } from '../harness/harness.ts';
import { bareSkillOf, deniedApart } from '../keys/index.ts';
import type { SeriesMemo } from '../series/series.ts';
import { seriesHealth } from '../series/series.store.ts';
import { dayOf, factsOf, idleKeepsNot, keysOf, type RunFact, type StatsQuery, type TryFact } from './stats.ts';
import { statsViewOf } from './views.ts';
import { frozenOf, type RunFrozen } from './marks.ts';
import { deniedCallsOf, filesTouchedOf, refusedOf, skillsLoadedOf, skillsOfferedOf } from './discipline.ts';
import { metadataLabels, type Labels } from '../labels/labels.ts';
import { selectsLabels } from '../watch/selector.ts';
import { StoreRoot } from '../config/root.store.ts';
import { idleOver } from './idle.verb.ts';
import { sessionRowsRead, statsRowsRead } from './rows.store.ts';
import { frozenSkillAt, frozenSkillText, homeSkillAt, homeSkillText } from '../store-files/frozen-files.store.ts';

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
 * null for a run with no result branch, a folder run's among them, for one whose branches hold no work past its base (an intake), which
 * merged nothing, and where any of its branches was not read.
 * @param run The run.
 * @param steps Its steps.
 * @param git What reads the branches off the tick's last reading.
 */
export const mergedRun = (run: Run, steps: readonly StepSpec[], git: BranchReader) => {
  const standings = standingsOf(run, steps, git);
  if (!standings.length || standings.some((s) => s.where === 'unread')) return null;
  const on = standings.every((s) => s.where === 'on');
  return on && standings.every((s) => mergedOf(run, git)(s.branch) === 'unchanged') ? null : on;
};

/**
 * The folders of skills the store keeps for a session of `step`, in the order it finds them: its own plugin's, then the run's
 * dependencies'.
 */
const skillsKeptFor = (run: Run, step: StepSpec) => {
  const rendered = run.agentFiles?.[step.name];
  const dependencies = run.dependencyFiles;
  return [
    ...(step.agent === undefined || rendered === undefined
      ? []
      : [{ hex: rendered, folder: path.join(pluginOf(step.agent.name), 'skills') }]),
    ...(dependencies === undefined ? [] : ['skills', path.join(GIVEN_FOLDER, 'skills')].map((folder) => ({ hex: dependencies, folder }))),
  ];
};

/** The folder `step`'s harness reads skills from, by the names on the way to it from the folder a session starts in or beside. */
const skillsFolderOf = (step: StepSpec) => addedFolderReadsOf(step.harness ?? DEFAULT_HARNESS)?.skills ?? [];

/**
 * The SKILL.md of the skill of the bare name `bare` in the folders a session of `step` works in or beside: the run's repository, then
 * each folder it mounted, read now.
 */
const skillBesideOf = (run: Run, step: StepSpec, bare: string) => {
  const folders = [...(run.repo === undefined ? [] : [run.repo]), ...(run.volumes ?? []).map((m) => m.path)];
  return folders.map((f) => path.join(f, ...skillsFolderOf(step), bare, 'SKILL.md')).find((file) => fs.existsSync(file));
};

/**
 * The SKILL.md a session of `step` finds `skill` at, by name: the step's own plugin's copy, then the run's dependencies', then its
 * factory home's (`runHomeAt`), then the run's repository and each folder it mounted, read now. Undefined where none holds it.
 * @param home The store's root.
 * @param run The run.
 * @param step The step whose session was offered the skill.
 * @param skill The skill, as the step writes it.
 */
export const skillFolderOf = (home: string, run: Run, step: StepSpec, skill: string) =>
  frozenSkillAt(home, skillsKeptFor(run, step), bareSkillOf(skill)) ??
  homeSkillAt(home, run, skillsFolderOf(step), bareSkillOf(skill)) ??
  skillBesideOf(run, step, bareSkillOf(skill));

/** The text of that SKILL.md (`skillFolderOf`), undefined where none holds the skill. */
const skillTextOf = (home: string, run: Run, step: StepSpec, bare: string) => {
  const kept = frozenSkillText(home, skillsKeptFor(run, step), bare) ?? homeSkillText(home, run, skillsFolderOf(step), bare);
  const beside = kept === undefined ? skillBesideOf(run, step, bare) : undefined;
  return beside === undefined ? kept : fs.readFileSync(beside, 'utf8');
};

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
  const text = skillTextOf(home, run, step, bareSkillOf(skill));
  return text === undefined ? null : skillTurnCost(bareSkillOf(skill), text, declarationOf(step.harness)?.skillListing?.descriptionChars);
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
  const clock = clockAtEndOf(run, everyTry, steps);
  const of = factsOf({
    run,
    steps,
    timeline: timeline(run, everyTry, steps),
    succeeded: (taskId) => phaseOfView(everyTry.get(taskId)) === 'succeeded',
    verdictOf: (taskId) => checkEndingOfView(everyTry.get(taskId)),
    spendOf: (taskId) => {
      const view = everyTry.get(taskId);
      return phaseOfView(view) === 'unknown' ? undefined : taskSpend(view);
    },
    closeoutOf: closeoutReader(views, run, steps),
    refusedOf: (taskId) => refusedOf(everyTry.get(taskId), denialText),
    deniedCommandsOf: (taskId) =>
      deniedApart(deniedCallsOf(everyTry.get(taskId)) ?? []).denied.flatMap((d) =>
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
    endedOf: (taskId) => {
      const view = everyTry.get(taskId);
      return view?.state.settled ? (view.state.attempts.at(-1)?.endedAt ?? null) : null;
    },
    merged,
    clock,
    memoryOf: (taskId) => tryMemoryOf(everyTry.get(taskId)?.state.attempts ?? []),
  });
  const ended = of.runs.length > 0 || Boolean(run.cancelledAt) || overFor;
  const settled = [...everyTry.values()].every((v) => Boolean(v.state.settled) || (ended && v.state.filedAt === undefined));
  return { ...of, settled, clock };
});

/** One run's facts, as `statsOf` takes them: what it froze, and its tries and its run, none where a journal of it does not read. */
type RunFacts = { frozen: RunFrozen; tries: TryFact[]; runs: RunFact[] };

/**
 * What one run gives the stats (`factsRead`): its facts, whether a journal of it did not read (`unreadable`), its clock where its work
 * stopped (`clockAtEndOf`), null where a journal did not read, and whether they are final (`keeps`).
 */
type RunRead = { id: string; facts: RunFacts; unreadable: boolean; clock: RunClock | null; keeps: boolean };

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
    const { tries, runs, settled, clock } = read.value;
    return {
      id: run.id,
      facts: { frozen, tries, runs },
      unreadable: false,
      clock,
      keeps: settled && run.stepsFiles !== undefined,
    } satisfies RunRead;
  }
  if (unreadableJournal(Cause.squash(read.cause)) === undefined) return yield* Effect.failCause(read.cause);
  return { id: run.id, facts: { frozen, tries: [], runs: [] }, unreadable: true, clock: null, keeps: false } satisfies RunRead;
});

/**
 * The merge of a run finished unmerged, read again now off the tick's last reading of its branches (`mergedRun`): a person's merge writes
 * no record of the run. Null where the run or its frozen steps do not read, and the fact is then answered as it stands.
 */
const mergedNow = Effect.fnUntraced(function* (id: string, git: BranchReader) {
  const read = yield* Effect.result((yield* RunDoor).runs.read(RunId.read(id)));
  if (!Result.isSuccess(read)) return null;
  const steps = yield* stepsOrWhy(read.success);
  if ('unloaded' in steps) return null;
  return mergedRun(read.success, steps.steps, git);
});

/**
 * The stats of every run in the store for `query`, as of `now` (`statsOf`), each run's facts off its rows (`statsRowsRead`). A run whose
 * row says a journal of it did not read is left out of the facts and named in `unreadable`, and what it froze is still compared. A selector
 * is judged on the labels each run holds (`selectsLabels`). The long-lived sessions' rows are read for the views that answer them alone.
 * The system's health is read over the days answered (`seriesHealth`). The idle time is read off its own rows (`idleOver`), and no run's.
 */
const statsOver = Effect.fnUntraced(function* (query: StatsQuery, now: Date, { series }: StatsOptions) {
  const { view } = query;
  if (view === 'idle') {
    if (query.selectors?.length) return yield* Effect.fail(idleKeepsNot('selector', 'a label query'));
    return yield* idleOver(query, now);
  }
  const home = yield* StoreRoot;
  const { facts, unreadable } = yield* statsRowsRead();
  if (query.view === undefined || query.view === 'all' || query.view === 'steps')
    facts.sessions = yield* sessionRowsRead(query.from ?? null, query.to ?? now.toISOString().slice(0, 10));
  const selectors = query.selectors ?? [];
  const ids = new Set<string>();
  if (selectors.length) {
    const door = yield* RunDoor;
    for (const { run, workflow, factory } of facts.frozen) {
      const labels: Labels = yield* door.labels.of(RunId.read(run));
      if (selectsLabels(selectors, metadataLabels({ workflow, factory, labels }))) ids.add(run);
    }
  }
  if (facts.runs.some((r) => r.merged === false)) {
    const git = standingReader(yield* standingSnapshot());
    facts.runs = yield* Effect.forEach(facts.runs, (r) =>
      r.merged === false ? Effect.map(mergedNow(r.run, git), (merged) => ({ ...r, merged: merged ?? r.merged })) : Effect.succeed(r),
    );
  }
  const taken = selectors.length ? (((run: string) => ids.has(run)) satisfies (run: string) => boolean) : undefined;
  const reads = query.view === undefined || query.view === 'all' || query.view === 'overview' || query.view === 'factories';
  return statsViewOf(
    facts,
    { ...query, view },
    now,
    unreadable,
    reads ? (from, to) => seriesHealth(home, from, to, series) : undefined,
    taken,
  );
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
