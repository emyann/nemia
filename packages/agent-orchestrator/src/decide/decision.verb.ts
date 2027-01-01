/**
 * A run's decision, the one read model of what a person decides about a run (`decisionRead`, `runDecision`): what
 * `GET /api/runs/:runId/decision` serves as objects' `RunDecision` and `nemia decide` prints its screen off. Data, never lines: each
 * sentence in it is the package's own, without a screen's label. A verb, run with `runWith` over the engine, the place and the
 * store's root.
 */
import { Effect } from 'effect';
import type { Decidable, RunDecision } from 'objects';
import { PlaceService } from '../place/place.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { RunId } from '../record/record.model.ts';
import { isRepositoryRun, namesInOrder, type Run } from '../record/record.ts';
import { branchWord } from '../status/status.ts';
import { stepsReading, type StepsReading } from '../object/read.verb.ts';
import { partStops, stepStop } from '../step-stop/step-stop.verb.ts';
import { branchesToRead, countsLine, NO_RADIUS, lessonOf, resultBranchesOf } from '../branches/index.ts';
import { branchStandings, type BranchReader } from '../branches/branches.store.ts';
import { changesOf, type BranchChanges } from '../branches/changes.store.ts';
import { mergesRead } from '../branches/merges.verb.ts';
import type { Collisions } from '../collide/collide.ts';
import { totalOf, usedOf } from '../resource/index.ts';
import { workFolderOf } from '../resource/files.store.ts';
import { filesNamed } from '../step-files/step-files.ts';
import { namedRead } from '../file-before/file-before.verb.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { cardTexts } from '../store-files/run-files.store.ts';
import { askedQuestions, numberedQuestions } from '../question/index.ts';
import { decidedOf, type Decided } from './decide.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { showingSteps } from '../gate-files/answers.verb.ts';
import { bareSkillOf } from '../keys/index.ts';
import { skillsOfferedOf } from '../stats/index.ts';
import { namesIn, unloadedNamedOf, unloadedSaid } from '../skills/index.ts';
import { loadedSkillsOf } from '../skills/loaded.verb.ts';

/** How many lines of one file's check-affecting diff a decision carries. `nemia decide` prints them all, off the place's whole diff. */
export const DIFF_LINES = 400;

/**
 * What a read of a run's decision gives: the run as the store has it, the decision (`RunDecision`); the package's whole reading of the
 * run (`Decided`), where the decision read it — a run running, held by the cap, or decidable — and what each branch read changed
 * (`touched`, with the diffs of the files `sensitive` names) and what each result branch the run awaits changed (`results`), each as the
 * place said it, for a screen that prints them whole.
 */
export type DecisionRead = { run: Run; decision: RunDecision; decided?: Decided; touched: BranchChanges[]; results: BranchChanges[] };

/** How a decision is read: the globs whose changed files' diffs it carries, the check-affecting ones by default. */
export type DecisionHow = { sensitive?: readonly string[] };

/**
 * A diff `git diff` gave for several files, one entry per file, each cut to `DIFF_LINES`, with the lines its hunks add and remove counted
 * whole. Named for a person — `from → to` for a rename — off the file's own header lines, before its first hunk.
 * @param diff The text `git diff` gave, every file's header and hunks.
 */
export function diffFiles(diff: string) {
  const files: string[][] = [];
  for (const line of diff.replace(/\n$/, '').split('\n')) {
    const last = files.at(-1);
    if (line.startsWith('diff --git ') || last === undefined) files.push([line]);
    else last.push(line);
  }
  return files.map((lines) => {
    const first = lines.findIndex((line) => line.startsWith('@@'));
    const hunks = first < 0 ? [] : lines.slice(first);
    const counted = (sign: string) => hunks.filter((line) => line.startsWith(sign)).length;
    return {
      path: diffPath(lines),
      lines: lines.slice(0, DIFF_LINES),
      cut: Math.max(0, lines.length - DIFF_LINES),
      added: counted('+'),
      removed: counted('-'),
    };
  });
}

/**
 * The path one file's diff is about, off its header lines: `from → to` for a rename, else the `+++` side, else the `---` side. A binary
 * file or a mode change has neither: its `diff --git a/<path> b/<path>` line, whose two halves are the same path, names it.
 */
function diffPath(lines: readonly string[]) {
  const hunk = lines.findIndex((line) => line.startsWith('@@'));
  const head = hunk < 0 ? lines : lines.slice(0, hunk);
  const after = (prefix: string) =>
    head
      .find((line) => line.startsWith(prefix))
      ?.slice(prefix.length)
      .replace(/\t$/, '');
  const [from, to] = [after('rename from '), after('rename to ')];
  if (from && to) return `${from} → ${to}`;
  for (const [prefix, side] of [
    ['+++ ', 'b/'],
    ['--- ', 'a/'],
  ] as const) {
    const named = after(prefix);
    if (named && named !== '/dev/null') return named.startsWith(side) ? named.slice(side.length) : named;
  }
  const both = (head[0] ?? '').slice('diff --git '.length);
  const half = (both.length - 1) / 2;
  return Number.isInteger(half) && both.slice(2, half) === both.slice(half + 3) ? both.slice(2, half) : both;
}

/** A branch's check-affecting diff, off what the place gave (`BranchChanges.inFull`): an error, none, or the files. */
function sensitiveOf({ branch, inFull }: BranchChanges) {
  if (typeof inFull !== 'string') return { branch, files: [], error: inFull.error };
  return { branch, files: inFull.trim() ? diffFiles(inFull) : [], error: null };
}

/** A run whose decision is not read, and why, in the board's words (`unjudged`) and in a reader's own (`saidBy`). */
export type DecisionUnjudged = { run: Run; unjudged: string; saidBy: (by: string) => string };

/** A run's decision, or why it is not read: what `decisionRead` answers, as one type. */
const answered = (read: DecisionRead | DecisionUnjudged) => read;

/**
 * A run's decision, in one order, off its one reading (`stepsReading`): the judgement the run object, the runs list and the tick's informer
 * read, where its branches stand as the tick's last pass read them (`standing.json`), never git asked now. A run whose unfrozen folder or a
 * task journal of which does not read is answered unjudged (`DecisionUnjudged`), as its object is, called off or not. Called off is
 * `nothing`. Then the runs it waits on and is held until, as the judgement read them: a run whose roots wait on runs that have not
 * succeeded or been released is `waiting` — with its hold beside it — and one a person holds is `holding`, with what is in flight
 * (`decided`). Else the run is
 * decided (`decidedOf`). A run the cap on runs in flight holds is `running` with its slot (its `WF_MAX_RUNS` before any pass is `env`'s),
 * as is a run still running with nobody waited on. A run whose branches are already on its base is `nothing`. Else what there is to
 * decide (`Decidable`), with the branches read: the ones the run awaits, or the result steps' while
 * a run still running has a step waiting on you, and every branch a step worked on when no terminal step has one (`branchesToRead`), never
 * the base branch of a run that cut worktrees, each read from the run's place on this read (`changesOf`). What the place could not say is
 * an `error` on its entry, never a failed read. What stops each step waiting on you is a blocker for each check that did not pass, off the
 * same reading (`blockers`). A folder run has no repository to ask, and a run that worked on its base branch itself no
 * standings. Beside them, the files each step waiting on you named (`filesWaiting`) and the questions it asks now (`questionsWaiting`).
 *
 * Fails with `NotFound` for a run the store does not have.
 */
export const decisionRead = Effect.fn('decisionRead')(function* (id: string, how: DecisionHow = {}) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const at = yield* stepsReading(run);
  if ('unjudged' in at) return answered({ run, unjudged: at.unjudged, saidBy: at.saidBy });
  if (run.cancelledAt)
    return answered({ run, decision: { nothing: `cancelled at ${run.cancelledAt} — nothing to decide` }, touched: [], results: [] });
  return answered(yield* decisionOf(at, how));
});

/**
 * What stops the run's steps: a blocker for each check that did not pass of each step waiting on you, one for each step that stops for
 * itself, and one for each stopped part of a join; nothing where none is stopped.
 */
const blockersOf = (at: StepsReading) => {
  const { steps, checks } = at;
  const blockers = steps.flatMap(({ name: step }) => {
    const own = stepStop(at.judged, step);
    return [
      ...(checks.get(step) ?? []).flatMap(({ name, blocker }) => (blocker?.pressable ? [{ step, check: name, blocker }] : [])),
      ...(own === undefined ? [] : [{ step, blocker: own }]),
      ...partStops(at.run, step).map(({ part, blocker }) => ({ step, part, blocker })),
    ];
  });
  return blockers.length ? { blockers } : {};
};

/** The files of each gate waiting on a person, then those of each that held nothing and still takes a no to one it shows. */
const gateFilesOf = Effect.fnUntraced(function* (run: Run, decided: Decided, waiting: readonly string[]) {
  const showing = (yield* showingSteps(run, decided.steps)).map((step) => step.name);
  return [...new Set([...waiting, ...showing])].flatMap((step) => {
    const files = decided.gateFiles[step];
    return files === undefined ? [] : [{ step, files }];
  });
});

/** A run's decision off its one reading (`decisionRead`, which reads it). */
const decisionOf = Effect.fnUntraced(function* (at: StepsReading, how: DecisionHow) {
  const { run, judged, git } = at;
  const none = { run, touched: [], results: [] };
  const { waiting, holding } = judged;
  if (waiting) return { decision: { waiting, ...(holding ? { holding } : {}) }, ...none } satisfies DecisionRead;
  const decided = yield* decidedOf(at);
  if (holding) return { decision: { holding }, decided, ...none } satisfies DecisionRead;
  const gateFiles = yield* gateFilesOf(run, decided, judged.waitingOnYou);
  const shown = gateFiles.length ? { gateFiles } : {};
  if (decided.held) return { decision: { running: true, held: decided.held, ...shown }, decided, ...none } satisfies DecisionRead;
  if (judged.status === 'running' && !judged.waitingOnYou.length)
    return { decision: { running: true, ...shown }, decided, ...none } satisfies DecisionRead;
  const d = decided.decision;
  if (d.kind === 'merged')
    return { decision: { nothing: mergedWords(run, judged.status, d.branches) }, decided, ...none } satisfies DecisionRead;
  const steps = decided.steps;
  const collisions = decided.collisions ?? null;
  const read = yield* branchesOf(run, git, steps, decided, d.kind === 'awaiting' ? d.branches : undefined, collisions, how);
  const touched = read.touched.map(({ branch, radius }) => ({ branch, radius }));
  const filed = Object.keys(run.steps).filter((name) => run.steps[name]?.taskId);
  const questions = questionsWaiting(decided, judged.waitingOnYou);
  const asks = judged.waitingOnYou.flatMap((step) => {
    const asked = judged.asking.get(step)?.asks ?? [];
    return asked.length ? [{ step, asks: asked }] : [];
  });
  const changes = judged.waitingOnYou.flatMap((step) => (decided.changes[step] ? [{ step, changes: decided.changes[step] }] : []));
  const home = yield* StoreRoot;
  const files = yield* filesWaiting(home, run, decided, judged.waitingOnYou);
  const loaded = skillsDecided(home, at, decided);
  const decision: Decidable = {
    standings: read.standings,
    touched,
    lesson: lessonOf(touched),
    sensitive: read.touched.map(sensitiveOf),
    used: Object.fromEntries(filed.map((name) => [name, usedOf(decided.used[name], steps.find((s) => s.name === name)?.context)])),
    total: totalOf(
      steps,
      filed.map((name) => [name, decided.used[name]] as const),
    ),
    cost: decided.runCostSaid,
    overBudget: decided.overBudgetLine ?? null,
    ...loaded,
    ...blockersOf(at),
    commands: decided.commands,
    awaiting: d.kind === 'awaiting' ? { branches: d.branches, direct: d.direct } : null,
    collisions,
    ...(files.length ? { files } : {}),
    ...(questions.length ? { questions } : {}),
    ...(asks.length ? { asks } : {}),
    ...(changes.length ? { changes } : {}),
    ...shown,
  };
  return { run, decision, decided, touched: read.touched, results: read.results } satisfies DecisionRead;
});

/**
 * The skills the run's sessions loaded, a row for each step, try and skill in the run's step order, each with where it was held, and the
 * skills the run's brief and its cards name (`namesIn`) among those its sessions were offered or its steps name that none loaded
 * (`unloadedNamedOf`): the line saying so, or null.
 * @param home The store's root.
 * @param at The run's one reading, whose views say what each session was offered.
 * @param decided The run's decision's facts: its steps and their timeline.
 */
function skillsDecided(home: string, at: StepsReading, decided: Decided) {
  const { run } = at;
  const skills = decided.steps.flatMap((step) => {
    const tries = decided.timeline.steps[step.name] ?? [];
    const origins = loadedSkillsOf(
      home,
      run,
      step,
      tries.map((t) => t.skills),
    );
    return tries.flatMap((t, i) => (origins[i] ?? []).map((row) => ({ step: step.name, try: t.try, ...row })));
  });
  const candidates = [
    ...new Set([
      ...[...at.views.values()].flatMap((view) => skillsOfferedOf(view, []) ?? []),
      ...decided.steps.flatMap((s) => (s.skills ?? []).map(bareSkillOf)),
    ]),
  ];
  const missed = unloadedNamedOf(
    namesIn([run.brief, ...cardTexts(home, run)].join('\n'), candidates),
    candidates,
    skills.map((r) => r.skill),
  );
  return { skills, unloaded: missed.length ? { skills: [...missed], said: unloadedSaid(missed) } : null };
}

/**
 * The files each step of `waiting`, the steps waiting on a person, named in its current closeout, each with its sentence, its pair, and
 * its state where its bytes are gone, as the read of its step gives them (`namedRead`). A step that named none is left out.
 */
const filesWaiting = Effect.fnUntraced(function* (home: string, run: Run, decided: Decided, waiting: readonly string[]) {
  const found = yield* Effect.forEach(waiting, (step) => {
    const said = decided.closeouts[step];
    const named = said && !('error' in said) ? [filesNamed(artifactsDir(home, run, step), said, workFolderOf(run, step))] : [];
    return Effect.map(namedRead(run, step, named), ([files = []]) => ({
      step,
      files: files.map(({ path: file, relativePath, says, before, beforeOf, ...known }) => ({
        path: file,
        ...(relativePath === undefined ? {} : { relativePath }),
        ...('state' in known && !('url' in known) ? { state: known.state } : {}),
        ...(says === undefined ? {} : { says }),
        ...(before === undefined ? {} : { before }),
        ...(beforeOf === undefined ? {} : { beforeOf }),
      })),
    }));
  });
  return found.filter(({ files }) => files.length > 0);
});

/**
 * The questions each step of `waiting`, the steps waiting on a person, asks in its current closeout, numbered as `nemia decide` prints them
 * (`numberedQuestions`): what `answers` to its approval or its next try names back. A step that asks none is left out.
 */
const questionsWaiting = (decided: Decided, waiting: readonly string[]) =>
  waiting.flatMap((step) => {
    const questions = numberedQuestions(
      askedQuestions(
        decided.steps.find((s) => s.name === step),
        decided.closeouts[step],
      ),
    );
    return questions.length ? [{ step, questions }] : [];
  });

/**
 * A run's decision as the api serves it (`decisionRead`), or why it is not judged, in the words the board says it with: its unfrozen
 * workflow folder that does not load, or a task's journal the runtime left out.
 */
export const runDecision = Effect.fn('runDecision')(function* (id: string, how: DecisionHow = {}) {
  const read = yield* decisionRead(id, how);
  const answer: { decision: RunDecision } | { unjudged: string } =
    'unjudged' in read ? { unjudged: read.unjudged } : { decision: read.decision };
  return answer;
});

/** What a run whose branches are already on its base says: its status and the branches merged. */
const mergedWords = (run: Run, status: string, branches: readonly string[]) =>
  `${status} — ${branches.join(', ')} merged into ${run.branch}`;

/** What `branch` changed among `changes`, which `changesOf` gives for each branch it was asked: thrown, naming it, where none. */
function changeOf(changes: readonly BranchChanges[], branch: string) {
  const change = changes.find((c) => c.branch === branch);
  if (change === undefined) throw new Error(`\`changesOf\` gave nothing for the branch ${branch}, which it was asked to read.`);
  return change;
}

/**
 * What each branch to read changed (`branchesToRead`, in the order the run's steps run, `namesInOrder`), what each branch the run awaits
 * changed, and where each result branch stands against the base (`Standing`), all off one read of the place (`changesOf`). Whether each
 * branch ahead merges onto the base is the decision's own trial at a decision (`collisions`), and a trial merge (`mergesRead`) at any
 * other.
 */
const branchesOf = Effect.fnUntraced(function* (
  run: Run,
  git: BranchReader,
  steps: Parameters<typeof resultBranchesOf>[1],
  decided: Decided,
  awaiting: string[] | undefined,
  collisions: Collisions | null,
  how: DecisionHow,
) {
  if (!isRepositoryRun(run)) return { touched: [], results: [], standings: [] };
  const place = yield* PlaceService;
  const filed = yield* factoryOrNone(run.factory).pipe(Effect.orElseSucceed(() => undefined));
  const radiusOf = filed?.radius ?? NO_RADIUS;
  const results = resultBranchesOf(run, steps);
  const branches = awaiting ?? results;
  const toRead = branchesToRead(
    branches,
    namesInOrder(run, decided.steps).map((name) => run.steps[name]?.branch),
    run.isolate ? run.branch : undefined,
  );
  const changes = yield* changesOf(place, run, [...toRead, ...branches, ...(run.isolate ? results : [])], radiusOf, how.sensitive);
  const touched = toRead.map((branch) => changeOf(changes, branch));
  const read = branches.map((branch) => changeOf(changes, branch));
  if (!run.isolate) return { touched, results: read, standings: [] };
  const stands = branchStandings(run, results, git);
  const merges = collisions
    ? Object.fromEntries(collisions.base.map(({ branch, ...merge }) => [branch, merge]))
    : yield* mergesRead(
        run.id,
        stands.filter((s) => s.where === 'ahead').map((s) => s.branch),
      );
  const standings = stands.map((s) => ({
    ...s,
    said: branchWord(run, s),
    stat: statOf(changeOf(changes, s.branch).radius),
    merge: s.where === 'ahead' ? (merges[s.branch] ?? null) : null,
  }));
  return { touched, results: read, standings };
});

/** How much a branch changed, in `nemia decide`'s words (`countsLine`), or the sentence saying it is not known; null for nothing. */
const statOf = (radius: BranchChanges['radius']) => ('error' in radius ? radius.error : countsLine(radius));
