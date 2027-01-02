/**
 * What the store takes and what becomes of each part (`storageNow`), on a store of scratch swept by the daemon's own sweep: each part
 * with the bytes planted and the fate the sweep that removes it says, which the contract alone proves and this wires; no folder listed by
 * the read; and with no reading kept, nothing said as zero. The sweep's own figures are in `disk.verb.test.ts`.
 */
import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { NEVER_DAYS, type StorageRow } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { configGiven } from '../../test/config-given.ts';
import { clockAt } from '../../test/steered.ts';
import { plantRun } from '../../testing.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import type { OwnDays } from '../factory/door/retention.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { PHASES, type RecentPass } from '../meter/meter.ts';
import { recordRecentPass } from '../meter/passes.store.ts';
import { engineOf, over } from '../runtime-client.ts';
import { runDoorKeyspace } from '../runs/runs.store.ts';
import type { DiskReading } from './disk.ts';
import { diskOnce, freshDiskMemory } from './disk.verb.ts';
import { storageNow } from './storage.verb.ts';

const BASE = scratch('wf-storage-');
const NOW = Date.parse('2027-01-10T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const ENV = { WF_TEARDOWN_SUCCEEDED_DAYS: '3', WF_TEARDOWN_FAILED_DAYS: '14' };

let home!: string;
beforeEach(() => {
  home = path.join(fs.mkdtempSync(path.join(BASE, 's-')), 'another', 'place');
  fs.mkdirSync(home, { recursive: true });
});
afterEach(() => vi.restoreAllMocks());

/** A file of `kb` kilobytes under the store. */
const file = (at: string, kb = 8) => {
  fs.mkdirSync(path.dirname(path.join(home, at)), { recursive: true });
  fs.writeFileSync(path.join(home, at), Buffer.alloc(kb * 1024, 1));
};

/** The bytes a name of the store and everything under it holds on the disk. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const held = (at: string): number => {
  const full = path.join(home, at);
  const stat = fs.lstatSync(full);
  return stat.blocks * 512 + (stat.isDirectory() ? fs.readdirSync(full).reduce((n, name) => n + held(path.join(at, name)), 0) : 0);
};

const placed = <A, E, R>(program: Effect.Effect<A, E, R>, now = NOW, env: Record<string, string> = {}) =>
  Effect.runPromise(
    program.pipe(
      over(engineOf(engine.layer)),
      Effect.provide(runDoorKeyspace(home)),
      Effect.provide(configGiven(home, { ...ENV, ...env })),
      Effect.provide(clockAt({ now })),
    ) as Effect.Effect<A, E>,
  );
const engine = testEngine();

/** A pass kept as the tick keeps one, with `disk` where it is given. */
const passKept = (disk?: object) => {
  const phases = Object.fromEntries(PHASES.map((phase) => [phase, 1])) as RecentPass['phases'];
  const pass = {
    at: 'x',
    ms: 1,
    runs: 0,
    tasks: 0,
    queued: 0,
    admitted: 0,
    records: 0,
    reads: 0,
    phases,
    ...(disk === undefined ? {} : { disk }),
  };
  Effect.runSync(recordRecentPass(home, pass as RecentPass));
};

/** Sweeps of one daemon, `times` of them, the last one's reading kept with a pass. */
const swept = async (times = 1, now = NOW) => {
  const memory = freshDiskMemory();
  let reading: DiskReading | undefined;
  for (let n = 0; n < times; n++) ({ reading } = await placed(diskOnce([], memory), now));
  passKept(reading);
  return reading;
};

const read = (env: Record<string, string> = {}) => placed(storageNow(), NOW, env);

/** What is said of each part's fate, by its kind, factory and name. */
const fates = (parts: readonly StorageRow[]) =>
  Object.fromEntries(
    parts.map(({ kind, factory, name, fate, until, days, at }) => [
      [kind, factory, name].filter((word) => word !== undefined).join(' '),
      { fate, ...(until === undefined ? {} : { until }), ...(days === undefined ? {} : { days }), ...(at === undefined ? {} : { at }) },
    ]),
  );

const kept = (factory: string, days: OwnDays) =>
  placed(Effect.flatMap(FactoryDoor, (door) => door.retention.write(FactoryName.read(factory), days)));

/** An installed release. */
const release = (n: number) => {
  const tag = `v${n}`;
  file(`releases/${tag}/code.js`, 4 * n);
  const said = { tag, commit: 'c', source: 's', builtAt: `2027-01-0${n}T00:00:00.000Z` };
  fs.writeFileSync(path.join(home, 'releases', tag, 'release.json'), JSON.stringify(said));
};

test('before any reading is kept, and with one an earlier release kept, every figure is null and no part is said', async () => {
  for (const earlier of [undefined, { at: 'x', free: 5, size: 9, entries: [{ part: 'other', kind: 'other', bytes: 4, unread: 0 }] }]) {
    if (earlier !== undefined) passKept(earlier);
    const { strays: _, ...said } = await read();
    assert.deepEqual(said, { at: null, free: null, size: null, bytes: null, unread: null, parts: [] });
  }
});

test('each part is said with the bytes planted and the fate of the sweep that removes it, and the read lists no folder', async () => {
  for (const [run, factory] of [
    ['a', 'always'],
    ['b', 'mixed'],
    ['c', 'server'],
  ]) {
    plantRun(home, run ?? '', JSON.stringify({ factory }));
    file(`worktrees/${run}/make/a.ts`, 16);
    file(`runs/${run}/artifacts/make/shot.png`, 24);
  }
  file('worktrees/c/make/node_modules/x/index.js', 40);
  file('runs/c/work/plan/notes.md', 12);
  await kept('always', { succeeded: NEVER_DAYS, failed: NEVER_DAYS, transcripts: NEVER_DAYS });
  await kept('mixed', { succeeded: NEVER_DAYS, failed: 7 });
  file('backups/old.db', 20);
  file('revisions/r.json', 4);
  file('clones/acme/HEAD', 4);
  file('caches/npm/x', 4);
  file('tools/mcp/npm/a/x', 4);
  file('files/acme/x', 4);
  file('factories/server/RULES.md', 4);
  for (const n of [1, 2, 3, 4]) release(n);
  fs.symlinkSync('v2', path.join(home, 'releases', 'current'));
  const reading = await swept();
  const watched = [
    vi.spyOn(fs, 'readdirSync'),
    vi.spyOn(fs, 'opendirSync'),
    vi.spyOn(fs.promises, 'readdir'),
    vi.spyOn(fs.promises, 'opendir'),
  ];
  const said = await read();
  assert.deepEqual(
    watched.map((spy) => spy.mock.calls.length),
    [0, 0, 0, 0],
    'the read lists nothing',
  );
  vi.restoreAllMocks();
  assert.deepEqual([said.at, said.free, said.size], [reading?.at, reading?.free, reading?.size]);
  const all = fates(said.parts);
  const wanted = {
    'checkout always': { fate: 'Kept', days: { succeeded: null, failed: null } },
    'checkout mixed': { fate: 'Leaves', until: 'Days', days: { succeeded: null, failed: 7 } },
    'checkout server': { fate: 'Leaves', until: 'Days', days: { succeeded: 3, failed: 14 } },
    'work server': { fate: 'Leaves', until: 'Days', days: { succeeded: 3, failed: 14 } },
    'dependencies server': { fate: 'Leaves', until: 'Idle' },
    'pictures server': { fate: 'Kept' },
    'unknown backups': { fate: 'Yours' },
    'unknown revisions': { fate: 'Yours' },
    'release v2': { fate: 'Kept' },
    'old-release v4': { fate: 'Leaves', until: 'Newer' },
    'old-release v1': { fate: 'Leaves', until: 'Unused' },
    clones: { fate: 'Kept' },
    caches: { fate: 'Kept' },
    tools: { fate: 'Kept' },
    uploads: { fate: 'Kept' },
    database: { fate: 'Kept' },
    factories: { fate: 'Kept' },
  };
  assert.deepEqual(Object.fromEntries(Object.keys(wanted).map((key) => [key, all[key]])), wanted);
  const rowOf = (kind: string, of?: string) =>
    said.parts.find((row) => row.kind === kind && (of === undefined || [row.factory, row.name].includes(of)));
  const bytes = {
    checkout: ['server', 'worktrees/c'],
    unknown: ['backups', 'backups'],
    'old-release': ['v1', 'releases/v1'],
    clones: [undefined, 'clones'],
  } as const;
  for (const [kind, [of, at]] of Object.entries(bytes))
    assert.equal(rowOf(kind, of)?.bytes, held(at) - (kind === 'checkout' ? held('worktrees/c/make/node_modules') : 0), `${kind} ${at}`);
  assert.equal(
    said.bytes,
    reading?.entries.reduce((sum, entry) => sum + (entry.bytes ?? 0), 0),
    'the rows add up to the reading',
  );
  assert.deepEqual(
    [rowOf('pictures', 'server')?.deletedWith, rowOf('checkout', 'server')?.deletedWith, rowOf('clones')?.deletedWith],
    ['Run', undefined, undefined],
  );
  const off = fates((await read({ WF_KEEP_WORKTREES: '1' })).parts);
  assert.deepEqual([off['checkout server'], off['dependencies server']], [{ fate: 'Kept' }, { fate: 'Kept' }], 'a server that keeps them');
  const db = new DatabaseSync(keyspaceFile(home));
  db.exec(`UPDATE retention SET doc = '{"failed":"some"}'`);
  db.close();
  assert.deepEqual(fates((await read()).parts)['checkout mixed'], { fate: 'Kept' }, 'days that do not read remove nothing');
});

test('old files leave on the date the feed gave, are a person’s once they keep them, and are in no part once gone', async () => {
  file('imported/inbox/old.md', 8);
  await swept();
  assert.deepEqual(fates((await read()).parts).imported, { fate: 'Leaves', until: 'Notice', at: new Date(NOW + 7 * DAY).toISOString() });
  fs.writeFileSync(path.join(home, 'imported', 'keep'), '');
  assert.deepEqual(fates((await read()).parts).imported, { fate: 'Yours' });
  fs.rmSync(path.join(home, 'imported'), { recursive: true });
  const { parts } = await read();
  assert.equal(
    parts.some((row) => row.kind === 'imported'),
    false,
  );
});

test('what no run owns leaves on the date of its finding, and is a person’s once one of its kind waits', async () => {
  plantRun(home, 'a', JSON.stringify({ factory: 'acme' }));
  file('runs/a/artifacts/make/x.md', 4);
  file('worktrees/orphan/make/a.ts', 12);
  await swept(2);
  const goes = new Date(NOW + 7 * DAY).toISOString();
  const found = await read();
  assert.deepEqual(fates(found.parts).checkout, { fate: 'Leaves', until: 'Notice', at: goes });
  assert.deepEqual([found.strays.leave.count, found.strays.leave.at, found.strays.wait.count], [1, goes, 0]);
  file('runs/forgotten/artifacts/old.md', 8);
  await swept(2, NOW + DAY);
  const { parts, strays } = await read();
  assert.deepEqual(fates(parts)['runs-other'], { fate: 'Yours' });
  assert.ok(strays.wait.count > 0 && strays.wait.bytes > 0);
});
