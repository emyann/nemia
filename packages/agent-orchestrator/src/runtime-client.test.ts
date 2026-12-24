/**
 * What the store's engine is handed of its memory settings (`storeLimits`, `storeAdmission`): the default request beside the default
 * limit, and the floor the runtime admits sessions above — `WF_MEMORY_RESERVED` where set, else the default floor of the machine's memory,
 * read through a planted total and never the machine's own. A setting refused gives the engine none of its part, as a refused limit does.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { settingsOf } from './config/config.store.ts';
import { storeAdmission, storeLimits, storeWall } from './runtime-client.ts';
import { ASKED_PRIORITY, CHECK_PRIORITY, MOMENTUM } from './status/status.ts';
import { NEMIA_PRIORITY } from './nemia/keep.verb.ts';

const GI = 1024 ** 3;

describe("`storeLimits`: WF_MEMORY_REQUEST is the engine's default request, beside the default limit; none where refused", () => {
  test('a request and a limit: both handed on', () =>
    assert.deepEqual(storeLimits(settingsOf({ WF_MEMORY_LIMIT: '8Gi', WF_MEMORY_REQUEST: '2560Mi' })), {
      defaultLimits: { memory: '8Gi' },
      defaultRequests: { memory: '2560Mi' },
    }));
  test('a request with no limit: the request alone', () =>
    assert.deepEqual(storeLimits(settingsOf({ WF_MEMORY_REQUEST: '2Gi' })), { defaultRequests: { memory: '2Gi' } }));
  test('no request: no default request, each task asking its limit', () =>
    assert.deepEqual(storeLimits(settingsOf({ WF_MEMORY_LIMIT: '8Gi' })), { defaultLimits: { memory: '8Gi' } }));
  test('a request refused, as no quantity or above the limit: neither the request nor the limit', () => {
    assert.deepEqual(storeLimits(settingsOf({ WF_MEMORY_LIMIT: '8Gi', WF_MEMORY_REQUEST: 'lots' })), {});
    assert.deepEqual(storeLimits(settingsOf({ WF_MEMORY_LIMIT: '2Gi', WF_MEMORY_REQUEST: '4Gi' })), {});
  });
});

describe("`storeWall`: what a walled session may read of the store's own and what it never may", () => {
  test('the store and the client config are denied, the daemon lease and the install read', () => {
    const wall = storeWall('/srv/store', { XDG_CONFIG_HOME: '/srv/config' });
    assert.deepEqual(wall.denied, ['/srv/store', '/srv/config/nemia']);
    assert.equal(wall.reads[0], '/srv/store/daemon.json');
    assert.equal(wall.reads.length, 2);
  });
  test('without XDG_CONFIG_HOME the client config is under ~/.config', () => {
    assert.match(storeWall('/srv/store', {}).denied[1] ?? '', /\.config[\\/]nemia$/);
  });
  test("a session runs bare only on a person's word, read at each ask", () => {
    const home = scratch('wf-store-wall-');
    const { allowed } = storeWall(home, {}).bare;
    assert.equal(allowed(), false);
    allowBare(home);
    assert.equal(allowed(), true);
    fs.rmSync(path.join(home, 'bare.json'));
    assert.equal(allowed(), false);
  });
});

describe("`storeAdmission`: the floor the engine admits above is WF_MEMORY_RESERVED, else the machine's default floor; none where refused", () => {
  let root!: string;
  beforeAll(() => {
    root = scratch('wf-admission-');
  });
  const totalOf = (bytes: number) => () => bytes;
  test('WF_MEMORY_RESERVED set: handed on as written, whatever the machine', () =>
    assert.deepEqual(storeAdmission(root, settingsOf({ WF_MEMORY_RESERVED: '3Gi' }), totalOf(64 * GI)).reserved, { memory: '3Gi' }));
  test('unset: an eighth of the planted machine, in Mi', () =>
    assert.deepEqual(storeAdmission(root, settingsOf({}), totalOf(16 * GI)).reserved, { memory: '2048Mi' }));
  test('unset on a small machine: 1 GiB at least', () =>
    assert.deepEqual(storeAdmission(root, settingsOf({}), totalOf(4 * GI)).reserved, { memory: '1024Mi' }));
  test("a step that has waited half an hour goes at a check's priority, above every other step's, so its memory is held against them", () => {
    assert.deepEqual(storeAdmission(root, settingsOf({}), totalOf(4 * GI)).raiseWaiting, { priority: CHECK_PRIORITY, afterMs: 1_800_000 });
    assert.ok(CHECK_PRIORITY > MOMENTUM);
  });
  test('refused: no floor, and the ceiling and the pause kept', () => {
    const admission = storeAdmission(root, settingsOf({ WF_MEMORY_RESERVED: 'half', WF_MAX_CONCURRENT: '3' }), totalOf(16 * GI));
    assert.equal('reserved' in admission, false);
    assert.equal(admission.maxConcurrent, 3);
    assert.equal(admission.unschedulable('claude'), false);
  });
});

describe("`storeAdmission`: the room kept for a person's turn, WF_KEPT_TURNS places and as many default asks, above `ASKED_PRIORITY`", () => {
  let root!: string;
  beforeAll(() => {
    root = scratch('wf-kept-');
  });
  const keptOf = (env: Record<string, string>) => storeAdmission(root, settingsOf(env), () => 16 * GI).keptRoom;
  test('unset: one turn, and its memory the default request, lent to the checks', () =>
    assert.deepEqual(keptOf({ WF_MEMORY_LIMIT: '8Gi', WF_MEMORY_REQUEST: '2560Mi' }), {
      priority: ASKED_PRIORITY,
      sessions: 1,
      memory: String(2560 * 2 ** 20),
      memoryLentTo: ['check'],
    }));
  test('two turns, no request: twice the limit', () =>
    assert.deepEqual(keptOf({ WF_KEPT_TURNS: '2', WF_MEMORY_LIMIT: '4Gi' }), {
      priority: ASKED_PRIORITY,
      sessions: 2,
      memory: String(8 * GI),
      memoryLentTo: ['check'],
    }));
  test('no ask set: places alone, lent to none', () => assert.deepEqual(keptOf({}), { priority: ASKED_PRIORITY, sessions: 1 }));
  test('0, or refused: none kept', () => {
    assert.equal(keptOf({ WF_KEPT_TURNS: '0' }), undefined);
    assert.equal(keptOf({ WF_KEPT_TURNS: 'x' }), undefined);
  });
});

test("`ASKED_PRIORITY` lies above every filing of the work and below Nemia's own session", () => {
  assert.ok(ASKED_PRIORITY > MOMENTUM);
  assert.ok(ASKED_PRIORITY < NEMIA_PRIORITY);
});
