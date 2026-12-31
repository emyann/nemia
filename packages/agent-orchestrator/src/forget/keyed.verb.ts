/**
 * What is under `WF_ROOT` keyed by a run's id, removed (`removeKeyed`): by `nemia delete runs` once nothing refuses, and by the tick for a
 * delete cut short after its run's row went (`finishForgetting`). A verb: it reads and writes through the Run door and the store's folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { ProductsFate } from 'objects';
import { lstatOf } from '../record/record.store.ts';
import { RunId } from '../record/record.model.ts';
import { UngrantedDoor } from '../role/ungranted.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { tried } from '../runtime-client.ts';
import { checkCloseout, checkFiles, emptyWorktreesRemoved } from '../store-files/paths.store.ts';
import { untrustRunHome } from '../trust/home.verb.ts';
import { checkLogsOf, leftWhy } from './forget.ts';
import { sayLeft } from './prune/prune.verb.ts';

/**
 * What a removal knows of the run: the names of its steps, undefined with no record to name them; the engine's tasks of it, whose checks'
 * closeouts go; and what becomes of the files its steps produced.
 */
type KeyedOf = { readonly names?: readonly string[]; readonly taskIds: readonly string[]; readonly fate: ProductsFate };

/**
 * Remove what is under `WF_ROOT` keyed by a run's id, and answer with each path removed, from `WF_ROOT`: first every record a harness
 * keeps of its own copy of its home, where it still holds one (`untrustRunHome`: a run not yet converted by `homeConverted`; a home
 * kept in the store is the sweep's, and goes with its content), said where one stays and the removal going on, so a `nemia delete
 * runs` typed again
 * takes them again;
 * then what the run store keeps under it (the Run door's `runs.forget`: its record, cancellation, pruning, hold, asks and own directory
 * of inputs and artifacts, but the files that are kept), its check logs (`checkLogsOf`, by the steps `names`, or without them any under its
 * id that is no other stored run's), its checks' closeouts, and `worktrees/<id>` once it is empty. Nothing else, and never the engine's,
 * which `forgetTasks` asks the engine to forget. A second call takes what a first one cut short left.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param of What is known of the run, and what becomes of its files.
 */
export const removeKeyed = Effect.fnUntraced(function* (home: string, id: string, { names, taskIds, fate }: KeyedOf) {
  const door = yield* RunDoor;
  const kept = yield* tried(() => untrustRunHome(home, id));
  if (kept) sayLeft(kept);
  const removed = yield* door.runs.forget(RunId.read(id), fate);
  yield* (yield* UngrantedDoor).calls.forgetRun(id);
  const remove = (at: string) => {
    const st = lstatOf(at);
    if (!st) return;
    fs.rmSync(at, { recursive: true, force: true });
    removed.push(`${path.relative(home, at)}${st.isDirectory() ? '/' : ''}`);
  };
  const checks = path.join(home, 'checks');
  let logs: string[] = [];
  try {
    logs = checkFiles(home);
  } catch (err) {
    sayLeft(leftWhy(checks, err, ['ENOENT']));
  }
  const otherIds = names ? [] : yield* door.runs.ids();
  yield* tried(() => {
    for (const file of checkLogsOf(id, names, logs, otherIds)) remove(path.join(checks, file));
    for (const task of taskIds) remove(checkCloseout(home, task));
  });
  const worktrees = path.join(home, 'worktrees', id);
  try {
    emptyWorktreesRemoved(home, id);
    removed.push(`worktrees/${id}/`);
  } catch (err) {
    sayLeft(leftWhy(worktrees, err, ['ENOENT', 'ENOTEMPTY', 'EEXIST']));
  }
  return removed;
});
