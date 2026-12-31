/**
 * A kind's import: the one way a door whose records moved into the keyspace (`keyspace.store.ts`) takes up the files a store kept of them
 * before, and names no aggregate. A kind (`ImportKind`) says the folders its files are in, how to list them, how one file reads (the key
 * it goes to, its record's value and the keys it points to) and where it is moved aside; `kindKeyspace` opens the store's keyspace with
 * its files imported, every file asked of `importAct` (`import.ts`, proved by `contracts/kind-import.contract.ts`) before anything is
 * written or moved, then each record whose key is not held made in one transaction (a key under a doc table's prefix as its row), then
 * each file read moved aside under
 * `<store>/imported/`, never over a file there and never deleted. A file over the keyspace's ceiling stops the import whole, refused
 * `Invalid` naming it; a file that does not read as its kind stays where it is, said in the log.
 *
 * Level-triggered: the import is due whenever the kind's
 * folders moved since this process last imported them (their change times, and their names while a change time is fresh: the mark),
 * so a file a person or an older process drops beside the keyspace is imported at the next open. Under `importsAskedOnce`, as a pass
 * of the tick is, the folders are asked about once for each kind, so a file dropped after that is imported by the next pass. A failed
 * import is not kept, so the next open imports again, in the same pass too. An import is a write a GET may make: whether the folders
 * moved is asked through the request's look, and once they did, the import reads the disk itself.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Context, Effect, Semaphore } from 'effect';
import { FileReads, fileReads } from '../file-reads/file-reads.store.ts';
import { fromThrow } from '../door/door.store.ts';
import { Conflict, Invalid, type Refusal } from '../refusal/refusal.ts';
import { importAct, type FileRead } from './import.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING, type Cell, type Keyspace, type KeyTxn } from './keyspace.store.ts';
import { isDocTable, tableOfKey, type TableName } from './keyspace.ts';

/**
 * How one file of a kind reads: its record's value (a row of a doc table), or the columns of its row
 * and what writes the rows that hang from it, in the same transaction (a row of a table), or what inserts its plain row (a table with
 * no revision: `held` of the file says how to tell it is there), or why it is no record of its kind.
 */
type KindRead =
  | { readonly value: string }
  | { readonly columns: Readonly<Record<string, Cell>>; readonly then?: (tx: KeyTxn) => Effect.Effect<void> }
  | { readonly insert: (tx: KeyTxn) => Effect.Effect<void> }
  | { readonly unreadable: string };

/** The row of a table a file's record goes to. */
type KindRow = { readonly table: TableName; readonly namespace: string; readonly name: string };

/**
 * One file of a kind: where it is, where its record goes (a key under a doc table's prefix, or the row of a table), where it is moved once
 * imported, and how its text reads.
 */
type KindFile = {
  readonly file: string;
  readonly aside: string;
  readonly read: (text: string) => KindRead;
} & (
  | { readonly key: string; readonly row?: undefined; readonly held?: undefined }
  | { readonly row: KindRow; readonly key?: undefined; readonly held?: undefined }
  | { readonly held: { readonly text: string; readonly params: readonly Cell[] }; readonly key?: undefined; readonly row?: undefined }
);

/**
 * A kind of record whose files a store kept before the keyspace: its name (one import per kind and store), the folders its files are in
 * (whose change times are the import's mark), its files as they are now, and the entries of its folders it never takes up, each with
 * why, which an import says in the log and leaves where they are.
 */
export type ImportKind = {
  readonly name: string;
  readonly folders: (home: string) => readonly string[];
  readonly files: (home: string) => readonly KindFile[];
  readonly strays?: (home: string) => readonly { readonly entry: string; readonly why: string }[];
};

/**
 * The names of the entries of `dir`, sorted; none where it cannot be listed.
 * @param dir The folder listed.
 */
export const entriesIn = (dir: string) => {
  try {
    return fileReads.readdirSync(dir).sort();
  } catch {
    return [];
  }
};

/**
 * The names of the files of `dir` that end with `end`, without it, sorted; none where it cannot be listed.
 * @param dir The folder listed.
 * @param end The ending each name has, cut off.
 */
export const namesIn = (dir: string, end: string) => {
  try {
    return fileReads
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(end) && !d.name.startsWith('.'))
      .map((d) => d.name.slice(0, -end.length))
      .sort();
  } catch {
    return [];
  }
};

/**
 * The names of the entries of `dir` that `namesIn` leaves, sorted: each that is no file ending with `end`, a link included whatever it
 * leads to, but a hidden one; none where it cannot be listed.
 * @param dir The folder listed.
 * @param end The ending a file of the kind has.
 */
export const othersIn = (dir: string, end: string) => {
  try {
    return fileReads
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') && !(d.isFile() && d.name.endsWith(end)))
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
};

/**
 * Where the import moves a file of the store `home`: under `<home>/imported/`, at its path from the store's root.
 * @param home The store's root folder.
 * @param file The file moved.
 */
export const asideOf = (home: string, file: string) => path.join(home, 'imported', path.relative(home, file));

/** The text of `file`, or undefined where it is gone. */
const textOf = (file: string) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT' || (err as NodeJS.ErrnoException).code === 'EISDIR') return undefined;
    throw err;
  }
};

/** Move `file` to `aside`, never over a file there: the first of `aside`, `aside.2`, … no file holds. One gone already is passed over. */
const moveAside = (file: string, aside: string) => {
  fs.mkdirSync(path.dirname(aside), { recursive: true });
  let to = aside;
  for (let k = 2; fs.existsSync(to) && k < 1000; k++) to = `${aside}.${k}`;
  try {
    fs.renameSync(file, to);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
};

/** A file as the import read it: its text, how it read, and its record where it reads. */
type Looked = { readonly one: KindFile; readonly read: FileRead; readonly size: number; readonly record?: KindRead };

/** How `one` reads now. */
const looked = (one: KindFile) => {
  const text = textOf(one.file);
  if (text === undefined) return { one, read: 'gone', size: 0 } satisfies Looked;
  const record = one.read(text);
  return { one, read: 'unreadable' in record ? 'unreadable' : 'reads', size: Buffer.byteLength(text, 'utf8'), record } satisfies Looked;
};

/** Whether `key` is under a doc table's prefix, its record a row of that table. */
const inDocTable = (key: string) => {
  const table = tableOfKey(key);
  return table !== undefined && isDocTable(table);
};

/**
 * Dies where `key` is under no doc table's prefix: a file of a kind is a row of its own table (`row`, `held`) or of a doc table
 * (`key`).
 */
const inDocTableOnly = (key: string) =>
  inDocTable(key) ? Effect.void : Effect.die(new Error(`${key} is under no doc table: import it as a row of its own table (\`row\`).`));

/**
 * The record `record` of the file `one` made, as its doc table's row or in its table's row with the rows that hang from it, in the
 * transaction `tx` is.
 */
const recordMade = (tx: KeyTxn, one: KindFile, record: Exclude<KindRead, { readonly unreadable: string }>) =>
  Effect.gen(function* () {
    if ('columns' in record && one.row !== undefined) {
      const { table, namespace, name } = one.row;
      yield* tx.put(table, { verb: 'create', namespace, name, expected: null, columns: record.columns, files: [] });
      if (record.then !== undefined) yield* record.then(tx);
    } else if ('insert' in record) {
      yield* record.insert(tx);
    } else if ('value' in record && one.key !== undefined) {
      yield* inDocTableOnly(one.key);
      yield* tx.docWrite(one.key, { verb: 'create', expected: null, value: record.value });
    }
  });

/** Whether the record of `one` is held already: its doc table's row is there, or its row. */
const isHeld = (tx: KeyTxn, one: KindFile) =>
  one.held !== undefined
    ? Effect.map(tx.rows.all(one.held.text, one.held.params), (rows) => rows.length > 0)
    : one.row === undefined
      ? Effect.flatMap(inDocTableOnly(one.key), () => Effect.map(tx.docGet(one.key), (record) => record !== undefined))
      : Effect.map(
          tx.rows.all(`SELECT 1 AS one FROM ${one.row.table} WHERE namespace = ? AND name = ?`, [one.row.namespace, one.row.name]),
          (rows) => rows.length > 0,
        );

/**
 * Import the store `home`'s files of `kind` into `keyspace`, once: every file asked first, the import stopped `Invalid` naming one over
 * the ceiling, then each record whose key is not held made in one transaction, then each
 * file read moved aside; one that does not read stays, said in the log, as each of the kind's strays is. Answers how many records it made.
 * @param home The store's root folder.
 * @param kind The kind imported.
 * @param keyspace The store's keyspace.
 */
const kindImported = Effect.fnUntraced(function* (home: string, kind: ImportKind, keyspace: Keyspace) {
  for (const stray of yield* fromThrow(() => kind.strays?.(home) ?? []))
    yield* Effect.logWarning(`${stray.entry} was not imported: ${stray.why}; move it aside, or remove it`);
  const files = yield* fromThrow(() => kind.files(home).map(looked));
  if (files.length === 0) return 0;
  const over = files.find((f) => importAct({ read: f.read, size: f.size, held: false }, RECORD_CEILING) === 'stop');
  if (over !== undefined)
    return yield* new Invalid({
      message: `${over.one.file} is larger than a record of the keyspace holds (${RECORD_CEILING} bytes): nothing was imported or moved; move it aside and run again.`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: path.relative(home, over.one.file) }] },
    });
  const made = yield* keyspace
    .within((tx) =>
      Effect.gen(function* () {
        const moved: KindFile[] = [];
        let wrote = 0;
        for (const f of files) {
          const held = f.read === 'reads' && (yield* isHeld(tx, f.one));
          const doing = importAct({ read: f.read, size: f.size, held }, RECORD_CEILING);
          if (doing === 'leave' && f.record !== undefined && 'unreadable' in f.record)
            yield* Effect.logWarning(`${f.one.file} was not imported: ${f.record.unreadable}; move it aside, or remove it`);
          if (doing === 'aside') moved.push(f.one);
          if (doing !== 'write' || f.record === undefined || 'unreadable' in f.record) continue;
          yield* recordMade(tx, f.one, f.record);
          moved.push(f.one);
          wrote++;
        }
        return { moved, wrote };
      }),
    )
    .pipe(
      Effect.catchTag('KeyRefused', (err) =>
        Effect.fail(
          new Conflict({
            message: `${err.key} was written while it was imported: run again.`,
            details: { causes: [{ reason: 'Raced', field: err.key }] },
          }) satisfies Refusal as Refusal,
        ),
      ),
    );
  yield* fromThrow(() => {
    for (const one of made.moved) moveAside(one.file, one.aside);
  });
  return made.wrote;
});

/**
 * How long after a folder's change time its names are listed into the mark, in milliseconds: the window in which a file may be made
 * without moving the change time (the file system's tick). A folder changed longer ago than that is witnessed by its change time alone,
 * since any entry made, renamed or removed after moves it.
 */
export const IMPORT_FRESH = 2000;

/**
 * Where the store `home` keeps `kind`'s files stands, as its folders say: each one's change time, and the names in it only while the
 * change time is within `IMPORT_FRESH` of now, so a file made within the clock's tick of the last import still moves the mark and a
 * store at rest costs a `stat` a folder and no listing.
 */
const markOf = (home: string, kind: ImportKind) => {
  const now = Date.now();
  return kind
    .folders(home)
    .map((dir) => {
      const mtimeMs = fileReads.statSync(dir, { throwIfNoEntry: false })?.mtimeMs ?? 0;
      const fresh = now - mtimeMs < IMPORT_FRESH;
      return `${mtimeMs}/${fresh ? entriesIn(dir).join('/') : ''}`;
    })
    .join(':');
};

/** The mark of each kind's folders of each store as this process last imported them, by kind and root. */
const IMPORTED = new Map<string, string>();

/** One import at a time, so two fibers opening one store import it once. */
const IMPORTING = Semaphore.makeUnsafe(1);

/** The kinds and roots the program running has asked about already (`importsAskedOnce`); undefined outside one, where each open asks. */
const ImportsAsked = Context.Reference<Set<string> | undefined>('agent-orchestrator/ImportsAsked', { defaultValue: () => undefined });

/**
 * `program` with each kind's folders of each store asked about once while it runs, however many times it opens the keyspace: nothing
 * else is kept, and each run of it starts with nothing asked.
 * @param program The program whose opens ask once, as a pass of the tick.
 */
export const importsAskedOnce = <A, E, R>(program: Effect.Effect<A, E, R>) =>
  Effect.suspend(() => Effect.provideService(program, ImportsAsked, new Set<string>()));

/**
 * The keyspace of the store `home`, `kind`'s files imported whenever their folders moved since this process last imported them
 * (`kindImported`). The mark is read before the import, so a file planted while it runs is imported by the next open, or, under
 * `importsAskedOnce`, by the next pass. The first question goes through the request's look, so a store at rest costs a GET no path twice;
 * what follows it judges a write, so it reads the disk (`FileReads` given `undefined`): a look keeps the listing of before an import
 * moved the files.
 * @param home The store's root folder.
 * @param kind The kind whose files are imported.
 */
export const kindKeyspace = (home: string, kind: ImportKind) =>
  Effect.gen(function* () {
    const keyspace = yield* keyspaceAt(keyspaceFile(home));
    const asked = yield* ImportsAsked;
    const at = `${kind.name}\0${home}`;
    if (asked?.has(at)) return keyspace;
    if (yield* fromThrow(() => IMPORTED.get(at) !== markOf(home, kind)))
      yield* IMPORTING.withPermits(1)(
        Effect.gen(function* () {
          const mark = yield* fromThrow(() => markOf(home, kind));
          if (IMPORTED.get(at) === mark) return;
          yield* kindImported(home, kind, keyspace);
          IMPORTED.set(at, mark);
        }).pipe(Effect.provideService(FileReads, undefined)),
      );
    asked?.add(at);
    return keyspace;
  });

/**
 * The keyspace of the store `home` a read of `kind` reads: undefined where the store has no keyspace file and no file of the kind to
 * import, so a read makes no file; else `kindKeyspace`'s.
 * @param home The store's root folder.
 * @param kind The kind whose files are imported.
 */
export const kindKeyspaceHeld = (home: string, kind: ImportKind) =>
  Effect.suspend(() =>
    !fileReads.existsSync(keyspaceFile(home)) && kind.files(home).length === 0 ? Effect.succeed(undefined) : kindKeyspace(home, kind),
  ) satisfies Effect.Effect<Keyspace | undefined, Refusal>;
