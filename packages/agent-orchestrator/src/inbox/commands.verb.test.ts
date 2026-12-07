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
import { cardsListed } from '../../test/cards-listed.ts';
import { runWith as runEngine } from '../runtime-client.ts';
import { runStatusesPassed } from '../run-status/run-status.verb.ts';
import { engineOf } from '../runtime-client.ts';
import type { Env } from '../config/config.store.ts';
import { cardKey, dropRecord, plantCard, plantRecord, recordText, runKey, keepSteps } from '../../testing.ts';
import { runStatusKey } from '../runs/run-keys.ts';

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
      stepsFiles: keepSteps(ROOT, [{ name: 'implement', after: [], body: 'Implement it.', harness: 'claude' }]),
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
    const argv = [...(args.all ? ['--all'] : []), ...(args.selector ?? []).flatMap((s) => ['-l', s])];
    const { cards } = await runWith(e, Effect.andThen(runStatusesPassed(e), cardsListed(argv)));
    return cards.map((c) => [c.name, c.state]);
  };
  try {
    assert.deepEqual(await listed({}), [
      ['at-work-a1b2', 'running'],
      ['notes', 'filed'],
    ]);
    assert.deepEqual(await listed({ all: true }), [
      ['at-work-a1b2', 'running'],
      ['ended-c3d4', 'failed'],
      ['notes', 'filed'],
    ]);
    assert.deepEqual(await listed({ selector: ['team=core'] }), [['at-work-a1b2', 'running']]);
    assert.deepEqual(await listed({ selector: ['team=core'], all: true }), [
      ['at-work-a1b2', 'running'],
      ['ended-c3d4', 'failed'],
    ]);
  } finally {
    for (const name of ['at-work-a1b2', 'ended-c3d4']) dropRecord(ROOT, cardKey(name));
    for (const id of ['r-at-work', 'r-ended']) dropRecord(ROOT, runKey(id));
  }
});

test("a card's run the controller left unjudged keeps its card and reads running; an old record of a run left unjudged is judged now, by id, for its phase", async () => {
  fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
  plantCard(ROOT, 'bad-e5f6', '---\nworkflow: dev\n---\nBad.\n');
  plantCard(ROOT, 'old-g7h8', '---\nworkflow: dev\n---\nOld.\n');
  runFrom('r-bad', 'bad-e5f6');
  runFrom('r-old', 'old-g7h8');
  const bad = JSON.parse(recordText(ROOT, runKey('r-bad')) ?? '') as Record<string, unknown>;
  delete bad.stepsFiles;
  plantRecord(ROOT, runKey('r-bad'), JSON.stringify(bad));
  const own = testEngine();
  const e = engineOf(own.layer);
  await Effect.runPromise(e.file({ id: 't-r-old', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  own.settle('t-r-old', 'failed', { exitCode: 1 });
  const states = async (pass: boolean) => {
    const { cards } = await runWith(e, pass ? Effect.andThen(runStatusesPassed(e), cardsListed(['--all'])) : cardsListed(['--all']));
    return cards.filter((c) => c.name.endsWith('-e5f6') || c.name.endsWith('-g7h8')).map((c) => [c.name, c.state]);
  };
  try {
    assert.deepEqual(await states(true), [
      ['bad-e5f6', 'running'],
      ['old-g7h8', 'failed'],
    ]);
    const left = JSON.parse(recordText(ROOT, runStatusKey('r-bad')) ?? '') as { from?: unknown; phase?: unknown; unjudged?: unknown };
    assert.deepEqual(
      [left.from, left.phase, left.unjudged !== undefined],
      [{ inbox: 'bad-e5f6' }, 'running', true],
      'the controller keeps its card links',
    );
    const old = {
      metadata: { name: 'r-old', namespace: 'default', creationTimestamp: '2026-11-04T06:00:00.000Z', labels: {} },
      unjudged: { error: 'a journal does not read', steps: [], state: 'inFlight' },
    };
    plantRecord(ROOT, runStatusKey('r-old'), JSON.stringify(old));
    assert.deepEqual(
      await states(false),
      [
        ['bad-e5f6', 'running'],
        ['old-g7h8', 'failed'],
      ],
      'an old record of a run left unjudged finds its card at the fill and its phase judged now',
    );
  } finally {
    for (const name of ['bad-e5f6', 'old-g7h8']) dropRecord(ROOT, cardKey(name));
    for (const id of ['r-bad', 'r-old']) {
      dropRecord(ROOT, runKey(id));
      dropRecord(ROOT, runStatusKey(id));
    }
  }
});
