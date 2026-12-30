/**
 * A machine that cannot wall, told on the stage (`story.ts`), its engine's read of the machine planted (`plantWall`): no session of a run
 * is filed, a run not begun and one begun alike, until a person says `nemia bare allow`, and a session at work is left to finish; the word
 * taken back holds the next step again. A sign-in that lapses holds no run already begun, which only the wall does. An agent's session
 * says nothing: `PersonOnly`. Beside it, the store's file (`bare.store.ts`): one that does not read allows nothing.
 */
import { runRecord } from '../../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { WallRead } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { staged, story } from '../../test/story.ts';
import { typed as onHandler } from '../../test/typed.ts';
import type { Env } from '../config/config.store.ts';
import { NeedsMemory, needsMemo, runNeeds } from '../needs/needs.verb.ts';
import type { Run } from '../record/record.ts';
import { Forbidden } from '../refusal/refusal.ts';
import { advanceRun, list, runWith, startRun } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';
import { assess } from '../tick/assess.ts';
import { readRun } from '../tick/told.verb.ts';
import { bareFile, putBare, readBare, removeBare } from './bare.store.ts';
import { allowBare, disallowBare } from './wall.verb.ts';

const ROOT = scratch('wf-wall-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main: onHandler, engineOf, env: ENV });
const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const NO_WALL: WallRead = {
  kind: 'missing',
  why: 'no wall here',
  words: 'no wall here: `install-the-wall`',
  fixes: [{ message: 'install the wall', command: 'install-the-wall' }],
};

/** A workflow of two steps, the second after the first. */
const twoSteps = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'workflow-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'one.md'), '---\nkind: step\nplace: git\n---\ndo one\n');
  fs.writeFileSync(path.join(dir, 'two.md'), '---\nkind: step\nplace: git\nafter: [one]\n---\ndo two\n');
  return dir;
};

describe('on a machine that cannot wall no session of a run is filed until a person allows bare, whether the run has begun or not', () => {
  const s = story(test);
  const memo = needsMemo(ROOT, 2_000);
  const over = <A, E, R>(program: Effect.Effect<A, E, R>) => program.pipe(Effect.provideService(NeedsMemory, memo));
  const pass = (id: string) => stage.runWith(stage.board().e, over(advanceRun(runRecord(ROOT, id))));
  const read = async (id: string) =>
    assess((await stage.runWith(stage.board().e, over(readRun(stage.board().e, runRecord(ROOT, id))))).read);
  const rows = async (id: string) => (await stage.runWith(stage.board().e, over(list(stage.board().e, runRecord(ROOT, id))))).steps;
  let id = '';
  s.test('a fresh run files nothing, and says it waits on the wall with a command that mends it', async () => {
    const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    stage.place().world.repository(repo, { 'README.md': 'readme\n' });
    stage.board().plantWall(NO_WALL);
    id = (await stage.runPlaced(startRun({ brief: 'build it', repo, workflowDir: twoSteps() }))).id;
    await pass(id);
    assert.deepEqual(stage.board().filings, []);
    const waits = (await read(id)).waitingOnNeeds;
    assert.deepEqual(
      waits?.map((w) => w.name),
      ['wall'],
    );
    assert.match((await rows(id))[0]?.message ?? '', /^waiting on wall: .*install-the-wall/);
  });
  s.test('allowed by a person, the next pass files its first step', async () => {
    await stage.main(['bare', 'allow', '--why', 'a test machine']);
    assert.equal(readBare(ROOT)?.why, 'a test machine');
    await pass(id);
    assert.deepEqual(stage.board().filings, [`${id}-one`]);
  });
  s.test('the word taken back while its session works stops nothing', async () => {
    stage.board().settle(`${id}-one`, 'working');
    await stage.main(['bare', 'off']);
    assert.equal(readBare(ROOT), undefined);
    await pass(id);
    assert.equal((await rows(id))[0]?.phase, 'running');
    assert.notEqual(stage.board().tasks.get(`${id}-one`)?.stopRequested, true);
  });
  s.test('begun, its next step is due and not filed, its status kept', async () => {
    stage.board().settle(`${id}-one`, 'succeeded', SIGNED);
    await pass(id);
    assert.deepEqual(stage.board().filings, [`${id}-one`]);
    const held = await read(id);
    assert.equal(held.status, 'running');
    assert.deepEqual(
      held.waitingOnNeeds?.map((w) => w.name),
      ['wall'],
    );
    const two = (await rows(id))[1];
    assert.match([two?.message, two?.note].join(' '), /waiting on wall: /);
  });
  s.test('the machine walls again: its next step is filed with no word of a person', async () => {
    stage.board().plantWall({ kind: 'walls', program: '/usr/bin/bwrap' });
    await pass(id);
    assert.deepEqual(stage.board().filings, [`${id}-one`, `${id}-two`]);
  });
});

test('a run pruned or called off before it began waits on no wall', async () => {
  const memo = needsMemo(ROOT, 2_000);
  const e = stage.board().e;
  stage.board().plantWall(NO_WALL);
  const run = { id: 'r-over', steps: {} } as unknown as Run;
  const waits = (marks: object) => stage.runWith(e, runNeeds(memo, { ...run, ...marks }, [], e));
  assert.deepEqual(await waits({ pruned: { at: '2026-12-01T00:00:00.000Z', worktrees: [] } }), []);
  assert.deepEqual(await waits({ cancelledAt: '2026-12-01T00:00:00.000Z' }), []);
});

describe('only a person says whether sessions run with no wall, and the store keeps the first word', () => {
  test("REFUSED PersonOnly: an agent's session neither allows bare nor takes it back", async () => {
    const agent = { kind: 'agent', agent: 'implementer', task: 't-1' } as unknown as Parameters<typeof allowBare>[0];
    putBare(ROOT, { at: '2026-12-01T00:00:00.000Z', by: 'ann' });
    for (const program of [allowBare(agent), disallowBare(agent)])
      await assert.rejects(
        stage.runWith(stage.board().e, program),
        (err: unknown) => err instanceof Forbidden && err.details.causes?.[0]?.reason === 'PersonOnly',
      );
    assert.equal(readBare(ROOT)?.by, 'ann');
  });
  test('allowed twice, the word that stands is kept', async () => {
    putBare(ROOT, { at: '2026-12-01T00:00:00.000Z', by: 'ann' });
    await stage.main(['bare', 'allow']);
    assert.equal(readBare(ROOT)?.by, 'ann');
  });
  test('REFUSED: a file that does not read allows nothing, and one removed reads as none', () => {
    for (const text of ['', '{', '{}', '[]', '{"at":1,"by":"ann"}']) {
      fs.writeFileSync(bareFile(ROOT), text);
      assert.equal(readBare(ROOT), undefined, text);
    }
    putBare(ROOT, { at: '2026-12-01T00:00:00.000Z', by: 'ann' });
    assert.equal(removeBare(ROOT), true);
    assert.equal(readBare(ROOT), undefined);
    assert.equal(removeBare(ROOT), false);
  });
});
