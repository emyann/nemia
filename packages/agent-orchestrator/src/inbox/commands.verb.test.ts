/**
 * `nemia get cards`'s reading of the cards (`inboxJudged`, `cardInPlay`, `selectsLabels`): the cards in play by default, every card with
 * `--all`, each started card in its run's phase.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { heldUnasked } from '../../test/unasked.ts';
import { Effect } from 'effect';
import { removedVerb } from '../../test/removed-verbs.ts';
import { runWith as runEngine } from '../runtime-client.ts';
import { engineOf } from '../runtime-client.ts';
import type { Env } from '../config/config.store.ts';
import { cardKey, dropRecord, plantCard, plantRecord, runKey } from '../../testing.ts';

const ROOT = scratch('wf-inbox-card-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);

const engine = eachTest(testEngine);
heldUnasked(engine);

const CARD = '---\nworkflow: dev\n---\nCache the engine views.\n';
plantCard(ROOT, 'notes', CARD);

/** A run's record of one step, `implement`, its task `t-<id>`, started from the card `card`. */
const runFrom = (id: string, card: string) =>
  plantRecord(
    ROOT,
    runKey(id),
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'From a card',
      workflowDir: path.join(ROOT, 'no-such-workflow'),
      createdAt: '2026-11-04T06:00:00.000Z',
      workflow: [{ name: 'implement', after: [], body: 'Implement it.', harness: 'claude' }],
      steps: { implement: { taskId: `t-${id}` } },
      from: { inbox: card },
    }),
  );

test("the cards in play by default — a card whose run ended left out and counted — every card with --all, each in its run's phase; -l composes with both", async () => {
  fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
  plantCard(ROOT, 'at-work-a1b2', '---\nlabels: { team: core }\n---\nAt work.\n');
  plantCard(ROOT, 'ended-c3d4', '---\nlabels: { team: core }\n---\nEnded.\n');
  runFrom('r-at-work', 'at-work-a1b2');
  runFrom('r-ended', 'ended-c3d4');
  const own = testEngine();
  const e = engineOf(own.layer);
  for (const id of ['r-at-work', 'r-ended'])
    await Effect.runPromise(e.file({ id: `t-${id}`, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  own.settle('t-r-at-work', 'working');
  own.settle('t-r-ended', 'failed', { exitCode: 1 });
  const listed = async (args: { all?: boolean; selector?: string[] }) => {
    const argv = ['inbox', ...(args.all ? ['--all'] : []), ...(args.selector ?? []).flatMap((s) => ['-l', s])];
    const { cards, ended } = await runWith(
      e,
      (removedVerb(argv)?.handler() ?? Effect.die('no such reading')) as unknown as Effect.Effect<
        { cards: { name: string; state: string }[]; ended: number },
        never
      >,
    );
    return { cards: cards.map((c) => [c.name, c.state]), ended };
  };
  try {
    assert.deepEqual(await listed({}), {
      cards: [
        ['at-work-a1b2', 'running'],
        ['notes', 'filed'],
      ],
      ended: 1,
    });
    assert.deepEqual((await listed({ all: true })).cards, [
      ['at-work-a1b2', 'running'],
      ['ended-c3d4', 'failed'],
      ['notes', 'filed'],
    ]);
    assert.deepEqual(await listed({ selector: ['team=core'] }), { cards: [['at-work-a1b2', 'running']], ended: 1 });
    assert.deepEqual(await listed({ selector: ['team=core'], all: true }), {
      cards: [
        ['at-work-a1b2', 'running'],
        ['ended-c3d4', 'failed'],
      ],
      ended: 0,
    });
  } finally {
    for (const name of ['at-work-a1b2', 'ended-c3d4']) dropRecord(ROOT, cardKey(name));
    for (const id of ['r-at-work', 'r-ended']) dropRecord(ROOT, runKey(id));
  }
});
