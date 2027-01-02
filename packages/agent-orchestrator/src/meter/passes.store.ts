/**
 * The recent passes of the tick, a row of `passes` in the store's database for each: the tick's alone to write (`recordRecentPass`), at
 * most `RECENT_KEPT` of them, and read by `nemia daemon --include passes` and the api (`recentPasses`). Kept so that a restarted daemon and
 * the command line read what the daemon's passes cost; nothing reads them to decide, and a write moves no revision.
 */
import { Effect, Schema } from 'effect';
import { storeKeyspace, storeKeyspaceHeld } from '../keyspace/keyspace.store.ts';
import { RECENT_KEPT, type RecentPass } from './meter.ts';
import { RecentPassSchema } from './passes.model.ts';

const isRecentPass = Schema.is(RecentPassSchema);
const jsonIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/** The pass a row's text holds, none where it does not read as one. */
const passIn = (doc: string) => {
  const json = jsonIn(doc);
  const pass: RecentPass[] = json._tag === 'Some' && isRecentPass(json.value) ? [json.value as RecentPass] : [];
  return pass;
};

/**
 * The recent passes, oldest first: none before any pass kept one. A row that does not read as a pass is left out, and the log says how
 * many were.
 * @param home The store's root folder.
 */
export const recentPasses = Effect.fn('recentPasses')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const rows = keyspace === undefined ? [] : yield* keyspace.rows.all<{ doc: string }>('SELECT doc FROM passes ORDER BY id');
  const passes = rows.flatMap(({ doc }) => passIn(doc));
  if (passes.length < rows.length)
    yield* Effect.logWarning(`${rows.length - passes.length} of the recent passes the store keeps did not read and were left out.`);
  return passes;
});

/**
 * A pass kept after those there, and the oldest removed past `keep`, in one transaction. A store that cannot be written loses this pass
 * alone, which the log says: what a pass cost is never worth the pass.
 * @param home The store's root folder.
 * @param pass The pass, as `recentOf` keeps it.
 * @param keep The most passes kept; `RECENT_KEPT` by default.
 */
export const recordRecentPass = Effect.fn('recordRecentPass')(
  function* (home: string, pass: RecentPass, keep = RECENT_KEPT) {
    const keyspace = yield* storeKeyspace(home);
    yield* keyspace.within((tx) =>
      Effect.andThen(
        tx.rows.run('INSERT INTO passes (at, doc) VALUES (?, ?)', [pass.at, JSON.stringify(pass)]),
        tx.rows.run('DELETE FROM passes WHERE id <= (SELECT id FROM passes ORDER BY id DESC LIMIT 1 OFFSET ?)', [keep]),
      ),
    );
  },
  Effect.catchDefect((err) => Effect.logWarning(`The pass was not kept among the recent ones: ${String(err)}`)),
  Effect.catch((err) => Effect.logWarning(`The pass was not kept among the recent ones: ${String(err)}`)),
);
