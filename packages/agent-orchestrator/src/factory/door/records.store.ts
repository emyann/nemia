/**
 * The Factory door's records: a factory, its access mode, the days it keeps its runs' folders, its servers and what the controller last
 * observed of it are rows of the keyspace's tables (`src/keyspace/keyspace.store.ts`), `factories`, `access`, `servers` — the default
 * factory's included, whose servers are its alone — and `applied` (`factory-keys.ts` names each row by the key it is published under),
 * each holding the text of the file it was, so a key the model does not name is kept. This is the door's layer for them: each method
 * reads the store's factories at once as a snapshot (`FactoryHeld`), judges it by `factory.store.ts` — which writes no record — and
 * writes what that answers, each write of several records in one transaction (`within`), so an access mode written beside the generation
 * it counts, or a move of the volumes, is all-or-nothing.
 *
 * A store's files from before the keyspace — `factories/<name>.json`, and `servers.json` and `status.json` in a factory's
 * folder — are taken up by the kind's import (`FACTORY_FILES`, `src/keyspace/import.store.ts`), level-triggered, and moved aside under
 * `<root>/imported/`, never deleted. A file whose name is no factory's stays where it is and is said in the log (`strays`).
 *
 * A factory's folder (its tree, its applied base, its rules, its instruction) stays files: the door's `folder` and `rules` and
 * `instruction` are over them (`factories.store.ts`), and removing the folder also removes the three records beside the factory's own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { fileReads } from '../../file-reads/file-reads.store.ts';
import { fromThrow } from '../../door/door.store.ts';
import { asideOf, entriesIn, kindKeyspace, kindKeyspaceHeld, namesIn, type ImportKind } from '../../keyspace/import.store.ts';
import { KeyRefused, type DocRecord, type Keyspace, type KeyTxn } from '../../keyspace/keyspace.store.ts';
import type { DocTable } from '../../keyspace/index.ts';
import { Conflict, type Refusal } from '../../refusal/refusal.ts';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoryNameRefusal, type Factory } from '../factory.ts';
import {
  createdFactory,
  factoriesDirAt,
  factoryTaken,
  readFactoriesAt,
  readFactoryAt,
  removedFactory,
  rewriteFactoryAt,
  skillOverridesTakenAt,
  volumesMovedAt,
  type FactoryHeld,
} from '../factory.store.ts';
import { accessOf, accessText } from './access.store.ts';
import { ownDaysOf, ownDaysText } from './retention.store.ts';
import { foldersDueIn } from '../../runs/rows.store.ts';
import type { AccessMode } from 'objects';
import {
  deletionAsked,
  deletionCleared,
  deletionKept,
  deletionLearned,
  deletionLeft,
  deletionOver,
  deletionServed,
  deletionsUnderway,
} from '../deletion/deletion.store.ts';
import { productsRehomed } from '../../store-files/products-gone.store.ts';
import { serversOf, serversTextOf } from '../servers/servers.store.ts';
import { statusOf, statusText, writeTreeWiring } from '../applied/applied.store.ts';
import { APPLIED_PREFIX, FACTORIES_PREFIX, accessKey, appliedKey, factoryKey, retentionKey, serversKey } from './factory-keys.ts';
import type { FactoryLayer } from './layer.store.ts';
import { skillOverridesFolded } from '../../skills/skill-list.store.ts';
import type { TreeFile } from '../../archive/archive.ts';

/** Opens the keyspace the records are held in, refused as opening it is. */
type Open = Effect.Effect<Keyspace, Refusal>;

/** The keyspace a read reads, or none where the store holds none yet. */
type Held = Effect.Effect<Keyspace | undefined, Refusal>;

/**
 * A write raced by another, as a refusal.
 * @param err The keyspace's refusal of the write.
 * @param name The factory the write is of, where it is of one; a write of none names the kind alone.
 */
const raced = (err: KeyRefused, name?: string) =>
  new Conflict({
    message: `${err.key} was written by another while it was written here: run again.`,
    details: { kind: 'Factory', ...(name === undefined ? {} : { name }) },
  }) satisfies Refusal as Refusal;

/**
 * What a transaction's body fails with, the keyspace's refusal of a write turned into a `Conflict` that says to run again.
 * @param name The factory the transaction writes; none where it writes no one factory (`moveVolumes`).
 */
const racedOn =
  (name?: string) =>
  <A>(body: Effect.Effect<A, Refusal | KeyRefused>) =>
    Effect.mapError(body, (err) => (err instanceof KeyRefused ? raced(err, name) : err)) satisfies Effect.Effect<A, Refusal>;

/** The records of a table as a listing of the keyspace `keyspace` answers them. */
const listedIn = (keyspace: Keyspace) => (table: DocTable) => Effect.map(keyspace.docList(table), (listing) => listing.records);

/**
 * What the store holds of its factories, read through `list`, one listing of each prefix: the snapshot the judgement of `factory.store.ts`
 * reads.
 */
const snapshotOf = (home: string, list: (table: DocTable) => Effect.Effect<readonly DocRecord[]>) =>
  Effect.gen(function* () {
    const texts = new Map<string, { text: string; revision: number }>();
    for (const r of yield* list('factories')) texts.set(r.key.slice(FACTORIES_PREFIX.length), { text: r.value, revision: r.revision });
    const statuses = new Map<string, string>();
    for (const r of yield* list('applied')) statuses.set(r.key.slice(APPLIED_PREFIX.length), r.value);
    return { home, texts, statuses } satisfies FactoryHeld;
  });

/** The row at `key` in `tx` written as `text` says: made where there is none, replaced where there is one. */
const putIn = (tx: KeyTxn, key: string, text: string) =>
  Effect.flatMap(tx.docGet(key), (there) =>
    tx.docWrite(key, { verb: there === undefined ? 'create' : 'update', expected: there?.revision ?? null, value: text }),
  );

/** The row at `key` in `tx` deleted: whether there was one. */
const dropIn = (tx: KeyTxn, key: string) =>
  Effect.flatMap(tx.docGet(key), (there) =>
    there === undefined
      ? Effect.succeed(false)
      : Effect.as(tx.docWrite(key, { verb: 'delete', expected: there.revision, value: '' }), true),
  );

/** What each group of the records reads: the store's root, how the keyspace opens, a snapshot of the factories, one record's text. */
type Context = {
  home: string;
  open: Open;
  held: Held;
  snapshot: Effect.Effect<FactoryHeld, Refusal>;
  recordOf: (key: string) => Effect.Effect<string | undefined, Refusal>;
  read: (name: string, notDone: string) => Effect.Effect<Factory, Refusal>;
};

/**
 * The rewrite of `factory` judged on the snapshot `snapshot` reads, and written nowhere: the file it would change, and the factory it
 * would leave.
 */
const previewed = (snapshot: Context['snapshot'], factory: Factory) =>
  Effect.gen(function* () {
    const snap = yield* snapshot;
    const { file, factory: next } = yield* fromThrow(() => rewriteFactoryAt(snap, factory));
    return { file, factory: next };
  });

/** The deletes of the door's factories as records: asked, read, those under way, and what a pass reads and learns of one (`deletion/`). */
const deletionRecords = ({ home, open, held }: Context) => {
  const writing = <A>(name: string, use: (tx: KeyTxn) => Effect.Effect<A, Refusal | KeyRefused>) =>
    Effect.flatMap(open, (keyspace) => keyspace.within(use).pipe(racedOn(name)));
  return {
    ask: (name, ask) =>
      writing(name, (tx) =>
        deletionAsked(
          tx,
          name,
          ask,
          Effect.flatMap(snapshotOf(home, tx.docList), (snap) => fromThrow(() => removedFactory(snap, name))),
        ),
      ),
    read: (name) => Effect.flatMap(open, (keyspace) => deletionServed(keyspace, name)),
    underway: () => Effect.flatMap(held, (keyspace) => (keyspace === undefined ? Effect.succeed([]) : deletionsUnderway(keyspace))),
    left: (name, most) => Effect.flatMap(open, (keyspace) => deletionLeft(keyspace, name, most)),
    learned: (name, learned) => writing(name, (tx) => deletionLearned(tx, name, learned)),
    over: (name) => writing(name, (tx) => deletionOver(tx, name)),
  } satisfies FactoryLayer['deletions'];
};

/**
 * The records of the factory `name` removed in one transaction, the files kept of its runs moved out from under its name and counted on
 * its deletion.
 */
const recordsRemoved = (home: string, open: Open, name: string) =>
  Effect.gen(function* () {
    const keyspace = yield* open;
    return yield* keyspace
      .within((tx) =>
        Effect.gen(function* () {
          const snap = yield* snapshotOf(home, tx.docList);
          const file = yield* fromThrow(() => removedFactory(snap, name));
          yield* dropIn(tx, factoryKey(name));
          for (const { key } of FOLDER_RECORDS) yield* dropIn(tx, key(name));
          for (const key of [accessKey(name), retentionKey(name)]) yield* dropIn(tx, key);
          yield* deletionKept(tx, name, yield* productsRehomed(tx, name));
          return file;
        }),
      )
      .pipe(racedOn(name));
  });

/** The factories of the door as records: listed, read, created, rewritten and removed, and the volumes moved, each in one write. */
const factoryRecordsOf = ({ home, open, snapshot, read }: Context) =>
  ({
    list: () => Effect.map(snapshot, (snap) => readFactoriesAt(snap).map((f) => f.name)),
    listed: () => Effect.map(snapshot, readFactoriesAt),
    read: (name) => read(name, 'Nothing was read.'),
    create: (factory) =>
      Effect.gen(function* () {
        const text = yield* fromThrow(() => createdFactory(home, factory));
        const keyspace = yield* open;
        yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              yield* deletionCleared(tx, factory.name);
              yield* tx
                .docWrite(factoryKey(factory.name), { verb: 'create', expected: null, value: text })
                .pipe(Effect.mapError((err) => (err.refusal === 'exists' ? factoryTaken(factory.name) : err)));
            }),
          )
          .pipe(racedOn(factory.name));
        return factoryKey(factory.name);
      }),
    rewrite: (factory) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const snap = yield* snapshotOf(home, tx.docList);
              const { file, text, wiring } = yield* fromThrow(() => rewriteFactoryAt(snap, factory));
              if (wiring !== undefined) yield* fromThrow(() => writeTreeWiring(home, factory.name, wiring));
              if (text !== undefined)
                yield* tx.docWrite(factoryKey(factory.name), {
                  verb: 'update',
                  expected: snap.texts.get(factory.name)?.revision ?? null,
                  value: text,
                });
              return file;
            }),
          )
          .pipe(racedOn(factory.name));
      }),
    preview: (factory) => previewed(snapshot, factory),
    remove: (name) => recordsRemoved(home, open, name),
    moveVolumes: () =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const snap = yield* snapshotOf(home, tx.docList);
              const { moved, left, writes } = volumesMovedAt(snap);
              for (const w of writes)
                yield* tx.docWrite(factoryKey(w.name), {
                  verb: 'update',
                  expected: snap.texts.get(w.name)?.revision ?? null,
                  value: w.text,
                });
              const taken = skillOverridesTakenAt(snap, new Set(writes.map((w) => w.name)));
              for (const t of taken) {
                yield* fromThrow(() => skillOverridesFolded(home, t.name, t.skills));
                yield* tx.docWrite(factoryKey(t.name), {
                  verb: 'update',
                  expected: snap.texts.get(t.name)?.revision ?? null,
                  value: t.text,
                });
              }
              return { moved, left, skillOverrides: taken.map((t) => t.file) };
            }),
          )
          .pipe(racedOn());
      }),
  }) satisfies FactoryLayer['factories'];

/** Counts the generation of the factory `name` in `tx`, where it is filed: a change of its spec was made beside its record. */
const countedIn = (home: string, tx: KeyTxn, name: string) =>
  Effect.gen(function* () {
    const snap = yield* snapshotOf(home, tx.docList);
    if (!readFactoriesAt(snap).some((f) => f.name === name && !('error' in f))) return;
    const { text: counted, wiring } = yield* fromThrow(() =>
      rewriteFactoryAt(snap, readFactoryAt(snap, name), 'Nothing was written.', true),
    );
    if (wiring !== undefined) yield* fromThrow(() => writeTreeWiring(home, name, wiring));
    if (counted !== undefined)
      yield* tx.docWrite(factoryKey(name), { verb: 'update', expected: snap.texts.get(name)?.revision ?? null, value: counted });
  });

/**
 * The access mode of the door as records: absent reads `record`, a write of `record` holds no record, and a write that changes the mode
 * counts the generation, in the same transaction, where the factory is filed.
 */
const accessRecords = ({ home, open, recordOf }: Context) =>
  ({
    read: (name) => Effect.flatMap(recordOf(accessKey(name)), (text) => fromThrow(() => accessOf(text, name))),
    write: (name, mode: AccessMode) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const before = (yield* tx.docGet(accessKey(name)))?.value;
              const text = accessText(mode);
              if (text === undefined) yield* dropIn(tx, accessKey(name));
              else yield* putIn(tx, accessKey(name), text);
              const was = yield* fromThrow(() => {
                try {
                  return accessOf(before, name);
                } catch {
                  return undefined;
                }
              });
              if (was !== mode) yield* countedIn(home, tx, name);
            }),
          )
          .pipe(racedOn(name));
      }),
  }) satisfies FactoryLayer['access'];

/**
 * The days of the door as records: a write of none holds no record, and one that changes them counts the generation, as the access does,
 * and makes the factory's ended runs due for a look, so new days never stand with no run woken.
 */
const retentionRecords = ({ home, open, recordOf }: Context) =>
  ({
    read: (name) => Effect.flatMap(recordOf(retentionKey(name)), (text) => fromThrow(() => ownDaysOf(text, name))),
    write: (name, days) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              const text = ownDaysText(days);
              if ((yield* tx.docGet(retentionKey(name)))?.value === text) return;
              if (text === undefined) yield* dropIn(tx, retentionKey(name));
              else yield* putIn(tx, retentionKey(name), text);
              yield* foldersDueIn(tx, name);
              yield* countedIn(home, tx, name);
            }),
          )
          .pipe(racedOn(name));
      }),
  }) satisfies FactoryLayer['retention'];

/** The servers of the door as records: a write of none holds no record. */
const serversRecords = ({ open, recordOf }: Context) =>
  ({
    read: (name) => Effect.flatMap(recordOf(serversKey(name)), (text) => fromThrow(() => serversOf(text, name))),
    write: (name, servers) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              if (!Object.keys(servers).length) {
                yield* dropIn(tx, serversKey(name));
                return;
              }
              const was = (yield* tx.docGet(serversKey(name)))?.value;
              yield* putIn(tx, serversKey(name), serversTextOf(was, servers));
            }),
          )
          .pipe(racedOn(name), Effect.asVoid);
      }),
  }) satisfies FactoryLayer['servers'];

/** The status of the door as records: a write of what is held already is no write. */
const statusRecords = ({ open, recordOf }: Context) =>
  ({
    read: (name) => Effect.map(recordOf(appliedKey(name)), statusOf),
    write: (name, status) =>
      Effect.gen(function* () {
        const keyspace = yield* open;
        const text = statusText(status);
        return yield* keyspace
          .within((tx) =>
            Effect.gen(function* () {
              if ((yield* tx.docGet(appliedKey(name)))?.value === text) return false;
              yield* putIn(tx, appliedKey(name), text);
              return true;
            }),
          )
          .pipe(racedOn(name));
      }),
  }) satisfies FactoryLayer['status'];

/**
 * The records of the Factory door over the keyspace `open` opens when a method runs, as the layer's `factories`, `servers` and
 * `status`, and the factory as a start reads it (`read`), which the files half of the layer asks, and the removal of what a folder's
 * removal takes with it (`dropped`), the records that are files of a folder in a move (`kept`, `placed`). A read asks `held`, and
 * answers none where it answers no keyspace, so a read of a store is not a store made.
 * @param home The store's root, under which a templated factory's tree is.
 * @param open Opens the keyspace the records are held in.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 */
export function factoryRecords(home: string, open: Open, held: Held = open) {
  const snapshot = Effect.gen(function* () {
    const keyspace = yield* held;
    return keyspace === undefined ? { home, texts: new Map(), statuses: new Map() } : yield* snapshotOf(home, listedIn(keyspace));
  });
  const recordOf = (key: string) =>
    Effect.gen(function* () {
      const keyspace = yield* held;
      return keyspace === undefined ? undefined : (yield* keyspace.docGet(key))?.value;
    });
  const read = (name: string, notDone: string) => Effect.flatMap(snapshot, (snap) => fromThrow(() => readFactoryAt(snap, name, notDone)));
  const context = { home, open, held, snapshot, recordOf, read };
  const dropped = (name: string) =>
    Effect.gen(function* () {
      const keyspace = yield* held;
      if (keyspace === undefined) return false;
      return yield* keyspace
        .within((tx) =>
          Effect.gen(function* () {
            const gone = [
              yield* dropIn(tx, serversKey(name)),
              yield* dropIn(tx, appliedKey(name)),
              yield* dropIn(tx, accessKey(name)),
              yield* dropIn(tx, retentionKey(name)),
            ];
            return gone.some(Boolean);
          }),
        )
        .pipe(racedOn(name));
    });
  const kept = (name: string) =>
    Effect.gen(function* () {
      const found: TreeFile[] = [];
      for (const { file: leaf, key } of MOVING_RECORDS) {
        const text = yield* recordOf(key(name));
        if (text !== undefined) found.push({ path: leaf, mode: 0o644, bytes: new TextEncoder().encode(text) });
      }
      return found;
    });
  const placed = (name: string, files: readonly TreeFile[]) =>
    Effect.gen(function* () {
      const mine = MOVING_RECORDS.flatMap((record) => {
        const file = files.find((f) => f.path === record.file);
        return file === undefined ? [] : [{ key: record.key(name), text: new TextDecoder().decode(file.bytes) }];
      });
      if (mine.length === 0) return;
      const keyspace = yield* open;
      yield* keyspace
        .within((tx) =>
          Effect.gen(function* () {
            for (const { key, text } of mine) yield* putIn(tx, key, text);
          }),
        )
        .pipe(racedOn(name));
    });
  return {
    factories: factoryRecordsOf(context),
    deletions: deletionRecords(context),
    access: accessRecords(context),
    retention: retentionRecords(context),
    servers: serversRecords(context),
    status: statusRecords(context),
    read,
    dropped,
    kept,
    placed,
  };
}

/**
 * The names of the factories' own folders in the store `home` that a person may hold files in: the folder of each factory, whatever its
 * name, as the import reads them.
 */
const foldersOf = (home: string) =>
  entriesIn(factoriesDirAt(home)).filter((entry) =>
    fileReads.statSync(path.join(factoriesDirAt(home), entry), { throwIfNoEntry: false })?.isDirectory(),
  );

/** The files of a factory's folder the kind takes up, each the record it becomes. */
const FOLDER_RECORDS = [
  { file: 'servers.json', key: serversKey },
  { file: 'status.json', key: appliedKey },
] as const;

/** The records of a folder that travel with a move: its servers, and not its status, which the target's controller writes. */
const MOVING_RECORDS = FOLDER_RECORDS.filter((record) => record.file !== 'status.json');

/**
 * The factory files of a store from before the keyspace: `factories/<name>.json`, the factory, and, in a factory's folder
 * `factories/<name>/`, `servers.json` and `status.json`, each taken up as the text it holds — checked as what it is when
 * it is read, so a file that does not read is listed with why, as it was. A `<name>.json` whose name is no factory's, and the default
 * factory's, which is no file, stay where they are, said in the log (`strays`); a hidden file is not said.
 */
export const FACTORY_FILES: ImportKind = {
  name: 'factories',
  folders: (home) => [factoriesDirAt(home), ...foldersOf(home).map((name) => path.join(factoriesDirAt(home), name))],
  files: (home) => [
    ...namesIn(factoriesDirAt(home), '.json')
      .filter((name) => factoryNameRefusal(name) === undefined && name !== DEFAULT_NAMESPACE)
      .map((name) => {
        const file = path.join(factoriesDirAt(home), `${name}.json`);
        return { file, key: factoryKey(name), aside: asideOf(home, file), read: (text: string) => ({ value: text }) };
      }),
    ...foldersOf(home)
      .filter((name) => factoryNameRefusal(name) === undefined)
      .flatMap((name) =>
        FOLDER_RECORDS.map(({ file: leaf, key }) => {
          const file = path.join(factoriesDirAt(home), name, leaf);
          return { file, key: key(name), aside: asideOf(home, file), read: (text: string) => ({ value: text }) };
        }),
      )
      .filter(({ file }) => fs.statSync(file, { throwIfNoEntry: false })?.isFile()),
  ],
  strays: (home) =>
    namesIn(factoriesDirAt(home), '.json')
      .filter((name) => factoryNameRefusal(name) !== undefined || name === DEFAULT_NAMESPACE)
      .map((name) => ({
        entry: path.join(factoriesDirAt(home), `${name}.json`),
        why: 'is no factory: a factory is named by a slug, and the default factory is no file. Remove the file by hand',
      })),
};

/**
 * The records of the Factory door over the keyspace at the store `root`, its files imported first (`FACTORY_FILES`), a read opening none
 * where the store holds none.
 * @param root The store's root.
 */
export const recordsAt = (root: string) => factoryRecords(root, kindKeyspace(root, FACTORY_FILES), kindKeyspaceHeld(root, FACTORY_FILES));

/**
 * Whether `at`, a path from a factory's folder, is a file that is a record of the keyspace and not a file of the store's folder: an older
 * archive's `status.json` too, which a move drops.
 * @param at The path from the factory's folder.
 */
export const isRecordFile = (at: string) => FOLDER_RECORDS.some((record) => record.file === at);
