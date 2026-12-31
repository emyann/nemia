/**
 * Forgetting a run that is over (`forgetRun`, `nemia delete runs`): it reads a run as `cancelRun` does, adopting what a pass
 * filed and never wrote
 * down (`tick/advance.verb.ts`), refuses by name before anything is touched, and removes through the place it is given. A
 * verb, reaching the runtime through the client (`runtime-client.ts`): an Effect program that requires the engine as a service
 * (`EngineService`), run with `runWith`. It never stops anything. `nemia delete runs` closes a task held open that waits for a
 * word, which runs
 * nothing and is settled as it signed: no pass reads the run again to close it.
 */
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { EngineService, over, tried, type Engine } from '../runtime-client.ts';
import type { StepSpec } from '../step/step.ts';
import { isRepositoryRun, namesInOrder, runTasks, type RepositoryRun, type Run } from '../record/record.ts';
import {
  branchFates,
  askOffLine,
  forgetRefusal,
  heldWorktree,
  idRefusal,
  inventoryUnread,
  runWorktrees,
  type AskName,
  type BranchFate,
  type ForgetHow,
  type Forgot,
} from './forget.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { UnloadedFolder } from '../steps/steps.ts';
import { PlaceService, readRunPlace, type RunPlaceRead } from '../place/place.store.ts';
import { sayFilled, unansweredWords, type Held } from '../place/place.ts';
import { resolved } from '../real-path/real-path.store.ts';
import { taskPhasesRead } from '../views/views.verb.ts';
import { thawed } from '../runs/kept-runs.store.ts';
import { readAndAdopt } from '../tick/run-adopt.verb.ts';
import { readersOf } from '../tick/told.verb.ts';
import { closeWaitingTasks } from '../tick/held.verb.ts';
import { whyOf } from '../pace/paced.verb.ts';
import { filesUnreadFixes } from '../fixes/index.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';
import { engineForgetting, forgetTasks } from './forgetting/forgetting.verb.ts';
import { forgettingOf, uncountedWords, type EngineForgetting } from './forgetting/forgetting.ts';
import { RunDoor, runsKept } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { productsFateOf, type ProductsFate } from 'objects';
import { toldTo } from '../store-files/products.verb.ts';
import { removeKeyed } from './keyed.verb.ts';
import { execTasks } from '../exec/exec.verb.ts';
import { ownInstallTasks } from '../workspace/index.ts';
import { runWorktreesReal, worktreeNames, worktreesStand } from '../store-files/run-files.store.ts';

/** A run's answer when nothing of its worktrees or branches was touched, afresh on each call. */
const nothing = () =>
  ({ removed: [], handedOff: [], gone: [], left: [], branches: [], files: [] }) satisfies Omit<Forgot, 'id' | 'kind'> as Omit<
    Forgot,
    'id' | 'kind'
  >;

/** A delete that keeps the run's files refused, since they could not all be listed: one kept with no row would be of nobody. */
const unlistedRefusal = (id: string, why: string) =>
  new Conflict({
    message: `the files of ${id} could not be listed, so none can be kept: ${why}. Make them readable and delete it again, or delete it with its files. Nothing was removed.`,
    details: { kind: 'Run', name: id, causes: [{ reason: 'Unreadable' }], remedies: filesUnreadFixes(id) },
  });

/** What `nemia delete runs` is left with once a run's record is read and what a pass filed and never wrote down is adopted onto it. */
type Forgetting = Effect.Success<ReturnType<typeof readForgetting>>;

/** What was done to a repository run's worktrees (`removeWorktrees`). */
type Worktrees = Pick<Forgot, 'removed' | 'handedOff' | 'gone' | 'left'>;

/**
 * Forget a run that is over — `nemia delete runs` — or say why not and touch nothing (`forgetRefusal`). It never stops
 * anything: calling a run off
 * is `cancel`, a decision of its own.
 *
 * Read as `cancel` reads a run: a check, a try, a round or a step a pass filed and never wrote down is adopted in memory, so it is in
 * flight too — on a cancelled run as well, which a pass that read it before the cancel may be filing now. A record with no frozen workflow
 * reads its folder, which may be gone: the run is then judged without its steps (`forgetRefusal`). Where the result stands against the
 * base branch is read only for a result not yet on the base: one git already has holds nothing.
 *
 * Asked to wait for its sessions (`onceSettled`), as a factory's delete does, a run with a task not settled is refused once its tasks held
 * open are closed: the transcripts a session leaves are known only when it has ended, and nobody reads them of a run already gone.
 *
 * Once nothing refuses, a task held open that waits for a word is closed, as no pass reads the run again to close it; one the engine
 * refuses to close, answered, settled or stopped since it was read, waits for nothing. A folder run's folders are under its own directory,
 * and go with its record: no worktree, no branch, and no git asked. A repository run goes in an order `nemia delete runs` can
 * finish when it is
 * interrupted and run again:
 *
 * 0. **What it left, read by its place** (`inventory`), before anything is written: its worktrees inside `worktrees/<id>` and the branches
 *    its place lists for it. An inventory refused or not heard is no answer, never an empty one: the run is refused in those words
 *    (`inventoryUnread`), and nothing is touched.
 * 1. **Its worktrees, through its place**: each the inventory lists (`runWorktrees`), by its real path, so the run's directory and the
 *    record's are read the same way (`resolved`). One whose directory is gone (`removable: 'gone'`) is pruned. What one holds uncommitted
 *    is committed first under its step's name by the place's `handoff` — a failed or stopped step's work lives only there — and what git
 *    ignores is not work. Then one `remove` of them all, never forced, which prunes git's list. A worktree the place will not remove —
 *    held, still dirty, on no branch with something a removal would leave on none (`heldWorktree`), or whose hand-off git refuses — is left
 *    as it is, and said why with the place's command for it (its `say`); so is one whose verb did not answer, and a directory in
 * `worktrees/<id>` git does not know. Then the run is `held`, and nothing else is removed, so its record is there for `nemia
 * delete runs` to find
 *    it by once a person has dealt with them.
 * 2. **Its branches**, as asked (`branchFates`): kept by default; deleted merged into the run's base branch, as the inventory read it —
 *    never one a hand-off just committed onto — or forced; through the place's `remove`.
 * 3. **Its record, its claim, its asks and its markers, then every file under `WF_ROOT` keyed by its id** (`removeKeyed`), but the files
 *    its steps produced where the delete keeps them (`products`), listed first so that each has its row: the keys in one
 *    transaction, so the run is never read without the cancellation it had, then the run's own directory. A pass halfway through the run
 *    writes nothing back (`rewriteRun`).
 * 4. **Its tasks, through the engine** (`forgetTasks`): every task its record names (`runTasks`, the adopted ones among them) was written
 *    down once nothing refused (the Run door's `forgetting`), before anything was removed, and the engine's `forget` removes each settled
 *    one's journal, feed lines and session files. A task just closed has not settled: it waits, with the marker, for the tick to forget it
 *    (`finishForgetting`), or for `nemia delete runs` again. A run `held` lifts its marker and forgets nothing: it is still listed.
 *
 * A run whose record is gone is normal: what is left under its id, its files, is removed and named — never a worktree, since nothing says
 * whose they are — and its tasks a marker names are forgotten; a run whose worktrees or branches are already gone says so. Refused before
 * anything is read, with exit code 2: an id that is not a name (`idRefusal`). Fails with a refusal a read threw; dies of anything else
 * (`tried`, `awaited`).
 */
export const forgetRun = Effect.fn('forget')(function* (id: string, how: ForgetHow = {}) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const fate = productsFateOf('Run', how.products ?? null);
  const refusedId = idRefusal(id);
  if (refusedId)
    return yield* Effect.fail(
      new Invalid({ message: refusedId, details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'name' }] } }),
    );
  const dir = path.join(home, 'worktrees', id);
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id)))) return yield* forgetMissing(id, dir, fate);
  const f = yield* readForgetting(e, id);
  const { run, steps, unfrozen } = f;
  const said = { id, repo: run.repo, base: run.branch, isolate: run.isolate, ...(unfrozen ? { unfrozen } : {}) };
  const asked = yield* PlaceService;
  const refusal = yield* refusalOf(id, f);
  if (refusal) {
    const refused: Forgot = { ...said, kind: 'refused', refusal, ...nothing() };
    return refused;
  }
  const read = isRepositoryRun(run) ? yield* tried(() => readRunPlace(run, asked, dir)) : undefined;
  if (isRepositoryRun(run) && read && !('inventory' in read)) {
    const unread: Forgot = { ...said, kind: 'refused', refusal: inventoryUnread('rm', id, run.repo, read), ...nothing() };
    return unread;
  }
  const place = read && 'inventory' in read ? read : undefined;
  const taskIds = yield* forgottenIds(e, run);
  if (how.onceSettled === true) {
    const ending = yield* sessionsEnding(e, f, taskIds);
    if (ending) return { ...said, kind: 'refused', refusal: ending, ...nothing() } satisfies Forgot;
  }
  yield* (yield* RunDoor).products
    .listWhole(RunId.read(id), toldTo(e))
    .pipe(Effect.catchCause((cause) => (fate === 'keep' ? Effect.fail(unlistedRefusal(id, whyOf(cause))) : Effect.void)));
  const products = { fate, ...(yield* (yield* RunDoor).products.counted(RunId.read(id))) };
  yield* (yield* RunDoor).forgetting.write(RunId.read(id), taskIds);
  yield* closeWaitingTasks(e, run, f.views);
  if (!isRepositoryRun(run) || !place) {
    const files = yield* removeKeyed(home, id, { names: Object.keys(run.steps), taskIds, fate });
    const folder: Forgot = {
      ...said,
      folder: true,
      kind: 'forgotten',
      ...nothing(),
      files,
      products,
      engine: yield* forgetTasks(id, taskIds),
    };
    return folder;
  }
  const worktrees = yield* tried(() => removeWorktrees(home, run, steps, place));
  if (worktrees.left.length) {
    yield* (yield* RunDoor).forgetting.lift(RunId.read(id));
    const held: Forgot = { ...said, kind: 'held', ...worktrees, branches: [], files: [] };
    return held;
  }
  const branches = yield* tried(() => deleteBranches(run, how, place, worktrees.handedOff));
  const files = yield* removeKeyed(home, id, { names: Object.keys(run.steps), taskIds, fate });
  const forgotten: Forgot = {
    ...said,
    kind: 'forgotten',
    ...worktrees,
    branches,
    files,
    products,
    engine: yield* forgetTasks(id, taskIds),
  };
  return forgotten;
});

/**
 * A run whose record is gone: what is left under its id removed and named, `worktrees/<id>` named as orphaned, never removed, with what
 * to do in the place's words (`orphans`), and the
 * engine's tasks a `nemia delete runs` cut short or left waiting wrote down (the Run door's `forgetting`) forgotten now (`forgetTasks`).
 */
const forgetMissing = Effect.fn('forgetMissing')(function* (id: string, dir: string, fate: ProductsFate) {
  const home = yield* StoreRoot;
  const taskIds = yield* (yield* RunDoor).forgetting.read(RunId.read(id));
  const files = yield* removeKeyed(home, id, { taskIds: taskIds ?? [], fate });
  const { declared } = yield* PlaceService;
  const left: Forgot['left'] = worktreesStand(home, id) ? [{ path: dir, orphaned: true, fix: declared.say.orphans }] : [];
  const engine = taskIds ? { engine: yield* forgetTasks(id, taskIds) } : {};
  const forgot: Forgot = { id, kind: 'missing', ...nothing(), files, left, ...engine };
  return forgot;
});

/**
 * A run's frozen steps, or, for a record whose steps do not read, an unfrozen folder or the steps it froze (`UnloadedFolder`), why
 * (`unfrozen`): whatever other refusal reading them fails with too, so the run is judged without its steps.
 */
const frozenSteps = (run: Run) =>
  stepsOf(run).pipe(
    Effect.map((steps) => ({ steps })),
    Effect.catch((err) => Effect.succeed({ unfrozen: err instanceof UnloadedFolder ? err.why : err.message })),
  ) satisfies Effect.Effect<{ steps?: StepSpec[]; unfrozen?: string }> as Effect.Effect<{ steps?: StepSpec[]; unfrozen?: string }>;

/**
 * Read the run `id` as `cancel` does: its record, its frozen steps (`frozenSteps`), the engine's view of its tasks, and its asks; then
 * every check, try, round and step a pass filed and never wrote down, adopted onto the record in memory.
 */
const readForgetting = Effect.fn('readForgetting')(function* (e: Engine, id: string) {
  const run = thawed(yield* (yield* RunDoor).runs.read(RunId.read(id)));
  const { steps, unfrozen } = yield* frozenSteps(run);
  if (!steps) {
    const { views } = yield* taskPhasesRead(run).pipe(over(e));
    const { asks, rounds } = yield* (yield* RunDoor).asks.read(RunId.read(id));
    const { phaseOf, signedOff: reader, asked, verdictOf, checkKillOf, spendOf } = readersOf(views, run, []);
    return { run, steps, unfrozen, views, phaseOf, asks, rounds, reader, asked, verdictOf, checkKillOf, spendOf };
  }
  const { read } = yield* readAndAdopt(e, run, { steps, unrecorded: true });
  const { views, phaseOf, signedOff: reader, asked, verdictOf, checkKillOf, spendOf, asks, roundAsks: rounds } = read;
  return { run, steps, unfrozen, views, phaseOf, asks, rounds, reader, asked, verdictOf, checkKillOf, spendOf };
});

/**
 * The ids of the engine's tasks `nemia delete runs` forgets of `run` as `readForgetting` adopts it: each task it names
 * (`runTasks`), the installs it filed and the commands asked in its folders, once.
 */
const forgottenIds = Effect.fnUntraced(function* (e: Engine, run: Run) {
  return [...new Set([...runTasks(run), ...ownInstallTasks(run), ...(yield* execTasks(e, run.id))])];
});

/**
 * Why a run deleted only once its sessions have ended (`onceSettled`) waits, or undefined where each has: its tasks held open are closed
 * first, since a run that is over is read by no pass that would close them.
 */
const sessionsEnding = Effect.fnUntraced(function* (e: Engine, { run, views }: Forgetting, taskIds: readonly string[]) {
  yield* closeWaitingTasks(e, run, views);
  const { waiting } = yield* engineForgetting(taskIds, { yes: false });
  return waiting.length === 0
    ? undefined
    : `its sessions are still ending, and it goes once they have: ${waiting.map(({ why }) => why).join('; ')}`;
});

/**
 * What `nemia delete runs` would forget of the engine's tasks of each of the runs `runIds`: each read as rm reads it
 * (`readForgetting`), its ids
 * the ones rm writes down (`forgottenIds`), counted by one dry call over all of them together (`engineForgetting`), which reads the
 * engine's feed once, and shared out by run (`forgettingOf`) in `counted`. A run that does not read is left out of the call, and said in
 * `uncounted`, with why. Removes nothing.
 */
export const runsForgetting = Effect.fn('runsForgetting')(function* (runIds: readonly string[]) {
  const e = yield* EngineService;
  const tasks = new Map<string, string[]>();
  const uncounted: Array<{ id: string; text: string }> = [];
  for (const id of runIds) {
    const read = yield* Effect.exit(readForgetting(e, id));
    if (Exit.isSuccess(read)) tasks.set(id, yield* forgottenIds(e, read.value.run));
    else uncounted.push({ id, text: uncountedWords(id, (Cause.squash(read.cause) as Error).message) });
  }
  const all = [...new Set([...tasks.values()].flat())];
  if (!all.length) return { counted: new Map<string, EngineForgetting>(), uncounted };
  const answer = yield* engineForgetting(all, { yes: false });
  return { counted: new Map([...tasks].map(([id, ids]) => [id, forgettingOf(answer, ids)] as const)), uncounted };
});

/**
 * Why `nemia delete runs` will not forget the run `id`, read (`forgetRefusal`), or null: judged against the store's other runs.
 */
const refusalOf = Effect.fnUntraced(function* (id: string, f: Forgetting) {
  const { run, steps } = f;
  const offOf = (a: AskName) => askOffLine(id, a);
  const others = yield* runsKept({ naming: id }, (o) => (o.id === id ? [] : [o]));
  const { phaseOf, reader, asked, verdictOf, checkKillOf, asks, rounds, spendOf } = f;
  return forgetRefusal(
    steps,
    run,
    phaseOf,
    others,
    reader,
    asked,
    verdictOf,
    asks,
    rounds,
    spendOf,
    offOf,
    'rm',
    `nemia delete runs/${run.id}`,
    checkKillOf,
  ) satisfies string | null;
});

/**
 * Remove a repository run's worktrees through its place (`runWorktrees`, `handWorktree`), in one `remove`, which prunes git's list, and
 * answer what was removed, handed off, already gone and left — among what is left, a directory of the run's (`worktreeNames`) git does
 * not know.
 */
function removeWorktrees(home: string, run: RepositoryRun, steps: readonly StepSpec[] | undefined, place: RunPlaceRead) {
  const within = runWorktreesReal(home, run.id);
  const recorded = {
    ...run,
    steps: Object.fromEntries(
      Object.entries(run.steps).map(([name, st]) => [name, st.workspace ? { ...st, workspace: resolved(st.workspace) } : st]),
    ),
  };
  const { worktrees, unlisted } = runWorktrees(recorded, namesInOrder(run, steps ?? []), within, place.inventory.workspaces);
  const stands = (at: string) => worktreesStand(home, run.id, path.relative(within, at));
  const done: Worktrees = { removed: [], handedOff: [], gone: unlisted.filter((p) => !stands(p)), left: [] };
  const removing = worktrees.filter((w) => handWorktree(run, place, w, done, stands));
  if (worktrees.length) removeListed(run, place, removing, done);
  const still = worktreeNames(home, run.id).map((name) => path.join(within, name));
  for (const at of still) if (!done.left.some((l) => l.path === at)) done.left.push({ path: at, unknown: true });
  return done;
}

/**
 * Whether one of a repository run's worktrees is to be removed, adding to `done` what is not: one whose folder is gone is gone,
 * or pruned by the `remove`; one held (`heldWorktree`) is left with the place's command for it; one not clean is handed off first, and left
 * when its hand-off is refused, uncommitted, or does not answer. `stands` answers whether anything is at a worktree's path.
 */
function handWorktree(
  run: RepositoryRun,
  place: RunPlaceRead,
  w: Held & { step: string },
  done: Worktrees,
  stands: (at: string) => boolean,
) {
  if (w.removable === 'gone') {
    if (!stands(w.path)) done.gone.push(w.path);
    return false;
  }
  const hold = heldWorktree(w);
  if (hold) {
    const fix =
      'heldBy' in hold ? sayFilled(place.say.unlock, { repo: run.repo, path: w.path }) : sayFilled(place.say.attach, { path: w.path });
    done.left.push({ path: w.path, ...hold, fix });
    return false;
  }
  if (w.clean === true) return true;
  const handed = place.place.askNow('handoff', {
    workspace: w.path,
    step: w.step,
    why: ', before its run was forgotten',
    run: run.id,
  });
  if ('refused' in handed)
    done.left.push({ path: w.path, step: w.step, uncommitted: handed.refused, fix: sayFilled(place.say.commit, { path: w.path }) });
  else if ('unread' in handed) done.left.push({ path: w.path, step: w.step, unread: { verb: 'handoff', said: handed.unread.said } });
  else if (handed.answer.commit)
    done.handedOff.push({ step: w.step, ...(w.branch ? { branch: w.branch } : {}), commit: handed.answer.commit });
  return 'answer' in handed;
}

/** Remove `removing` through the place's `remove`, never forced, adding to `done` what went and what git would not remove, in its words. */
function removeListed(run: RepositoryRun, place: RunPlaceRead, removing: readonly Held[], done: Worktrees) {
  const outcome = place.place.askNow('remove', { repo: run.repo, workspaces: removing.map((w) => w.path), branches: [] });
  if (!('answer' in outcome)) {
    for (const w of removing) done.left.push({ path: w.path, unread: { verb: 'remove', said: unansweredWords(outcome) } });
    return;
  }
  done.removed.push(...outcome.answer.removed);
  for (const l of outcome.answer.left) done.left.push({ path: l.path, git: l.said, fix: sayFilled(place.say.inspect, { path: l.path }) });
}

/**
 * Delete the repository run's branches, as asked (`branchFates`): those its place's inventory lists for the run, merged into the run's
 * base branch as it read them — never one `handedOff` just committed onto, which the base has not — or forced, through the place's
 * `remove`. One git refuses to delete is kept, in git's words; all of them, when the `remove` does not answer.
 */
function deleteBranches(run: RepositoryRun, how: ForgetHow, place: RunPlaceRead, handedOff: Forgot['handedOff']) {
  const read = place.inventory.branches;
  const handedOnto = new Set(handedOff.map((h) => h.branch));
  const merged = (branch: string) => !handedOnto.has(branch) && read.some((b) => b.branch === branch && b.merged);
  const fates = branchFates(
    run,
    read.map((b) => b.branch),
    merged,
    how,
  );
  const doomed = fates.filter((b) => b.deleted).map((b) => b.branch);
  if (!doomed.length) return fates;
  const outcome = place.place.askNow('remove', { repo: run.repo, workspaces: [], branches: doomed });
  const kept = new Map<string, BranchFate['why']>(
    'answer' in outcome
      ? outcome.answer.kept.map((k) => [k.branch, { git: k.said }])
      : doomed.map((branch) => [branch, { unread: unansweredWords(outcome) }]),
  );
  return fates.map((b) => {
    const why = kept.get(b.branch);
    return b.deleted && why ? { branch: b.branch, deleted: false, why } : b;
  });
}
