/**
 * A task's mounts, refused before they are journalled: their shape by the check every harness shares (`mountsRefusalOf`, asked by
 * the core `file`, so at both doors), and their mode by the engine, which has harnesses to ask whether they hold it.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { Engine, type Event, type Sighting } from '../index.ts';
import { Journal } from '../core/engine/journal.ts';
import { file } from '../core/engine/filing.ts';
import { Runner } from './seam.ts';
import { codex } from './codex/codex.ts';
import { commandHarness } from './command/command.ts';
import { scratch } from 'test-kit/scratch';
import { builtEngine } from '../../test/engine.ts';
import { asyncStore, type AsyncJournal } from '../../test/promise-runner.ts';

/** The core `file`, over a store and a harness that cost nothing: what it journals is `listed`. */
const coreDoor = () => {
  const layer = Layer.mergeAll(Journal.test(), Runner.test({ sessions: new Map<string, Sighting>(), spawned: [] }));
  const run = <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.runPromise(e.pipe(Effect.provide(layer)));
  return { run, listed: async () => (await run(Effect.flatMap(Journal, (j) => j.list))).length };
};

/** A store in memory the engine journals to, which a row can count. */
const memoryStore = () => {
  const tasks = new Map<string, Event[]>();
  return {
    async append(taskId, event) {
      tasks.set(taskId, [...(tasks.get(taskId) ?? []), event]);
    },
    async read(taskId) {
      return [...(tasks.get(taskId) ?? [])];
    },
    async list() {
      return [...tasks.keys()].sort();
    },
    async feed() {
      return { entries: [], cursor: 0 };
    },
  } satisfies AsyncJournal;
};

const NUL = `/srv/a${String.fromCharCode(0)}b`;

type Row = {
  name: string;
  harness?: string;
  config: Record<string, unknown>;
  /** `core`: the shape, refused alike by the core `file` and the engine. `engine`: the mode, which only the engine can ask. */
  at: 'core' | 'engine';
  /** The reason the refusal carries, or nothing, where the task is filed. */
  reason?: string;
};

const one = (readOnly: boolean) => ({ mounts: [{ path: '/srv/a', readOnly }] });

const ROWS: Row[] = [
  { name: 'not a list', at: 'core', config: { mounts: {} }, reason: 'BadArgument' },
  { name: 'an entry that is no mount', at: 'core', config: { mounts: ['/srv'] }, reason: 'BadArgument' },
  ...[
    ['a relative path', 'rel'],
    ['a path not resolved', '/srv/a/'],
    ['a path holding a NUL', NUL],
  ].map(
    ([name, at]) =>
      ({
        name,
        at: 'core',
        config: { mounts: [{ path: at, readOnly: true }] },
        reason: 'BadArgument',
      }) satisfies Row,
  ),
  {
    name: 'no `readOnly`',
    at: 'core',
    config: { mounts: [{ path: '/srv/a' }] },
    reason: 'BadArgument',
  },
  {
    name: 'a `readOnly` that is no boolean',
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: 'yes' }] },
    reason: 'BadArgument',
  },
  {
    name: 'a key a mount has not',
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: true, mode: 'ro' }] },
    reason: 'BadArgument',
  },
  {
    name: 'a mount ruled by the task and read-only, which the harness holds by its own deny',
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: true, ruled: true }] },
    reason: 'BadArgument',
  },
  {
    name: 'a `ruled` that is not true',
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: false, ruled: false }] },
    reason: 'BadArgument',
  },
  {
    name: 'a writable mount ruled by the task is filed on Claude Code',
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: false, ruled: true }] },
  },
  {
    name: 'a ruled mount on Codex, which writes only its workspace',
    at: 'engine',
    harness: 'codex',
    config: { mounts: [{ path: '/srv/a', readOnly: false, ruled: true }] },
    reason: 'BadArgument',
  },
  {
    name: 'a `backendOnly` that is not true',
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: false, backendOnly: false }] },
    reason: 'BadArgument',
  },
  {
    name: "a mount that is the backend's alone and ruled by the task, whose rules are the harness's",
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: false, ruled: true, backendOnly: true }] },
    reason: 'BadArgument',
  },
  ...[
    ['a relative path', 'rel'],
    ['a path not resolved', '/srv/b/'],
    ['no string', 1],
  ].map(
    ([name, from]) =>
      ({
        name: `a \`from\` that is ${name}`,
        at: 'core',
        config: { mounts: [{ path: '/srv/a', readOnly: true, backendOnly: true, from }] },
        reason: 'BadArgument',
      }) satisfies Row,
  ),
  {
    name: "a mount found elsewhere on the machine that is not the backend's alone, whose harness would read what the machine has at its path",
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: true, from: '/srv/b' }] },
    reason: 'BadArgument',
  },
  {
    name: "a mount found elsewhere on the machine, the backend's alone, is filed",
    at: 'core',
    config: { mounts: [{ path: '/srv/a', readOnly: true, backendOnly: true, from: '/srv/b' }] },
  },
  ...['claude', 'codex', 'command'].flatMap((harness) =>
    [true, false].map(
      (readOnly) =>
        ({
          name: `a ${readOnly ? 'read-only' : 'writable'} mount that is the backend's alone is filed on the ${harness} harness, whatever its path`,
          at: 'engine',
          harness,
          config: {
            mounts: [{ path: '/srv/a (b)', readOnly, backendOnly: true }],
            ...(harness === 'command' ? { command: ['true'] } : {}),
          },
        }) satisfies Row,
    ),
  ),
  {
    name: "a mount that is the backend's alone on a remote agent, which no backend of ours runs",
    at: 'engine',
    harness: 'remote',
    config: { mounts: [{ path: '/srv/a', readOnly: true, backendOnly: true }] },
    reason: 'BadArgument',
  },
  {
    name: 'a path given twice',
    at: 'core',
    config: {
      mounts: [
        { path: '/srv/a', readOnly: true },
        { path: '/srv/a', readOnly: false },
      ],
    },
    reason: 'BadArgument',
  },
  {
    name: 'two folders, each in its mode, are filed on Claude Code',
    at: 'core',
    config: {
      mounts: [
        { path: '/srv/a', readOnly: true },
        { path: '/srv/b', readOnly: false },
      ],
    },
  },
  ...['command', 'remote'].map(
    (harness) =>
      ({
        name: `a read-only mount on the ${harness} harness, which cannot hold one`,
        at: 'engine',
        harness,
        config: one(true),
        reason: 'BadArgument',
      }) satisfies Row,
  ),
  {
    name: 'a writable mount on Codex',
    at: 'engine',
    harness: 'codex',
    config: one(false),
    reason: 'BadArgument',
  },
  ...['danger-full-access', 'bypassPermissions'].map(
    (permissionMode) =>
      ({
        name: `a read-only mount on Codex in ${permissionMode}, which writes everywhere`,
        at: 'engine',
        harness: 'codex',
        config: { permissionMode, ...one(true) },
        reason: 'BadArgument',
      }) satisfies Row,
  ),
  { name: 'a read-only mount is filed on Claude Code', at: 'engine', harness: 'claude', config: one(true) },
  { name: 'a writable mount is filed on Claude Code', at: 'engine', harness: 'claude', config: one(false) },
  ...['workspace-write', 'read-only', undefined].map(
    (permissionMode) =>
      ({
        name: `a read-only mount is filed on Codex in ${permissionMode ?? 'its default sandbox'}`,
        at: 'engine',
        harness: 'codex',
        config: { ...(permissionMode ? { permissionMode } : {}), ...one(true) },
      }) satisfies Row,
  ),
];

describe('mounts: what a task may be given beyond its cwd — refused before it is journalled, its shape at both doors, its mode by the harness that cannot hold it — and what Codex is given for one', () => {
  let core!: { run: <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Promise<A>; listed: () => Promise<number> };
  let journal!: AsyncJournal;
  let engine!: import('../index.ts').EngineShape;
  beforeAll(() => {
    core = coreDoor();
    journal = memoryStore();
    engine = builtEngine(
      Engine.layer({
        root: scratch('ae-mounts-'),
        journal: asyncStore(journal),
        harnesses: { claude: 'claude', codex, command: commandHarness, remote: { url: 'https://agent.example' } },
      }),
    );
  });
  const journalled = async () => (await journal.list()).length;
  for (const row of ROWS) {
    test(row.name, async () => {
      const spec = { brief: 'b', cwd: '/r', harness: row.harness ?? 'claude', config: row.config } as never;
      const [inEngine, inCore] = [await journalled(), await core.listed()];
      if (!row.reason) {
        await Effect.runPromise(engine.file(spec));
        assert.equal(await journalled(), inEngine + 1, 'filed, and journalled once');
        if (row.at === 'core') {
          await core.run(file(spec));
          assert.equal(await core.listed(), inCore + 1, 'filed by the core, and journalled once');
        }
        return;
      }
      const refused = await Effect.runPromise(Effect.flip(engine.file(spec)));
      assert.deepEqual([refused._tag, refused.reason], ['FileRefused', row.reason]);
      assert.equal(await journalled(), inEngine, 'nothing journalled, so no tick can spawn it');
      if (row.at === 'core') {
        const err = await core.run(Effect.flip(file(spec)));
        assert.deepEqual([err._tag, err.reason], ['FileRefused', row.reason], 'one check, one refusal, in the core and through the engine');
        assert.equal(err.message, refused.message, 'one check, one sentence, in the core and through the engine');
        assert.equal(await core.listed(), inCore, 'nothing journalled by the core');
      }
    });
  }
  test('a read-only mount changes nothing Codex is given: its sandbox holds it', () => {
    const request = { name: 'ae/t/1', brief: 'b', cwd: '/r', config: { permissionMode: 'workspace-write' } };
    assert.deepEqual(codex.command({ ...request, config: { ...request.config, ...one(true) } }).args, codex.command(request).args);
  });
  test("a writable mount, at Codex's own refusal, for a door that has no other harness to name", () => {
    const said = codex.refuses!({ brief: 'b', cwd: '/r', config: one(false) });
    assert.ok(said !== undefined, 'refused');
    for (const says of [/^`mounts` gives the session \/srv\/a writable/, /`--add-dir`/, /Mount the folder read-only/])
      assert.match(said, says);
  });
});
