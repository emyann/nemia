/**
 * What a delete does with the transcripts of a run's sessions, through the runtime's own engine over real files: those under the store go,
 * whether the run's products are kept or not, and the ones in the person's own Claude folder stay, named in the answer. That folder and
 * their Codex folder are planted in a home of this file's, set before the runtime loads, and are the same byte for byte after a run's
 * delete and a factory's. No session is started: each task's journal is written through the runtime's store.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';

const HOME = scratch('wf-persons-home-');
process.env.HOME = HOME;
delete process.env.CLAUDE_CONFIG_DIR;
delete process.env.CODEX_HOME;
const { codex, Engine, Journal } = await import('agent-runtime');
const { engineOf, EngineService } = await import('../src/runtime-client.ts');
const { forgetRun } = await import('../src/forget/forget.verb.ts');
const { factoryDeleted, factoryDeletion } = await import('../src/factory/deletion/deletion.verb.ts');
const { stepTaskId } = await import('../src/record/record.ts');
const { aDeletionStore, MILL } = await import('./deletion-stage.ts');

const PERSONS = path.join(HOME, '.claude');
const AT = '2026-12-30T10:00:00.000Z';

fs.mkdirSync(path.join(HOME, '.codex', 'sessions', '2026'), { recursive: true });
fs.writeFileSync(path.join(HOME, '.codex', 'sessions', '2026', 'rollout-mine.jsonl'), 'my own session');
fs.mkdirSync(path.join(PERSONS, 'projects', '-mine'), { recursive: true });
fs.writeFileSync(path.join(PERSONS, 'projects', '-mine', 'mine.jsonl'), 'my own session');
fs.writeFileSync(path.join(PERSONS, 'settings.json'), '{"mine":true}');

/** Every file and folder of the person's home, with when it was written and a file's bytes. */
const personsHome = () =>
  fs
    .readdirSync(HOME, { recursive: true, encoding: 'utf8' })
    .sort()
    .map((at) => {
      const stat = fs.statSync(path.join(HOME, at));
      return [at, stat.mtimeMs, stat.isFile() ? fs.readFileSync(path.join(HOME, at)).toString('base64') : null];
    });

/** A session's transcript in the harness folder `folder`; its path. */
const recorded = (folder: string, session: string) => {
  const file = path.join(folder, 'projects', '-r', `${session}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'x'.repeat(100));
  return file;
};

/** The run `id` of `factory`, over, its session's transcript in the store or in the person's own folder: that transcript's path. */
const withSession = async (s: Awaited<ReturnType<typeof aDeletionStore>>, id: string, where: 'store' | 'person', factory?: string) => {
  await s.made(id, factory === undefined ? {} : { factory });
  const session = randomUUID();
  const handed = path.join(s.home, 'harness', id);
  const task = stepTaskId({ id }, 'make', 1);
  const given = where === 'store' ? { config: { harnessFolder: handed } } : {};
  await Effect.runPromise(
    Effect.gen(function* () {
      const journal = yield* Journal;
      for (const event of [
        { kind: 'filed', at: AT, brief: 'make it', cwd: '/r', harness: 'claude', ...given },
        { kind: 'starting', at: AT, attempt: 1 },
        { kind: 'spawned', at: AT, attempt: 1 },
        { kind: 'ended', at: AT, attempt: 1, sessionId: 'job-1', observed: 'succeeded', reason: 'harness', nativeId: session },
        { kind: 'settled', at: AT, outcome: 'succeeded' },
      ] as const)
        yield* journal.append(task as Parameters<typeof journal.append>[0], event);
    }).pipe(Effect.provide(Journal.files(path.join(s.home, 'engine')))),
  );
  return recorded(where === 'store' ? handed : PERSONS, session);
};

const aStore = () =>
  aDeletionStore((home) =>
    EngineService.layer(
      engineOf(Engine.layer({ root: path.join(home, 'engine'), harnesses: { claude: 'claude', codex }, defaultHarness: 'claude' })),
    ),
  );

test.each(['keep', 'delete'] as const)('a run deleted, --products %s: no transcript of it is left in the store', async (products) => {
  const s = await aStore();
  const file = await withSession(s, 'r-1', 'store');
  const forgot = await s.run(forgetRun('r-1', { products }));
  const { removed, left } = forgot.engine?.transcripts ?? {};
  assert.deepEqual([forgot.kind, removed, left], ['forgotten', 1, []]);
  assert.equal(fs.existsSync(file), false);
});

test("a run whose session wrote in the person's own folder: its delete leaves that folder as it was, and names the file", async () => {
  const s = await aStore();
  const file = await withSession(s, 'r-1', 'person');
  const before = personsHome();
  const forgot = await s.run(forgetRun('r-1'));
  assert.deepEqual([forgot.kind, forgot.engine?.transcripts.left], ['forgotten', [{ path: file, reason: 'UsersOwn' }]]);
  assert.deepEqual(personsHome(), before);
});

test("a factory's delete, its files removed too, leaves the person's own folders as they were, and says how many it left and where", async () => {
  const s = await aStore();
  await s.factory();
  const kept = await withSession(s, 'r-1', 'person', MILL);
  const gone = await withSession(s, 'r-2', 'store', MILL);
  const before = personsHome();
  await s.run(factoryDeleted(MILL, { products: 'delete', cancelRuns: false }));
  await s.passes();
  const over = await s.run(factoryDeletion(MILL));
  assert.deepEqual([over.state, over.transcripts], ['removed', { left: 1, folders: [path.dirname(kept)] }]);
  assert.equal(fs.existsSync(gone), false);
  assert.deepEqual(personsHome(), before);
});
