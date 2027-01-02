/**
 * What the daemon keeps for itself planted in a store as the daemon keeps it, for `testing.ts`'s seam: where the branches stood, a
 * schedule's last try, the recent passes, and what the last one cost and ran with.
 */
import { Effect } from 'effect';
import { putScheduleTry } from '../src/factory/schedule/schedule.store.ts';
import type { ScheduleTry } from '../src/factory/schedule/schedule.ts';
import { storeKeyspace } from '../src/keyspace/keyspace.store.ts';
import { recordCeilings } from '../src/daemon/ceilings.store.ts';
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

/**
 * What the last pass left at the store `root` made `last`, and nothing else of it, as if no pass had run where it says nothing.
 * @param root The store's root folder.
 * @param last What the pass cost, as its row's document, and the ceilings it ran with.
 */
export const lastPassPlanted = (root: string, last: { cost?: object; ceilings?: { sessions: number; runs: number } } = {}) => {
  const { cost, ceilings } = last;
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      Effect.gen(function* () {
        yield* tx.rows.run('DELETE FROM pass_cost');
        yield* tx.rows.run('DELETE FROM pass_ceilings');
        if (cost !== undefined) yield* tx.rows.run('INSERT INTO pass_cost (id, doc) VALUES (1, ?)', [JSON.stringify(cost)]);
      }),
    ),
  );
  if (ceilings !== undefined) Effect.runSync(recordCeilings(root, ceilings));
};
