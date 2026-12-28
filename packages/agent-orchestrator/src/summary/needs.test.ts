/**
 * Why a step's session alone could not be read, as a person is told it (`StepNeeds.sessionUnread`): the runtime's words off the views the
 * request already read, by the step's own task, and nothing where its view says nothing.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { TaskView } from '../runtime-client.ts';
import type { Run } from '../record/record.ts';
import { needsOf } from './judged.verb.ts';

const at = (s: number) => new Date(Date.parse('2026-10-06T06:00:00.000Z') + s * 1000).toISOString();

/** A task at work on its first attempt, its session unread where `unreadWhy` is given. */
const working = (taskId: string, unreadWhy?: string) =>
  ({
    id: taskId,
    phase: 'starting',
    sessionId: null,
    ...(unreadWhy === undefined ? {} : { unreadWhy }),
    state: {
      taskId,
      brief: 'Build it.',
      cwd: '/nowhere',
      attempts: [
        {
          n: 1,
          startedAt: at(1),
          spawnedAt: at(1),
          ended: null,
          endedAt: null,
          reason: null,
          nativeId: null,
          usage: null,
          exitCode: null,
        },
      ],
      said: [],
      inputs: [],
      closed: false,
      stopRequested: false,
      settled: null,
      filedAt: at(0),
    },
  }) satisfies TaskView;

const run = {
  id: 'r-unread',
  steps: { build: { taskId: 't-build' }, review: { taskId: 't-review' } },
} as unknown as Run;

const starting = { phase: 'running', reason: 'Running', on: null, via: null, verdict: null } as const;

const judged = {
  codes: new Map([
    ['build', starting],
    ['review', starting],
  ]),
  waitingOnYou: [] as string[],
  beside: new Map<string, { waits?: string; denied?: string }>(),
};

test("REFUSED: a step whose session alone is unread says why in the runtime's words, by its own task, and a step read beside it says nothing", () => {
  const words = 'a line of its output does not decode: Expected string, got 7 at ["id"]';
  const views = new Map([
    ['t-build', working('t-build', words)],
    ['t-review', working('t-review')],
  ]);
  assert.equal(needsOf(run, 'build', views, judged).sessionUnread, words, 'the words as the runtime said them');
  assert.equal(needsOf(run, 'review', views, judged).sessionUnread, null, 'the step read beside it: none, not the other step’s');
  assert.equal(needsOf(run, 'build', new Map([['t-build', working('t-build')]]), judged).sessionUnread, null, 'the next look reads it');
  assert.equal(needsOf(run, 'build', new Map(), judged).sessionUnread, null, 'a step whose task no view has: none');
});

test("a step whose task waits to start says why, its session's wait before its check's, and the engine unschedulable as paused", () => {
  const queued = (taskId: string, waits?: TaskView['waits']) =>
    ({ ...working(taskId), phase: 'pending', admission: 'queued', ...(waits ? { waits } : {}) }) satisfies TaskView;
  const withCheck = {
    id: 'r-queued',
    steps: { build: { taskId: 't-build', check: { taskId: 'c-build' } } },
  } as unknown as Run;
  const slot = { for: 'slot', pool: 'claude', ceiling: 2 } as const;
  assert.deepEqual(needsOf(withCheck, 'build', new Map([['t-build', queued('t-build', slot)]]), judged).queuedFor, {
    task: 'session',
    wait: slot,
  });
  assert.deepEqual(needsOf(withCheck, 'build', new Map([['c-build', queued('c-build', { for: 'unschedulable' })]]), judged).queuedFor, {
    task: 'check',
    wait: { for: 'paused' },
  });
  assert.equal(needsOf(withCheck, 'build', new Map([['t-build', queued('t-build')]]), judged).queuedFor, null, 'no wait: none');
  const named = {
    id: 'r-queued',
    steps: { build: { taskId: 't-build', check: { taskId: 'c-lint', tasks: { lint: 'c-lint', suite: 'c-suite' } } } },
  } as unknown as Run;
  const memory = { for: 'memory', needBytes: 4, roomBytes: 2 } as const;
  assert.deepEqual(
    needsOf(named, 'build', new Map([['c-suite', queued('c-suite', memory)]]), judged).queuedFor,
    { task: 'check', wait: { ...memory, keptBytes: null } },
    'a later named check too',
  );
});
