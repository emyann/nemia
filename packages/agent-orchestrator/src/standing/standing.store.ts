/**
 * Where a repository's result branches stood when the tick last read them, in the store's database: a row of `standing_places` for each
 * repository and base branch a pass asked the place's `standing` of, with what it answered or the words it was not read with
 * (`StoodRead`), and in `standing_read` when the last pass read them all. The tick's alone to write (`writeStanding`), which writes the
 * places that moved and no other (`rowsMoved`). Neither table is a kind: a write moves no revision.
 *
 * Beneath the verbs, on the place (`place.store.ts`), whose answer it keeps as the place's schema decodes it.
 */
import { Effect, Result, Schema } from 'effect';
import { rowsMoved } from '../keyspace/rows-moved.ts';
import { storeKeyspace, storeKeyspaceHeld, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { StoodDoc, stoodRow, type StoodRead } from './standing.model.ts';

export type { StoodRead } from './standing.model.ts';

/** What the last pass read of where the branches stand: when, and each repository and base branch it asked. */
export type StandingKept = { readonly at: string; readonly places: readonly StoodRead[] };

/** A row of `standing_places`. */
type PlaceRow = ReturnType<typeof stoodRow>;

/** A place as the table keys it, in one text. */
const keyOf = (row: Pick<PlaceRow, 'repo' | 'base'>) => JSON.stringify([row.repo, row.base]);

/** The place a row says, or the refusal naming the row where its `doc` does not read. */
const placeOf = (row: PlaceRow) => {
  const doc = Schema.decodeUnknownResult(StoodDoc)(row.doc);
  if (Result.isSuccess(doc)) return Effect.succeed<StoodRead>({ repo: row.repo, base: row.base, ...doc.success });
  return Effect.fail(
    new Invalid({
      message: `what the store keeps of where the branches of ${row.repo} stand over ${row.base} (standing_places) does not read: only the tick writes it, and its next pass writes it again. Start the daemon, or wait for its next pass.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'standing_places' }] },
    }),
  );
};

/**
 * What the last pass read of where the branches stand, or undefined before any pass wrote it. Refused (`Invalid`), naming the repository,
 * where a row does not read.
 * @param home The store's root.
 */
export const readStanding = Effect.fn('readStanding')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const rows = yield* (
    keyspace?.rows.all<{ at: string } & { [K in keyof PlaceRow]: PlaceRow[K] | null }>(
      'SELECT at, repo, base, doc FROM standing_read LEFT JOIN standing_places ON 1 ORDER BY repo, base',
    ) ?? Effect.succeed([])
  );
  const [first] = rows;
  if (first === undefined) return undefined;
  const held = rows.flatMap(({ repo, base, doc }) => (repo === null || base === null || doc === null ? [] : [{ repo, base, doc }]));
  const kept: StandingKept = { at: first.at, places: yield* Effect.forEach(held, placeOf) };
  return kept;
});

/**
 * When the tick's last pass read where the branches stand (`at`), or that no pass has (`none`): what `nemia get runs`
 * words how old what it shows of them is by (`standingLine`).
 * @param home The store's root.
 */
export const listedStanding = Effect.fn('listedStanding')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const [read] = keyspace === undefined ? [] : yield* keyspace.rows.all<{ at: string }>('SELECT at FROM standing_read');
  return (read ? { at: read.at } : { none: true }) satisfies { at: string } | { none: true };
});

/** The places `now` written over those held: each that moved put, each no longer asked of removed, and no other touched. */
const placesWritten = Effect.fnUntraced(function* (rows: KeyTxn['rows'], now: readonly PlaceRow[]) {
  const held = yield* rows.all<PlaceRow>('SELECT repo, base, doc FROM standing_places');
  const keyed = (all: readonly PlaceRow[]) => all.map((row) => ({ key: keyOf(row), text: row.doc }));
  const move = rowsMoved(keyed(held), keyed(now));
  const put = new Set(move.put.map((row) => row.key));
  for (const row of now)
    if (put.has(keyOf(row)))
      yield* rows.run('INSERT OR REPLACE INTO standing_places (repo, base, doc) VALUES (?, ?, ?)', [row.repo, row.base, row.doc]);
  const drop = new Set(move.drop);
  for (const row of held)
    if (drop.has(keyOf(row))) yield* rows.run('DELETE FROM standing_places WHERE repo = ? AND base = ?', [row.repo, row.base]);
});

/**
 * What a pass read of where the branches stand written down, in one transaction, so a reader never reads half of it.
 * @param home The store's root.
 * @param at When the pass read them, an ISO time.
 * @param places What the pass read of each repository and base, each once.
 */
export const writeStanding = Effect.fn('writeStanding')(function* (home: string, at: string, places: readonly StoodRead[]) {
  const keyspace = yield* storeKeyspace(home);
  yield* keyspace
    .within((tx) =>
      Effect.andThen(
        placesWritten(tx.rows, places.map(stoodRow)),
        tx.rows.run('INSERT OR REPLACE INTO standing_read (id, at) VALUES (1, ?)', [at]),
      ),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
});
