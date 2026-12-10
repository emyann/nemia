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
import { formerFactsStamp } from '../stats/index.ts';
import { runNamespace } from '../run-list/index.ts';
import { claimedBy, claimOf } from './claims.store.ts';
import {
  asksPrefix,
  CLAIMS_PREFIX,
  FORGETTING_PREFIX,
  RUN_MARKERS,
  runMarksPrefix,
  runStatsKey,
  RUNS_PREFIX,
  RUNSTATUS_PREFIX,
  ASKS_PREFIX,
  RUNMARKS_PREFIX,
  runStatusKey,
} from './run-keys.ts';
import { askAt, runPutIfThere, runRow } from './rows.store.ts';
import { statusColumns } from '../run-status/index.ts';

/** Where every unfinished run's open mark was: its key is the run's id beneath it. */
const OPENRUNS_PREFIX = '/registry/openruns/';

/** Where the keyspace said that the open marks were built for every run it held. */
const OPEN_MARKS_BUILT = '/registry/openrunsbuilt';

/** The prefixes of the records the move reads, whose rows it leaves none of. */
const MOVED_PREFIXES = [
  RUNS_PREFIX,
  RUNSTATUS_PREFIX,
  OPENRUNS_PREFIX,
  RUNMARKS_PREFIX,
  ASKS_PREFIX,
  CLAIMS_PREFIX,
  FORGETTING_PREFIX,
] as const;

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
const statsDocIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)));
const statsStampIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ stamp: Schema.String })));

/** The ask a name says (`retry-implement-2`): its kind, its step and its number, each null where it names none. */
const placeOf = (name: string) => {
  const [, of, step, n] = /^([a-z]+)-(.+)-(\d+)$/.exec(name) ?? [];
  return { of: of ?? null, step: step ?? null, n: n === undefined ? null : Number(n) } satisfies Record<string, Cell>;
};

type Held = { readonly key: string; readonly value: string; readonly revision: number; readonly createRevision: number };

/** What an old status record says of a run's observed status, or null where it names none or the run was left unjudged. */
const judgedOf = (status: Held | undefined) => {
  const doc = status === undefined ? null : statusIn(status.value);
  return doc === null || !('metadata' in doc) || doc.metadata === undefined || ('unjudged' in doc && !('from' in doc)) ? null : doc;
};

/** An ask's row written under `verb` (`INSERT`, or `INSERT OR IGNORE` where the row may hold it), from its name beneath the run's. */
const askInserted = (tx: KeyTxn, verb: 'INSERT' | 'INSERT OR IGNORE', id: string, named: string, value: string) =>
  Effect.gen(function* () {
    const spent = named.startsWith('done/');
    const name = spent ? named.slice('done/'.length) : named;
    const place = spent ? { of: null, step: null, n: null } : placeOf(name);
    yield* tx.rows.run(`${verb} INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      id,
      name,
      spent ? 1 : 0,
      place.of,
      place.step,
      place.n,
      spent ? null : askAt(value),
      value,
    ]);
  });

/** A word said or a claim started, written as its row under `verb`: which, `skipped` where a claim reads as none, null for neither. */
const wordKept = (tx: KeyTxn, verb: 'INSERT' | 'INSERT OR IGNORE', id: string, name: string, value: string) =>
  Effect.gen(function* () {
    const said = /^said\/(\d+)$/.exec(name);
    if (said?.[1] !== undefined) {
      yield* tx.rows.run(`${verb} INTO run_said (run, n, text) VALUES (?, ?, ?)`, [id, Number(said[1]), value]);
      return 'said' as const;
    }
    if (!name.startsWith('started/')) return null;
    const [node = '', ...part] = name.slice('started/'.length).split('/');
    const child = claimedBy(value);
    if (child === undefined) return 'skipped' as const;
    yield* tx.rows.run(`${verb} INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)`, [id, node, part.join('/'), child]);
    return 'child' as const;
  });

type Found = {
  readonly asks: readonly Held[];
  readonly marks: readonly Held[];
  readonly status: Held | undefined;
  readonly open: Held | undefined;
};

/** The columns of a run's row, from the records Kine held of it. */
const runColumnsOf = (record: Held, found: Found, stamps: { readonly stamp: number; readonly facts: number }, built: boolean) => {
  const id = record.key.slice(RUNS_PREFIX.length);
  const { asks, marks, status, open } = found;
  const read = Option.getOrUndefined(recordOf(record.value));
  const marker = (name: string) => marks.find((r) => r.key === `${runMarksPrefix(id)}${name}`)?.value ?? null;
  const judged = judgedOf(status);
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
    stamp_revision: stamps.stamp,
    facts_revision: stamps.facts,
    open: !built || open !== undefined ? 1 : 0,
    ...(judged === null
      ? { status: null, fingerprint: null, state: null, outcome: null, finished_ms: null, phase: null, unjudged: null }
      : statusColumns(judged)),
  };
  return columns;
};

/** A run's row, and the rows that hang from it, written from the records Kine held of it. */
const runRowMade = (
  tx: KeyTxn,
  record: Held,
  found: {
    readonly asks: readonly Held[];
    readonly marks: readonly Held[];
    readonly status: Held | undefined;
    readonly open: Held | undefined;
  },
  stamps: { readonly stamp: number; readonly facts: number },
  built: boolean,
) =>
  Effect.gen(function* () {
    const id = record.key.slice(RUNS_PREFIX.length);
    const { asks, marks } = found;
    const judged = judgedOf(found.status);
    const columns = runColumnsOf(record, found, stamps, built);
    const names = Object.keys(columns);
    yield* tx.rows.run(
      `INSERT INTO runs (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
      names.map((n) => columns[n] ?? null),
    );
    if (judged !== null)
      for (const [key, value] of Object.entries(judged.metadata.labels))
        yield* tx.rows.run("INSERT INTO labels (kind, namespace, name, key, value) VALUES ('runs', '', ?, ?, ?)", [id, key, value]);
    for (const r of asks) yield* askInserted(tx, 'INSERT', id, r.key.slice(asksPrefix(id).length), r.value);
    for (const r of marks) yield* wordKept(tx, 'INSERT', id, r.key.slice(runMarksPrefix(id).length), r.value);
  });

/** The run's stats record worded again with its facts' stamp where it had the former one's, so no finished run is read again. */
const statsRestamped = (tx: KeyTxn, id: string, was: string, facts: number) =>
  Effect.gen(function* () {
    const stats = yield* tx.get(runStatsKey(id));
    const held = stats === undefined ? undefined : Option.getOrUndefined(statsStampIn(stats.value));
    if (stats !== undefined && held !== undefined && !held.stamp.startsWith('partial:') && formerFactsStamp(held.stamp) === was)
      yield* tx.write(runStatsKey(id), {
        verb: 'update',
        expected: null,
        value: JSON.stringify({ ...Option.getOrElse(statsDocIn(stats.value), () => ({})), stamp: String(facts) }),
      });
  });

/** One run moved, in the transaction `tx`: answers whether a row was made, and each record of it left that no row holds. */
const runMoved = (tx: KeyTxn, record: Held, built: boolean) =>
  Effect.gen(function* () {
    const id = record.key.slice(RUNS_PREFIX.length);
    const asks = yield* tx.list(asksPrefix(id));
    const marks = yield* tx.list(runMarksPrefix(id));
    const status = yield* tx.get(runStatusKey(id));
    const open = yield* tx.get(`${OPENRUNS_PREFIX}${id}`);
    const parts: { readonly group: 0 | 1 | 2; readonly key: string; readonly label: string; readonly revision: number }[] = [
      { group: 0, key: record.key, label: 'record', revision: record.revision },
      ...asks.map((r) => ({ group: 1 as const, key: r.key, label: r.key.slice(asksPrefix(id).length), revision: r.revision })),
      ...marks.map((r) => ({
        group: 2 as const,
        key: r.key,
        label: `mark:${r.key.slice(runMarksPrefix(id).length)}`,
        revision: r.revision,
      })),
    ];
    const person = (label: string) => label.startsWith('mark:') && PERSONS_MARKS.has(label.slice('mark:'.length));
    const facing = parts.filter((p) => !person(p.label));
    const was = [...facing]
      .sort((a, b) => a.group - b.group || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .map((p) => `${p.label}=${p.revision}`)
      .join(';');
    const stamps = { stamp: Math.max(...parts.map((p) => p.revision)), facts: Math.max(...facing.map((p) => p.revision)) };
    if ((yield* runRow(tx, id)) === undefined) yield* runRowMade(tx, record, { asks, marks, status, open }, stamps, built);
    yield* statsRestamped(tx, id, was, stamps.facts);
    for (const prefix of [asksPrefix(id), runMarksPrefix(id)])
      yield* tx.rows.run('DELETE FROM kine WHERE name >= ? AND name < ?', [prefix, endOf(prefix)]);
    yield* tx.rows.run('DELETE FROM kine WHERE name IN (?, ?, ?)', [record.key, runStatusKey(id), `${OPENRUNS_PREFIX}${id}`]);
  });

/**
 * The run records Kine's table still holds moved into the run's tables, each run in one transaction at the revisions its records held,
 * then each card's claim and each marker `nemia delete runs` keeps, then what is left under the old prefixes (the asks, markers, statuses
 * and open marks of runs with no record, and the versions superseded) deleted, said once in the log. Answers how many runs it moved.
 * Cheap where Kine holds none: one probe, which reads the live keys alone and leaves out the asks and markers of runs with no row (kept for
 * `nemia delete runs`), so a store that holds such strays reads as moved, while an ask or marker that arrives beside a run's row is
 * merged.
 * @param keyspace The store's keyspace.
 */
export const runsMoved = (keyspace: Keyspace) =>
  Effect.mapError(moving(keyspace), (err) =>
    err instanceof KeyRefused ? new Conflict({ message: `${err.key} was written while it was moved: run again.` }) : err,
  );

const claimsMoved = Effect.fnUntraced(function* (keyspace: Keyspace) {
  for (const claim of (yield* keyspace.list(CLAIMS_PREFIX)).records) {
    const read = claimOf(claim.value);
    const card = claim.key.slice(CLAIMS_PREFIX.length);
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        if (read === undefined) yield* Effect.logWarning(`${claim.key} was not moved into the card claims: it reads as no claim`);
        else {
          const held = yield* tx.rows.all<{ readonly one: number }>("SELECT 1 AS one FROM card_claims WHERE namespace = '' AND name = ?", [
            card,
          ]);
          if (held.length === 0)
            yield* tx.rows.run(
              'INSERT INTO card_claims (namespace, name, revision, created_revision, run, released, doc) VALUES (?, ?, ?, ?, ?, ?, ?)',
              ['', card, claim.revision, claim.createRevision, read.run, read.released ? 1 : 0, claim.value],
            );
        }
        yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [claim.key]);
      }),
    );
  }
});

const forgettingMoved = Effect.fnUntraced(function* (keyspace: Keyspace) {
  for (const marker of (yield* keyspace.list(FORGETTING_PREFIX)).records) {
    const id = marker.key.slice(FORGETTING_PREFIX.length);
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        const held = yield* tx.rows.all<{ readonly one: number }>("SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?", [
          id,
        ]);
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
});

/** A marker or word of a run that moved before, merged into its row where the row holds none of it, and its old key deleted. */
const markMerged = (tx: KeyTxn, id: string, name: string, value: string) =>
  Effect.gen(function* () {
    const part = yield* wordKept(tx, 'INSERT OR IGNORE', id, name, value);
    if (part === 'said' || part === 'child') yield* runPutIfThere(tx, id, part);
    if (part !== null) return;
    const marker = RUN_MARKERS.find((m) => m === name);
    if (marker === undefined) return;
    const [held] = yield* tx.rows.all<{ readonly value: string | null }>(
      `SELECT ${marker} AS value FROM runs WHERE namespace = '' AND name = ?`,
      [id],
    );
    if (held?.value === null) yield* runPutIfThere(tx, id, marker, { [marker]: value });
  });

/** The id a key beneath `prefix` names a run by, and what follows it, or undefined where it names no part. */
const splitOf = (key: string, prefix: string) => {
  const rest = key.slice(prefix.length);
  const slash = rest.indexOf('/');
  return slash < 0 ? undefined : ([rest.slice(0, slash), rest.slice(slash + 1)] as const);
};

const marksMerged = Effect.fnUntraced(function* (keyspace: Keyspace) {
  for (const mark of (yield* keyspace.list(RUNMARKS_PREFIX)).records) {
    const at = splitOf(mark.key, RUNMARKS_PREFIX);
    if (at === undefined) continue;
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        if ((yield* runRow(tx, at[0])) === undefined) return;
        yield* markMerged(tx, at[0], at[1], mark.value);
        yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [mark.key]);
      }),
    );
  }
});

const asksMerged = Effect.fnUntraced(function* (keyspace: Keyspace) {
  for (const ask of (yield* keyspace.list(ASKS_PREFIX)).records) {
    const at = splitOf(ask.key, ASKS_PREFIX);
    if (at === undefined) continue;
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        if ((yield* runRow(tx, at[0])) === undefined) return;
        yield* askInserted(tx, 'INSERT OR IGNORE', at[0], at[1], ask.value);
        yield* runPutIfThere(tx, at[0], 'ask');
        yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [ask.key]);
      }),
    );
  }
});

/**
 * The old prefixes whose keys are deleted once every run has moved: the asks and markers of a run with no row stay, for
 * `nemia delete runs` to name and remove.
 */
const DROPPED_PREFIXES = MOVED_PREFIXES.filter((prefix) => prefix !== ASKS_PREFIX && prefix !== RUNMARKS_PREFIX);

const oldKeysDropped = Effect.fnUntraced(function* (keyspace: Keyspace) {
  const strays = yield* keyspace.rows.all<{ readonly n: number }>(
    `SELECT COUNT(DISTINCT name) AS n FROM kine WHERE deleted = 0 AND (${DROPPED_PREFIXES.map(() => '(name >= ? AND name < ?)').join(' OR ')})`,
    DROPPED_PREFIXES.flatMap((prefix) => [prefix, endOf(prefix)]),
  );
  if ((strays[0]?.n ?? 0) > 0)
    yield* Effect.logWarning(
      `${strays[0]?.n} statuses and open marks of runs the store holds none of were dropped while the runs were moved`,
    );
  yield* keyspace.within((tx) =>
    Effect.gen(function* () {
      for (const prefix of DROPPED_PREFIXES) yield* tx.rows.run('DELETE FROM kine WHERE name >= ? AND name < ?', [prefix, endOf(prefix)]);
      yield* tx.rows.run('DELETE FROM kine WHERE name = ?', [OPEN_MARKS_BUILT]);
    }),
  );
});

const moving = Effect.fnUntraced(function* (keyspace: Keyspace) {
  const live = 'deleted = 0 AND id = (SELECT MAX(k2.id) FROM kine AS k2 WHERE k2.name = kine.name)';
  const held = [...DROPPED_PREFIXES.map(() => '(name >= ? AND name < ?)'), 'name = ?'].join(' OR ');
  const named = (prefix: string) =>
    `SELECT 1 FROM kine WHERE ${live} AND name >= ? AND name < ? AND EXISTS (SELECT 1 FROM runs WHERE namespace = '' AND name = substr(kine.name, ${prefix.length + 1}, instr(substr(kine.name, ${prefix.length + 1}), '/') - 1))`;
  const left = yield* keyspace.rows.all<{ readonly one: number }>(
    `SELECT 1 AS one FROM kine WHERE ${live} AND (${held}) UNION ALL ${named(ASKS_PREFIX)} UNION ALL ${named(RUNMARKS_PREFIX)} LIMIT 1`,
    [
      ...DROPPED_PREFIXES.flatMap((prefix) => [prefix, endOf(prefix)]),
      OPEN_MARKS_BUILT,
      ASKS_PREFIX,
      endOf(ASKS_PREFIX),
      RUNMARKS_PREFIX,
      endOf(RUNMARKS_PREFIX),
    ],
  );
  if (left.length === 0) return 0;
  const built = (yield* keyspace.get(OPEN_MARKS_BUILT)) !== undefined;
  let moved = 0;
  for (const record of (yield* keyspace.list(RUNS_PREFIX)).records) {
    yield* keyspace.within((tx) => runMoved(tx, record, built));
    moved += 1;
  }
  yield* claimsMoved(keyspace);
  yield* forgettingMoved(keyspace);
  yield* marksMerged(keyspace);
  yield* asksMerged(keyspace);
  yield* oldKeysDropped(keyspace);
  return moved;
});
