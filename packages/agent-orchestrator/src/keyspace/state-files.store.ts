/**
 * What the migrations that make rows of an earlier release's files share (`daemon-state.store.ts`, `chat-tables.store.ts`,
 * `last-pass.store.ts`): a file is
 * looked for at its old place, then under `imported/state/`, where one that read whole is moved; one that did not stays, and a mark
 * (`STATE_LEFT`) names it for the disk sweep to say on the feed. The files move before the Migrator commits, so an open cut in between is
 * made again whole by the next. No file stops the open.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Option, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import { STATE_LEFT } from '../store-files/index.ts';
import { StateFilesLeft, type StateFileLeft } from '../store-files/imported.model.ts';

/** Where the files made rows go, from the store's root. */
export const IMPORTED_STATE = 'imported/state';

/** Why a file that is no record of its kind at all stays where it is. */
export const UNREAD = 'it does not read';

/**
 * Why a file stays where only some of its records read, undefined where each did.
 * @param all How many records it has.
 * @param read How many of them read.
 */
export const unreadOf = (all: number, read: number) => (read === all ? undefined : `${all - read} of its ${all} records do not read`);

/**
 * What `dir` lists, nothing where it is not there or is no folder.
 * @param dir The folder.
 */
export const namesIn = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/** What a failed call of the file system said, as its code. */
const codeOf = (err: unknown) => (err as NodeJS.ErrnoException).code ?? 'no reason given';

/** What the file at `at` holds, undefined where there is none, or why it could not be read. */
const textAt = (at: string) => {
  try {
    return { text: fs.readFileSync(at, 'utf8') };
  } catch (err) {
    const code = codeOf(err);
    return code === 'ENOENT' || code === 'ENOTDIR' ? undefined : { left: `it could not be read (${code})` };
  }
};

/**
 * What the old file `rel` holds, at its old place, else where an open cut short moved it: undefined where it is at neither, or why it
 * could not be read.
 * @param home The store's root folder.
 * @param rel The file, from the store's root.
 */
export const oldText = (home: string, rel: string) => textAt(path.join(home, rel)) ?? textAt(path.join(home, IMPORTED_STATE, rel));

/** Whether `rel`, or a folder on the way to it from `home`, is a link, which leads out of what the store holds. */
const linked = (home: string, rel: string) => {
  const names = rel.split(path.sep);
  return names.some(
    (_, i) => fs.lstatSync(path.join(home, ...names.slice(0, i + 1)), { throwIfNoEntry: false })?.isSymbolicLink() === true,
  );
};

/**
 * The file `rel` moved under `imported/state/` where it is at its old place: why it was not, or undefined.
 * @param home The store's root folder.
 * @param rel The file, from the store's root.
 * @param done What is said of the file where it is left: that nothing more is owed of it.
 */
export const movedAside = (home: string, rel: string, done = 'its records are in the database') => {
  if (!fs.existsSync(path.join(home, rel))) return undefined;
  const aside = path.join(IMPORTED_STATE, rel);
  try {
    if (linked(home, rel) || linked(home, aside)) return `${done}, and it is reached through a link, which Nemia does not move`;
    fs.mkdirSync(path.join(home, path.dirname(aside)), { recursive: true });
    fs.renameSync(path.join(home, rel), path.join(home, aside));
    return undefined;
  } catch (err) {
    return `${done}, and it could not be moved (${codeOf(err)})`;
  }
};

/** What a file came to: its rows written, and why it is not to be moved aside, where it did not read whole. */
type Taken = { readonly rows: Effect.Effect<unknown, unknown>; readonly left: string | undefined };

/** What takes the text of one old file. */
export type Take = (sql: SqlClient.SqlClient, text: string) => Taken;

/** What a file that is no record of its kind at all comes to: no row, and left where it is. */
export const NONE_TAKEN: Taken = { rows: Effect.void, left: UNREAD };

/** One old file made rows, then moved aside where it read whole: why it stays, or undefined where it does not. */
const taken = Effect.fnUntraced(function* (home: string, rel: string, take: Take) {
  const sql = yield* SqlClient.SqlClient;
  const read = oldText(home, rel);
  if (read === undefined) return undefined;
  const { rows, left } = read.text === undefined ? { rows: Effect.void, left: read.left } : take(sql, read.text);
  yield* rows;
  return left ?? movedAside(home, rel);
});

/**
 * Each old file made rows and moved aside, in order: those left where they are, each with why.
 * @param home The store's root folder.
 * @param files The files, each from the store's root, with what takes it.
 */
export const filesTaken = Effect.fnUntraced(function* (home: string, files: readonly (readonly [string, Take])[]) {
  const left: StateFileLeft[] = [];
  for (const [at, take] of files) {
    const why = yield* taken(home, at, take);
    if (why !== undefined) left.push({ at, why });
  }
  return left;
});

/**
 * The folder `dir` removed where nothing is left in it.
 * @param dir The folder.
 */
export const removedEmpty = (dir: string) => {
  try {
    fs.rmdirSync(dir);
  } catch {}
};

/**
 * The files an import left where they are said in the log and added to the mark the sweep says on the feed, beside those another import of
 * the same open left; and the notice of `imported/` started again where files were moved there.
 * @param home The store's root folder.
 * @param left The files left, each from the store's root with why.
 */
export const importEnded = Effect.fnUntraced(function* (home: string, left: readonly StateFileLeft[]) {
  const sql = yield* SqlClient.SqlClient;
  for (const { at, why } of left) yield* Effect.logWarning(`${path.join(home, at)} was left where it is: ${why}.`);
  if (left.length > 0) {
    const [held] = yield* sql<{ doc: string }>`SELECT doc FROM conversions WHERE namespace = '' AND name = ${STATE_LEFT}`;
    const before = Option.getOrElse(Schema.decodeUnknownOption(StateFilesLeft)(held?.doc), () => []);
    yield* sql`INSERT OR REPLACE INTO conversions (namespace, name, revision, created_revision, doc) SELECT '', ${STATE_LEFT}, head, head, ${JSON.stringify([...before, ...left])} FROM store_revision`;
  }
  if (fs.existsSync(path.join(home, IMPORTED_STATE))) yield* sql`DELETE FROM conversions WHERE namespace = '' AND name = 'imported'`;
});
