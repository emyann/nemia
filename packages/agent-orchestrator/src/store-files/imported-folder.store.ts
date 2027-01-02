/**
 * The folder of old files earlier releases moved aside (`imported/` under the store's root) as it is on the disk, what was announced of
 * it, its removal, which is the disk sweep's alone (`importedSettled`, `src/disk/disk.verb.ts`), and what `nemia doctor` says of it
 * (`importedSaid`). A link in its place is a person's, who moved the folder out of the store, and is no folder here.
 *
 * The row (`IMPORTED_KEY`) holds when the feed said the folder and what it took, and is written in one transaction with the feed's line.
 * It is marked before the first file goes and dropped with the line that says the folder removed, so a removal a kill cut short is begun
 * again and said by the next sweep, and never said twice.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect, Option, Schema } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { feedLinesPut } from '../feed/feed.store.ts';
import { strayLine } from '../feed/index.ts';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { keyspaceFile, storeKeyspace, type DocRecord } from '../keyspace/keyspace.store.ts';
import {
  IMPORTED_FOUND_NOTE,
  importedFate,
  importedGoneNote,
  importedJournalsNote,
  importedKeptNote,
  importedNote,
  KEEP,
  STATE_LEFT,
  stateLeftNote,
  type ImportedSeen,
} from './imported.ts';
import { StateFilesLeft } from './imported.model.ts';
import { importedRoot } from './paths.store.ts';
import { STRAY_KEPT } from './strays.ts';

/**
 * Whether the folder is there, and whether the file `keep` is in it.
 * @param home The store's root folder.
 */
export const importedSeen = (home: string) => {
  const at = importedRoot(home);
  const there = fileReads.lstatSync(at, { throwIfNoEntry: false })?.isDirectory() === true;
  return { there, kept: there && fileReads.existsSync(path.join(at, KEEP)) };
};

/** Gives write back to `dir` and every folder under it, no link followed, so what they hold can be removed. */
const writable = async (dir: string) => {
  await fs.promises.chmod(dir, 0o700);
  for (const entry of await fs.promises.readdir(dir, { withFileTypes: true }))
    if (entry.isDirectory()) await writable(path.join(dir, entry.name));
};

/**
 * The folder removed with all it holds, off the event loop, the folders kept read-only made writable first. Rejects with what the
 * filesystem said where something would not go.
 * @param home The store's root folder.
 */
export const importedRemoved = async (home: string) => {
  const at = importedRoot(home);
  await writable(at);
  await fs.promises.rm(at, { recursive: true, force: true });
};

/** The key of the row that holds what was announced of the folder. */
export const IMPORTED_KEY = '/registry/conversions/imported';

/** What the row holds: when the feed said the folder, in milliseconds, what it took then, in bytes, and whether its removal has begun. */
const Announced = Schema.Struct({ at: Schema.Number, bytes: Schema.Number, removing: Schema.Boolean });

/** What `row` says was announced: null where there is no row, or none that reads. */
const announcedIn = (row: DocRecord | undefined) =>
  row === undefined ? null : Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(Announced))(row.value));

/** What was announced of the folder as the store `home` holds it, read alone: null where it holds no row, or no keyspace yet. */
const announcedAt = Effect.fnUntraced(function* (home: string) {
  if (!fileReads.existsSync(keyspaceFile(home))) return null;
  return announcedIn(yield* (yield* storeKeyspace(home)).docGet(IMPORTED_KEY));
});

/**
 * What the folder comes to judged once, as `seen`, and the feed's lines written of it, judged again in the transaction that writes them:
 * nothing is opened to write where there is nothing to do.
 * @param home The store's root folder.
 * @param seen What the folder is on the disk.
 * @param bytes What it takes, in bytes.
 */
export const importedJudged = Effect.fn('importedJudged')(function* (home: string, seen: ImportedSeen, bytes: number) {
  const now = yield* Clock.currentTimeMillis;
  const at = new Date(now).toISOString();
  const due = importedFate(seen, yield* announcedAt(home), now, STRAY_KEPT);
  if (due === 'none' || due === 'wait') return { fate: due, said: undefined };
  const keyspace = yield* storeKeyspace(home);
  return yield* keyspace
    .within((tx) =>
      Effect.gen(function* () {
        const row = yield* tx.docGet(IMPORTED_KEY);
        const announced = announcedIn(row);
        const fate = importedFate(seen, announced, now, STRAY_KEPT);
        const put = (value: typeof Announced.Type) =>
          tx.docWrite(IMPORTED_KEY, {
            verb: row === undefined ? 'create' : 'update',
            expected: row?.revision ?? null,
            value: JSON.stringify(value),
          });
        if (fate === 'announce') yield* put({ at: now, bytes, removing: false });
        if (fate === 'remove' && announced !== null && !announced.removing) yield* put({ ...announced, removing: true });
        if (row !== undefined && (fate === 'say' || fate === 'forget'))
          yield* tx.docWrite(IMPORTED_KEY, { verb: 'delete', expected: row.revision, value: '' });
        const line =
          fate === 'announce'
            ? strayLine('StrayFilesFound', importedNote(bytes, now + STRAY_KEPT), at, false)
            : fate === 'say'
              ? strayLine('StrayFilesRemoved', importedGoneNote(announced?.bytes ?? bytes), at, false)
              : undefined;
        return { fate, said: line === undefined ? undefined : yield* feedLinesPut(tx, [line]) };
      }),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
});

/**
 * What the next sweep does with the folder and when the feed said it, null where it has not; undefined where the folder is not there. It
 * lists nothing.
 * @param home The store's root folder.
 */
export const importedNext = Effect.fn('importedNext')(function* (home: string) {
  const seen = importedSeen(home);
  if (!seen.there) return undefined;
  const announced = yield* announcedAt(home);
  return { next: importedFate(seen, announced, yield* Clock.currentTimeMillis, STRAY_KEPT), saidMs: announced?.at ?? null };
});

/** The key of the mark that names the old files the upgrade left where they are (`state-files.store.ts`). */
const STATE_LEFT_KEY = `/registry/conversions/${STATE_LEFT}`;

/**
 * The feed's line of the old files the upgrade left where they are, written once: in the transaction that drops the
 * mark naming them. Undefined where there is no mark, or no database yet, which a read alone says.
 * @param home The store's root folder.
 */
export const stateLeftSaid = Effect.fn('stateLeftSaid')(function* (home: string) {
  if (!fileReads.existsSync(keyspaceFile(home))) return undefined;
  const keyspace = yield* storeKeyspace(home);
  if ((yield* keyspace.docGet(STATE_LEFT_KEY)) === undefined) return undefined;
  const at = new Date(yield* Clock.currentTimeMillis).toISOString();
  return yield* keyspace
    .within((tx) =>
      Effect.gen(function* () {
        const row = yield* tx.docGet(STATE_LEFT_KEY);
        if (row === undefined) return undefined;
        yield* tx.docWrite(STATE_LEFT_KEY, { verb: 'delete', expected: row.revision, value: '' });
        const files = Option.getOrElse(Schema.decodeUnknownOption(StateFilesLeft)(row.value), () => []);
        return files.length === 0 ? undefined : yield* feedLinesPut(tx, [strayLine('StrayFilesFound', stateLeftNote(files), at, true)]);
      }),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
});

/**
 * What a person is told of the copy of the runtime's old journals where the upgrade could not move it out of `engine/`; undefined where
 * none is left there.
 * @param home The store's root folder.
 */
export const importedJournalsSaid = (home: string) => {
  const at = path.join(home, 'engine', 'imported');
  return fs.lstatSync(at, { throwIfNoEntry: false }) === undefined ? undefined : importedJournalsNote(at);
};

/**
 * What a person is told of the folder `imported/`: when it goes and how to keep it, or that it is kept; undefined where it is not there.
 */
export const importedSaid = Effect.fn('importedSaid')(function* () {
  const home = yield* StoreRoot;
  const seen = importedSeen(home);
  if (!seen.there) return undefined;
  if (seen.kept) return importedKeptNote(fs.existsSync(path.join(importedRoot(home), 'engine')));
  const announced = yield* announcedAt(home);
  return announced === null ? IMPORTED_FOUND_NOTE : importedNote(announced.bytes, announced.at + STRAY_KEPT);
});
