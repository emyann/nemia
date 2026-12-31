/**
 * The headers' move, a migration of the store's own database: until this release a header of a remote MCP server was kept in plain text,
 * and was served as a mask. Each value a person gave one is taken out of every record that held it and the record names a key of a Secret
 * instead: the library's file, each factory's servers, the objects of proposals, the servers' files an older release set aside, and the
 * journals of tasks, packed or not. A value a session may still be started with is in a Secret of its factory (`headerMove`), the Secret
 * named for the server and the key for the header; any other is let go, and a library server's is said (`headers-dropped.store.ts`). A
 * value Nemia or an installed plugin publishes is no person's, and stays in plain text.
 *
 * It may be cut at any write and run again. The rows change in the Migrator's one transaction; the files are written before it commits,
 * each whole, a value's Secret first and the record that names it after, and a value met again finds the key it has (`movedKey`). What a
 * record holds is never said: a row or a file that does not read is named by its place alone.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Context, Effect, Option, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import type { HeaderMet } from '../../contracts/header-moved.contract.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { BUILTIN_SERVERS, builtinServers } from '../factory/servers/servers.store.ts';
import { FORMER_HEADER_MASK } from '../former/header-mask.ts';
import { addsServer, recordHeadersDropped, type HeaderDropped } from '../library/headers-dropped.store.ts';
import { installedPlugins, libraryServers, serverDigest, writeLibraryServers } from '../library/library.store.ts';
import { isRefusal } from '../refusal/refusal.ts';
import { engineSecretOf, headerMove, movedKeys, movedName } from '../secret/index.ts';
import { valueMoved } from '../secret/secret.store.ts';
import { journalsOfPack, packBytesOf } from '../task-events/packs.store.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';

/** The store whose own database is being opened, or undefined for any other keyspace: the audit's, a copy's or one in memory. */
export const StoreOpened = Context.Reference<string | undefined>('agent-orchestrator/StoreOpened', { defaultValue: () => undefined });

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The value `text` holds, or undefined where it is no JSON: never the parser's error, whose words quote the text. */
const parsedOf = (text: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text));

/** Where a server is kept: the factories a value of it is for, and whether a session may still be started from the record. */
type Kept = { readonly factories: readonly string[]; readonly inUse: boolean };

/** A header moved: its name, and the key of the Secret it names. */
type Moved = { readonly header: string; readonly name: string; readonly key: string };

/** The names of the headers a published server gives, each with its address and its value. */
const publishedOf = (servers: readonly unknown[]) =>
  servers.flatMap((server) =>
    isObject(server) && isObject(server.headers)
      ? Object.entries(server.headers).map(([header, value]) => JSON.stringify([server.url, header, value]))
      : [],
  );

/** The library's servers as its file holds them and the headers published: Nemia's own, and a plugin's no one edited since its install. */
const libraryRead = (home: string) => {
  const servers = libraryServers(home);
  const pinned = Object.values(installedPlugins(home)).flatMap((plugin) => Object.entries(plugin.servers));
  const unedited = pinned.flatMap(([name, digest]) => {
    const server = servers[name];
    return server !== undefined && serverDigest(server) === digest ? [server] : [];
  });
  return { servers, published: publishedOf(unedited) };
};

/**
 * The move over the store `home` at `at`, its `published` headers left alone: a server's headers judged, each whose value leaves the record
 * with the key it names from now on (`headers`), and what was made (`made`).
 */
const moverOf = (home: string, published: ReadonlySet<string>, at: string) => {
  const found = new Map<string, string>();
  const made: string[] = [];
  const met = (url: unknown, header: string, value: unknown) => {
    if (typeof value !== 'string') return 'Reference';
    if (value === '' || value === FORMER_HEADER_MASK) return 'Empty';
    return published.has(JSON.stringify([url, header, value])) ? 'Public' : 'Text';
  };
  const keyOf = (server: string, header: string, value: string, { factories, inUse }: Kept) => {
    const id = JSON.stringify([factories, server, header, value, inUse]);
    const known = found.get(id);
    if (known !== undefined) return known;
    const name = movedName(server);
    const moved = valueMoved(home, { factories, name, offered: movedKeys(header), value, keep: inUse, at });
    for (const factory of moved.made)
      made.push(`The header ${header} of the MCP server ${server} is given to ${factory} by its Secret ${name}, key ${moved.key}.`);
    found.set(id, moved.key);
    return moved.key;
  };
  const headers = (name: string, server: unknown, kept: Kept) => {
    if (!isObject(server) || !isObject(server.headers)) return [];
    return Object.entries(server.headers).flatMap(([header, value]) => {
      const seen = { value: met(server.url, header, value), inUse: kept.inUse } satisfies HeaderMet;
      if (typeof value !== 'string' || headerMove(seen) === 'leave') return [];
      return [{ header, name: movedName(name), key: keyOf(name, header, value, kept) } satisfies Moved];
    });
  };
  return { headers, made };
};
type Mover = ReturnType<typeof moverOf>;

/** `server` as a record holds it, each header `moved` naming its key in its place. */
const referencing = (server: Json, moved: readonly Moved[]) => ({
  ...server,
  headers: {
    ...(server.headers as Json),
    ...Object.fromEntries(moved.map(({ header, name, key }) => [header, { valueFrom: { secretKeyRef: { name, key } } }])),
  },
});

/** The servers `servers` of a record, by name, with their values moved; undefined where none was. */
const serversMoved = (mover: Mover, servers: unknown, kept: Kept) => {
  if (!isObject(servers)) return undefined;
  const changed = Object.entries(servers).flatMap(([name, server]) => {
    const moved = mover.headers(name, server, kept);
    return isObject(server) && moved.length > 0 ? [[name, referencing(server, moved)] as const] : [];
  });
  return changed.length === 0 ? undefined : { ...servers, ...Object.fromEntries(changed) };
};

/**
 * The library's file: a value kept in each factory that added its server, one key good in all of them, and any other let go, its name
 * recorded before the file is written.
 */
const libraryMoved = (home: string, mover: Mover, servers: ReturnType<typeof libraryServers>, factories: readonly string[]) => {
  const dropped: HeaderDropped[] = [];
  const moved = Object.entries(servers).map(([name, server]) => {
    const users = factories.filter((factory) => addsServer(home, factory, name));
    const headers = mover.headers(name, server, { factories: users, inUse: users.length > 0 });
    if (users.length === 0) dropped.push(...headers.map(({ header }) => ({ server: name, header })));
    return [name, headers.length === 0 ? server : referencing(server, headers)] as const;
  });
  recordHeadersDropped(home, dropped);
  if (moved.some(([name, server]) => server !== servers[name]))
    writeLibraryServers(home, Object.fromEntries(moved) as ReturnType<typeof libraryServers>);
  return dropped;
};

/** An object of a proposal with the values of the server it carries moved, as itself where it carries none. */
const objectMoved = (mover: Mover, object: unknown, kept: Kept) => {
  if (!isObject(object) || !isObject(object.spec) || !isObject(object.metadata)) return object;
  const { spec } = object;
  const [name, server] = object.kind === 'McpServer' ? [object.metadata.name, spec] : [spec.name, spec.server];
  if (typeof name !== 'string' || !isObject(server)) return object;
  const moved = mover.headers(name, server, kept);
  if (moved.length === 0) return object;
  const written = referencing(server, moved);
  return { ...object, spec: object.kind === 'McpServer' ? written : { ...spec, server: written } };
};

/** A row's reads and writes, its text said by its place alone where it does not read. */
const unread = (where: string) =>
  Effect.logWarning(`${where} does not read, so whether it holds a header's value is not known: remove it if nothing needs it.`);

/** A proposal's phases a person can still approve or that is being applied: a session may yet be started with its servers. */
const OPEN_PHASES: ReadonlySet<unknown> = new Set(['waiting', 'approved', 'applying']);

/** The factories' own servers, each row in its place at the revision it had, so what a proposal read is what is there still. */
const factoriesMoved = (mover: Mover) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    for (const { name, doc } of yield* sql<{ name: string; doc: string }>`SELECT name, doc FROM servers`) {
      const record = parsedOf(doc);
      if (!isObject(record)) yield* unread(`The row ${name} of servers`);
      const servers = isObject(record) ? serversMoved(mover, record.servers, { factories: [name], inUse: true }) : undefined;
      if (servers === undefined || !isObject(record)) continue;
      yield* sql`UPDATE servers SET doc = ${`${JSON.stringify({ ...record, servers })}\n`} WHERE name = ${name}`;
    }
  });

/**
 * The objects of proposals and what each replaced: Files, their bytes on the disk under the id they had, and their digest and size in
 * their row, the open proposals' first. The row is written from the bytes as they are, so bytes an upgrade wrote before it was cut have
 * theirs again.
 */
const proposalsMoved = (home: string, mover: Mover) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const files = yield* sql<{ namespace: string; phase: string; id: string; digest: string; doc: string }>`
      SELECT f.namespace AS namespace, p.phase AS phase, f.name AS id, f.digest AS digest, f.doc AS doc FROM proposals AS p
      JOIN files AS f ON f.namespace = p.namespace AND f.name IN (p.objects_file, p.result_file)
      ORDER BY p.phase IN ('waiting', 'approved', 'applying') DESC`;
    for (const { namespace, phase, id, digest, doc } of files) {
      const file = path.join(home, 'files', namespace, id);
      if (!fs.existsSync(file)) continue;
      const text = fs.readFileSync(file, 'utf8');
      if (!text.includes('"headers"')) continue;
      const objects = parsedOf(text);
      const record = parsedOf(doc);
      if (!Array.isArray(objects) || !isObject(record)) {
        yield* unread(`The file ${id} of a proposal of ${namespace}`);
        continue;
      }
      const kept = { factories: [namespace], inUse: OPEN_PHASES.has(phase) };
      const moved = objects.map((object) => objectMoved(mover, object, kept));
      const changed = moved.some((object, i) => object !== objects[i]);
      const now = changed ? JSON.stringify(moved) : text;
      if (changed) writeWhole(file, now, { mode: fs.statSync(file).mode & 0o777 });
      const next = `sha256:${crypto.createHash('sha256').update(now).digest('hex')}`;
      if (next === digest) continue;
      const size = Buffer.byteLength(now);
      yield* sql`UPDATE files SET digest = ${next}, size = ${size}, doc = ${JSON.stringify({ ...record, digest: next, size })}
        WHERE namespace = ${namespace} AND name = ${id}`;
    }
  });

/** The servers' files an older release set aside as it took them into rows (`imported/factories/<name>/servers.json`): read by nothing. */
const asideMoved = (home: string, mover: Mover) =>
  Effect.gen(function* () {
    const root = path.join(home, 'imported', 'factories');
    if (!fs.existsSync(root)) return;
    for (const factory of fs.readdirSync(root)) {
      const dir = path.join(root, factory);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const leaf of fs.readdirSync(dir).filter((name) => name.startsWith('servers.json'))) {
        const file = path.join(dir, leaf);
        const record = parsedOf(fs.readFileSync(file, 'utf8'));
        if (!isObject(record)) yield* unread(file);
        const servers = isObject(record) ? serversMoved(mover, record.servers, { factories: [factory], inUse: false }) : undefined;
        if (servers !== undefined) writeWhole(file, `${JSON.stringify({ ...(record as Json), servers })}\n`, { mode: 0o600 });
      }
    }
  });

/** The servers a task was filed with, with their values moved: named as the runtime asks for them (`engineSecretOf`). */
const filedMoved = (mover: Mover, mcp: unknown, factory: string, inUse: boolean) => {
  if (!isObject(mcp)) return undefined;
  const changed = Object.entries(mcp).flatMap(([name, server]) => {
    const moved = mover.headers(name, server, { factories: [factory], inUse });
    if (!isObject(server) || moved.length === 0) return [];
    const { headers, secretHeaders, ...rest } = server;
    const left = Object.entries(headers as Json).filter(([header]) => !moved.some((one) => one.header === header));
    const named = moved.map(({ header, ...ref }) => [header, engineSecretOf(factory, ref)] as const);
    const secret = { ...(isObject(secretHeaders) ? secretHeaders : {}), ...Object.fromEntries(named) };
    const next = { ...rest, ...(left.length > 0 && { headers: Object.fromEntries(left) }), secretHeaders: secret };
    return [[name, next] as const];
  });
  return changed.length === 0 ? undefined : { ...mcp, ...Object.fromEntries(changed) };
};

/**
 * An entry of a journal with the values of its servers moved, or undefined where it holds none: a filing alone holds servers, in its
 * `config`, or beside its own fields as an older runtime wrote them. Its factory is its label's, the default where it has none.
 * @param mover The move.
 * @param doc The entry's text.
 * @param inUse Whether the task may still start a session.
 */
const entryMoved = (mover: Mover, doc: string, inUse: boolean) => {
  if (!doc.includes('"headers"')) return undefined;
  const entry = parsedOf(doc);
  if (!isObject(entry) || entry.kind !== 'filed') return undefined;
  const labelled = isObject(entry.labels) ? entry.labels.factory : undefined;
  const factory = typeof labelled === 'string' && labelled !== '' ? labelled : DEFAULT_NAMESPACE;
  const beside = filedMoved(mover, entry.mcp, factory, inUse);
  const within = isObject(entry.config) ? filedMoved(mover, entry.config.mcp, factory, inUse) : undefined;
  if (beside === undefined && within === undefined) return undefined;
  const config = within === undefined ? {} : { config: { ...(entry.config as Json), mcp: within } };
  return JSON.stringify({ ...entry, ...(beside !== undefined && { mcp: beside }), ...config });
};

/** Whether the task of a row `t` of `tasks` is settled: nothing was appended to its journal since its mark. */
const SETTLED = 't.marked_events IS NOT NULL AND t.marked_events = t.events';

/** The entries of the journals in rows, of the settled tasks or of the others. */
const entriesMoved = (mover: Mover, settled: boolean) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const found = yield* sql.unsafe<{ cursor: number }>(
      `SELECT e.cursor AS cursor FROM task_events AS e JOIN tasks AS t ON t.id = e.task
       WHERE instr(e.doc, '"filed"') > 0 AND instr(e.doc, '"headers"') > 0 AND ${settled ? SETTLED : `NOT (${SETTLED})`}`,
    );
    for (const { cursor } of found) {
      const [row] = yield* sql<{ doc: string }>`SELECT doc FROM task_events WHERE cursor = ${cursor}`;
      const moved = row === undefined ? undefined : entryMoved(mover, row.doc, !settled);
      if (moved !== undefined) yield* sql`UPDATE task_events SET doc = ${moved} WHERE cursor = ${cursor}`;
    }
  });

/** The packed journals, of the settled tasks or of the others: each pack read whole, and written again where a journal of it changed. */
const packsMoved = (mover: Mover, settled: boolean) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql.unsafe<{ task: string; pack: number }>(
      `SELECT p.task AS task, p.pack AS pack FROM packed_tasks AS p JOIN tasks AS t ON t.id = p.task
       WHERE ${settled ? SETTLED : `NOT (${SETTLED})`}`,
    );
    const tasksOf = new Map<number, Set<string>>();
    for (const { task, pack } of rows) tasksOf.set(pack, (tasksOf.get(pack) ?? new Set()).add(task));
    for (const [pack, tasks] of tasksOf) {
      const [row] = yield* sql<{ doc: Uint8Array }>`SELECT doc FROM task_packs WHERE id = ${pack}`;
      if (row === undefined) continue;
      const changed: { task: string; bytes: number }[] = [];
      const journals = [...journalsOfPack(row.doc)].map(([task, docs]) => {
        const moved = tasks.has(task) ? docs.map((doc) => entryMoved(mover, doc, !settled) ?? doc) : docs;
        if (moved.some((doc, i) => doc !== docs[i]))
          changed.push({ task, bytes: moved.reduce((sum, doc) => sum + Buffer.byteLength(doc), 0) });
        return { task, docs: moved };
      });
      if (changed.length === 0) continue;
      yield* sql`UPDATE task_packs SET doc = ${packBytesOf(journals)} WHERE id = ${pack}`;
      for (const { task, bytes } of changed) yield* sql`UPDATE packed_tasks SET bytes = ${bytes} WHERE task = ${task}`;
    }
  });

/**
 * The store's records moved, in order: what a session may be started with first, so that a value let go never takes the key of one kept.
 */
const recordsMoved = (home: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const { servers, published } = libraryRead(home);
    const at = new Date(yield* Clock.currentTimeMillis).toISOString();
    const mover = moverOf(home, new Set([...publishedOf(builtinServers(BUILTIN_SERVERS)), ...published]), at);
    const factories = [DEFAULT_NAMESPACE, ...(yield* sql<{ name: string }>`SELECT name FROM factories`).map(({ name }) => name)];
    const dropped = libraryMoved(home, mover, servers, factories);
    yield* factoriesMoved(mover);
    yield* entriesMoved(mover, false);
    yield* packsMoved(mover, false);
    yield* proposalsMoved(home, mover);
    yield* asideMoved(home, mover);
    yield* entriesMoved(mover, true);
    yield* packsMoved(mover, true);
    for (const line of mover.made) yield* Effect.logInfo(line);
    for (const { server, header } of dropped)
      yield* Effect.logWarning(
        `The value of the header ${header} of the library's MCP server ${server} is let go: no factory added the server, and a Secret belongs to a factory.`,
      );
  });

/**
 * The migration: the store's records moved where the file opened is a store's own (`StoreOpened`), and the row that has the daemon's sweep
 * rebuild the file and cut its log (`rebuilt`), since a page SQLite freed and the log hold what the rows held. The row is written for any
 * file that was ever written to: a server removed long before left its header on a free page.
 */
export const headersMoved = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE rebuild_owed (since TEXT NOT NULL)`;
  const home = yield* StoreOpened;
  if (home === undefined) return;
  yield* recordsMoved(home).pipe(Effect.catchDefect((defect) => (isRefusal(defect) ? Effect.fail(defect) : Effect.die(defect))));
  yield* sql`INSERT INTO rebuild_owed (since) SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE (SELECT head FROM store_revision) > 0 OR EXISTS (SELECT 1 FROM tasks)`;
});
