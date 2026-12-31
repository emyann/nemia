/**
 * Where a run's steps work, for a run that is not a repository run: the kinds of workspace a team can say beside git's (`place` on the run
 * record). There is one, `folder` (`place: folder`), and nothing here reads git, the network, or the engine.
 *
 * A repository run's steps work in worktrees of its repository, cut and handed off by its place (`make`, `handoff`), and asked of in
 * worktree.store.ts, branches.store.ts, forget.verb.ts and prune.verb.ts. A folder run is the other kind, whole: what
 * `advance` makes for a step, what it does when the step is finished, and where it all lives, which is under the run's own directory in the
 * store, so `nemia delete runs` forgets it with the record and runs no git.
 */
import { givenCopied, givenOwned, workFolderMade } from '../store-files/run-files.store.ts';
import type { FolderRun } from './record.ts';
import { givenPlan, type WorkspacePlan } from '../workspace/index.ts';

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
 * The `folder` kind. Each step gets `runs/<id>/work/<step>`, except a step that continues another's session (`inherit`), which works in
 * that step's folder, since a harness session is tied to the directory it ran in. A fork and a fan-in each get a folder of their own, and
 * nothing is merged into it: what the steps before it made reaches it as their declared output (`consumes:`), their collected artifacts,
 * and a copy of each of their folders under `given/from/<step>`.
 *
 * `make` copies in what the step's brief tells it to read (`givenPlan`, which words the brief off the same plan): a folder team runs in
 * `dontAsk`, where a path outside its directory is denied without a prompt. With nothing to copy, the folder is left as it was.
 * @param home The store's root folder, under whose `runs/` each run's folders are made.
 */
export const folderPlace = (home: string) =>
  ({
    make(run, plan, step) {
      if (plan.kind === 'inherit') {
        const from = run.steps[plan.from]?.workspace;
        if (!from) throw new Error(`${step}: ${plan.from} has no folder yet`);
        return { workspace: from, notes: [] };
      }
      const workspace = workFolderMade(home, run.id, step);
      const given = givenPlan(run, plan);
      const notes: string[] = [];
      if (given.inputs || given.from.length > 0) givenOwned(home, run.id, step);
      if (given.inputs) {
        givenCopied(home, run, step, given.inputs);
        notes.push(`${given.inputs}: the files nemia start --input gave the run and the cards --card handed it, copied in`);
      }
      for (const g of given.from) {
        givenCopied(home, run, step, g.dir, g.source);
        notes.push(`${g.dir}: ${g.step}'s folder, copied in`);
      }
      return { workspace, notes };
    },
    handOff() {},
  }) satisfies Place as Place;
