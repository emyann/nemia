/**
 * A run's parts planted, read and dropped by the rows that hold them, for `testing.ts`'s seam alone: the run's row in `runs` (its record,
 * its observed status and each marker), the rows that hang from it (its asks, the words said to its steps, the claims its nodes hold on the
 * runs they started), the card claims and the markers `nemia delete runs` keeps. Each is written as the Run door writes that part of a
 * run, its row moved as it moves it, so a test plants a run as no verb would without naming a key of the keyspace.
 */
import { Effect, Option, Schema } from 'effect';
import { type Cell, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { labelsWritten } from '../keyspace/labels.store.ts';
import { askWritten, runPut, runPutIfThere, runRemoved, runRow, type RowReads } from './rows.store.ts';
import { claimedBy, claimOf, claimPut, claimRowOf } from './claims.store.ts';
import { statusColumns } from '../run-status/index.ts';
import { recordIn as statusIn } from '../run-status/run-status.store.ts';
import { runNamespace } from '../run-list/index.ts';
import { RUN_MARKERS, type RunMarker } from './run-keys.ts';

/** The text a part holds and the revision of the row it is held in. */
export type HeldText = { readonly value: string; readonly revision: number };

/** A part of a run, or a row beside the runs, by the row that holds it. */
export type Part =
  | { readonly of: 'run'; readonly id: string }
  | { readonly of: 'ask'; readonly id: string; readonly name: string; readonly spent: boolean }
  | { readonly of: 'marker'; readonly id: string; readonly marker: RunMarker }
  | { readonly of: 'said'; readonly id: string; readonly n: number }
  | { readonly of: 'child'; readonly id: string; readonly node: string; readonly part: string }
  | { readonly of: 'claim'; readonly card: string }
  | { readonly of: 'forgetting'; readonly id: string }
  | { readonly of: 'status'; readonly id: string };

/**
 * The text the part `part` holds, and the revision of its run's row (of its own row, for a card claim or a forgetting marker); undefined
 * where it is not there.
 * @param keyspace The reads of the keyspace's rows.
 * @param part The part read.
 */
export const partHeld = (keyspace: RowReads, part: Part) => {
  const rows = (text: string, params: readonly Cell[]) => Effect.map(keyspace.rows.all<HeldText>(text, params), (found) => found[0]);
  switch (part.of) {
    case 'run':
      return rows("SELECT doc AS value, revision FROM runs WHERE namespace = '' AND name = ?", [part.id]);
    case 'status':
      return rows("SELECT status AS value, revision FROM runs WHERE namespace = '' AND name = ? AND status IS NOT NULL", [part.id]);
    case 'marker':
      return rows(`SELECT ${part.marker} AS value, revision FROM runs WHERE namespace = '' AND name = ? AND ${part.marker} IS NOT NULL`, [
        part.id,
      ]);
    case 'ask':
      return rows(
        "SELECT a.doc AS value, r.revision AS revision FROM run_asks a JOIN runs r ON r.namespace = '' AND r.name = a.run WHERE a.run = ? AND a.spent = ? AND a.name = ?",
        [part.id, part.spent ? 1 : 0, part.name],
      );
    case 'said':
      return rows(
        "SELECT s.text AS value, r.revision AS revision FROM run_said s JOIN runs r ON r.namespace = '' AND r.name = s.run WHERE s.run = ? AND s.n = ?",
        [part.id, part.n],
      );
    case 'child':
      return Effect.map(
        keyspace.rows.all<{ readonly child: string; readonly revision: number }>(
          "SELECT c.child AS child, r.revision AS revision FROM run_children c JOIN runs r ON r.namespace = '' AND r.name = c.parent WHERE c.parent = ? AND c.node = ? AND c.part = ?",
          [part.id, part.node, part.part],
        ),
        (found) => (found[0] === undefined ? undefined : { value: JSON.stringify({ run: found[0].child }), revision: found[0].revision }),
      );
    case 'claim':
      return rows("SELECT doc AS value, revision FROM card_claims WHERE namespace = '' AND name = ?", [part.card]);
    case 'forgetting':
      return rows("SELECT doc AS value, revision FROM run_forgetting WHERE namespace = '' AND name = ?", [part.id]);
  }
};

/** The text `text` as the field `name` of a record's JSON, a string, or null where it is none. */
const fieldOf = (read: unknown, name: string) => {
  const value: unknown = typeof read === 'object' && read !== null ? (read as Record<string, unknown>)[name] : undefined;
  return typeof value === 'string' ? value : null;
};

/** The record `text` reads as, or null where it reads as no object. */
const readJson = (text: string) => Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text));

/** The run's row that a marker, ask, word or claim hangs from, made with an empty record where the run has none. */
const rowOf = (tx: KeyTxn, id: string) =>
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
 * `text` planted as the part `part`, in `tx`: what the Run door writes of that part of a run, its row moved as it moves it. A part of a
 * run with no row yet makes the row, with an empty record (`plantRun` writes over it), which the door reads as a record that does not
 * read.
 * @param tx The transaction written in.
 * @param part The part planted.
 * @param text The part's text.
 * @param points The keys of the frozen records a run's record names.
 */
export const partPlanted = (tx: KeyTxn, part: Part, text: string, points: readonly string[] = []) =>
  Effect.gen(function* () {
    switch (part.of) {
      case 'run':
        yield* runPlanted(tx, part.id, text, points);
        return;
      case 'ask':
        yield* rowOf(tx, part.id);
        if (part.spent) {
          yield* tx.rows.run('DELETE FROM run_asks WHERE run = ? AND spent = 1 AND name = ?', [part.id, part.name]);
          yield* tx.rows.run('INSERT INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, 1, NULL, NULL, NULL, NULL, ?)', [
            part.id,
            part.name,
            text,
          ]);
          yield* runPutIfThere(tx, part.id, 'ask');
        } else yield* askWritten(tx, part.id, part.name, text, true);
        return;
      case 'marker':
        yield* rowOf(tx, part.id);
        yield* runPutIfThere(tx, part.id, part.marker, { [part.marker]: text });
        return;
      case 'said':
        yield* rowOf(tx, part.id);
        yield* tx.rows.run('INSERT OR REPLACE INTO run_said (run, n, text) VALUES (?, ?, ?)', [part.id, part.n, text]);
        yield* runPutIfThere(tx, part.id, 'said');
        return;
      case 'child': {
        yield* rowOf(tx, part.id);
        const child = claimedBy(text);
        if (child === undefined)
          throw new Error(`plantChild: the claim of ${part.id}'s node ${part.node} names no run: plant {"run": "<id>"}`);
        yield* tx.rows.run('INSERT OR REPLACE INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)', [
          part.id,
          part.node,
          part.part,
          child,
        ]);
        yield* runPutIfThere(tx, part.id, 'child');
        return;
      }
      case 'claim': {
        const claim = claimOf(text);
        if (claim === undefined) throw new Error(`plantClaim: the claim on ${part.card} names no run: plant {"run": "<id>"}`);
        yield* claimPut(tx, part.card, claim, (yield* claimRowOf(tx, part.card)) !== undefined);
        return;
      }
      case 'forgetting': {
        const there = yield* tx.rows.all<{ readonly one: number }>(
          "SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?",
          [part.id],
        );
        yield* tx.put('run_forgetting', {
          verb: there.length === 0 ? 'create' : 'update',
          namespace: '',
          name: part.id,
          expected: null,
          columns: { doc: text },
          files: [],
        });
        return;
      }
      case 'status': {
        yield* rowOf(tx, part.id);
        const doc = statusIn(text);
        if (doc === null)
          throw new Error(
            `plantRunStatus: the status planted for ${part.id} is no observed status: plant a status the run controller writes`,
          );
        yield* runPut(tx, part.id, 'status', statusColumns(doc));
        yield* labelsWritten(tx, 'runs', '', part.id, doc.metadata.labels);
        return;
      }
    }
  });

/**
 * The part `part` taken away in `tx`, there or not: a run's row with every row that hangs from it.
 * @param tx The transaction written in.
 * @param part The part dropped.
 */
export const partDropped = (tx: KeyTxn, part: Part) =>
  Effect.gen(function* () {
    switch (part.of) {
      case 'run':
        yield* runRemoved(tx, part.id);
        return;
      case 'ask':
        yield* tx.rows.run('DELETE FROM run_asks WHERE run = ? AND spent = ? AND name = ?', [part.id, part.spent ? 1 : 0, part.name]);
        yield* runPutIfThere(tx, part.id, 'ask');
        return;
      case 'marker':
        yield* runPutIfThere(tx, part.id, part.marker, { [part.marker]: null });
        return;
      case 'said':
        yield* tx.rows.run('DELETE FROM run_said WHERE run = ? AND n = ?', [part.id, part.n]);
        yield* runPutIfThere(tx, part.id, 'said');
        return;
      case 'child':
        yield* tx.rows.run('DELETE FROM run_children WHERE parent = ? AND node = ? AND part = ?', [part.id, part.node, part.part]);
        yield* runPutIfThere(tx, part.id, 'child');
        return;
      case 'claim':
        if ((yield* claimRowOf(tx, part.card)) !== undefined)
          yield* tx.put('card_claims', { verb: 'delete', namespace: '', name: part.card, expected: null, columns: {}, files: [] });
        return;
      case 'forgetting': {
        const there = yield* tx.rows.all<{ readonly one: number }>(
          "SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?",
          [part.id],
        );
        if (there.length > 0)
          yield* tx.put('run_forgetting', { verb: 'delete', namespace: '', name: part.id, expected: null, columns: {}, files: [] });
        return;
      }
      case 'status':
        yield* runPutIfThere(tx, part.id, 'status', {
          status: null,
          fingerprint: null,
          state: null,
          outcome: null,
          finished_ms: null,
          phase: null,
          unjudged: null,
        });
        yield* tx.rows.run("DELETE FROM labels WHERE kind = 'runs' AND namespace = '' AND name = ?", [part.id]);
        return;
    }
  });

/**
 * The ids of the runs that have a row, sorted.
 * @param keyspace The reads of the keyspace's rows.
 */
export const runIdsHeld = (keyspace: RowReads) =>
  Effect.map(keyspace.rows.all<{ readonly name: string }>("SELECT name FROM runs WHERE namespace = '' ORDER BY name"), (rows) =>
    rows.map((row) => row.name),
  );

/**
 * The cards a run holds a claim on, sorted.
 * @param keyspace The reads of the keyspace's rows.
 */
export const claimedCardsHeld = (keyspace: RowReads) =>
  Effect.map(keyspace.rows.all<{ readonly name: string }>("SELECT name FROM card_claims WHERE namespace = '' ORDER BY name"), (rows) =>
    rows.map((row) => row.name),
  );

/**
 * The ids of the runs `nemia delete runs` keeps a marker of, sorted.
 * @param keyspace The reads of the keyspace's rows.
 */
export const forgottenHeld = (keyspace: RowReads) =>
  Effect.map(keyspace.rows.all<{ readonly name: string }>("SELECT name FROM run_forgetting WHERE namespace = '' ORDER BY name"), (rows) =>
    rows.map((row) => row.name),
  );

/**
 * The names of the run's asks, each waiting one by its name and each spent one under `done/`, sorted.
 * @param keyspace The reads of the keyspace's rows.
 * @param id The run's id.
 */
export const askNamesHeld = (keyspace: RowReads, id: string) =>
  Effect.map(
    keyspace.rows.all<{ readonly name: string; readonly spent: number }>('SELECT name, spent FROM run_asks WHERE run = ?', [id]),
    (rows) => rows.map((row) => `${row.spent === 1 ? 'done/' : ''}${row.name}`).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  );

/**
 * The names of the run's markers, the words said to its steps (`said/<n>`) and the claims its nodes hold
 * (`started/<node>[/<part>]`), sorted.
 * @param keyspace The reads of the keyspace's rows.
 * @param id The run's id.
 */
export const markerNamesHeld = (keyspace: RowReads, id: string) =>
  Effect.gen(function* () {
    const names: string[] = [];
    const set = RUN_MARKERS.map((m) => `(${m} IS NOT NULL) AS ${m}`).join(', ');
    const [row] = yield* keyspace.rows.all<Record<string, number>>(`SELECT ${set} FROM runs WHERE namespace = '' AND name = ?`, [id]);
    for (const marker of RUN_MARKERS) if (row?.[marker] === 1) names.push(marker);
    for (const said of yield* keyspace.rows.all<{ readonly n: number }>('SELECT n FROM run_said WHERE run = ?', [id]))
      names.push(`said/${said.n}`);
    for (const child of yield* keyspace.rows.all<{ readonly node: string; readonly part: string }>(
      'SELECT node, part FROM run_children WHERE parent = ?',
      [id],
    ))
      names.push(`started/${child.node}${child.part === '' ? '' : `/${child.part}`}`);
    return names.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  });
