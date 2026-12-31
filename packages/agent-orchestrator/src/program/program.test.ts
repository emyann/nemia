/**
 * The programs of a factory's template as the controller reads them: a task's id says what it is filed with, so each change of the
 * declaration, the factory's generation or the filing (its environment and the names let through to it, its secrets, its command, its
 * folder) is a new task (`programTaskId`), its digest pinned, so a release that would restart every program shows here, and each factory's
 * programs are the ones its tree's wiring declares (`declaredPrograms`). What a beat files and stops is the laws of
 * `contracts/programs-kept.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { PROGRAM_HARNESS, PROGRAM_RESOURCES, programPath, programStatus, programTaskId, sharedTaskId, writerOfIn } from './program.ts';
import { declaredPrograms } from './program.verb.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { namesPassed } from '../pass-env/pass-env.ts';

/** The names a daemon with nothing in `NEMIA_PASS_ENV` lets through. */
const { passed: PASSED } = namesPassed([]);

const program = { run: 'node $WF_CARRIED_FILES/writer.ts', writes: ['ci'] };

const CI = { writes: ['ci'] };
const filing = {
  harness: PROGRAM_HARNESS,
  cwd: '/trees/mill',
  resources: PROGRAM_RESOURCES,
  config: {
    command: ['sh', '-c', 'node writer.ts'],
    env: { PATH: '/bin', WF_FACTORY: 'mill' },
    secretEnv: { WF_SESSION_TOKEN: 'session' },
  },
};

test("a program's PATH has the daemon's own bin first and the wall its install carries last", () => {
  for (const [bin, daemon, wall, given] of [
    ['/nemia/bin', '/usr/bin:/bin', '/nemia/bwrap/bwrap', '/nemia/bin:/usr/bin:/bin:/nemia/bwrap'],
    [undefined, '/usr/bin', undefined, '/usr/bin'],
    ['/nemia/bin', undefined, undefined, '/nemia/bin'],
    [undefined, undefined, undefined, undefined],
  ] as const)
    assert.equal(programPath(bin, daemon, wall), given);
});

describe('programTaskId', () => {
  test('is the same for the same filing, whatever order its fields were written in', () => {
    const base = programTaskId('mill', 'ci-writer', filing, CI, 1, PASSED);
    assert.equal(programTaskId('mill', 'ci-writer', structuredClone(filing), CI, 1, PASSED), base);
    const reordered = {
      config: { secretEnv: filing.config.secretEnv, env: { WF_FACTORY: 'mill', PATH: '/bin' }, command: filing.config.command },
      resources: PROGRAM_RESOURCES,
      cwd: '/trees/mill',
      harness: PROGRAM_HARNESS,
    };
    assert.equal(programTaskId('mill', 'ci-writer', reordered, CI, 1, PASSED), base);
    assert.equal(base, 'program-mill-ci-writer-25041ca0', 'the id every daemon gives it');
  });

  test('is another task for each thing it is filed with, declared with or named by', () => {
    const base = programTaskId('mill', 'ci-writer', filing, CI, 1, PASSED);
    const withConfig = (config: Readonly<Record<string, unknown>>) => ({ ...filing, config: { ...filing.config, ...config } });
    for (const other of [
      programTaskId('mill', 'ci-writer', withConfig({ env: { PATH: '/usr/bin', WF_FACTORY: 'mill' } }), CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', withConfig({ env: { ...filing.config.env, CLAUDE_CODE_OAUTH_TOKEN: 'x' } }), CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', withConfig({ secretEnv: {} }), CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', withConfig({ command: ['sh', '-c', 'node other.ts'] }), CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', { ...filing, harness: 'command' }, CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', { ...filing, resources: { requests: { memory: '1Gi' } } }, CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', { ...filing, cwd: '/trees/other' }, CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', filing, { writes: [] }, 1, PASSED),
      programTaskId('mill', 'ci-writer', filing, { ...CI, listens: [{ event: 'RunFailed' }] }, 1, PASSED),
      programTaskId('mill', 'ci-writer', filing, CI, 2, PASSED),
      programTaskId('forge', 'ci-writer', filing, CI, 1, PASSED),
      programTaskId('mill', 'other', filing, CI, 1, PASSED),
      programTaskId('mill', 'ci-writer', filing, CI, 1, namesPassed(['JAVA_HOME']).passed),
    ])
      assert.notEqual(other, base);
  });

  test('a shared program is another task where the names let through move, and the same where they are listed in another order', () => {
    const under = (...listed: string[]) => sharedTaskId('ci-writer', filing, program, 'carried', namesPassed(listed).passed);
    assert.notEqual(under('JAVA_HOME'), under());
    assert.equal(under('JAVA_HOME', 'DOCKER_HOST'), under('DOCKER_HOST', 'JAVA_HOME'));
  });

  test('a factory with no generation is at its first', () => {
    assert.equal(programTaskId('mill', 'w', filing, CI, undefined, PASSED), programTaskId('mill', 'w', filing, CI, 1, PASSED));
  });
});

describe('declaredPrograms', () => {
  const listed = (over: Partial<Extract<FactoryListing, { volumes: unknown }>>) =>
    ({ name: 'mill', file: '/f/mill.json', volumes: [], workflows: [], hires: {}, schedules: {}, ...over }) as FactoryListing;

  test('gives each program of a factory made from a template, and none for a factory without a tree, a program or a reading', () => {
    const got = declaredPrograms(
      [
        listed({ tree: '/trees/mill', programs: { 'ci-writer': program } }),
        listed({ name: 'bare' }),
        listed({ name: 'treeless', programs: { w: program } }),
        { name: 'broken', file: '/f/broken.json', error: 'does not read' },
      ],
      '/store',
    );
    assert.deepEqual(
      got.map((d) => [d.factory, d.name, d.filing.cwd]),
      [['mill', 'ci-writer', '/trees/mill']],
    );
  });

  test('holds each program under the id of what its task is filed with', () => {
    const [one] = declaredPrograms([listed({ tree: '/trees/mill', generation: 3, programs: { 'ci-writer': program } })], '/store');
    assert.ok(one);
    assert.equal(one.id, programTaskId('mill', 'ci-writer', one.filing, program, 3, PASSED));
    const [elsewhere] = declaredPrograms([listed({ tree: '/trees/mill', generation: 3, programs: { 'ci-writer': program } })], '/other');
    assert.notEqual(elsewhere?.id, one.id, 'a store whose tools folder differs files the program with another environment');
  });
});

describe('programStatus', () => {
  const attempt = (startedAt: string, endedAt: string | null = null) => ({ startedAt, endedAt });

  test('is Pending where the engine holds no task, or one not filed', () => {
    assert.deepEqual(programStatus(undefined, 'p'), { phase: 'Pending', restarts: 0 });
    assert.deepEqual(programStatus({ settled: null, attempts: [] }, 'p'), { phase: 'Pending', restarts: 0 });
  });

  test('is Waiting while the runtime has not admitted and started its turn, since it was filed, with why', () => {
    const waiting = programStatus(
      {
        filedAt: '2026-12-09T13:47:00.000Z',
        settled: null,
        attempts: [],
        admission: 'queued',
        words: 'waits for a session slot: command has 3 at work (WF_MAX_CONCURRENT)',
      },
      'p',
    );
    assert.equal(waiting.phase, 'Waiting');
    assert.equal(waiting.since, '2026-12-09T13:47:00.000Z');
    assert.match(waiting.message ?? '', /command/);
    assert.equal(
      programStatus({ filedAt: '2026-12-09T13:47:00.000Z', settled: null, attempts: [], admission: 'admitted' }, 'p').phase,
      'Waiting',
    );
    assert.equal(programStatus({ filedAt: '2026-12-09T13:47:00.000Z', settled: null, attempts: [] }, 'p').phase, 'Running');
  });

  test('is Running while the task is not settled, its restarts the attempts after the first and since the latest start', () => {
    const status = programStatus(
      {
        filedAt: '2026-11-26T10:00:00.000Z',
        settled: null,
        attempts: [attempt('2026-11-26T10:00:01.000Z', '2026-11-26T10:05:00.000Z'), attempt('2026-11-26T10:05:10.000Z')],
      },
      'p',
    );
    assert.deepEqual([status.phase, status.restarts, status.since], ['Running', 1, '2026-11-26T10:05:10.000Z']);
  });

  test('is Down once settled, with what to type', () => {
    const status = programStatus(
      {
        filedAt: '2026-11-26T10:00:00.000Z',
        settled: 'failed',
        attempts: [attempt('2026-11-26T10:00:01.000Z', '2026-11-26T10:00:02.000Z')],
      },
      'p',
    );
    assert.deepEqual([status.phase, status.restarts, status.since], ['Down', 0, '2026-11-26T10:00:02.000Z']);
    assert.match('message' in status ? String(status.message) : '', /nemia programs restart/);
  });
});

describe('writerOfIn', () => {
  const standing = [
    { name: 'ci-writer', writes: ['ci'], phase: 'Running' },
    { name: 'deploy-writer', writes: ['deployed'], phase: 'Down' },
  ] as const;

  test('names the program that writes a condition and its phase, and none where no program does', () => {
    assert.deepEqual(writerOfIn(standing)('deployed'), { program: 'deploy-writer', phase: 'Down' });
    assert.equal(writerOfIn(standing)('other'), null);
  });
});
