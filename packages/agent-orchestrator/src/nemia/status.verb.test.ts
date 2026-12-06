/**
 * How `nemia status` says a person reaches her session, off her task's view as the runtime answers it: the attach line, then her web link
 * where its bridge is up, why not where it was asked and is not, nothing more where it was not asked; and nothing at all once her task is
 * settled. Read through `bridgeOf`, which every task's view answers the same. Her task read off the keeper's record; where she is, as the
 * one word `state`, a binding written after she was seen stopped lifting it; and
 * each binding that names her. On a store of its own at `ROOT`, given as `ENV`.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import type { TaskView } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import type { Env } from '../config/config.store.ts';
import { STATUS } from './status.verb.ts';
import { writeSession } from './nemia.store.ts';
import { bindNemia, unbindNemia } from '../../testing.ts';
import { bridgeOf } from '../views/views.verb.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { engineOf, runWith as runEngine } from '../runtime-client.ts';

const ROOT = scratch('wf-nemia-reach-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);

const TASK = 'nemia-20261006T080000Z';
const LINK = 'https://example.test/code/session_0123';
const ATTACH = `${DEFAULT_HARNESS} attach 01234567`;

/** An engine whose view of her task is filed, settled where `settled`, with the bridge `bridge` where one is given. */
const engineWith = (bridge: TaskView['bridge'], settled: string | null = null) => ({
  ...engineOf(testEngine().layer),
  view: (id: string) =>
    Effect.succeed({
      id,
      phase: settled ?? 'running',
      sessionId: '0123456789abcdef',
      state: { filedAt: '2026-10-06T08:00:00.000Z', settled, stopRequested: false, attempts: [] },
      ...(bridge === undefined ? {} : { bridge }),
    } as unknown as TaskView),
});

/** `nemia status` over `engineWith(bridge, settled)`. */
const statusOver = (bridge: TaskView['bridge'], settled: string | null = null) => runWith(engineWith(bridge, settled), STATUS.handler({}));

describe("`nemia status`'s reach: the attach line, then her web link off her task's view, or why not, and nothing once she is settled", () => {
  beforeAll(() => {
    writeSession(ROOT, { tasks: [TASK] });
    bindNemia(ROOT);
  });
  test('her bridge up: the attach line first, then the link', async () => {
    const up = await statusOver({ url: LINK });
    assert.deepEqual(up.reach, [ATTACH, LINK], 'the attach line first, then the link');
    assert.deepEqual(up.bridge, { url: LINK, why: null });
  });
  test('her bridge asked and not up: why not, never a promise', async () => {
    const down = await statusOver({ url: null, why: 'its bridge is not up yet.' });
    assert.deepEqual(down.reach, [ATTACH, 'her web link is not up: its bridge is not up yet.'], 'why not, never a promise');
    assert.deepEqual(down.bridge, { url: null, why: 'its bridge is not up yet.' });
  });
  test('no bridge asked: the attach line alone', async () => {
    const unasked = await statusOver(undefined);
    assert.deepEqual(unasked.reach, [ATTACH], 'not asked: no web line at all');
    assert.equal(unasked.bridge, null);
  });
  test("a settled task's reach is nothing and its bridge null, whatever its view holds", async () => {
    const ended = await statusOver({ url: LINK }, 'stopped');
    assert.deepEqual(ended.reach, []);
    assert.equal(ended.bridge, null);
  });
  test("`bridgeOf` answers a task's bridge in its own words, and null for a task not filed bridged or not viewed", () => {
    const views = new Map<string, TaskView>([
      ['up', { bridge: { url: LINK } } as unknown as TaskView],
      ['down', { bridge: { url: null, why: 'not yet.' } } as unknown as TaskView],
      ['unasked', {} as unknown as TaskView],
    ]);
    const of = bridgeOf(views);
    assert.deepEqual(of('up'), { url: LINK, why: null });
    assert.deepEqual(of('down'), { url: null, why: 'not yet.' });
    assert.equal(of('unasked'), null);
    assert.equal(of('unviewed'), null);
  });
});

describe("`nemia status` reads her task off the keeper's record, says a stop from outside apart from a rest, and names each binding", () => {
  beforeAll(() => {
    writeSession(ROOT, { tasks: [TASK] });
  });
  test('open: not stopped, not resting', async () => {
    const open = await statusOver(undefined);
    assert.equal(open.task, TASK);
    assert.ok(['filed', 'kept', 'talking'].includes(open.state), 'her task is open');
  });
  test('ended with no rest of the keeper: stopped', async () => {
    const ended = await statusOver(undefined, 'stopped');
    assert.equal(ended.state, 'stopped');
  });
  test('put to rest by the keeper, no binding naming her: resting, never stopped', async () => {
    unbindNemia(ROOT);
    writeSession(ROOT, { tasks: ['nemia-1', TASK], rested: '2026-10-06T09:00:00.000Z' });
    const rested = await statusOver(undefined, 'stopped');
    assert.deepEqual([rested.task, rested.state], [TASK, 'resting']);
  });
  test('a binding written after the keeper saw her stopped lifts it: she rests, no longer stopped', async () => {
    writeSession(ROOT, { tasks: ['nemia-1', TASK], stoppedSeen: '2026-10-06T09:00:00.000Z' });
    bindNemia(ROOT, 'acme', 'admin');
    const heard = await statusOver(undefined, 'stopped');
    assert.notEqual(heard.state, 'stopped');
  });
  test('each binding that names her is said with its factory and its role', async () => {
    bindNemia(ROOT, 'acme', 'admin');
    const said = await statusOver(undefined);
    assert.deepEqual(
      said.bindings.map((one) => [one.factory, one.binding, one.role]),
      [['acme', 'nemia', 'admin']],
    );
  });
  test("a binding whose subject names another factory's agent nemia is not hers: it is left out", async () => {
    bindNemia(ROOT, 'quay', 'admin', 'nemia', 'acme');
    const said = await statusOver(undefined);
    assert.deepEqual(
      said.bindings.map((one) => one.factory),
      ['acme'],
    );
  });
});
