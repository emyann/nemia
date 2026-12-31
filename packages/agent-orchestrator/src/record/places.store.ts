/**
 * Where a run's steps work, for a run that is not a repository run: the kinds of workspace a team can say beside git's (`place` on the run
 * record). There is one, `folder` (`place: folder`), and nothing here reads git, the network, or the engine.
 *
 * A repository run's steps work in worktrees of its repository, cut and handed off by its place (`make`, `handoff`), and asked of in
 * worktree.store.ts, branches.store.ts, forget.verb.ts and prune.verb.ts. A folder run is the other kind, whole: what
 * `advance` makes for a step, what it does when the step is finished, and where it all lives, which is under the run's own directory in the
 * store, so `nemia delete runs` forgets it with the record and runs no git.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { FolderRun, Run } from './record.ts';
import { GIVEN, givenPlan, type WorkspacePlan } from '../workspace/index.ts';
import { Conflict } from '../refusal/refusal.ts';

/**
 * What a folder run's steps are told of their workspace, under `## Your workspace` in each brief: the folder is the run's, and what a
 * step leaves there and names is what the steps after it and the person who decides receive. A file it does not name is left behind.
 */
export const FOLDER_CONTRACT =
  'This step works in a folder the run made for it. A file you leave there and name in `artifacts` is copied to your files folder, which is what the steps after you and the person who decides receive; a file you do not name stays in this folder, and goes with it.';

/** What a kind of workspace does for a run: make a step's directory, and hand a finished step's work on. */
export type Place = {
  /** The directory a step works in, made real before the step is filed, and what the step's brief is told about it. */
  make(run: FolderRun, plan: WorkspacePlan, step: string): { workspace: string; notes: string[] };
  /**
   * What is due when a step is finished, beside collecting its artifacts, which every kind does: a repository run commits what the step
   * left uncommitted; a folder has nothing to commit, and its files are where the step left them.
   */
  handOff(run: FolderRun, step: string): void;
};

/**
 * A folder run's folders: `runs/<id>/work`, beside its artifacts and inputs, and removed with them. `runs` is the store's `runs/`.
 * @param runs The store's `runs/` folder.
 * @param id The run's id.
 */
export const workRoot = (runs: string, id: string) => path.join(runs, id, 'work');

/**
 * Where `nemia start --input` puts a run's files: `runs/<id>/inputs`, the one writer of that path, which record.store.ts's `inputsDir`
 * reads. Here because a folder step's folder is given a copy of it (`folderPlace.make`), and a path two files spell for themselves drifts
 * apart.
 * @param runs The store's `runs/` folder.
 * @param id The run's id.
 */
export const inputsRoot = (runs: string, id: string) => path.join(runs, id, 'inputs');

/**
 * What the walled commands of a run keep between two of them, npm's cache first: `runs/<id>/cache`, one a run, since what one run's branch
 * writes there must reach no other, and gone with the run's folder.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const runCache = (home: string, id: string) => path.join(home, 'runs', id, 'cache');

/**
 * What the installs of a clone's own checkout keep: `caches/<name>`, apart from every run's.
 * @param home The store's root folder.
 * @param name The clone's name there, its folder's digest (`folderHash`).
 */
export const cloneCache = (home: string, name: string) => path.join(home, 'caches', name);

/**
 * The folder of the content under `hex` (`Run.workflowFiles`, `carriedFiles`, `dependencyFiles`, an entry of `agentFiles`), `frozen/<hex>`
 * in the store: shared by every run that froze it, and read-only. With no `hex`, the folder of all of it.
 * @param home The store's home folder.
 * @param hex The digest of one content, or undefined for the folder of every one.
 */
export const frozenDir = (home: string, hex?: string) => (hex === undefined ? path.join(home, 'frozen') : path.join(home, 'frozen', hex));

/**
 * The folders the files a step's definition names are in: the workflow's and the carried one, each only where a digest of it is named.
 * The step's own where it holds any (`Run.stepFolders`), whole, else the run's: what everything filed for a step is told and mounted.
 * @param home The store's home folder.
 * @param run The run, by the digests of its folders and of its steps' own.
 * @param step The step's name.
 */
export const stepFilesAt = (home: string, run: Pick<Run, 'workflowFiles' | 'carriedFiles' | 'stepFolders'>, step: string) => {
  const { workflowFiles, carriedFiles } = run.stepFolders?.[step] ?? run;
  return {
    ...(workflowFiles === undefined ? {} : { workflowFiles: frozenDir(home, workflowFiles) }),
    ...(carriedFiles === undefined ? {} : { carriedFiles: frozenDir(home, carriedFiles) }),
  };
};

/**
 * Replaces `to` with a copy of the directory `from`, taken now, or with nothing when `from` is not there. The copy leaves out:
 * - every symlink, unfollowed: a link in a step's folder pointing out of it undoes the fence, as `writeWorkflow` refuses by name;
 * - the source's own `given/` directory, which the run made for that step: what a step waits on is what that step made. A regular file
 *   a step wrote and called `given` is its work, and is copied.
 *
 * `to` is emptied first, never merged over: a step is filed again after a person sends work back to it (`sentBack`), and its copy then
 * holds no file the parent has since deleted or renamed.
 */
function copyGiven(from: string, to: string) {
  fs.rmSync(to, { recursive: true, force: true });
  if (!fs.existsSync(from)) return;
  const skip = path.join(from, GIVEN);
  fs.cpSync(from, to, {
    recursive: true,
    force: true,
    filter: (src) => {
      const at = fs.lstatSync(src);
      return !at.isSymbolicLink() && !(src === skip && at.isDirectory());
    },
  });
}

/**
 * Refuses, with exit 2 and nothing removed, a `<workspace>/given` that is a link or not a directory: `copyGiven` empties and writes that
 * path on each filing, and would otherwise remove and write wherever the link points, outside the folder. Passes when it is absent.
 */
function ownGiven(workspace: string) {
  const at = path.join(workspace, GIVEN);
  const found = fs.lstatSync(at, { throwIfNoEntry: false });
  if (!found || (found.isDirectory() && !found.isSymbolicLink())) return;
  const what = found.isSymbolicLink() ? 'a link' : 'not a directory';
  throw new Conflict({
    details: { causes: [{ reason: 'FieldValueInvalid', field: GIVEN }] },
    message:
      `${at} is ${what}, and \`${GIVEN}/\` in a step's folder is the run's own: it is emptied and written each time the step is filed, so it is never followed. ` +
      `Remove or rename it — the step's own work belongs outside \`${GIVEN}/\` — and the next tick files the step.`,
  });
}

/**
 * The `folder` kind. Each step gets `runs/<id>/work/<step>`, except a step that continues another's session (`inherit`), which works in
 * that step's folder, since a harness session is tied to the directory it ran in. A fork and a fan-in each get a folder of their own, and
 * nothing is merged into it: what the steps before it made reaches it as their declared output (`consumes:`), their collected artifacts,
 * and a copy of each of their folders under `given/from/<step>`.
 *
 * `make` copies in what the step's brief tells it to read (`givenPlan`, which words the brief off the same plan): a folder team runs in
 * `dontAsk`, where a path outside its directory is denied without a prompt. With nothing to copy, the folder is left as it was.
 * @param runs The store's `runs/` folder, under which each run's folders are made.
 */
export const folderPlace = (runs: string) =>
  ({
    make(run, plan, step) {
      if (plan.kind === 'inherit') {
        const from = run.steps[plan.from]?.workspace;
        if (!from) throw new Error(`${step}: ${plan.from} has no folder yet`);
        return { workspace: from, notes: [] };
      }
      const workspace = path.join(workRoot(runs, run.id), step);
      fs.mkdirSync(workspace, { recursive: true });
      const given = givenPlan(run, plan);
      const notes: string[] = [];
      if (given.inputs || given.from.length > 0) ownGiven(workspace);
      if (given.inputs) {
        copyGiven(inputsRoot(runs, run.id), path.join(workspace, given.inputs));
        notes.push(`${given.inputs}: the files nemia start --input gave the run and the cards --card handed it, copied in`);
      }
      for (const g of given.from) {
        copyGiven(g.source, path.join(workspace, g.dir));
        notes.push(`${g.dir}: ${g.step}'s folder, copied in`);
      }
      return { workspace, notes };
    },
    handOff() {},
  }) satisfies Place as Place;
