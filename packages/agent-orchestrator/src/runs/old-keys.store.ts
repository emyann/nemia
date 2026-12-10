/**
 * The old key layout of a run's parts, over the run's tables: what a test says as `/registry/runs/<id>`, `asks/`, `runmarks/` and the rest
 * (`placeOfKey`) read from, planted into and dropped from the row that holds it, for `testing.ts`'s seam alone. Held only until the card
 * `run-core-tests-plant-runs-as-ih06` rewrites the tests to plant a run's rows directly, which removes this file.
 */
import { Effect, Option, Schema } from 'effect';
import { type Cell, type Keyspace, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { labelsWritten } from '../keyspace/labels.store.ts';
import { askWritten, runPut, runPutIfThere, runRemoved, runRow, type RowReads } from './rows.store.ts';
import { claimedBy, claimOf, claimPut, claimRowOf } from './claims.store.ts';
import { statusColumns } from '../run-status/index.ts';
import { recordIn as statusIn } from '../run-status/run-status.store.ts';
import { runNamespace } from '../run-list/index.ts';
import {
  ASKS_PREFIX,
  asksPrefix,
  CLAIMS_PREFIX,
  RUN_FORGETTING_PREFIX,
  RUN_MARKERS,
  RUNS_PREFIX,
  RUNSTATUS_PREFIX,
  FORGETTING_PREFIX,
  RUNMARKS_PREFIX,
  runMarkKey,
  runMarksPrefix,
  type RunMarker,
} from './run-keys.ts';

export type HeldText = { readonly value: string; readonly revision: number };

/**
 * A key of the old layout (a run's record, ask, marker, word, claim on a child, card claim, forgetting marker or status), read as
 * the table row it is now.
 */
export type Place =
  | { readonly of: 'run'; readonly id: string }
  | { readonly of: 'ask'; readonly id: string; readonly name: string; readonly spent: boolean }
  | { readonly of: 'marker'; readonly id: string; readonly marker: RunMarker }
  | { readonly of: 'said'; readonly id: string; readonly n: number }
  | { readonly of: 'child'; readonly id: string; readonly node: string; readonly part: string }
  | { readonly of: 'claim'; readonly card: string }
  | { readonly of: 'forgetting'; readonly id: string }
  | { readonly of: 'status'; readonly id: string };

/**
 * The place a key of the old layout names, or undefined for a key the keyspace still holds as it is.
 * @param key The key.
 */
export const placeOfKey = (key: string) => {
  if (key.startsWith(RUNS_PREFIX)) return { of: 'run', id: key.slice(RUNS_PREFIX.length) } satisfies Place;
  if (key.startsWith(CLAIMS_PREFIX)) return { of: 'claim', card: key.slice(CLAIMS_PREFIX.length) } satisfies Place;
  if (key.startsWith(FORGETTING_PREFIX)) return { of: 'forgetting', id: key.slice(FORGETTING_PREFIX.length) } satisfies Place;
  if (key.startsWith(RUN_FORGETTING_PREFIX)) return { of: 'forgetting', id: key.slice(RUN_FORGETTING_PREFIX.length) } satisfies Place;
  if (key.startsWith(RUNSTATUS_PREFIX)) return { of: 'status', id: key.slice(RUNSTATUS_PREFIX.length) } satisfies Place;
  if (key.startsWith(ASKS_PREFIX)) {
    const rest = key.slice(ASKS_PREFIX.length);
    const slash = rest.indexOf('/');
    const name = rest.slice(slash + 1);
    const spent = name.startsWith('done/');
    return { of: 'ask', id: rest.slice(0, slash), name: spent ? name.slice('done/'.length) : name, spent } satisfies Place;
  }
  if (key.startsWith(RUNMARKS_PREFIX)) {
    const rest = key.slice(RUNMARKS_PREFIX.length);
    const slash = rest.indexOf('/');
    const id = rest.slice(0, slash);
    const name = rest.slice(slash + 1);
    const said = /^said\/(\d+)$/.exec(name);
    if (said?.[1] !== undefined) return { of: 'said', id, n: Number(said[1]) } satisfies Place;
    if (name.startsWith('started/')) {
      const [node = '', ...part] = name.slice('started/'.length).split('/');
      return { of: 'child', id, node, part: part.join('/') } satisfies Place;
    }
    const marker = RUN_MARKERS.find((m) => m === name);
    if (marker !== undefined) return { of: 'marker', id, marker } satisfies Place;
  }
  return undefined;
};

/**
 * The run's table row that `place` hangs from, and the revision it is at.
 * @param keyspace The reads of the keyspace's rows.
 * @param place The place a key of the old layout names.
 */
export const heldAtPlace = (keyspace: RowReads, place: Place) => {
  const rows = (text: string, params: readonly Cell[]) => Effect.map(keyspace.rows.all<HeldText>(text, params), (found) => found[0]);
  switch (place.of) {
    case 'run':
      return rows("SELECT doc AS value, revision FROM runs WHERE namespace = '' AND name = ?", [place.id]);
    case 'status':
      return rows("SELECT status AS value, revision FROM runs WHERE namespace = '' AND name = ? AND status IS NOT NULL", [place.id]);
    case 'marker':
      return rows(`SELECT ${place.marker} AS value, revision FROM runs WHERE namespace = '' AND name = ? AND ${place.marker} IS NOT NULL`, [
        place.id,
      ]);
    case 'ask':
      return rows(
        "SELECT a.doc AS value, r.revision AS revision FROM run_asks a JOIN runs r ON r.namespace = '' AND r.name = a.run WHERE a.run = ? AND a.spent = ? AND a.name = ?",
        [place.id, place.spent ? 1 : 0, place.name],
      );
    case 'said':
      return rows(
        "SELECT s.text AS value, r.revision AS revision FROM run_said s JOIN runs r ON r.namespace = '' AND r.name = s.run WHERE s.run = ? AND s.n = ?",
        [place.id, place.n],
      );
    case 'child':
      return Effect.map(
        keyspace.rows.all<{ readonly child: string; readonly revision: number }>(
          "SELECT c.child AS child, r.revision AS revision FROM run_children c JOIN runs r ON r.namespace = '' AND r.name = c.parent WHERE c.parent = ? AND c.node = ? AND c.part = ?",
          [place.id, place.node, place.part],
        ),
        (found) => (found[0] === undefined ? undefined : { value: JSON.stringify({ run: found[0].child }), revision: found[0].revision }),
      );
    case 'claim':
      return rows("SELECT doc AS value, revision FROM card_claims WHERE namespace = '' AND name = ?", [place.card]);
    case 'forgetting':
      return rows("SELECT doc AS value, revision FROM run_forgetting WHERE namespace = '' AND name = ?", [place.id]);
  }
};

/** The keys of the old layout the `runs` table's rows were held at: a run's record, its status and each marker it holds. */
const runTableKeys = (keyspace: Keyspace) =>
  Effect.gen(function* () {
    const keys: string[] = [];
    const markers = RUN_MARKERS.map((m) => `(${m} IS NOT NULL) AS ${m}`).join(', ');
    for (const row of yield* keyspace.rows.all<Record<string, number | string>>(
      `SELECT name, (status IS NOT NULL) AS status, ${markers} FROM runs WHERE namespace = ''`,
    )) {
      const id = String(row.name);
      keys.push(`${RUNS_PREFIX}${id}`);
      if (row.status === 1) keys.push(`${RUNSTATUS_PREFIX}${id}`);
      for (const marker of RUN_MARKERS) if (row[marker] === 1) keys.push(runMarkKey(id, marker));
    }
    return keys;
  });

/**
 * Every key of the old layout the run's tables hold, as the keys they were held at.
 * @param keyspace The keyspace whose tables are read.
 */
export const tableKeys = (keyspace: Keyspace) =>
  Effect.gen(function* () {
    const keys: string[] = yield* runTableKeys(keyspace);
    for (const row of yield* keyspace.rows.all<{ readonly run: string; readonly name: string; readonly spent: number }>(
      'SELECT run, name, spent FROM run_asks',
    ))
      keys.push(`${asksPrefix(row.run)}${row.spent === 1 ? 'done/' : ''}${row.name}`);
    for (const row of yield* keyspace.rows.all<{ readonly run: string; readonly n: number }>('SELECT run, n FROM run_said'))
      keys.push(`${runMarksPrefix(row.run)}said/${row.n}`);
    for (const row of yield* keyspace.rows.all<{ readonly parent: string; readonly node: string; readonly part: string }>(
      'SELECT parent, node, part FROM run_children',
    ))
      keys.push(`${runMarksPrefix(row.parent)}started/${row.node}${row.part === '' ? '' : `/${row.part}`}`);
    for (const row of yield* keyspace.rows.all<{ readonly name: string }>("SELECT name FROM card_claims WHERE namespace = ''"))
      keys.push(`${CLAIMS_PREFIX}${row.name}`);
    for (const row of yield* keyspace.rows.all<{ readonly name: string }>("SELECT name FROM run_forgetting WHERE namespace = ''"))
      keys.push(`${RUN_FORGETTING_PREFIX}${row.name}`);
    return keys;
  });

/** The text `text` as the field `name` of a record's JSON, a string, or null where it is none. */
const fieldOf = (read: unknown, name: string) => {
  const value: unknown = typeof read === 'object' && read !== null ? (read as Record<string, unknown>)[name] : undefined;
  return typeof value === 'string' ? value : null;
};

/** The record `text` reads as, or null where it reads as no object. */
const readJson = (text: string) => Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text));

/**
 * The run's row that a marker, ask, word or claim hangs from, made with an empty record where the run has none: a store of this test's
 * plants the part before the run's record (`plantRecord` at `runKey` writes over it), as a person's file once stood before it, and the
 * door reads such a row as a record that does not read.
 */
const rowOf = (tx: KeyTxn, _key: string, id: string) =>
  Effect.gen(function* () {
    if ((yield* runRow(tx, id)) === undefined)
      yield* runPut(tx, id, 'record', {
        doc: '{}',
        factory: null,
        run_namespace: runNamespace(undefined),
        card: null,
        parent: null,
        created_at: null,
      });
  });

/** A run's record `text` planted as the run `id`'s row, its factory, card, parent and creation read off it. */
const runPlanted = (tx: KeyTxn, id: string, text: string, points: readonly string[]) =>
  Effect.gen(function* () {
    const read = readJson(text);
    const factory = fieldOf(read, 'factory');
    const from: unknown = typeof read === 'object' && read !== null ? (read as Record<string, unknown>).from : undefined;
    const by: unknown = typeof read === 'object' && read !== null ? (read as Record<string, unknown>).startedBy : undefined;
    yield* runPut(
      tx,
      id,
      'record',
      {
        doc: text,
        factory,
        run_namespace: runNamespace(factory ?? undefined),
        card: fieldOf(from, 'inbox'),
        parent: fieldOf(by, 'run'),
        created_at: fieldOf(read, 'createdAt'),
      },
      points,
    );
  });

/**
 * `text` planted as the row `place` names, in `tx`: what the Run door writes of that part of a run, its row moved as it moves it.
 * @param tx The transaction written in.
 * @param key The key of the old layout planted at.
 * @param place The place that key names.
 * @param text The record's text.
 * @param points The keys of the frozen records the run's record names.
 */
export const plantedAt = (tx: KeyTxn, key: string, place: Place, text: string, points: readonly string[]) =>
  Effect.gen(function* () {
    switch (place.of) {
      case 'run':
        yield* runPlanted(tx, place.id, text, points);
        return;
      case 'ask':
        yield* rowOf(tx, key, place.id);
        if (place.spent) {
          yield* tx.rows.run('DELETE FROM run_asks WHERE run = ? AND spent = 1 AND name = ?', [place.id, place.name]);
          yield* tx.rows.run('INSERT INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, 1, NULL, NULL, NULL, NULL, ?)', [
            place.id,
            place.name,
            text,
          ]);
          yield* runPutIfThere(tx, place.id, 'ask');
        } else yield* askWritten(tx, place.id, place.name, text, true);
        return;
      case 'marker':
        yield* rowOf(tx, key, place.id);
        yield* runPutIfThere(tx, place.id, place.marker, { [place.marker]: text });
        return;
      case 'said':
        yield* rowOf(tx, key, place.id);
        yield* tx.rows.run('INSERT OR REPLACE INTO run_said (run, n, text) VALUES (?, ?, ?)', [place.id, place.n, text]);
        yield* runPutIfThere(tx, place.id, 'said');
        return;
      case 'child': {
        yield* rowOf(tx, key, place.id);
        const child = claimedBy(text);
        if (child === undefined) throw new Error(`plantRecord: ${key} holds no claim on a run: plant {"run": "<id>"}`);
        yield* tx.rows.run('INSERT OR REPLACE INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)', [
          place.id,
          place.node,
          place.part,
          child,
        ]);
        yield* runPutIfThere(tx, place.id, 'child');
        return;
      }
      case 'claim': {
        const claim = claimOf(text);
        if (claim === undefined) throw new Error(`plantRecord: ${key} holds no claim: plant {"run": "<id>"}`);
        yield* claimPut(tx, place.card, claim, (yield* claimRowOf(tx, place.card)) !== undefined);
        return;
      }
      case 'forgetting': {
        const there = yield* tx.rows.all<{ readonly one: number }>(
          "SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?",
          [place.id],
        );
        yield* tx.put('run_forgetting', {
          verb: there.length === 0 ? 'create' : 'update',
          namespace: '',
          name: place.id,
          expected: null,
          columns: { doc: text },
          files: [],
        });
        return;
      }
      case 'status': {
        yield* rowOf(tx, key, place.id);
        const doc = statusIn(text);
        if (doc === null) throw new Error(`plantRecord: ${key} holds no observed status`);
        yield* runPut(tx, place.id, 'status', statusColumns(doc));
        yield* labelsWritten(tx, 'runs', '', place.id, doc.metadata.labels);
        return;
      }
    }
  });

/**
 * The row `place` names taken away in `tx`, there or not.
 * @param tx The transaction written in.
 * @param place The place a key of the old layout names.
 */
export const droppedAt = (tx: KeyTxn, place: Place) =>
  Effect.gen(function* () {
    switch (place.of) {
      case 'run':
        yield* runRemoved(tx, place.id);
        return;
      case 'ask':
        yield* tx.rows.run('DELETE FROM run_asks WHERE run = ? AND spent = ? AND name = ?', [place.id, place.spent ? 1 : 0, place.name]);
        yield* runPutIfThere(tx, place.id, 'ask');
        return;
      case 'marker':
        yield* runPutIfThere(tx, place.id, place.marker, { [place.marker]: null });
        return;
      case 'said':
        yield* tx.rows.run('DELETE FROM run_said WHERE run = ? AND n = ?', [place.id, place.n]);
        yield* runPutIfThere(tx, place.id, 'said');
        return;
      case 'child':
        yield* tx.rows.run('DELETE FROM run_children WHERE parent = ? AND node = ? AND part = ?', [place.id, place.node, place.part]);
        yield* runPutIfThere(tx, place.id, 'child');
        return;
      case 'claim':
        if ((yield* claimRowOf(tx, place.card)) !== undefined)
          yield* tx.put('card_claims', { verb: 'delete', namespace: '', name: place.card, expected: null, columns: {}, files: [] });
        return;
      case 'forgetting': {
        const there = yield* tx.rows.all<{ readonly one: number }>(
          "SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?",
          [place.id],
        );
        if (there.length > 0)
          yield* tx.put('run_forgetting', { verb: 'delete', namespace: '', name: place.id, expected: null, columns: {}, files: [] });
        return;
      }
      case 'status':
        yield* runPutIfThere(tx, place.id, 'status', {
          status: null,
          fingerprint: null,
          state: null,
          outcome: null,
          finished_ms: null,
          phase: null,
          unjudged: null,
        });
        yield* tx.rows.run("DELETE FROM labels WHERE kind = 'runs' AND namespace = '' AND name = ?", [place.id]);
        return;
    }
  });
