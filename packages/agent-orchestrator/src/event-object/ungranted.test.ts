/**
 * The calls no role granted on the feed: each record said once as an `Ungranted` one-shot, about its step where it names a run and a step
 * and about the store where it does not, across a pass repeated and a restarted daemon, and served as an Event that carries the call.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { scratch } from 'test-kit/scratch';
import { eventOf } from './event.ts';
import type { UngrantedRecord } from '../role/ungranted.model.ts';
import { readFeed, recordFeed } from '../../test/feed-sync.ts';
import { freshMemo } from '../feed/feed.ts';

const IN_RUN: UngrantedRecord = {
  subject: { holds: 'agent', name: 'implement' },
  factory: 'acme',
  run: 'r-1',
  workflow: 'build',
  step: 'implement',
  request: { verb: 'get', resource: 'runs', subresource: null, name: 'r-1', factory: 'acme', command: 'get' },
  at: '2026-12-03T10:00:00.000Z',
};
const OUTSIDE: UngrantedRecord = {
  subject: { holds: 'program', name: 'land' },
  factory: 'acme',
  run: null,
  workflow: null,
  step: null,
  request: { verb: 'list', resource: 'runs', subresource: null, name: null, factory: 'acme', command: 'get' },
  at: '2026-12-03T10:00:00.000Z',
};
const AT = '2026-12-03T10:00:01.000Z';

test('one record is one Ungranted line, Normal and the api’s, about its step, carrying the call; a pass again, and a restarted daemon, write none', () => {
  const home = scratch('wf-ungranted-feed-');
  const memo = freshMemo();
  const first = recordFeed(home, new Map(), { memo, at: AT, ungranted: [IN_RUN] }).lines;
  assert.equal(first.length, 1);
  const [line] = first;
  assert.deepEqual(
    [line?.reason, line?.type, line?.source, line?.involved],
    ['Ungranted', 'Normal', 'api', { kind: 'Step', name: 'r-1/implement' }],
  );
  assert.equal(recordFeed(home, new Map(), { memo, at: AT, ungranted: [IN_RUN] }).lines.length, 0);
  assert.equal(recordFeed(home, new Map(), { memo: freshMemo(), at: AT, ungranted: [IN_RUN] }).lines.length, 0);
  const event = eventOf(readFeed(home, 0).lines[0], 1);
  assert.equal(event.reason, 'Ungranted');
  assert.deepEqual(event.request, {
    subject: { kind: 'Agent', name: 'implement' },
    verb: 'get',
    resource: 'runs',
    subresource: null,
    name: 'r-1',
    factory: 'acme',
    command: 'get',
  });
});

test('a record outside a run is about the store, and the same call on another day is another line', () => {
  const home = scratch('wf-ungranted-feed-');
  const memo = freshMemo();
  const first = recordFeed(home, new Map(), { memo, at: AT, ungranted: [OUTSIDE] }).lines;
  assert.deepEqual(
    first.map((l) => l.involved),
    [{ kind: 'Store', name: 'store' }],
  );
  const nextDay = { ...OUTSIDE, at: '2026-12-04T10:00:00.000Z' };
  assert.equal(recordFeed(home, new Map(), { memo, at: AT, ungranted: [OUTSIDE, nextDay] }).lines.length, 1);
});
