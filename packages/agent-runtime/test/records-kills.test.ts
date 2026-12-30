/**
 * A record is never gone while its task's journal does not say it may go, and the last task that names a session takes its record,
 * wherever the removal is cut and in whatever order two of them step. The real verb runs over the real store and Claude Code's real layout
 * of records (`recordVerbsOf`, `recordOps`): killed before each of its writes (`exploreKills`), the recovery being what runs after a
 * restart, a look at the task and the same call again; and two removals of tasks that share a session, each call of the store and of the
 * harness a place where the other can step in (`exploreEffects`). A planted fault shows each search finds one: the records removed before
 * the journal says so, and the journals read before the task's own word.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { exploreEffects, NotSwept } from '@emyann/tsverify/lifecycle/effect';
import { scratch } from 'test-kit/scratch';
import type { SeamOps } from '../src/a2a/index.ts';
import type { Event } from '../src/core/index.ts';
import { Journal, type StoreOps } from '../src/core/engine/index.ts';
import { TaskId } from '../src/core/model.ts';
import { claudeRecords } from '../src/harness/claude/transcript.ts';
import { recordOps } from '../src/harness/detached/records.ts';
import { Runner, testOps } from '../src/harness/seam.ts';
import { recordVerbsOf } from '../src/service/records.ts';

const ROOT = scratch('ae-records-kills-');
const at = '2026-12-30T10:00:00.000Z';
const SESSION = '00000000-0000-4000-8000-000000000001';

/** A store where each of `taskIds` is settled and names the one session, whose record is in the folder handed to them. */
const planted = (taskIds: readonly string[]) => {
  const root = fs.mkdtempSync(path.join(ROOT, 'w-'));
  const handed = path.join(root, 'handed');
  const record = path.join(handed, 'projects', '-r', `${SESSION}.jsonl`);
  fs.mkdirSync(path.dirname(record), { recursive: true });
  fs.writeFileSync(record, 'words');
  const store: StoreOps = Journal.filesOps(root);
  const journal = Effect.runSync(Effect.provide(Journal, Journal.layer(store)));
  const events: Event[] = [
    { kind: 'filed', at, brief: 'work', cwd: '/r', harness: 'claude', config: { harnessFolder: handed } },
    { kind: 'starting', at, attempt: 1 },
    { kind: 'ended', at, attempt: 1, sessionId: 'job', nativeId: SESSION, observed: 'succeeded', reason: 'harness' },
    { kind: 'settled', at, outcome: 'succeeded' },
  ];
  for (const id of taskIds) for (const event of events) Effect.runSync(journal.append(TaskId.read(id), event));
  const harness: SeamOps = {
    ...testOps(),
    ...recordOps({ name: 'claude', records: claudeRecords }, root, { fileName: (name) => name, sessionFolder: () => undefined }),
  };
  const letGo = (id: string) => fs.readFileSync(path.join(root, 'tasks', `${id}.jsonl`), 'utf8').includes('records-let-go');
  return { root, record, store, harness, letGo };
};

/** `removeRecords` of `taskIds` over `store` and `harness`, by an engine new to its journals, which it reads whole off `journals`. */
const removal = (store: StoreOps, harness: SeamOps, taskIds: readonly string[], journals = store) =>
  recordVerbsOf(
    {
      go: (effect) => effect.pipe(Effect.provide(Journal.layer(store)), Effect.provideService(Runner, harness)),
      store: journals,
      runners: { claude: harness },
      harnessNamed: () => 'claude',
      known: new Map(),
    },
    () => ({ name: 'claude', runner: harness, config: 'claude', can: [] }),
  ).removeRecords(taskIds, { yes: true });

/**
 * The world of a removal cut short. The feed's lock a kill leaves is let go by hand, since the process that holds it is dead where one is
 * killed, and here is this test's own. `faulty` removes the record before the journal says it may go.
 */
const cut = (faulty: boolean) => () => {
  const w = planted(['a']);
  let seen = '';
  return {
    program: () => {
      if (faulty) fs.rmSync(w.record);
      Effect.runSync(removal(w.store, w.harness, ['a']));
    },
    recovery: () => {
      fs.rmSync(path.join(w.root, 'feed.lock'), { force: true });
      if (!fs.existsSync(w.record) && !w.letGo('a')) seen = 'the record is gone and its task never let it go';
      Effect.runSync(removal(w.store, w.harness, ['a']));
    },
    invariant: () => seen || (fs.existsSync(w.record) ? 'the record is still there after the next call' : null),
    close: () => fs.rmSync(w.root, { recursive: true }),
  };
};

/** `ops` with each of its functions that answers an Effect waiting before it does, as a store and a harness beyond this process do. */
const waiting = <O extends object>(ops: O) =>
  Object.fromEntries(
    Object.entries(ops).map(([name, f]) => [
      name,
      typeof f === 'function'
        ? (...args: unknown[]) =>
            Effect.andThen(
              Effect.promise(async () => {}),
              f(...args),
            )
        : f,
    ]),
  ) as O;

/** The orders of two removals, each of a task that names the one session; `stale` gives each the journals as they were before either. */
const two = (stale: boolean) =>
  exploreEffects(
    ({ through, budgeted }) => {
      const w = planted(['a', 'b']);
      const { removeRecords, kept } = w.harness;
      assert.ok(removeRecords && kept);
      const { append, read, list } = w.store;
      const met = through('store', waiting({ append, read, list: () => list }));
      const seen = through('harness', waiting({ removeRecords, kept }));
      const store = { ...w.store, append: met.append, read: met.read, list: Effect.suspend(met.list) } as StoreOps;
      const journals = stale ? planted(['a', 'b']).store : store;
      const actor = (id: string) => () => Effect.runPromise(budgeted(removal(store, { ...w.harness, ...seen }, [id], journals)));
      return {
        actors: { a: actor('a'), b: actor('b') },
        invariant: (ended) => {
          for (const name of ['a', 'b'] as const) if (!ended(name).ok) return `${name} failed: ${String(ended(name).error)}`;
          return fs.existsSync(w.record) ? 'both tasks let the record go, and neither took it' : null;
        },
        close: () => fs.rmSync(w.root, { recursive: true }),
      };
    },
    { budgets: [2048] },
  );

const failure = (searched: Promise<unknown>) =>
  searched.then(
    () => undefined,
    (err: unknown) => err,
  );

describe('a removal of records, cut short or beside another', () => {
  test('killed before any of its writes, the record is never gone unsaid, and the next call finishes it', async () => {
    await exploreKills(cut(false));
  });
  test('REFUSED: a removal that takes the record before the journal says so', async () => {
    assert.ok((await failure(exploreKills(cut(true)))) instanceof NotExplored);
  });
  test('two tasks that share a session: in no order tried is its record left once both let it go', async () => {
    await two(false);
  });
  test('REFUSED: a removal that reads the journals as they were leaves it to nobody', async () => {
    assert.ok((await failure(two(true))) instanceof NotSwept);
  });
});
