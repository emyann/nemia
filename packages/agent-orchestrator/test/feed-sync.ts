/**
 * The feed's door run where it is called, for the tests that play the tick pass by pass over a scratch store: what `feedPass` writes, what
 * a reader of the feed reads, and where it ends — each the Feed door over the store's table at the root it is handed (`feedDoorAt`), its
 * Effects run at once. A test's alone: nothing in `src` calls it.
 */
import { Cause, Effect, Exit } from 'effect';
import { within } from '../src/meter/tally.store.ts';
import { FeedDoor, feedDoorAt, feedPass } from '../src/feed/feed.store.ts';
import { freshMemo, type DaemonLine, type FeedLine, type FeedMemo } from '../src/feed/feed.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import type { Refusal } from '../src/refusal/refusal.ts';

/** `effect` run where it is called: what it succeeded with, or the refusal it failed with thrown, or the defect it died of. */
function ran<A>(effect: Effect.Effect<A, Refusal>) {
  const exit = Effect.runSyncExit(effect);
  if (Exit.isSuccess(exit)) return exit.value satisfies A;
  throw Cause.squash(exit.cause);
}

/** The Feed door over the store `home`, run where it is called. */
const at = <A>(home: string, act: (door: Effect.Success<typeof FeedDoor>) => Effect.Effect<A, Refusal>) =>
  ran(Effect.flatMap(FeedDoor, act).pipe(Effect.provide(feedDoorAt(home))));

/**
 * What a pass judged of every run in the store, written where it is not what the feed said of it last (`feedPass`), over `memo`, a fold of
 * nothing where none is given: the lines written and the ids of their rows.
 * @param home The store's root folder.
 * @param now The words of every run the pass judged, by run id.
 * @param opts The pass's own words (`feedPass`) and the `memo` it is run over.
 */
export const recordFeed = (
  home: string,
  now: Parameters<typeof feedPass>[2],
  { memo = freshMemo(), ...pass }: Parameters<typeof feedPass>[3] & { memo?: FeedMemo } = {},
) => within('act', () => at(home, (door) => feedPass(door, memo, now, pass)));

/**
 * A daemon's line appended to the feed.
 * @param home The store's root folder.
 * @param line The line to append.
 */
export const recordDaemonLine = (home: string, line: DaemonLine) => within('act', () => at(home, (door) => door.lines.append([line])));

/**
 * Lines appended to the feed.
 * @param home The store's root folder.
 * @param lines The lines to append.
 */
export const appendFeed = (home: string, lines: readonly FeedLine[]) => at(home, (door) => door.lines.append(lines));

/**
 * The feed's lines after the row `after`, with the id of each row and the cursor to read on from.
 * @param home The store's root folder.
 * @param after The id of the row to read after: 0, the start, where it is not given.
 */
export const readFeed = (home: string, after = 0) => at(home, (door) => door.lines.read(after));

/**
 * The id of the feed's last row, 0 for a feed not written.
 * @param home The store's root folder.
 */
export const feedEnd = (home: string) => at(home, (door) => door.lines.end());

/**
 * The feed of the store `home` dropped but for its newest `lines`, as the tick drops it past its room: how many lines went.
 * @param home The store's root folder.
 * @param lines How many lines are kept.
 */
export const dropFeed = (home: string, lines: number) => at(home, (door) => door.lines.drop({ lines, slack: 0 }));

/**
 * The feed of the store `home` emptied, its ids counted from 1 again: a test that starts from no feed, in a store it shares.
 * @param home The store's root folder.
 */
export const emptyFeed = (home: string) =>
  ran(
    Effect.flatMap(keyspaceAt(keyspaceFile(home)), (keyspace) =>
      keyspace.within((tx) =>
        Effect.gen(function* () {
          for (const table of ['feed', 'feed_folded', 'feed_imports']) yield* tx.rows.run(`DELETE FROM ${table}`);
          yield* tx.rows.run("DELETE FROM sqlite_sequence WHERE name = 'feed'");
        }),
      ),
    ).pipe(Effect.orDie),
  );
