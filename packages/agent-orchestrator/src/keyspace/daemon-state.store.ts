/**
 * The migration `0038_daemon_state` of the keyspace (`schema.store.ts`): what the daemon keeps for itself is rows. It makes the tables
 * and, for the store being opened, makes rows once of what an earlier release kept in files: `standing.json`, `tick-recent.json`, each
 * `schedules/<factory>/<workflow>.json` and `programs.json`. Each table is then written and read by the folder that owns it.
 *
 * A file whose every record reads is moved under `imported/state/`, whose notice and removal are the disk sweep's. One that does not
 * read, or not whole, stays where it is, its records that read made rows, and a mark (`STATE_LEFT`) names it for the sweep to say on the
 * feed: nothing is dropped unsaid, and no file stops the open. The files move before the Migrator commits, so each is looked for at its
 * old place, then under `imported/state/`: an open cut in between is made again whole by the next.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Option, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import { ScheduleTrySchema } from '../factory/schedule/schedule-try.model.ts';
import { RecentPassSchema } from '../meter/passes.model.ts';
import { KeptProgramSchema, type KeptProgram } from '../program/record.model.ts';
import { StoodReadSchema, stoodRow } from '../standing/standing.model.ts';
import type { StateFileLeft } from '../store-files/imported.ts';
import { StoreOpened } from './headers-moved.store.ts';

/** The name of the mark, among the `conversions`, of the files the import left where they are. */
export const STATE_LEFT = 'state';

/** What a file came to: its rows written, and why it is not to be moved aside, where it did not read whole. */
type Taken = { readonly rows: Effect.Effect<unknown, unknown>; readonly left?: string };

/** What takes the text of one old file. */
type Take = (sql: SqlClient.SqlClient, text: string) => Taken;

const UNREAD: Taken = { rows: Effect.void, left: 'it does not read' };

/** Why a file of `all` records stays where only `read` of them read, nothing where each did. */
const leftOf = (all: number, read: number) => (read === all ? {} : { left: `${all - read} of its ${all} records do not read` });

const jsonIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));
const listIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(Schema.Unknown)));
const standingIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ v: Schema.Literal(1), at: Schema.String, places: Schema.Array(Schema.Unknown) })),
);

const standingTaken: Take = (sql, text) => {
  const file = Option.getOrUndefined(standingIn(text));
  if (file === undefined) return UNREAD;
  const places = file.places.flatMap((place) => Option.toArray(Schema.decodeUnknownOption(StoodReadSchema)(place))).map(stoodRow);
  return {
    rows: Effect.andThen(
      Effect.forEach(
        places,
        (row) => sql`INSERT OR REPLACE INTO standing_places (repo, base, doc) VALUES (${row.repo}, ${row.base}, ${row.doc})`,
      ),
      sql`INSERT INTO standing_read (id, at) VALUES (1, ${file.at})`,
    ),
    ...leftOf(file.places.length, places.length),
  };
};

const passesTaken: Take = (sql, text) => {
  const all = Option.getOrUndefined(listIn(text));
  if (all === undefined) return UNREAD;
  const passes = all.filter(Schema.is(RecentPassSchema));
  return {
    rows: Effect.forEach(passes, (pass) => sql`INSERT INTO passes (at, doc) VALUES (${pass.at}, ${JSON.stringify(pass)})`),
    ...leftOf(all.length, passes.length),
  };
};

/** A task named by its bare id, as a release before factories shared a program kept it: whose it is, its session token says. */
const bareTask = Effect.fnUntraced(function* (sql: SqlClient.SqlClient, id: string) {
  const [token] = yield* sql<{ agent: string; factory: string | null }>`SELECT agent, factory FROM session_tokens WHERE task = ${id}`;
  const factories = token === undefined || token.factory === null ? [] : [token.factory];
  return { id, program: token?.agent ?? '', shared: false, generation: 1, factories, leaving: [] } satisfies KeptProgram;
});

const programsTaken: Take = (sql, text) => {
  const all = Option.getOrUndefined(listIn(text));
  if (all === undefined) return UNREAD;
  const tasks = all.flatMap<Effect.Effect<KeptProgram, unknown>>((one) =>
    typeof one === 'string'
      ? [bareTask(sql, one)]
      : Option.toArray(Schema.decodeUnknownOption(KeptProgramSchema)(one)).map((task) => Effect.succeed(task)),
  );
  const kept = (task: KeptProgram) => sql`INSERT OR REPLACE INTO program_tasks (id, doc) VALUES (${task.id}, ${JSON.stringify(task)})`;
  return { rows: Effect.forEach(tasks, (task) => Effect.flatMap(task, kept)), ...leftOf(all.length, tasks.length) };
};

/** What takes the last try of the schedule of `workflow` in `factory`. */
const tryTaken = (factory: string, workflow: string) => {
  const take: Take = (sql, text) => {
    const tried = Option.flatMap(jsonIn(text), Schema.decodeUnknownOption(ScheduleTrySchema));
    return Option.isNone(tried)
      ? UNREAD
      : { rows: sql`INSERT INTO schedule_tries (factory, workflow, doc) VALUES (${factory}, ${workflow}, ${JSON.stringify(tried.value)})` };
  };
  return take;
};

/** Where the files made rows go, from the store's root. */
const IMPORTED_STATE = 'imported/state';

/** What `dir` lists, nothing where it is not there or is no folder. */
const namesIn = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/** The old files of the store `home`, each from its root, with what takes it: those at their old place or already moved aside. */
const filesOf = (home: string) => {
  const schedules = new Map<string, Take>();
  for (const root of [home, path.join(home, IMPORTED_STATE)])
    for (const factory of namesIn(path.join(root, 'schedules')))
      for (const name of namesIn(path.join(root, 'schedules', factory)))
        if (name.endsWith('.json') && !name.startsWith('.'))
          schedules.set(path.join('schedules', factory, name), tryTaken(factory, name.slice(0, -'.json'.length)));
  const files: readonly (readonly [string, Take])[] = [
    ['standing.json', standingTaken],
    ['tick-recent.json', passesTaken],
    ['programs.json', programsTaken],
    ...schedules,
  ];
  return files;
};

/** What the file at `at` holds, undefined where there is none, or why it could not be read. */
const textAt = (at: string) => {
  try {
    return { text: fs.readFileSync(at, 'utf8') };
  } catch (err) {
    const { code } = err as NodeJS.ErrnoException;
    return code === 'ENOENT' ? undefined : { left: `it could not be read (${code ?? 'no reason given'})` };
  }
};

/** Whether `rel`, or a folder on the way to it from `home`, is a link, which leads out of what the store holds. */
const linked = (home: string, rel: string) => {
  const names = rel.split(path.sep);
  return names.some(
    (_, i) => fs.lstatSync(path.join(home, ...names.slice(0, i + 1)), { throwIfNoEntry: false })?.isSymbolicLink() === true,
  );
};

/** The file `rel` of `home` moved aside where it is at its old place: why it was not, or undefined. */
const movedAside = (home: string, rel: string) => {
  if (!fs.existsSync(path.join(home, rel))) return undefined;
  const aside = path.join(IMPORTED_STATE, rel);
  if (linked(home, rel) || linked(home, aside))
    return 'its records are in the database, and it is reached through a link, which Nemia does not move';
  try {
    fs.mkdirSync(path.join(home, path.dirname(aside)), { recursive: true });
    fs.renameSync(path.join(home, rel), path.join(home, aside));
    return undefined;
  } catch (err) {
    return `its records are in the database, and it could not be moved (${(err as NodeJS.ErrnoException).code ?? 'no reason given'})`;
  }
};

/** The folder `dir` removed where nothing is left in it. */
const removedEmpty = (dir: string) => {
  try {
    fs.rmdirSync(dir);
  } catch {}
};

/** One old file made rows, then moved aside where it read whole: why it stays, or undefined where it does not. */
const taken = Effect.fnUntraced(function* (home: string, rel: string, take: Take) {
  const sql = yield* SqlClient.SqlClient;
  const read = textAt(path.join(home, rel)) ?? textAt(path.join(home, IMPORTED_STATE, rel));
  if (read === undefined) return undefined;
  const { rows, left } = read.text === undefined ? { rows: Effect.void, left: read.left } : take(sql, read.text);
  yield* rows;
  return left ?? movedAside(home, rel);
});

/** The old files of the store `home` made rows, those left where they are marked for the feed and said in the log. */
const imported = Effect.fnUntraced(function* (home: string) {
  const sql = yield* SqlClient.SqlClient;
  const left: StateFileLeft[] = [];
  for (const [at, take] of filesOf(home)) {
    const why = yield* taken(home, at, take);
    if (why !== undefined) left.push({ at, why });
  }
  for (const factory of namesIn(path.join(home, 'schedules'))) removedEmpty(path.join(home, 'schedules', factory));
  removedEmpty(path.join(home, 'schedules'));
  for (const { at, why } of left) yield* Effect.logWarning(`${path.join(home, at)} was left where it is: ${why}.`);
  if (left.length > 0)
    yield* sql`INSERT OR REPLACE INTO conversions (namespace, name, revision, created_revision, doc) SELECT '', ${STATE_LEFT}, head, head, ${JSON.stringify(left)} FROM store_revision`;
  if (fs.existsSync(path.join(home, IMPORTED_STATE))) yield* sql`DELETE FROM conversions WHERE namespace = '' AND name = 'imported'`;
});

/**
 * The tables of what the daemon keeps for itself, none a kind, so a write of one moves no revision: where the branches stood by repository
 * and base (`standing_places`) and when they were last read (`standing_read`, one row), the recent passes (`passes`), each schedule's last
 * try (`schedule_tries`) and the programs' tasks (`program_tasks`). Then the files of an earlier release, made rows (`imported`).
 */
export const daemonState = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE standing_places
(
	repo TEXT NOT NULL,
	base TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (repo, base)
)`;
  yield* sql`CREATE TABLE standing_read
(
	id INTEGER PRIMARY KEY CHECK (id = 1),
	at TEXT NOT NULL
)`;
  yield* sql`CREATE TABLE passes
(
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL,
	doc TEXT NOT NULL
)`;
  yield* sql`CREATE TABLE schedule_tries
(
	factory TEXT NOT NULL,
	workflow TEXT NOT NULL,
	doc TEXT NOT NULL,
	PRIMARY KEY (factory, workflow)
)`;
  yield* sql`CREATE TABLE program_tasks
(
	id TEXT PRIMARY KEY NOT NULL,
	doc TEXT NOT NULL
)`;
  const home = yield* StoreOpened;
  if (home !== undefined) yield* imported(home);
});
