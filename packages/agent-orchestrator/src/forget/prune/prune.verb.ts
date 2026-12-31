/**
 * `nemia prune`: remove a run's worktrees alone (`prune`), reading the run as `cancel` does and refusing by name before anything is
 * touched (`judging`), and removing through the place it is given (`freeing`); many runs at once, judged side by side
 * (`judgingMany`) and removed a few runs a turn with one removal a repository (`freeingMany`, `freedByRepo`); and what `nemia delete runs`
 * shares with it — a path as git names a worktree (`resolved`). A verb, reaching
 * the runtime through the client (`runtime-client.ts`); it never stops anything.
 */
import { RunId } from '../../record/record.model.ts';
import { runCache } from '../../store-files/paths.store.ts';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Cause, Effect, Exit } from 'effect';
import { EngineService, type Engine } from '../../runtime-client.ts';
import type { StepSpec } from '../../step/step.ts';
import { pruneAgain, pruneRefusal, type PruneFacts, type Pruning } from './prune.ts';
import {
  filesPrunedWords,
  isRepositoryRun,
  namesInOrder,
  type RepositoryRun,
  type Beside,
  type Pruned,
  type Run,
} from '../../record/record.ts';
import { decision } from '../../decide/decide.ts';
import { askOffLine, forgetRefusal, heldWorktree, idRefusal, inventoryUnread, runWorktrees, type AskName } from '../forget.ts';
import { stepsOrWhy } from '../../steps/steps.verb.ts';
import { RunDoor } from '../../runs/runs.store.ts';
import { askRunPlace, PlaceService, type RunPlaceRead } from '../../place/place.store.ts';
import { freedBytes } from './freed.store.ts';
import { sayFilled, unansweredWords, type Held, type PlaceOutcome } from '../../place/place.ts';
import { mergedOf } from '../../branches/branches.store.ts';
import { standingLive } from '../../standing/standing.verb.ts';
import { handOffOwed } from '../../tick/advance.verb.ts';
import { thawed } from '../../runs/kept-runs.store.ts';
import { readAndAdopt } from '../../tick/run-adopt.verb.ts';
import { holdOf } from '../../wait-point/wait-point.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { whyOf } from '../../pace/paced.verb.ts';
import { workingIn } from './left-behind.verb.ts';

/**
 * Remove the worktrees of a run that is over, and nothing else — `nemia prune`. Its record, asks, closeouts and costs, its branches, its
 * files directory, its check logs and inputs, and the engine's record of its sessions are kept, so `nemia decide`, `nemia get runs` and
 * the board still read it, and a run waiting on it still reads whether it succeeded.
 *
 * With `artifacts` — `nemia prune --artifacts` — its files directory too (`runs/<id>/artifacts/`: the screenshots and logs its steps and
 * checks left, which are on no branch), by far the most of what a run keeps once its worktrees are gone. It is judged exactly as the
 * worktrees are, since a run that is not over, or waits on a person, is read off those files; a run whose worktrees are already gone, or
 * never cut, may still give them back. Everything else stays: the record, the asks, the inputs a person gave, the prompts its steps were
 * rendered (`agents/`), the check logs and the engine's journals, each small and each read by `nemia decide` or the board — which say the
 * files were removed where they would list them, as the api's file route does (410).
 *
 * Three parts, which the teardown of ended runs shares (`teardownOnce`): the judgement (`judging`), what the removal frees
 * (`sized`), and the removal (`freeing`). The place is asked off the loop in each (`ask`), so a prune asked of a daemon holds up no pass.
 *
 * Without `yes`, nothing is touched: each worktree and what removing it frees on disk (`freedBytes`). With it, a run with something to
 * remove is freed (`freeing`); one with no worktree left has git's list of worktrees pruned, and what
 * is still in `worktrees/<id>` moved into its files (`settledBeside`).
 */
export const prune = Effect.fn('prune')(function* (
  id: string,
  { unmerged = false, yes = false, artifacts = false }: { unmerged?: boolean; yes?: boolean; artifacts?: boolean } = {},
) {
  const judged = yield* judging(id, { unmerged, artifacts });
  if ('pruning' in judged) {
    return yes && judged.left ? { ...judged.pruning, ...(yield* forgetGone(judged.left)) } : judged.pruning;
  }
  const ready = yield* sized(judged.ready);
  if (!yes) return prunableOf(ready);
  const [pruned] = yield* freeing([ready]);
  if (pruned === undefined)
    throw new Error(`freeing answered no pruning for ${id}, where it answers one for each run it is handed: report it as a bug`);
  return pruned;
});

/** A run ready to prune as a listing says it: each worktree and its files with what removing them frees, nothing touched. */
const prunableOf = ({ run, worktrees, files }: Sized) =>
  ({
    id: run.id,
    kind: 'prunable',
    worktrees,
    ...(files ? { artifacts: files } : {}),
    left: [],
  }) satisfies Pruning as Pruning;

/** A run `judging` found ready to prune: the run as judged, its place, its folder of worktrees, each worktree listed, and its files. */
export type Ready = {
  readonly run: RepositoryRun;
  readonly place: RunPlaceRead;
  readonly within: string;
  readonly listed: readonly Held[];
  /** The run's files directory, when this prune removes it (`--artifacts`, and one is there). */
  readonly filesAt?: string;
  readonly unmerged: boolean;
  /** The stamp its row was judged at, where its mark is put at that stamp alone, as the teardown's is: a run written since is left. */
  readonly stamp?: string;
};

/** A run ready to prune, with what removing each worktree, and its files directory, frees (`freedBytes`). */
export type Sized = Ready & { readonly worktrees: Pruning['worktrees']; readonly files?: { path: string; bytes: number } };

/**
 * A run with no worktree left: where git's list of its worktrees, and its folder of them, are still to go, and the stamp its row was
 * judged at, past which its folder is left.
 */
type Left = { readonly run: RepositoryRun; readonly place: RunPlaceRead; readonly within: string; readonly stamp: string | undefined };

/**
 * What `judging` answers: the run ready to prune; or why it is not (`pruning`: refused, or nothing left), with the facts it was refused
 * on (`facts`) where the judgement got as far as reading them, and `left` for a run with nothing listed whose folder may be settled: one
 * pruned already, or over and not held.
 */
export type Judged =
  | { readonly ready: Ready; readonly facts: PruneFacts }
  | { readonly pruning: Pruning; readonly facts?: PruneFacts; readonly left?: Left };

/**
 * Judge one run for a prune, touching nothing and sizing nothing. What the run left is read first by its place (`inventory`, through
 * `askRunPlace`): one refused or not heard is no answer, never an empty one, and the prune is refused in those words
 * (`inventoryUnread`).
 *
 * Read as `nemia delete runs` reads a run (`forget`), and refused for every reason `pruneRefusal` names: a folder run, a run
 * not over, anything
 * that holds `nemia delete runs`, a finished run not merged unless `unmerged`, a hand-off owed, and a worktree that is held,
 * on no branch with
 * something a removal would leave on none, or holds a change no commit has — or whose status does not read. No other run is asked: one
 * waiting on this run reads its record, which stays. A run once pruned is not asked its merge again for its worktrees; for its files it
 * is. A record whose workflow folder is gone is judged without its steps, and `pruneRefusal` says so.
 *
 * The worktrees are the run's as its place lists them: a directory already gone is git's to forget (the place's `remove` prunes), not a
 * removal, and a run with no worktree left answers `nothing`, and says why. The run is read off its record here and what a pass filed
 * and never wrote down is adopted onto that copy alone (`judgedOf`): nothing is written. `standing` is where the branches stand, read
 * once by a caller that judges several runs; read here for this one where it is not given.
 */
export const judging = Effect.fn('prune.judging')(function* (
  id: string,
  { unmerged = false, artifacts = false, standing }: { unmerged?: boolean; artifacts?: boolean; standing?: Standing } = {},
) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const refusedId = idRefusal(id, 'prune');
  if (refusedId)
    throw new Invalid({ message: refusedId, details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'name' }] } });
  const door = (yield* RunDoor).runs;
  const stamp = yield* door.stamp(RunId.read(id));
  const run = yield* door.read(RunId.read(id));
  const refused = (refusal: string, facts?: PruneFacts) =>
    ({
      pruning: { id, kind: 'refused', refusal, worktrees: [], left: [] },
      ...(facts ? { facts } : {}),
    }) satisfies Judged as Judged;
  const folder = pruneRefusal(run, { decided: undefined, held: null, owed: [], worktrees: [] });
  if (!isRepositoryRun(run)) return refused(folder ?? '');

  const within = resolved(path.join(home, 'worktrees', id));
  const { steps, unfrozen } = yield* frozenSteps(run);
  const place = yield* askRunPlace(run, yield* PlaceService, within);
  if (!('inventory' in place)) return refused(inventoryUnread('prune', id, run.repo, place));
  const listed = placeWorktrees(run, steps, within, place).filter((w) => w.removable !== 'gone');
  const filesAt = artifacts ? yield* door.filesAt(RunId.read(id)) : undefined;
  if (!listed.length && !filesAt) {
    const pruning = nothingLeft(run, artifacts);
    const left = { run, place, within, stamp };
    if (run.pruned) return { pruning, left } satisfies Judged;
    if (!fs.existsSync(within)) return { pruning } satisfies Judged;
    const of = yield* judgedOf(e, run, steps, { unmerged: true, artifacts }, standing);
    return besideJudged(pruning, left, { ...of, worktrees: [], ...(unfrozen === undefined ? {} : { unfrozen }) });
  }

  const judged = yield* judgedOf(e, run, steps, { unmerged, artifacts }, standing);
  const facts: PruneFacts = {
    ...judged,
    worktrees: listed.map((w) => pruneFact(run, place, w)),
    files: Boolean(filesAt),
    ...(unfrozen === undefined ? {} : { unfrozen }),
  };
  const refusal = pruneRefusal(run, facts, { unmerged, artifacts });
  if (refusal) return refused(refusal, facts);
  return { ready: { run, place, within, listed, ...(filesAt ? { filesAt } : {}), unmerged }, facts } satisfies Judged;
});

/**
 * What removing a ready run's worktrees frees, each (`freedBytes`, the run's worktrees as one set, each with its own packages), and
 * its files directory, alone.
 */
export const sized = Effect.fn('prune.sized')(function* (ready: Ready) {
  const bytes = yield* freedBytes(ready.listed.map((w) => w.path));
  const worktrees = ready.listed.map((w, k) => ({ path: w.path, bytes: bytes[k] ?? 0 }));
  const [filesBytes = 0] = ready.filesAt ? yield* freedBytes([ready.filesAt]) : [];
  const files = ready.filesAt ? { path: ready.filesAt, bytes: filesBytes } : undefined;
  return { ...ready, worktrees, ...(files ? { files } : {}) } satisfies Sized;
});

/**
 * A run's frozen steps, or, for a record whose steps do not read, an unfrozen folder or the steps it froze, why (`unfrozen`): the run is
 * judged without them, and its facts say why.
 */
const frozenSteps = (run: Run) =>
  Effect.map(stepsOrWhy(run), (read) => ('steps' in read ? { steps: read.steps } : { unfrozen: read.unloaded }));

/**
 * Whether anything of the folder run `id` is still to settle, judged as a prune judges a run of a repository: its record, its frozen steps
 * and the engine's view of its tasks. What a pass filed and never wrote down is adopted on the copy read alone. Answers why, or null.
 * @param id The run.
 * @param standing Where the branches stand, as the caller read them once for every run it judges.
 */
export const folderUnsettled = Effect.fn('prune.folderUnsettled')(function* (id: string, standing: Standing) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const { steps, unfrozen } = yield* frozenSteps(run);
  const { decided, held, owed } = yield* judgedOf(yield* EngineService, run, steps, { unmerged: true, artifacts: false }, standing);
  if (decided === undefined)
    return `its workflow no longer reads, so whether it is over cannot be told${unfrozen === undefined ? '' : ` (${unfrozen})`}`;
  if (decided === 'running') return 'it is not over';
  return held ?? (owed.length > 0 ? `${owed.join(', ')} still to be handed off` : null);
});

/** Where branches stand, as one read of them answers it (`standingLive`). */
type Standing = Effect.Success<ReturnType<typeof standingLive>>;

/** The run's worktrees inside `within` as its place's inventory read them (`runWorktrees`), the record's paths read as git names them. */
function placeWorktrees(run: RepositoryRun, steps: readonly StepSpec[] | undefined, within: string, place: RunPlaceRead) {
  const recorded = {
    ...run,
    steps: Object.fromEntries(
      Object.entries(run.steps).map(([name, st]) => [name, st.workspace ? { ...st, workspace: resolved(st.workspace) } : st]),
    ),
  };
  return runWorktrees(recorded, namesInOrder(run, steps ?? []), within, place.inventory.workspaces).worktrees;
}

/** Why a run with no worktree left — nor, under `--artifacts`, a files directory — has nothing to prune. */
function nothingLeft(run: RepositoryRun, artifacts: boolean) {
  const worktrees =
    run.pruned?.worktrees.length || (run.pruned && !run.pruned.artifacts)
      ? `its worktrees were removed at ${run.pruned.at || 'a time its marker no longer says'} (nemia prune)`
      : !run.isolate
        ? `it cut no worktree — it worked in ${run.repo} itself`
        : 'no worktree of it is left';
  const nothing = !artifacts
    ? worktrees
    : `${worktrees}, and ${run.pruned?.artifacts ? filesPrunedWords(run.pruned.artifacts) : 'it has no files'}`;
  return { id: run.id, kind: 'nothing', nothing, worktrees: [], left: [] } satisfies Pruning as Pruning;
}

/**
 * A run never pruned with no worktree listed and its folder of worktrees standing: what is in it may be moved into its files once the run
 * is over and nothing holds it, merged or not, since nothing is lost; else it stays, and the pruning says why.
 */
const besideJudged = (pruning: Pruning, left: Left, facts: PruneFacts) => {
  const { run, within } = left;
  const stays = holdOf(run) ? `it is held: nemia hold ${run.id} --off lifts it` : pruneRefusal(run, facts, { unmerged: true });
  const judged: Judged =
    stays === null
      ? { pruning, facts, left }
      : { pruning: { ...pruning, nothing: `${pruning.nothing}, and what is in ${within} stays: ${stays.replace(/\.$/, '')}` }, facts };
  return judged;
};

/** What is left of a run's folder of worktrees once no worktree is: what was moved into its files, and what would not move, with why. */
type SettledBeside = { readonly beside?: Beside; readonly left: Pruning['left'] };

/**
 * The folder of worktrees `within` of the run `id` settled, once its place has answered that it lists no worktree there: what is still in
 * it moved into the run's files and the folder removed (`keepBeside`), or left whole where a process works in it or something would not
 * move. The cache its walled commands kept (`runCache`) goes first: with no worktree the sweep of idle dependencies never finds it.
 */
const settledBeside = Effect.fnUntraced(function* (id: string, within: string) {
  const door = (yield* RunDoor).runs;
  const settled: SettledBeside = yield* Effect.gen(function* () {
    const stands = fs.existsSync(within);
    const working = stands ? workingIn(within) : null;
    if (working !== null) return { left: [{ path: within, beside: working }] };
    const cache = runCache(yield* StoreRoot, id);
    yield* Effect.tryPromise(() => fs.promises.rm(cache, { recursive: true, force: true }));
    if (!stands) return { left: [] };
    const beside = yield* door.keepBeside(RunId.read(id), within, new Date().toISOString());
    return beside.entries > 0 ? { beside, left: [] } : { left: [] };
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.succeed({
        left: [{ path: within, beside: `what is in it could not be moved to the run's files: ${whyOf(cause)}` }],
      }),
    ),
  );
  return settled;
});

/** The folder of worktrees of `left` settled (`settledBeside`), or left as it is where its run was written since: it may be going again. */
const settledGone = Effect.fnUntraced(function* ({ run, within, stamp }: Left) {
  const now = yield* (yield* RunDoor).runs.stamp(RunId.read(run.id));
  if (now === stamp) return yield* settledBeside(run.id, within);
  const written: SettledBeside = {
    left: fs.existsSync(within) ? [{ path: within, beside: 'the run was written while it was judged' }] : [],
  };
  return written;
});

/**
 * What is left of a run with no worktree listed: the place's `remove` of nothing, which prunes git's list of worktrees whose directory is
 * gone, then its folder of worktrees (`settledGone`), untouched where the place did not answer.
 * @param left The run, its place, its folder of worktrees and the stamp it was judged at.
 */
export const forgetGone = Effect.fnUntraced(function* (left: Left) {
  const { run, place, within } = left;
  const outcome = yield* place.place.ask('remove', { repo: run.repo, workspaces: [], branches: [] });
  if ('answer' in outcome) return yield* settledGone(left);
  const settled: SettledBeside = { left: fs.existsSync(within) ? [{ path: within, unread: unansweredWords(outcome) }] : [] };
  return settled;
});

/**
 * What a removal left behind and why (`leftWhy`), said on stderr; nothing for none.
 * @param why Why a removal left something behind, or null where it left nothing.
 */
export const sayLeft = (why: string | null) => {
  if (why !== null) process.stderr.write(`${why}\n`);
};

/**
 * Whether the run is over, what holds it as `nemia delete runs` would be held (`forgetRefusal`, worded for prune) and the
 * hand-offs owed, once
 * what a pass filed and never wrote down is adopted onto it; none of it, for a run whose workflow does not read.
 */
const judgedOf = Effect.fn('prune.judged')(function* (
  e: Engine,
  given: Run,
  steps: StepSpec[] | undefined,
  flags: { unmerged: boolean; artifacts: boolean },
  standing: Standing | undefined,
) {
  const run = thawed(given);
  const judged: Pick<PruneFacts, 'decided' | 'held' | 'owed'> = { decided: undefined, held: null, owed: [] };
  if (!steps) return judged;
  const git = standing ?? (yield* standingLive([run]));
  const { read } = yield* readAndAdopt(e, run, { steps, unrecorded: true });
  const { phaseOf, signedOff: reader, asked, verdictOf, checkKillOf, asks, roundAsks: rounds, spendOf } = read;
  const offOf = (a: AskName) => askOffLine(run.id, a);
  return {
    decided: decision(read, mergedOf(run, git)).kind,
    held: forgetRefusal(
      steps,
      run,
      phaseOf,
      [],
      reader,
      asked,
      verdictOf,
      asks,
      rounds,
      spendOf,
      offOf,
      'prune',
      pruneAgain(run.id, flags),
      checkKillOf,
    ),
    owed: handOffOwed(steps, run, phaseOf),
  };
});

/**
 * One worktree as `pruneRefusal` judges it, from what the place's inventory read: its hold (`heldWorktree`), each change it holds
 * uncommitted — and that its status did not read, where nobody holds it — and the place's command for it (`say`).
 */
function pruneFact(run: RepositoryRun, place: RunPlaceRead, w: Held) {
  const hold = heldWorktree(w);
  const fix = !hold
    ? sayFilled(place.say.inspect, { path: w.path })
    : 'heldBy' in hold
      ? sayFilled(place.say.unlock, { repo: run.repo, path: w.path })
      : sayFilled(place.say.attach, { path: w.path });
  const unread = w.removable !== 'held' && w.clean === null;
  const changes = [...(w.changes ?? []), ...(unread ? ['(its status could not be read)'] : [])];
  return { path: w.path, ...hold, ...(changes.length ? { changes } : {}), ...(unread ? { unread: true as const } : {}), fix };
}

/** A run being pruned, marked: when, the mark its file held before (`base`), and the mark this prune put over it (`mine`). */
type Marked = Sized & { readonly now: string; readonly base: Pruned | undefined; readonly mine: Pruned };

/**
 * Mark `ready` pruned at `now`, before anything of it is removed: over the mark its file holds then, read here and never off the
 * judgement, every worktree that mark lists kept, and its files counted as gone when they are to go. The read and the write are one
 * stretch nothing else of this process runs in; where the run says the stamp it was judged at, the mark is put only while its row is at it,
 * in the write's own transaction, and null is answered of a run written since: nothing of it is removed.
 */
const marked = Effect.fnUntraced(function* (ready: Sized, now: string) {
  const door = (yield* RunDoor).runs;
  const id = RunId.read(ready.run.id);
  const base = yield* door.pruned(id);
  const filesBefore = base?.artifacts;
  const mine: Pruned = {
    at: ready.worktrees.length || !base ? now : base.at,
    worktrees: base?.worktrees ?? [],
    ...(ready.files
      ? { artifacts: { at: now, bytes: (filesBefore?.bytes ?? 0) + ready.files.bytes } }
      : filesBefore
        ? { artifacts: filesBefore }
        : {}),
  };
  const put = yield* door.prune(id, mine, ready.stamp);
  return put ? ({ ...ready, now, base, mine } satisfies Marked) : null;
});

/**
 * Write the mark of `r` once its removal is over, on the file as it reads then, in one stretch: the mark without this prune is what
 * the file held before it (`base`) while the file still holds this prune's own, else what another prune wrote since. No worktree
 * that mark lists is dropped. The worktrees `removed` are added, or every worktree this prune listed once none of them stands on disk,
 * whoever removed them and whatever the place answered; the time moves only when this prune removed one; the files' bytes `freed`
 * are added to those gone before. A prune that removed nothing, with a worktree it listed still standing or none listed, leaves the
 * mark as it reads without it (`takenBack`): gone on a run never pruned, as it was on one that was. A mark a person's ask took back while
 * the removal ran (`broughtBack`) is not written again: the pass that files the ask makes the worktree again.
 */
const settle = Effect.fnUntraced(function* (r: Marked, removed: Pruning['worktrees'], freed: number | undefined) {
  const door = (yield* RunDoor).runs;
  const id = RunId.read(r.run.id);
  const current = yield* door.pruned(id);
  if (current === undefined) return;
  const untouched = isDeepStrictEqual(current, r.mine);
  const theirs = untouched ? r.base : current;
  const gone = r.worktrees.length > 0 && r.worktrees.every((w) => !fs.existsSync(w.path));
  const went = gone ? r.worktrees : removed;
  const at = removed.length ? r.now : (theirs?.at ?? r.now);
  if (went.length || freed !== undefined) yield* door.prune(id, markWith(theirs, went, freed, at, r.now));
  else if (untouched) yield* door.prune(id, takenBack(r));
});

/**
 * The mark a prune that removed nothing puts back over its own: the one the file held before it, unless that one lists no worktree
 * and no files while this prune listed worktrees, which stand. Such a mark is another prune's own, put there before its removal, and
 * says nothing went: restored, it would leave a run nothing was removed from reading pruned once both prunes are over.
 */
function takenBack(r: Marked) {
  const empty = r.base !== undefined && !r.base.worktrees.length && !r.base.artifacts;
  return empty && r.worktrees.length > 0 ? undefined : r.base;
}

/** The mark `theirs` at `at`, with the worktrees `went` it does not list yet, and the files' bytes `freed` at `now` over those before. */
function markWith(theirs: Pruned | undefined, went: Pruning['worktrees'], freed: number | undefined, at: string, now: string) {
  const before = theirs?.worktrees ?? [];
  const held = new Set(before.map((w) => w.path));
  const files = freed === undefined ? theirs?.artifacts : { at: now, bytes: (theirs?.artifacts?.bytes ?? 0) + freed };
  return { at, worktrees: [...before, ...went.filter((w) => !held.has(w.path))], ...(files ? { artifacts: files } : {}) };
}

/**
 * Prune runs of one repository, each judged ready and sized: each marked pruned first (`marked`), its files counted as gone when they
 * are to go, so that a pass or the api reading it while its worktrees go reads it pruned and files nothing (`advance`); then one
 * `remove` asked of the place with every worktree of every run — never forced, so a file that turned up since it was read is git's
 * refusal and not a loss — which prunes git's list once; then, a run at a time, `worktrees/<id>` once it is empty, its files under
 * `--artifacts`, removed and never followed, what would not go said and counted out of what was freed, and the mark written again
 * with what was removed (`settle`), on the file as it reads then: a prune of the same run by another process meanwhile loses no
 * worktree of its mark to this one.
 *
 * @param ready The runs to prune, all of one repository and one place: the first's are asked.
 * @returns What was done with each, in the order given; one written since it was judged is refused.
 */
export const freeing = Effect.fn('prune.freeing')(function* (ready: readonly Sized[]) {
  const [first] = ready;
  if (first === undefined) return [];
  const now = new Date().toISOString();
  const all = yield* Effect.forEach(ready, (r) => marked(r, now));
  const mine = all.filter((r) => r !== null);
  const { run, place } = first;
  const outcome = yield* place.place.ask('remove', {
    repo: run.repo,
    workspaces: mine.flatMap((r) => r.worktrees.map((w) => w.path)),
    branches: [],
  });
  return yield* Effect.forEach(all, (r, k) => (r === null ? Effect.succeed(writtenSince(ready[k]?.run.id ?? '')) : finished(r, outcome)));
});

/** What is said of a run written between its judgement and its mark. */
const writtenSince = (id: string) =>
  ({
    id,
    kind: 'refused',
    refusal: 'it was written while its worktrees were measured: ask again',
    worktrees: [],
    left: [],
  }) satisfies Pruning as Pruning;

/**
 * One marked run after the place's `remove` answered `outcome`: what is beside them moved into its files
 * (`settledBeside`) unless its mark was taken back meanwhile, its files under `--artifacts`, and
 * its mark written again with what went, or taken back when nothing did (`settle`).
 */
const finished = Effect.fnUntraced(function* (r: Marked, outcome: PlaceOutcome<'remove'>) {
  const { removed, left } = removedOf(r, outcome);
  const marked = yield* (yield* RunDoor).runs.pruned(RunId.read(r.run.id));
  const settled: SettledBeside =
    'answer' in outcome && left.length === 0 && marked !== undefined ? yield* settledBeside(r.run.id, r.within) : { left: [] };
  left.push(...settled.left);
  const files = r.files ? yield* removeFiles(r.run.id, r.files) : undefined;
  if (files?.left) left.push(files.left);
  const filesWent = files !== undefined && (files.freed > 0 || !files.left);
  yield* settle(r, removed, filesWent ? files.freed : undefined);
  const done: Pruning = {
    id: r.run.id,
    kind: 'pruned',
    worktrees: removed,
    ...(filesWent && r.files ? { artifacts: { path: r.files.path, bytes: files.freed } } : {}),
    left,
    ...(settled.beside ? { beside: settled.beside } : {}),
    at: r.mine.at,
    ...(r.unmerged ? { unmerged: true as const } : {}),
  };
  return done;
});

/**
 * What the place's `remove` did with one run's worktrees: those it removed, and those it left, in git's words, or every one, when it did
 * not answer.
 */
function removedOf({ place, worktrees }: Sized, outcome: PlaceOutcome<'remove'>) {
  if (!('answer' in outcome)) {
    const said = unansweredWords(outcome);
    return { removed: [], left: worktrees.map((w) => ({ path: w.path, unread: said })) } satisfies Pick<Pruning, 'left'> & {
      removed: Pruning['worktrees'];
    } as Pick<Pruning, 'left'> & { removed: Pruning['worktrees'] };
  }
  const gone = new Set(outcome.answer.removed);
  const own = new Set(worktrees.map((w) => w.path));
  return {
    removed: worktrees.filter((w) => gone.has(w.path)),
    left: outcome.answer.left
      .filter((l) => own.has(l.path))
      .map((l) => ({ path: l.path, git: l.said, fix: sayFilled(place.say.inspect, { path: l.path }) })),
  } satisfies Pick<Pruning, 'left'> & { removed: Pruning['worktrees'] } as Pick<Pruning, 'left'> & { removed: Pruning['worktrees'] };
}

/** Remove the run's files directory, and answer what it freed, and what would not go when not all of it did. */
const removeFiles = Effect.fnUntraced(function* (id: string, kept: { path: string; bytes: number }) {
  const why = yield* (yield* RunDoor).runs.dropFiles(RunId.read(id));
  if (why === null) return { freed: kept.bytes };
  const [still = 0] = yield* freedBytes([kept.path]);
  return { freed: Math.max(0, kept.bytes - still), left: { path: kept.path, files: why } satisfies Pruning['left'][number] };
});

/** The most runs `nemia prune` judges at once, and the most one turn of its removal carries: the daemon's sweep takes as many. */
export const PRUNE_A_TURN = 4;

/**
 * One run of many as its judgement answered: what a listing says of it (`pruning`), with the run sized when it is ready (`ready`); or
 * what the judgement failed with (`failed`), a refusal or anything else, as it was thrown.
 */
export type Listed =
  | { readonly id: string; readonly pruning: Pruning; readonly ready?: Sized }
  | { readonly id: string; readonly failed: unknown };

/** One run of many after its turn: what its removal did, or what its judgement says now; or what either failed with. */
export type Turned = { readonly id: string; readonly pruning: Pruning } | { readonly id: string; readonly failed: unknown };

/** A run of many as `listedOne` answers it: with what is left of one pruned before with nothing listed (`left`), still to forget. */
type ListedOne = Listed & { readonly left?: Left };

/** One run judged and, when ready, sized, a failure of either caught as its own answer; nothing is touched. */
const listedOne = Effect.fnUntraced(function* (id: string, flags: { unmerged?: boolean; artifacts?: boolean }) {
  const exit = yield* Effect.exit(
    Effect.gen(function* () {
      const judged = yield* judging(id, flags);
      if ('ready' in judged) {
        const ready = yield* sized(judged.ready);
        return { id, pruning: prunableOf(ready), ready } satisfies ListedOne;
      }
      return { id, pruning: judged.pruning, ...(judged.left ? { left: judged.left } : {}) } satisfies ListedOne;
    }),
  );
  const listed: ListedOne = Exit.isSuccess(exit) ? exit.value : { id, failed: Cause.squash(exit.cause) };
  return listed;
});

/**
 * Judge many runs for a prune, touching nothing: each as `judging` judges one and sized when ready (`sized`), `PRUNE_A_TURN` of them
 * side by side. A run whose judgement fails costs its own answer alone.
 *
 * @param ids The runs, by id.
 * @returns One answer a run, in the order of `ids` whatever order they ended in.
 */
export const judgingMany = Effect.fn('prune.judgingMany')(function* (
  ids: readonly string[],
  flags: { unmerged?: boolean; artifacts?: boolean } = {},
) {
  return yield* Effect.forEach(ids, (id) => listedOne(id, flags), { concurrency: PRUNE_A_TURN });
});

/**
 * Runs judged ready, removed by one `remove` a repository (`freeing`), `bound` repositories side by side: the runs are grouped by
 * their repository, in the order each is first met.
 *
 * @returns Each group with how its removal ended: what was done with each of its runs, in the group's order, or why it failed.
 */
export const freedByRepo = Effect.fn('prune.freedByRepo')(function* (ready: readonly Sized[], bound: number) {
  const byRepo = new Map<string, Sized[]>();
  for (const r of ready) byRepo.set(r.run.repo, [...(byRepo.get(r.run.repo) ?? []), r]);
  return yield* Effect.forEach([...byRepo.values()], (group) => Effect.exit(freeing(group)).pipe(Effect.map((exit) => ({ group, exit }))), {
    concurrency: bound,
  });
});

/**
 * What is left of the runs of one turn that were pruned before with nothing listed (`forgetGone`), one at a time: git's list is asked
 * pruned once a repository, and not at all in a repository of `asked`, where the turn's own `remove` pruned it; then each run's
 * folder of worktrees goes, what is in it moved into its files. Answers what was done of each, by run.
 */
const forgottenGone = Effect.fnUntraced(function* (lefts: readonly Left[], asked: ReadonlySet<string>) {
  const pruned = new Set(asked);
  const did = new Map<string, SettledBeside>();
  for (const left of lefts) {
    did.set(left.run.id, yield* pruned.has(left.run.repo) ? settledGone(left) : forgetGone(left));
    pruned.add(left.run.repo);
  }
  return did;
});

/**
 * One turn of `freeingMany`: its runs judged again, side by side, unless `yes`; those ready removed by one `remove` a repository
 * (`freedByRepo`); what is left of those pruned meanwhile forgotten after it (`forgottenGone`); and what was done with each, in the
 * turn's order.
 */
const turned = Effect.fnUntraced(function* (
  turn: readonly ListedOne[],
  { yes, ...flags }: { unmerged: boolean; artifacts: boolean; yes: boolean },
) {
  const judged = yes ? turn : yield* Effect.forEach(turn, (l) => listedOne(l.id, flags), { concurrency: PRUNE_A_TURN });
  const groups = yield* freedByRepo(
    judged.flatMap((l) => ('ready' in l && l.ready ? [l.ready] : [])),
    PRUNE_A_TURN,
  );
  const beside = yield* forgottenGone(
    judged.flatMap((l) => ('left' in l && l.left ? [l.left] : [])),
    new Set(groups.flatMap(({ group }) => group.slice(0, 1).map((r) => r.run.repo))),
  );
  const done = new Map<string, Turned>();
  for (const { group, exit } of groups) {
    group.forEach((r, k) => {
      const id = r.run.id;
      if (!Exit.isSuccess(exit)) {
        done.set(id, { id, failed: Cause.squash(exit.cause) });
        return;
      }
      const pruning = exit.value[k];
      if (pruning !== undefined) done.set(id, { id, pruning });
    });
  }
  return judged.map((l) => done.get(l.id) ?? ('failed' in l ? l : { id: l.id, pruning: { ...l.pruning, ...beside.get(l.id) } }));
});

/**
 * Remove the runs a listing found ready (`judgingMany`), in turns of `PRUNE_A_TURN` runs in the listing's order, one turn after
 * another, so a repository's removals never run two at once and one `remove` carries a few runs' worktrees. Within a turn the runs of
 * one repository go by one `remove` (`freedByRepo`), repositories side by side.
 *
 * With `yes`, the command line's own, each run is removed on the listing's judgement: it is judged once. Without it a person answered
 * a prompt since the listing, so each run of a turn is judged and sized again just before that turn's removal, side by side; one no
 * longer ready answers its refusal, or that nothing is left, and is not removed. What git still lists of a run freed meanwhile is
 * forgotten after the turn's removal, one repository at a time.
 *
 * @param listed What `judgingMany` answered; a run with no `ready` is left alone.
 * @param told Called once a turn, as it ends, with what was done with each of its runs, in the listing's order.
 * @returns What every turn told, in order.
 */
export const freeingMany = Effect.fn('prune.freeingMany')(function* (
  listed: readonly Listed[],
  { unmerged = false, artifacts = false, yes = false }: { unmerged?: boolean; artifacts?: boolean; yes?: boolean } = {},
  told: (turn: readonly Turned[]) => void = () => {},
) {
  const ready = listed.filter((l) => 'ready' in l && l.ready !== undefined);
  const turns = Array.from({ length: Math.ceil(ready.length / PRUNE_A_TURN) }, (_, k) =>
    ready.slice(k * PRUNE_A_TURN, (k + 1) * PRUNE_A_TURN),
  );
  const said = yield* Effect.forEach(
    turns,
    (turn) => turned(turn, { unmerged, artifacts, yes }).pipe(Effect.tap((done) => Effect.sync(() => told(done)))),
    { concurrency: 1 },
  );
  return said.flat();
});

/**
 * A path as git names a worktree: every link on the way followed, as far as the path exists, and the rest as written. A store under a
 * link — a home directory on another disk, or macOS's `/var` in `/private/var` — would otherwise hold no worktree git lists.
 * @param p The path, absolute or relative to the working folder.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export function resolved(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    const parent = path.dirname(p);
    return parent === p ? p : path.join(resolved(parent), path.basename(p));
  }
}
