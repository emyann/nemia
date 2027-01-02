/**
 * What the daemon keeps for itself planted in a store as the daemon keeps it, for `testing.ts`'s seam: where the branches stood, a
 * schedule's last try and the recent passes, each written through the store that owns its table.
 */
import { Effect } from 'effect';
import { putScheduleTry } from '../src/factory/schedule/schedule.store.ts';
import type { ScheduleTry } from '../src/factory/schedule/schedule.ts';
import { storeKeyspace } from '../src/keyspace/keyspace.store.ts';
import type { RecentPass } from '../src/meter/index.ts';
import { recordRecentPass } from '../src/meter/passes.store.ts';
import { writeStanding } from '../src/standing/standing.store.ts';

const keyspaceNow = (root: string) => Effect.runSync(storeKeyspace(root));

/**
 * What the tick keeps of where the branches stood, as a pass at `at` that asked of none left it, or as no pass had run.
 * @param root The store's root folder.
 * @param at When that pass read them, an ISO time; absent for no pass.
 */
export const standingPlanted = (root: string, at?: string) => {
  Effect.runSync(
    keyspaceNow(root).within((tx) => Effect.andThen(tx.rows.run('DELETE FROM standing_places'), tx.rows.run('DELETE FROM standing_read'))),
  );
  if (at !== undefined) Effect.runSync(writeStanding(root, at, []));
};

/**
 * The tick's last try of a schedule at the store `root` made `tried`, or taken out, as if the tick had tried none.
 * @param root The store's root folder.
 * @param schedule The schedule's factory and the workflow it starts.
 * @param tried The try to keep; absent for none.
 */
export const scheduleTryPlanted = (root: string, schedule: { factory: string; workflow: string }, tried?: ScheduleTry) => {
  const { factory, workflow } = schedule;
  Effect.runSync(
    keyspaceNow(root).within((tx) => tx.rows.run('DELETE FROM schedule_tries WHERE factory = ? AND workflow = ?', [factory, workflow])),
  );
  if (tried !== undefined) Effect.runSync(putScheduleTry(root, factory, workflow, tried));
};

/**
 * The recent passes the store `root` keeps made `passes`, and no other.
 * @param root The store's root folder.
 * @param passes The passes, oldest first.
 */
export const passesPlanted = (root: string, passes: readonly RecentPass[]) => {
  Effect.runSync(keyspaceNow(root).within((tx) => tx.rows.run('DELETE FROM passes')));
  for (const pass of passes) Effect.runSync(recordRecentPass(root, pass));
};
