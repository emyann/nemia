/**
 * A store as the release before headers could name a Secret left it, for the tests of its upgrade: a header's value in plain text in each
 * place that release kept one, each value of its own (`PLANTED`), written by the doors and then set back to the migration before.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import type { ProposedObject } from 'objects';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../place/memory/index.ts';
import { addFactoryAt, journalsPackedAt, plantKey, taskEntriesWritten, writeFactoryServers } from '../testing.ts';
import { approveProgram } from '../src/approval/approve.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import { serversKey } from '../src/factory/door/index.ts';
import { BUILTIN_SERVERS, builtinServers } from '../src/factory/servers/servers.store.ts';
import { keyspaceFile, keyspacesClosed } from '../src/keyspace/keyspace.store.ts';
import { writeLibraryAdds, writeLibraryServers } from '../src/library/library.store.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { proposeProgram } from '../src/propose/propose.verb.ts';
import { runWith as runEngine } from '../src/runner.ts';
import { journalsOfPack } from '../src/task-events/packs.store.ts';
import { engineOf, taskStoreOps } from '../src/runtime-client.ts';
import { runOver } from './placed.ts';
import { NO_DAEMON_STATE } from './daemon-state-before.ts';

/** The factory the store holds. */
export const FACTORY = 'mill';

/** A value of its own for each place the release before kept one. */
export const PLANTED = {
  own: 'planted-own-0001',
  library: 'planted-library-0002',
  unused: 'planted-unused-0003',
  proposed: 'planted-proposed-0004',
  decided: 'planted-decided-0005',
  replaced: 'planted-replaced-0006',
  running: 'planted-running-0007',
  settled: 'planted-settled-0008',
  packed: 'planted-packed-0009',
  imported: 'planted-imported-0010',
  freed: 'planted-freed-0011',
} as const;

const URL = 'https://docs.example/mcp';
const docs = (value: string) => ({ type: 'http', url: URL, headers: { 'X-Key': value } }) as const;

/** The migration that moves the headers: what a store of the release before has not run. */
const MOVES = 31;

/**
 * The database of the store `home` set back to the migration before the one that moves the headers.
 * @param home The store's root folder, its keyspace closed.
 */
export const beforeHeadersMoved = (home: string) => {
  const db = new DatabaseSync(keyspaceFile(home));
  db.exec('DROP TABLE IF EXISTS rebuild_owed; DROP TABLE retention; DROP TABLE strays; DROP INDEX run_folders_transcript_index');
  db.exec(`${NO_DAEMON_STATE} DROP TABLE factory_deletions`);
  db.exec('DROP INDEX product_folders_gone_index; DROP INDEX product_folders_former_index');
  db.exec('ALTER TABLE product_folders DROP COLUMN run_gone; ALTER TABLE product_folders DROP COLUMN former_factory');
  db.exec('ALTER TABLE runs DROP COLUMN letGo; ALTER TABLE runs DROP COLUMN folders_not_before');
  db.exec(`DELETE FROM effect_sql_migrations WHERE migration_id >= ${MOVES}`);
  db.close();
};

/** A task's journal: filed with the server `docs` given `value`, and settled where `settled`. */
const journal = (value: string, settled: boolean) => {
  const at = '2026-12-01T10:00:00.000Z';
  const config = { mcp: { docs: docs(value) } };
  const filed = { kind: 'filed', at, brief: 'Look.', cwd: '/code/app', harness: 'claude', labels: { run: 'r', factory: FACTORY }, config };
  return settled ? [filed, { kind: 'settled', at, outcome: 'succeeded' }] : [filed];
};

/** A store of the release before, closed: its headers in plain text in every place, each with its own value. */
export const storeBefore = async () => {
  const home = scratch('wf-headers-before-');
  const env = { ...process.env, WF_ROOT: home };
  const at = { home, repo: home };
  const runWith = runOver(runEngine, () => testPlace().layer, env);
  const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(testEngine().layer), program) satisfies Promise<A>;
  const proposed = async (name: string, value: string) => {
    const now = await run(currentOf(at, FACTORY, 'McpServer', name));
    const metadata = { name, ...(now.version !== null && { resourceVersion: now.version }) };
    const objects = [{ kind: 'McpServer', metadata, spec: docs(value) } as unknown as ProposedObject];
    return run(proposeProgram(OWNER, FACTORY, { title: 'A server', objects }, at));
  };
  addFactoryAt(home, { name: FACTORY, volumes: [] });

  writeFactoryServers(home, FACTORY, { docs: docs(PLANTED.replaced) });
  await run(approveProgram(OWNER, FACTORY, (await proposed('docs', PLANTED.decided)).metadata.name, at));

  const github = builtinServers(BUILTIN_SERVERS).find((server) => server.name === 'github');
  const { name: _name, ...published } = { name: '', ...github };
  plantKey(
    home,
    serversKey(FACTORY),
    JSON.stringify({ servers: { docs: docs(PLANTED.own), github: published }, checked: '2026-10-21T00:00:00.000Z' }),
  );
  await proposed('docs', PLANTED.proposed);

  writeLibraryServers(home, { shared: docs(PLANTED.library), unused: docs(PLANTED.unused) });
  writeLibraryAdds(home, FACTORY, [{ kind: 'McpServer', name: 'shared' }]);
  const aside = path.join(home, 'imported', 'factories', FACTORY);
  fs.mkdirSync(aside, { recursive: true });
  fs.writeFileSync(path.join(aside, 'servers.json'), JSON.stringify({ servers: { docs: docs(PLANTED.imported) } }));

  const { mark } = taskStoreOps(home);
  taskEntriesWritten(home, 'r-packed-look', journal(PLANTED.packed, true));
  if (mark !== undefined) Effect.runSync(mark([{ taskId: 'r-packed-look', attempts: 1 }]));
  await journalsPackedAt(home, Date.parse('2026-12-20T00:00:00.000Z'));
  taskEntriesWritten(home, 'r-settled-look', journal(PLANTED.settled, true));
  if (mark !== undefined) Effect.runSync(mark([{ taskId: 'r-settled-look', attempts: 1 }]));
  taskEntriesWritten(home, 'r-open-look', journal(PLANTED.running, false));

  const large = { ...docs(PLANTED.freed), url: `${URL}/${'x'.repeat(6_000)}` };
  writeFactoryServers(home, 'default', { gone: large, too: large, three: large });
  writeFactoryServers(home, 'default', {});
  await Effect.runPromise(keyspacesClosed);
  beforeHeadersMoved(home);
  return home;
};

/**
 * Every file under `dir`.
 * @param dir The folder; one that is not there holds none.
 */
export const filesUnder = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .map((name) => path.join(dir, name))
        .filter((file) => fs.statSync(file).isFile())
    : [];

/**
 * The names of the planted values `bytes` holds.
 * @param bytes What is searched.
 */
export const plantedIn = (bytes: Buffer | string) =>
  Object.entries(PLANTED)
    .filter(([, value]) => bytes.includes(value))
    .map(([name]) => name);

/**
 * Each planted value found outside the Secrets, as `<file>: <the value's name>`, the packs unpacked.
 * @param home The store's root folder.
 */
export const foundIn = (home: string) => {
  const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
  const packs = db.prepare('SELECT doc FROM task_packs').all() as { doc: Uint8Array }[];
  db.close();
  return [
    ...filesUnder(home)
      .filter((file) => !file.startsWith(path.join(home, 'secrets')))
      .flatMap((file) => plantedIn(fs.readFileSync(file)).map((name) => `${path.relative(home, file)}: ${name}`)),
    ...packs.flatMap(({ doc }) => plantedIn(JSON.stringify([...journalsOfPack(doc)])).map((name) => `a pack: ${name}`)),
  ];
};

/**
 * The `mcp` of each filing of a task's journal, packed or not.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const filedIn = (home: string, task: string) => {
  const db = new DatabaseSync(keyspaceFile(home), { readOnly: true });
  const rows = (db.prepare('SELECT doc FROM task_events WHERE task = ? ORDER BY seq').all(task) as { doc: string }[]).map((r) => r.doc);
  const packs = db.prepare('SELECT doc FROM task_packs').all() as { doc: Uint8Array }[];
  db.close();
  const docs = [...rows, ...packs.flatMap(({ doc }) => journalsOfPack(doc).get(task) ?? [])];
  return docs.map((doc) => JSON.parse(doc)).flatMap((e) => (e.kind === 'filed' ? [e.config.mcp] : []));
};
