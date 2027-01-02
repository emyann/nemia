/**
 * The sweep of the tasks Nemia files for itself, over a scratch store and the package's real engine: each task planted as its journal's
 * rows and a file its session left, nothing spawned. Which jobs may go is proved (`contracts/own-tasks.contract.ts`); this holds what the
 * proof does not see: that a task's rows, files and record go together, the order the jobs are handed over in, which one a page reads,
 * that a run's task is never taken for one of Nemia's, and that a program's task waits for its token.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../../place/memory/index.ts';
import { eachTest, runOver } from '../../../test/placed.ts';
import { plantRow, taskEntriesWritten, taskIdsOf } from '../../../testing.ts';
import type { Env } from '../../config/config.store.ts';
import { installId, packageStaged } from '../../factory/local-servers/install.store.ts';
import { turnRecords, writeTurnRecord } from '../../harness-turn/harness-turn.store.ts';
import { fixRecords, writeFixRecord } from '../../needs/fix.store.ts';
import { upgradeRecords, writeUpgradeRecord } from '../../release/upgrade-job.store.ts';
import { engine, runWith } from '../../runtime-client.ts';
import { mintToken, TokenDoor, tokenDoorAt } from '../../token/token.store.ts';
import { ownTasksOnce } from './sweep.verb.ts';
import { programsWritten } from '../../program/record.store.ts';

const DAY = 86_400_000;
const stand = eachTest(testPlace);

/** `days` days ago, as a record says a time. */
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

/** The path of what a session of the task `id` left in its harness's folder. */
const leftBy = (root: string, harness: string, id: string) =>
  path.join(root, 'engine', 'runs', harness, `ae_${id.replace(/[^a-zA-Z0-9]+/g, '_')}_1.log`);

/** What a planted task is filed with, beside its id: its harness, whether it is long-lived, and whether it has settled. */
type Planted = { harness?: string; always?: boolean; settled?: boolean };

/** A store of its own, with what plants a task and what passes the sweep over it once. */
const aStore = () => {
  const root = scratch('wf-own-tasks-');
  const env: Env = { ...process.env, WF_ROOT: root };
  const task = (id: string, days: number, { harness = 'machine', always = false, settled = true }: Planted = {}) => {
    const at = ago(days);
    taskEntriesWritten(root, id, [
      { kind: 'filed', at, brief: id, cwd: root, harness, ...(always ? { restartPolicy: 'Always' } : {}) },
      ...(settled
        ? [
            { kind: 'starting', at, attempt: 1 },
            { kind: 'spawned', at, attempt: 1 },
            { kind: 'ended', at, attempt: 1, sessionId: `native-${id}`, observed: 'done', reason: 'harness' },
            { kind: 'settled', at, outcome: 'succeeded' },
          ]
        : []),
    ]);
    if (!settled) return;
    fs.mkdirSync(path.dirname(leftBy(root, harness, id)), { recursive: true });
    fs.writeFileSync(leftBy(root, harness, id), 'what it printed');
  };
  const upgrade = (id: string, days: number, planted: Planted = {}) => {
    task(id, days, planted);
    writeUpgradeRecord(root, { id, tag: 'v1.4.0', taskId: id, startedAt: ago(days) });
  };
  const swept = () => runOver(runWith, () => stand().layer, env)(engine(env), ownTasksOnce().pipe(Effect.provide(tokenDoorAt(root))));
  const upgrades = () =>
    upgradeRecords(root)
      .map((record) => record.id)
      .sort();
  return { root, task, upgrade, swept, upgrades, tasks: () => taskIdsOf(root) };
};

const PROGRAM = 'program-mill-land-0a1b2c3d';

test("an old upgrade is gone with its files and its record, a recent one is kept, and a replaced program's task is gone", async () => {
  const s = aStore();
  for (const [id, days] of [
    ['upgrade-new', 1],
    ['upgrade-b', 9],
    ['upgrade-c', 10],
    ['upgrade-old', 11],
  ] as const)
    s.upgrade(id, days);
  s.task(PROGRAM, 1, { harness: 'program', always: true });
  s.task('program-mill-land-11111111', 30, { harness: 'command', always: true });
  s.task('program-mill-land-99999999', 1, { harness: 'program', always: true, settled: false });
  s.task('program-mill-land-88888888', 1, { harness: 'program', always: true });
  const land = { id: 'program-mill-land-88888888', program: 'land', shared: false, generation: 1, factories: ['mill'], leaving: [] };
  Effect.runSync(programsWritten(s.root, [land]));
  const forgotten = await s.swept();
  assert.deepEqual(forgotten.upgrades, ['upgrade-old']);
  assert.deepEqual(forgotten.programs, [PROGRAM, 'program-mill-land-11111111']);
  assert.deepEqual(s.tasks(), ['program-mill-land-88888888', 'program-mill-land-99999999', 'upgrade-b', 'upgrade-c', 'upgrade-new']);
  assert.deepEqual(s.upgrades(), ['upgrade-b', 'upgrade-c', 'upgrade-new']);
  assert.equal(fs.existsSync(leftBy(s.root, 'machine', 'upgrade-old')), false, 'its files went with its journal');
  assert.equal(fs.existsSync(leftBy(s.root, 'machine', 'upgrade-new')), true);
  assert.equal(fs.existsSync(leftBy(s.root, 'command', 'program-mill-land-11111111')), false, 'whatever harness it ran on');
});

test('a task factories share stays while the controller keeps it, and goes once it does not', async () => {
  const s = aStore();
  for (const id of ['program-land-77777777', 'program-land-66666666']) s.task(id, 1, { harness: 'program', always: true });
  const kept = { id: 'program-land-77777777', program: 'land', shared: true, generation: 2, factories: ['mill'], leaving: ['press'] };
  Effect.runSync(programsWritten(s.root, [kept]));
  assert.deepEqual((await s.swept()).programs, ['program-land-66666666']);
  assert.deepEqual(s.tasks(), ['program-land-77777777']);
});

test('of old upgrades found in any order, the three newest stay', async () => {
  const s = aStore();
  for (const [id, days] of [
    ['upgrade-a', 20],
    ['upgrade-b', 9],
    ['upgrade-c', 40],
    ['upgrade-d', 10],
    ['upgrade-e', 11],
  ] as const)
    s.upgrade(id, days);
  await s.swept();
  assert.deepEqual(s.upgrades(), ['upgrade-b', 'upgrade-d', 'upgrade-e']);
});

test("what a page reads stays however old: the newest fix of its need, a harness's latest check turn, the install a package waits on", async () => {
  const s = aStore();
  const fix = (id: string, days: number, need: string) => {
    s.task(id, days);
    writeFixRecord(s.root, { id, need, index: 0, taskId: id, startedAt: ago(days) });
  };
  const turn = (id: string, days: number, harness: string) => {
    s.task(id, days, { harness: 'claude' });
    fs.mkdirSync(path.join(s.root, 'turns', id), { recursive: true });
    writeTurnRecord(s.root, { id, harness, taskId: id, startedAt: ago(days) });
  };
  fix('fix-git', 60, 'git');
  fix('fix-node-old', 50, 'node');
  turn('turn-codex', 60, 'codex');
  turn('turn-claude-old', 50, 'claude');
  for (const n of [1, 2, 3]) {
    fix(`fix-node-${n}`, 10 + n, 'node');
    turn(`turn-claude-${n}`, 10 + n, 'claude');
  }
  const [waited, other] = ['a'.repeat(24), 'b'.repeat(24)];
  const install = (hash: string, days: number) => {
    const id = installId(hash, Date.now() - days * DAY);
    s.task(id, days, { harness: 'command' });
    return id;
  };
  const named = install(waited, 60);
  packageStaged(s.root, waited, { task: named, tries: 1 });
  const unnamed = install(waited, 70);
  const newer = [11, 12, 13].map((days) => install(other, days));
  const forgotten = await s.swept();
  assert.deepEqual(forgotten, {
    upgrades: [],
    fixes: ['fix-node-old'],
    'check turns': ['turn-claude-old'],
    installs: [unnamed],
    programs: [],
  });
  assert.deepEqual(
    fixRecords(s.root)
      .map((r) => r.id)
      .sort(),
    ['fix-git', 'fix-node-1', 'fix-node-2', 'fix-node-3'],
  );
  assert.equal(turnRecords(s.root).length, 4);
  assert.equal(fs.existsSync(path.join(s.root, 'turns', 'turn-claude-old')), false, "the turn's folder went with its record");
  assert.equal(fs.existsSync(path.join(s.root, 'turns', 'turn-codex')), true);
  for (const id of [named, ...newer]) assert.ok(s.tasks().includes(id));
});

test("a run's task named as one of Nemia's own stays, however old", async () => {
  const s = aStore();
  const ids = ['program-x-ab12-deadbeef', 'server-install-ab12-implement', 'upgrade-a-release-ab12-implement'];
  for (const id of ids) s.task(id, 90, { harness: 'claude' });
  await s.swept();
  assert.deepEqual(s.tasks(), ids);
});

test("a program's settled task waits until its session token has gone", async () => {
  const s = aStore();
  s.task(PROGRAM, 1, { harness: 'program', always: true });
  mintToken(s.root, { agent: 'land', holds: 'program', factory: 'mill', run: null, workflow: null, step: null, attempt: 1, task: PROGRAM });
  await s.swept();
  assert.deepEqual(s.tasks(), [PROGRAM]);
  await Effect.runPromise(Effect.flatMap(TokenDoor, (door) => door.tokens.remove([PROGRAM])).pipe(Effect.provide(tokenDoorAt(s.root))));
  await s.swept();
  assert.deepEqual(s.tasks(), []);
});

test('an old upgrade at work stays with its record; a record whose task the engine does not hold goes once old', async () => {
  const s = aStore();
  for (const n of [1, 2, 3]) s.upgrade(`upgrade-${n}`, n);
  s.upgrade('upgrade-at-work', 20, { settled: false });
  writeUpgradeRecord(s.root, { id: 'upgrade-lost', tag: 'v1.4.0', taskId: 'upgrade-lost', startedAt: ago(20) });
  writeUpgradeRecord(s.root, { id: 'upgrade-lost-now', tag: 'v1.4.0', taskId: 'upgrade-lost-now', startedAt: ago(6) });
  await s.swept();
  assert.deepEqual(s.upgrades(), ['upgrade-1', 'upgrade-2', 'upgrade-3', 'upgrade-at-work', 'upgrade-lost-now']);
  assert.ok(s.tasks().includes('upgrade-at-work'));
});

test('a program task whose journal does not read stays, and holds back no other', async () => {
  const s = aStore();
  taskEntriesWritten(s.root, 'program-mill-land-00000000', [{ kind: 'no such event' }]);
  s.task(PROGRAM, 1, { harness: 'program', always: true });
  await s.swept();
  assert.deepEqual(s.tasks(), ['program-mill-land-00000000']);
});

test('while one factory does not read, no program task goes, and an old upgrade still does', async () => {
  const s = aStore();
  plantRow(s.root, 'factories', 'torn', JSON.stringify({ name: 'torn', revisions: 'sometimes' }));
  s.task(PROGRAM, 30, { harness: 'program', always: true });
  for (const n of [1, 2, 3]) s.upgrade(`upgrade-${n}`, n);
  s.upgrade('upgrade-old', 20);
  await s.swept();
  assert.deepEqual(s.tasks(), [PROGRAM, 'upgrade-1', 'upgrade-2', 'upgrade-3']);
});
