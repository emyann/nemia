/**
 * A store's run records of before the run's tables moved into them: each run's record, asks, markers, words, claims on the runs it
 * started, observed status and open mark, as Kine's table held them under `/registry/runs/`, `asks/`, `runmarks/`, `runstatus/` and
 * `openruns/`, become the run's row and the rows that hang from it, with the card claims (`claims/`) and the markers `nemia delete runs`
 * keeps (`forgetting/`) as rows of their own tables. The old key layout is read here alone (`run-keys.ts` names it).
 *
 * Level-triggered, as the proposals' move is: each run moves in one transaction of its own, at the revisions its records held, so what
 * the run is served at (its row's revision) is the highest of them and its stamp the highest of the records a pass reads; the run's stats
 * record, still a record of Kine's table, has its stamp worded again where it was written under the run's former stamp, so the first
 * pass after the move sends no finished run back to its journals. An open at any time finds what Kine holds and moves it, so a restart
 * finishes a move cut short and a second run moves nothing.
 */
import { Effect, Option, Schema } from 'effect';
import { Conflict } from '../refusal/refusal.ts';
import { KeyRefused, type Cell, type Keyspace, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { recordIn as statusIn } from '../run-status/run-status.store.ts';
import { formerFactsStamp } from '../stats/run-stats.ts';
import { runNamespace } from '../run-list/run-list.ts';
import { claimedBy, claimOf } from './claims.store.ts';
import { asksPrefix, CLAIMS_PREFIX, FORGETTING_PREFIX, RUN_MARKERS, runKey, runMarksPrefix, runStatsKey, RUNS_PREFIX, RUNSTATUS_PREFIX, ASKS_PREFIX, RUNMARKS_PREFIX, runStatusKey } from './run-keys.ts';
import { runPutIfThere, runRow } from './rows.store.ts';
import { statusColumns } from './run-row.ts';

/** Where every unfinished run's open mark was: its key is the run's id beneath it. */
const OPENRUNS_PREFIX = '/registry/openruns/';

/** Where the keyspace said that the open marks were built for every run it held. */
const OPEN_MARKS_BUILT = '/registry/openrunsbuilt';

/** The prefixes of the records the move reads, whose rows it leaves none of. */
const MOVED_PREFIXES = [RUNS_PREFIX, RUNSTATUS_PREFIX, OPENRUNS_PREFIX, RUNMARKS_PREFIX, ASKS_PREFIX, CLAIMS_PREFIX, FORGETTING_PREFIX] as const;

/** The first string after every key of `prefix`, which ends with a slash. */
const endOf = (prefix: string) => `${prefix.slice(0, -1)}0`;

/** A person's marks, which no stats record is written under. */
const PERSONS_MARKS: ReadonlySet<string> = new Set(['labels', 'pruned', 'assignee', 'unassigned']);

/** A run's record as far as its row reads it: its factory, the card it was started from, the run that started it and when it was made. */
const recordOf = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      factory: Schema.optional(Schema.String),
      from: Schema.optional(Schema.Struct({ inbox: Schema.String })),
      startedBy: Schema.optional(Schema.Struct({ run: Schema.String })),
      createdAt: Schema.optional(Schema.String),
    }),
  ),
);

/** A stats record as far as the move reads it: its stamp. */
const statsStampIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ stamp: Schema.String })));

/** The ask a name says (`retry-implement-2`): its kind, its step and its number, each null where it names none. */
const placeOf = (name: string) => {
  const [, of, step, n] = /^([a-z]+)-(.+)-(\d+)$/.exec(name) ?? [];
  return { of: of ?? null, step: step ?? null, n: n === undefined ? null : Number(n) } satisfies Record<string, Cell>;
};

/** The time an ask's text says it was written, or null where it says none. */
const atOf = (doc: string) => {
  try {
    const at: unknown = (JSON.parse(doc) as { at?: unknown } | null)?.at;
    return typeof at === 'string' ? at : null;
  } catch {
    return null;
  }
};

/** One run moved, in the transaction `tx`: answers whether a row was made, and each record of it left that no row holds. */
const runMoved = (tx: KeyTxn, record: { readonly key: string; readonly value: string; readonly revision: number; readonly createRevision: number }, built: boolean) =>
  Effect.gen(function* () {
    const id = record.key.slice(RUNS_PREFIX.length);
    const asks = yield* tx.list(asksPrefix(id));
    const marks = yield* tx.list(runMarksPrefix(id));
    const status = yield* tx.get(runStatusKey(id));
    const open = yield* tx.get(`${OPENRUNS_PREFIX}${id}`);
    const parts: { readonly group: 0 | 1 | 2; readonly key: string; readonly label: string; readonly revision: number }[] = [
      { group: 0, key: record.key, label: 'record', revision: record.revision },
      ...asks.map((r) => ({ group: 1 as const, key: r.key, label: r.key.slice(asksPrefix(id).length), revision: r.revision })),
      ...marks.map((r) => ({ group: 2 as const, key: r.key, label: `mark:${r.key.slice(runMarksPrefix(id).length)}`, revision: r.revision })),
    ];
    const joined = (kept: typeof parts) =>
      [...kept]
        .sort((a, b) => a.group - b.group || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
        .map((p) => `${p.label}=${p.revision}`)
        .join(';');
    const person = (label: string) => label.startsWith('mark:') && PERSONS_MARKS.has(label.slice('mark:'.length));
    const stamp = Math.max(...parts.map((p) => p.revision));
    const facts = Math.max(...parts.filter((p) => !person(p.label)).map((p) => p.revision));
    const was = joined(parts.filter((p) => !person(p.label)));
    if ((yield* runRow(tx, id)) === undefined) {
      const read = Option.getOrUndefined(recordOf(record.value));
      const marker = (name: string) => marks.find((r) => r.key === `${runMarksPrefix(id)}${name}`)?.value ?? null;
      const doc = status === undefined ? null : statusIn(status.value);
      const judged = doc === null || !('metadata' in doc) || doc.metadata === undefined || ('unjudged' in doc && !('from' in doc)) ? null : doc;
      const columns: Record<string, Cell> = {
        namespace: '',
        name: id,
        revision: Math.max(record.revision, status?.revision ?? 0, ...asks.map((r) => r.revision), ...marks.map((r) => r.revision)),
        created_revision: record.createRevision,
        doc: record.value,
        factory: read?.factory ?? null,
        run_namespace: runNamespace(read?.factory),
        card: read?.from?.inbox ?? null,
        parent: read?.startedBy?.run ?? null,
        created_at: read?.createdAt ?? null,
        ...Object.fromEntries(RUN_MARKERS.map((m) => [m, marker(m)])),
        stamp_revision: stamp,
        facts_revision: facts,
        open: !built || open !== undefined ? 1 : 0,
        ...(judged === null
          ? { status: null, fingerprint: null, state: null, outcome: null, finished_ms: null, phase: null, unjudged: null }
          : statusColumns(judged)),
      };
      const names = Object.keys(columns);
      yield* tx.rows.run(`INSERT INTO runs (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, names.map((n) => columns[n] ?? null));
      if (judged !== null)
        for (const [key, value] of Object.entries(judged.metadata.labels))
          yield* tx.rows.run("INSERT INTO labels (kind, namespace, name, key, value) VALUES ('runs', '', ?, ?, ?)", [id, key, value]);
      for (const r of asks) {
        const rest = r.key.slice(asksPrefix(id).length);
        const spent = rest.startsWith('done/');
        const name = spent ? rest.slice('done/'.length) : rest;
        const place = spent ? { of: null, step: null, n: null } : placeOf(name);
        yield* tx.rows.run('INSERT INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
          id,
          name,
          spent ? 1 : 0,
          place.of,
          place.step,
          place.n,
          spent ? null : atOf(r.value),
          r.value,
        ]);
      }
      for (const r of marks) {
        const name = r.key.slice(runMarksPrefix(id).length);
        const said = /^said\/(\d+)$/.exec(name);
        if (said?.[1] !== undefined) yield* tx.rows.run('INSERT INTO run_said (run, n, text) VALUES (?, ?, ?)', [id, Number(said[1]), r.value]);
        else if (name.startsWith('started/')) {
          const [node = '', ...part] = name.slice('started/'.length).split('/');
          const child = claimedBy(r.value);
          if (child !== undefined)
            yield* tx.rows.run('INSERT INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)', [id, node, part.join('/'), child]);
        }
      }
    }
    const stats = yield* tx.get(runStatsKey(id));
    const held = stats === undefined ? undefined : Option.getOrUndefined(statsStampIn(stats.value));
    if (stats !== undefined && held !== undefined && !held.stamp.startsWith('partial:') && formerFactsStamp(held.stamp) === was)
      yield* tx.write(runStatsKey(id), {
        verb: 'update',
        expected: null,
        value: JSON.stringify({ ...(JSON.parse(stats.value) as object), stamp: String(facts) }),
      });
    for (const [from, to] of [
      [asksPrefix(id), endOf(asksPrefix(id))],
      [runMarksPrefix(id), endOf(runMarksPrefix(id))],
    ] as const)
      yield* tx.rows.run('DELETE FROM kine WHERE name >= ? AND name < ?', [from, to]);
    yield* tx.rows.run('DELETE FROM kine WHERE name IN (?, ?, ?)', [record.key, runStatusKey(id), `${OPENRUNS_PREFIX}${id}`]);
  });

/**
 * The run records Kine's table still holds moved into the run's tables, each run in one transaction at the revisions its records held,
 * then each card's claim and each marker `nemia delete runs` keeps, then what is left under the old prefixes (the asks, markers, statuses
 * and open marks of runs with no record, and the versions superseded) deleted, said once in the log. Answers how many runs it moved.
 * Cheap where Kine holds none: one probe.
 * @param keyspace The store's keyspace.
 */
export const runsMoved = (keyspace: Keyspace) =>
  Effect.mapError(moving(keyspace), (err) =>
    err instanceof KeyRefused ? new Conflict({ message: `${err.key} was written while it was moved: run again.` }) : err,
  );

const moving = Effect.fnUntraced(function* (keyspace: Keyspace) {
  const probe = [...MOVED_PREFIXES.map(() => '(name >= ? AND name < ?)'), 'name = ?'].join(' OR ');
  const left = yield* keyspace.rows.all<{ readonly one: number }>(`SELECT 1 AS one FROM kine WHERE ${probe} LIMIT 1`, [
    ...MOVED_PREFIXES.flatMap((prefix) => [prefix, endOf(prefix)]),
    OPEN_MARKS_BUILT,
  ]);
  if (left.length === 0) return 0;
  const built = (yield* keyspace.get(OPEN_MARKS_BUILT)) !== undefined;
  let moved = 0;
  for (const record of (yield* keyspace.list(RUNS_PREFIX)).records) {
    yield* keyspace.within((tx) => runMoved(tx, record, built));
    moved += 1;
  }
  for (const claim of (yield* keyspace.list(CLAIMS_PREFIX)).records) {
    const read = claimOf(claim.value);
    const card = claim.key.slice(CLAIMS_PREFIX.length);
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        if (read === undefined) yield* Effect.logWarning(`${claim.key} was not moved into the card claims: it reads as no claim`);
        else {
          const held = yield* tx.rows.all<{ readonly one: number }>("SELECT 1 AS one FROM card_claims WHERE namespace = '' AND name = ?", [card]);
          if (held.length === 0)
            yield* tx.rows.run('INSERT INTO card_claims (namespace, name, revision, created_revision, run, released, doc) VALUES (?, ?, ?, ?, ?, ?, ?)', [
              '',
              card,
              claim.revision,
              claim.createRevision,
              read.run,
              read.released ? 1 : 0,
              claim.value,
            ]);
        }
        yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [claim.key]);
      }),
    );
  }
  for (const marker of (yield* keyspace.list(FORGETTING_PREFIX)).records) {
    const id = marker.key.slice(FORGETTING_PREFIX.length);
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        const held = yield* tx.rows.all<{ readonly one: number }>("SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?", [id]);
        if (held.length === 0)
          yield* tx.rows.run('INSERT INTO run_forgetting (namespace, name, revision, created_revision, doc) VALUES (?, ?, ?, ?, ?)', [
            '',
            id,
            marker.revision,
            marker.createRevision,
            marker.value,
          ]);
        yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [marker.key]);
      }),
    );
  }
  for (const mark of (yield* keyspace.list(RUNMARKS_PREFIX)).records) {
    const rest = mark.key.slice(RUNMARKS_PREFIX.length);
    const slash = rest.indexOf('/');
    if (slash < 0) continue;
    const id = rest.slice(0, slash);
    const name = rest.slice(slash + 1);
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        if ((yield* runRow(tx, id)) === undefined) return;
        const said = /^said\/(\d+)$/.exec(name);
        if (said?.[1] !== undefined) {
          yield* tx.rows.run('INSERT OR IGNORE INTO run_said (run, n, text) VALUES (?, ?, ?)', [id, Number(said[1]), mark.value]);
          yield* runPutIfThere(tx, id, 'said');
        } else if (name.startsWith('started/')) {
          const [node = '', ...part] = name.slice('started/'.length).split('/');
          const child = claimedBy(mark.value);
          if (child !== undefined) {
            yield* tx.rows.run('INSERT OR IGNORE INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)', [id, node, part.join('/'), child]);
            yield* runPutIfThere(tx, id, 'child');
          }
        } else {
          const marker = RUN_MARKERS.find((m) => m === name);
          if (marker === undefined) return;
          const [held] = yield* tx.rows.all<{ readonly value: string | null }>(`SELECT ${marker} AS value FROM runs WHERE namespace = '' AND name = ?`, [id]);
          if (held?.value === null) yield* runPutIfThere(tx, id, marker, { [marker]: mark.value });
        }
        yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [mark.key]);
      }),
    );
  }
  for (const ask of (yield* keyspace.list(ASKS_PREFIX)).records) {
    const rest = ask.key.slice(ASKS_PREFIX.length);
    const slash = rest.indexOf('/');
    if (slash < 0) continue;
    const id = rest.slice(0, slash);
    const named = rest.slice(slash + 1);
    const spent = named.startsWith('done/');
    const name = spent ? named.slice('done/'.length) : named;
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        if ((yield* runRow(tx, id)) === undefined) return;
        const place = spent ? { of: null, step: null, n: null } : placeOf(name);
        yield* tx.rows.run('INSERT OR IGNORE INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
          id,
          name,
          spent ? 1 : 0,
          place.of,
          place.step,
          place.n,
          spent ? null : atOf(ask.value),
          ask.value,
        ]);
        yield* runPutIfThere(tx, id, 'ask');
        yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [ask.key]);
      }),
    );
  }
  const strays = yield* keyspace.rows.all<{ readonly n: number }>(
    `SELECT COUNT(DISTINCT name) AS n FROM kine WHERE deleted = 0 AND (${[ASKS_PREFIX, RUNMARKS_PREFIX, RUNSTATUS_PREFIX, OPENRUNS_PREFIX].map(() => '(name >= ? AND name < ?)').join(' OR ')})`,
    [ASKS_PREFIX, RUNMARKS_PREFIX, RUNSTATUS_PREFIX, OPENRUNS_PREFIX].flatMap((prefix) => [prefix, endOf(prefix)]),
  );
  if ((strays[0]?.n ?? 0) > 0)
    yield* Effect.logWarning(`${strays[0]?.n} records of runs the store holds none of (asks, markers, statuses, open marks) were dropped while the runs were moved`);
  yield* keyspace.within((tx) =>
    Effect.gen(function* () {
      for (const prefix of MOVED_PREFIXES) yield* tx.rows.run('DELETE FROM kine WHERE name >= ? AND name < ?', [prefix, endOf(prefix)]);
      yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [OPEN_MARKS_BUILT]);
    }),
  );
  return moved;
});

