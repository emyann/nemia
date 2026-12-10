/**
 * Pruning a finished run: what a prune kept (`prunedKept`), whether it may run again (`pruneAgain`), what it refuses (`pruneRefusal`)
 * and what a pruned or a held run refuses (`prunedRefusal`, `heldRefusal`), and the lines that say what it frees (`pruneLines`); and
 * the daemon's rule for a finished run: which runs it may free (`freeable`), which of them a sweep takes (`freeTurn`), why it leaves
 * one out until a person acts (`untaken`, `untakenWords`), and what it says of one it left (`freeSaid`) or freed (`freedLine`); and the
 * sweep's backstop behind the runtime: which run a process of this user is of (`runOfEnvironment`), what the sweep does with it
 * (`leftBehindOf`, proved by `contracts/left-behind.contract.ts`), which runs it ends processes of (`finishedAtRest`), and its words
 * (`leftLineNote`, `heldWords`); `left-behind.verb.ts` reads the processes and ends them. And the rule for a resting run's installed
 * dependencies: when its clock says they are cleared (`depsIdle`, proved by `contracts/deps-idle.contract.ts`), whether a process works in
 * a folder (`worksIn`), and what is said of a run cleared (`depsClearedLine`); `deps.verb.ts` applies it. Pure.
 */
import path from 'node:path';
import { holdOf } from '../../wait-point/wait-point.ts';
import { firstPiece } from '../../piece/piece.ts';
import { andList, isRepositoryRun, prunedWords, type RepositoryRun, type Pruned, type Run } from '../../record/record.ts';
import { holdWord } from '../../wait/wait.ts';
import { sizeOf } from '../../artifacts/artifacts.ts';
import type { Decision } from '../../decide/decide.ts';
import { engineWords, type EngineForgetting } from '../forgetting/forgetting.ts';
import type { Untaken, UntakenWhy } from '../../../contracts/sweep-untaken.contract.ts';
import type { FreeTurn } from '../../../contracts/free-turn.contract.ts';
import type { LeftBehindOf } from '../../../contracts/left-behind.contract.ts';
import type { DepsIdle } from '../../../contracts/deps-idle.contract.ts';
import { runOver } from '../../run-ending/run-ending.ts';
import type { RunStatusWord } from 'objects';

/**
 * What is kept of a pruned run, after `prunedWords`: its files too, unless `nemia prune --artifacts` removed them.
 * @param pruned The run's pruned mark, whose `artifacts` says its files were removed too.
 */
export const prunedKept = (pruned: Pruned) =>
  pruned.artifacts ? 'its branches and record are kept' : 'its branches, record and files are kept';

/**
 * A step at its gate on a pruned run, as `nemia get runs` and `nemia decide` both say it: no approval is left to give (`prunedRefusal`).
 * @param pruned The run's pruned mark, worded by `prunedWords`.
 */
export const neverApproved = (pruned: Pruned) => `not approved, and never can be: the run was ${prunedWords(pruned)}`;

/**
 * Why a verb that would file work into a pruned run is refused — or null, for a run nobody pruned. Pure. A retry continues in the step's
 * worktree, a round and an approval file what inherits one, and an acceptance files what waits on a loop: every one of them would start a
 * session in a directory `nemia prune` removed. What is left of the run is its branches, which a person lands by hand, and its record. A
 * run whose files alone were pruned, its worktrees gone or never cut, is over all the same, and refused in words that name its files.
 * @param run The run the verb would file work into.
 * @param what The verb, as the refusal names it.
 */
export function prunedRefusal(run: Run, what: string) {
  if (!run.pruned) return null;
  const { at, worktrees, artifacts } = run.pruned;
  if (artifacts && !worktrees.length) {
    return `${run.id} was pruned at ${artifacts.at}: its files were removed (nemia prune --artifacts), and ${what} would file work on a run whose files the steps after it read are gone. Its branches are kept, with the work on them — nemia decide ${run.id} names them. For more work on it, start a new run with nemia start.`;
  }
  const files = artifacts ? `, its files at ${artifacts.at} (nemia prune --artifacts)` : '';
  return `${run.id} was pruned at ${at}: its worktrees were removed (nemia prune)${files}, and ${what} would file work into one of them. Its branches are kept, with the work on them — nemia decide ${run.id} names them. For more work on it, start a new run with nemia start.`;
}

/**
 * Why a verb that would release work on a held run is refused — or null, for a run nobody holds. Pure. The hold is a person's word that
 * nothing more of the run is filed until other runs land (`Run.hold`); an approval, a try, a round or an acceptance each file work, or
 * release it, and taking one now would be a second word against the first. The question a step asked stays on its record, and is asked
 * again once the hold lifts; a person who wants to answer it now lifts the hold first, which is the one way the refusal names.
 * @param run The run the verb would release work on.
 * @param what The verb, as the refusal names it.
 */
export function heldRefusal(run: Run, what: string) {
  const held = holdOf(run);
  if (!held) return null;
  return `${run.id} is ${holdWord(held.until.map((id) => ({ run: id })))} (nemia hold, at ${held.at || 'a time its file no longer says'}), and ${what} would release work the hold keeps back. What the step asks stays on its record, and is asked again once the hold lifts; to answer it now, lift the hold first: nemia hold ${run.id} --off.`;
}

/**
 * What `nemia prune` found of one run, as git and the engine say it now: what `pruneRefusal` judges. `decided` is the kind `nemia decide`
 * says (`decision`), undefined for a record that froze no workflow and whose folder does not read; `held` is why `nemia delete
 * runs` would not
 * forget it (`forgetRefusal`, worded for `nemia prune`); `owed` the steps a pass still owes a hand-off (`handOffOwed` in advance.verb.ts);
 * and each worktree its place lists as the run's, with who holds it (`heldBy`), its tip when a removal would leave what it holds on no
 * branch (`offBranch`, `heldWorktree`), each change it holds uncommitted, and `fix`, the place's command for it (its `say`).
 */
export type PruneFacts = {
  decided: Decision['kind'] | undefined;
  held: string | null;
  owed: readonly string[];
  worktrees: ReadonlyArray<{ path: string; heldBy?: string; offBranch?: string; changes?: readonly string[]; fix?: string }>;
  /** Whether this prune would remove the run's files directory (`--artifacts`, and one is there). */
  files?: boolean;
  /** Why the run's steps do not read (an unfrozen folder, or the steps it froze), where they do not: the run was judged without them. */
  unfrozen?: string;
};

/**
 * The `nemia prune` a person is told to run for one run: the flags they gave repeated, so what they run next is not refused for a flag it
 * left out — a files directory asked for is asked for again, and a run nobody has decided keeps its `--unmerged`. Pure.
 * @param id The run's id.
 */
export const pruneAgain = (id: string, { unmerged = false, artifacts = false }: { unmerged?: boolean; artifacts?: boolean } = {}) =>
  `nemia prune ${id}${unmerged ? ' --unmerged' : ''}${artifacts ? ' --artifacts' : ''}`;

/**
 * Why `nemia prune` will not remove this run's worktrees, in words that say what to do instead — or null, when it may. Pure. Every reason
 * is named at once, so a person clears them in one go.
 *
 * `nemia prune` removes a run's worktrees and nothing else: they are most of the space a run holds (a `node_modules` per workspace
 * package), and nothing that reads a run that is over reads them — `nemia decide`, the board and a run that waits on this one read its
 * branches, its files directory and the engine's record. So it takes only what is rebuildable, and refuses where a worktree still holds
 * anything else:
 *
 * - **a folder run**: its steps' folders are its work, not a checkout of a branch, and they are kept until `nemia delete runs`
 * forgets the run.
 * - **a run that is not over** (`decision` says running), or whose workflow no longer reads, so that nobody can say.
 * - **whatever holds `nemia delete runs`** (`held`): a task in flight, anything due, an ask no pass has spent, a step at its
 * gate. A run waiting on
 *   this one is no reason here, since the record it reads stays.
 * - **a run finished and not merged**, unless `unmerged` — or already pruned, whose merge is not asked again of its worktrees; its files,
 *   when this prune would remove them (`files`), are asked again, since that word was for the worktrees — and said only once nothing
 *   above holds it, since `--unmerged` clears none of that: pruned, none of its steps can be tried again, sent round or approved
 *   (`prunedRefusal`), and its branch is the one place its work is left. A run that worked in the repository itself has no branch to
 *   merge, and is refused so only for its files, which are part of what a person reads to decide it.
 * - **a hand-off still owed** (`owed`): what a pass would commit, and the files it would collect, are only in the worktree.
 * - **a worktree the place would not remove, or that holds what no branch has**: held; on no branch; or with changes no commit holds —
 * where `nemia delete runs` would commit them under a step's name, `nemia prune` leaves that to a person, since the run is not
 * being forgotten.
 *
 * `unmerged` and `artifacts` are the flags the person gave, and every command offered repeats them (`pruneAgain`).
 * @param run The run to prune.
 * @param facts What `nemia prune` found of it now, as git and the engine say it.
 */
export function pruneRefusal(
  run: Run,
  facts: PruneFacts,
  { unmerged = false, artifacts = false }: { unmerged?: boolean; artifacts?: boolean } = {},
) {
  const id = run.id;
  const again = pruneAgain(id, { unmerged, artifacts });
  const agreed = unmerged || (Boolean(run.pruned) && !facts.files);
  if (!isRepositoryRun(run)) {
    return `a folder run: its steps' folders are its work, kept with the run until it is forgotten — no worktree to prune. nemia delete runs/${id} forgets it with them.`;
  }
  const said: string[] = [];
  if (facts.decided === undefined) {
    said.push(`its workflow no longer reads, so whether it is over cannot be told — nemia delete runs/${id} forgets it whole`);
  } else if (facts.decided === 'running') {
    said.push(
      `it is not over — nemia decide ${id} says it is still running. Pruning is not cancelling: nemia cancel ${id} files nothing more, then ${again} once what was in flight has settled`,
    );
  } else if (facts.held) {
    said.push(facts.held.replace(/\.$/, ''));
  }
  if (facts.decided === 'awaiting' && !agreed && !facts.held) said.push(unmergedRefusal(run, artifacts));
  if (facts.owed.length) {
    const one = facts.owed.length === 1;
    said.push(
      `${andList(facts.owed)} ${one ? 'is' : 'are'} still to be handed off — a pass commits what ${one ? 'it' : 'they'} left, and collects ${one ? 'its' : 'their'} files, from the worktree: let a tick run (nemia tick), then ${again}`,
    );
  }
  said.push(...facts.worktrees.flatMap((w) => worktreeRefusal(w, again) ?? []));
  return said.length ? `${said.join('; ')}.` : null;
}

/**
 * Why `nemia prune` waits on a run that finished and nobody has decided: its branch, or the repository it worked in, is what is read. Pure.
 */
function unmergedRefusal(run: RepositoryRun, artifacts: boolean) {
  const again = pruneAgain(run.id, { unmerged: true, artifacts });
  return run.isolate
    ? `it finished and is not merged into ${run.branch}: pruned, none of its steps can be tried again, sent round or approved, and its branch is the one place its work is left. Merge it first, or prune it all the same: ${again}`
    : `it finished on ${run.branch} itself and waits on your decision: pruned, none of its steps can be tried again, sent round or approved, and its files are part of what you read to decide it. Decide it first, or prune it all the same: ${again}`;
}

/**
 * Why `nemia prune` keeps one worktree — held, on no branch, or holding changes — with the place's command for it, or undefined. Pure.
 */
function worktreeRefusal(w: PruneFacts['worktrees'][number], again: string) {
  if (w.heldBy !== undefined) {
    return `${w.path} is held${w.heldBy ? ` (${w.heldBy})` : ''}, and the place will not remove it — let it go if nothing needs it${w.fix ? `: ${w.fix}` : ''}`;
  }
  if (w.offBranch !== undefined) {
    return `${w.path} is on no branch${w.offBranch ? ` at its tip ${w.offBranch.slice(0, 7)}` : ''} — and removing it would leave what it holds on none: put it on one${w.fix ? ` (${w.fix})` : ''}, then ${again}`;
  }
  if (!w.changes?.length) return undefined;
  const shown = w.changes.slice(0, 3).join(', ');
  const more = w.changes.length > 3 ? ` and ${w.changes.length - 3} more` : '';
  return `${w.path} holds changes no commit has (${shown}${more}), and they would be lost with it: commit them on its branch, or discard them${w.fix ? ` (${w.fix})` : ''}, then ${again}`;
}

/**
 * What `nemia prune` found, or did, with one run, for `pruneLines` to say.
 *
 *   refused   `pruneRefusal` said why, and nothing was touched
 *   nothing   no worktree of it is left to remove — nor, under `--artifacts`, a files directory — and `nothing` says why
 *   prunable  what `nemia prune --yes` would remove: each worktree, with what it holds on disk, and under `--artifacts` its files directory
 *   pruned    those removed, and the run marked pruned; `left`, each git would not remove when asked, in its words, with the place's
 *             command to look in it (`fix`); each left because the place's `remove` did not answer (`unread`, why); and the files
 *             directory when what was in it did not all go
 */
export type Pruning = {
  id: string;
  kind: 'refused' | 'nothing' | 'prunable' | 'pruned';
  refusal?: string;
  nothing?: string;
  worktrees: Array<{ path: string; bytes: number }>;
  /** The run's files directory (`runs/<id>/artifacts/`), under `--artifacts`: what it holds, or on `pruned` what its removal freed. */
  artifacts?: { path: string; bytes: number };
  left: Array<{ path: string; git: string; fix?: string } | { path: string; unread: string } | { path: string; files: string }>;
  /** When the run was pruned, on `pruned`. */
  at?: string;
  /**
   * Given `--unmerged`: the command a kept line offers repeats it (`pruneAgain`), since a run nobody has decided is refused its files
   * without it.
   */
  unmerged?: true;
  /**
   * What `nemia delete runs` would forget of the engine's tasks of the run (`runsForgetting`), as `nemia prune` lists it: never
   * removed by it.
   */
  engine?: EngineForgetting;
};

/**
 * The bytes a list of worktrees holds, together.
 * @param worktrees The worktrees, each with the bytes it holds.
 */
export const prunedBytes = (worktrees: ReadonlyArray<{ bytes: number }>) => worktrees.reduce((sum, w) => sum + w.bytes, 0);

/**
 * The bytes one run's prune frees, or would: its worktrees and, under `--artifacts`, its files.
 * @param p The run's pruning: its worktrees and, under `--artifacts`, its files directory.
 */
export const pruningBytes = (p: Pick<Pruning, 'worktrees' | 'artifacts'>) => prunedBytes(p.worktrees) + (p.artifacts?.bytes ?? 0);

/**
 * What `nemia prune` says of one run: a line, and under a run with worktrees, one line for each, and one for its files directory under
 * `--artifacts`; and what `nemia delete runs` would forget of the engine's tasks (`engineWords`), which no prune touches.
 * Pure. A prune of the
 * worktrees alone says that the files are kept.
 * @param p What `nemia prune` found, or did, with the run.
 */
export function pruneLines(p: Pruning) {
  const engine = p.engine && p.kind !== 'refused' ? engineWords(p.engine, { id: p.id, dry: true }) : '';
  return (engine ? [...storeLines(p), `   ${engine}`] : storeLines(p)) satisfies string[];
}

/** What `nemia prune` says of one run's worktrees and files. */
function storeLines(p: Pruning) {
  const n = p.worktrees.length;
  const worktrees = `${n} worktree${n === 1 ? '' : 's'}`;
  const what = !p.artifacts ? worktrees : n ? `${worktrees} and its files` : 'its files';
  const each = [...p.worktrees, ...(p.artifacts ? [p.artifacts] : [])].map((w) => `   ${w.path}  ${sizeOf(w.bytes)}`);
  if (p.kind === 'refused') return [`${p.id}  not pruned: ${p.refusal}`];
  if (p.kind === 'nothing') return [`${p.id}  nothing to prune: ${p.nothing}`];
  if (p.kind === 'prunable') return [`${p.id}  would remove ${what}, ${sizeOf(pruningBytes(p))}`, ...each];
  return [
    `${p.id}  pruned: removed ${what}, ${sizeOf(pruningBytes(p))} freed; ${p.artifacts ? 'its record and branches are kept' : 'its record, branches and files are kept'}`,
    ...each,
    ...p.left.map((l) =>
      'git' in l
        ? `   kept ${l.path}: git would not remove it — ${l.git}; look in it before anything is forced${l.fix ? `: ${l.fix}` : ''}`
        : 'unread' in l
          ? `   kept ${l.path}: the place's remove did not answer — ${l.unread}; ${pruneAgain(p.id, { unmerged: p.unmerged, artifacts: Boolean(p.artifacts) })} once it does`
          : `   kept what is left in ${l.path}: ${l.files} — what is still there is kept, and read as it is; ${pruneAgain(p.id, { unmerged: p.unmerged, artifacts: true })} removes it once it can be`,
    ),
  ];
}

/** A run as a pass answered it, as far as the daemon's rule reads it: the run, its status, and whether the pass found it at rest. */
export type Answered = { readonly run: Run; readonly status: RunStatusWord; readonly feed: { readonly atRest?: true } };

/**
 * The runs the daemon may free of their worktrees, by id, among what a pass answered: at rest, succeeded or cancelled, and a
 * repository's. Pure. Every other run is none of the rule's, and nothing is asked of its place: one in flight, failed, stopped, over
 * its budget or waiting on a person may still be tried again from its worktree, and a folder run's folders are its work. A cancelled
 * run is at rest whatever it holds or waits on (`holdKeepsOut`, rest.ts); a finished run left out for good is said (`untaken`). Whether
 * a succeeded run is merged is not read here: the prune's own judgement refuses one that is not (`pruneRefusal`).
 * @param answers The runs a pass answered, each with its status and whether it was at rest.
 */
export const freeable = (answers: readonly Answered[]) =>
  answers.filter((a) => a.feed.atRest === true && runOver(a.status) && isRepositoryRun(a.run)).map((a) => a.run.id);

/**
 * The candidates one sweep judges: up to `bound` of those never judged, in order; and once every one has been, the one whose judgement
 * no longer stands, the one judged longest ago. A judgement stands while the run's stamp is the one it was judged at and less than
 * `again` milliseconds have passed (`contracts/free-turn.contract.ts`). Pure. So a store with many finished runs is freed `bound` a
 * sweep, and a run that stays — one awaiting its merge, a worktree a person must see to — costs no judgement while nothing it read moved.
 * @param candidates The runs the daemon may free, in order (`freeable`), each with its stamp now and the judgement kept of it, if any.
 * @param bound The most candidates one sweep judges.
 * @param now The time now, in milliseconds.
 * @param again How long a judgement stands, in milliseconds, whatever the stamp says.
 */
export const freeTurn: FreeTurn = (candidates, bound, now, again) => {
  const fresh = candidates.filter((c) => c.judged === null).slice(0, Math.max(0, bound));
  if (fresh.length || bound < 1) return fresh.map((c) => c.id);
  const owed = candidates.filter(
    (c) => c.judged !== null && !(c.stamp !== null && c.judged.stamp === c.stamp && now - c.judged.at < again),
  );
  return owed
    .filter((c) => owed.every((o) => (c.judged?.at ?? 0) <= (o.judged?.at ?? 0)))
    .slice(0, 1)
    .map((c) => c.id);
};

/**
 * What the daemon says of a run it judged and did not free — or null, when the refusal is the rule's own boundary and nothing is to be
 * said. Pure. Said: a place that did not answer (`facts` undefined: the judgement got no further), and a finished run — merged or
 * cancelled, nothing holding it, no hand-off owed — whose worktree is what refuses, locked, on no branch or holding changes: a person
 * must see to it. Not said: a run not merged or not over, which is kept on purpose.
 * @param facts What the prune found of the run, or undefined where its place did not answer.
 * @param refusal Why the prune would not free it (`pruneRefusal`), or what the place said.
 */
export function freeSaid(facts: PruneFacts | undefined, refusal: string) {
  if (!facts) return refusal;
  const finished = (facts.decided === 'merged' || facts.decided === 'cancelled') && !facts.held && !facts.owed.length;
  return finished ? refusal : null;
}

/**
 * What the daemon says of a run it freed: how many worktrees, and the bytes that freed. Pure.
 * @param p The run freed: its id and the worktrees removed, each with its bytes.
 */
export const freedLine = (p: Pick<Pruning, 'id' | 'worktrees'>) =>
  `${p.id}  freed: removed ${p.worktrees.length} worktree${p.worktrees.length === 1 ? '' : 's'}, ${sizeOf(prunedBytes(p.worktrees))}; its record, branches and files are kept`;

/**
 * Why the sweep leaves a finished run out of its candidates until a person acts (`sweep-untaken.contract.ts`), or null. Pure.
 * @param r What the rule reads of the run: its status, whether it is at rest, a repository's, held, and froze a workflow.
 * @public
 */
export const untaken: Untaken = (r) => {
  if (r.atRest || !r.repository || (r.status !== 'succeeded' && r.status !== 'cancelled')) return null;
  if (r.status === 'succeeded' && r.held) return 'held';
  return r.frozen ? null : 'unfrozen';
};

/**
 * What `untaken` reads of a run a pass answered. Pure.
 * @param a The run as the pass answered it.
 */
export const untakenOf = (a: Answered) =>
  untaken({
    status: a.status,
    atRest: a.feed.atRest === true,
    repository: isRepositoryRun(a.run),
    held: Boolean(holdOf(a.run)),
    frozen: a.run.stepsFiles !== undefined,
  });

/**
 * What the daemon says of a finished run it leaves out of its candidates until a person acts (`untaken`): its hold, as `nemia get runs`
 * says it, and how to lift it; or that its record froze no workflow, and the prune a person runs for it. Pure.
 * @param run The run left out.
 * @param why Why it is left out (`untaken`): its hold, or no frozen workflow.
 */
export function untakenWords(run: Run, why: UntakenWhy) {
  const held = holdOf(run);
  if (why === 'held' && held) {
    return `it is ${holdWord(
      held.until.map((id) => ({ run: id })),
      held,
    )}, and a held run is not at rest, so no sweep frees it: lift the hold (nemia hold ${run.id} --off), and a later sweep frees it`;
  }
  return `its record froze no workflow, so no pass finds it at rest and no sweep frees it: free it by hand, nemia prune ${run.id}`;
}

/** The variable a session is given its step's files by (`STEP_FILES`, `filed.ts`), a folder under `<home>/runs/<id>/`. */
const STEP_FILES_MARK = 'WF_STEP_FILES';

/** The variable a check is given its step's files by (`checkEnvOf`), a folder under `<home>/runs/<id>/` too. */
const ARTIFACTS_MARK = 'WF_ARTIFACTS';

/**
 * The variables a process is told apart by: what the sweep asks `/proc` for. Each names a folder of one store, so a process is never
 * read as a run of another store's that shares its id; a bare `WF_RUN` names no store, and attributes nothing.
 */
export const LEFT_MARKS = [STEP_FILES_MARK, ARTIFACTS_MARK] as const;

/** The `<id>` of `folder` where it is under `<home>/runs/<id>/`, absolute and climbing out by no `..`; else `undefined`. */
const runUnder = (folder: string | undefined, home: string) => {
  if (folder === undefined || !path.isAbsolute(folder) || folder.split('/').includes('..')) return undefined;
  const runs = `${path.join(path.resolve(home), 'runs')}/`;
  if (!folder.startsWith(runs)) return undefined;
  const id = firstPiece(folder.slice(runs.length), '/');
  return id === '' || id === '.' ? undefined : id;
};

/**
 * The run of this store a process is of, by its environment `env`: the `<id>` of a session's `WF_STEP_FILES` under `<home>/runs/<id>/`,
 * else of a check's `WF_ARTIFACTS` there; `undefined` for a folder under another store's home or one that climbs out by `..`, and for
 * a process that names neither, a bare `WF_RUN` included: it names no store, and is passed on to whatever a process carrying it
 * spawns. Pure.
 * @param env The process's environment, by variable.
 * @param home This store's home, under whose `runs/` the run's folder lies.
 */
export function runOfEnvironment(env: Readonly<Record<string, string>>, home: string) {
  return runUnder(env[STEP_FILES_MARK], home) ?? runUnder(env[ARTIFACTS_MARK], home);
}

/**
 * What the sweep does with the process `p`, read against the run `run`: nothing of the daemon's own process nor of a run not finished
 * and at rest; it ends one the run's sessions started (`runOf`), wherever it works; and another working in the run's worktree — the
 * folder or one inside it, never a folder named alike beside it (`<worktree>2`) — holds it. Pure.
 * @param p The process, as the sweep reads it.
 * @param run The run, as the sweep reads it.
 */
export const leftBehindOf: LeftBehindOf = (p, run) => {
  if (p.own || !run.finished) return 'none';
  if (p.runOf === run.id) return 'end';
  return worksIn(p.cwd, run.worktree) ? 'holds' : 'none';
};

/**
 * Whether a process whose working folder is `cwd` works in `folder`: in it, or in one inside it, never in a folder named alike beside it. Pure.
 * @param cwd The process's working folder, undefined where it has none.
 * @param folder The folder asked about, absolute.
 */
export const worksIn = (cwd: string | undefined, folder: string) => cwd !== undefined && (cwd === folder || cwd.startsWith(folder + '/'));

/**
 * Whether the daemon clears a resting run's dependencies on this sweep, and the clock it keeps of the run
 * (`contracts/deps-idle.contract.ts`). Pure.
 * @param c The run: whether the pass found it at rest, its stamp now, and the clock kept of it.
 * @param now The time now, in milliseconds.
 * @param idle How long a run rests at one stamp before its dependencies are cleared, in milliseconds.
 */
export const depsIdle: DepsIdle = (c, now, idle) => {
  if (!c.atRest || c.stamp === null) return { seen: null, clear: false };
  if (c.seen === null || c.seen.stamp !== c.stamp) return { seen: { stamp: c.stamp, at: now }, clear: false };
  return { seen: c.seen, clear: now - c.seen.at >= idle };
};

/**
 * What the daemon says of a run whose worktrees' dependencies it cleared: how many worktrees and the bytes that freed. Pure.
 * @param id The run's id.
 * @param worktrees How many of the run's worktrees had their `node_modules` cleared.
 * @param bytes The bytes the clearing freed.
 */
export const depsClearedLine = (id: string, worktrees: number, bytes: number) =>
  `${id}  dependencies cleared: ${worktrees} worktree${worktrees === 1 ? '' : 's'}, ${sizeOf(bytes)}; the checkout is kept, and the next step installs them again`;

/**
 * The runs whose processes the sweep ends, by id, among what a pass answered: at rest, succeeded or cancelled, as `freeable` reads them,
 * a folder run's too, since a process a session left runs whatever place its run has. A failed run is not: it may be tried again. Pure.
 * @param answers The runs a pass answered, each with its status and whether it was at rest.
 */
export const finishedAtRest = (answers: readonly Answered[]) =>
  answers.filter((a) => a.feed.atRest === true && (a.status === 'succeeded' || a.status === 'cancelled')).map((a) => a.run.id);

/** A process as the sweep's words name it: its pid and its command's name. */
export type NamedProcess = { readonly pid: number; readonly name: string };

/** Each process by its pid and its command's name, in the order of their pids. */
const named = (processes: readonly NamedProcess[]) =>
  [...processes]
    .sort((a, b) => a.pid - b.pid)
    .map((p) => `pid ${p.pid} (${p.name})`)
    .join(', ');

/**
 * The note of the run `run`'s `left running, ended` line: the run, and each process the sweep ended of it. Pure.
 * @param run The run's id.
 * @param ended The processes the sweep ended of it.
 */
export const leftLineNote = (run: string, ended: readonly NamedProcess[]) =>
  `${run} had finished, and ${ended.length === 1 ? 'a process' : `${ended.length} processes`} it started still ran: ${named(ended)}`;

/**
 * What the sweep says of a finished run's worktree `folder` it leaves, since `processes` work in it: each by its pid and command, and what
 * frees it. Pure.
 * @param processes The processes working in the folder.
 * @param folder The worktree the sweep leaves.
 */
export const heldWords = (processes: readonly NamedProcess[], folder: string) =>
  `${named(processes)} ${processes.length === 1 ? 'works' : 'work'} in ${folder}: end ${processes.length === 1 ? 'it' : 'them'} or leave the folder, and a later sweep frees it`;
