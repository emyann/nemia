/**
 * The calls no role granted, counted for `GET /api/stats`: by subject, place and call, within the days asked and the runs kept.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { UngrantedRecord } from '../role/ungranted.model.ts';
import { ungrantedRowsOf } from './stats.ts';

const call = (name: string, over: Partial<UngrantedRecord> = {}) =>
  ({
    subject: { holds: 'agent', name: 'implement' },
    factory: 'acme',
    run: 'r-1',
    workflow: 'build',
    step: 'implement',
    request: { verb: 'get', resource: 'runs', subresource: null, name, factory: 'acme', command: 'get' },
    at: '2026-12-03T10:00:00.000Z',
    ...over,
  }) satisfies UngrantedRecord;

test('two calls of one step on two runs are one row counting two, and a program’s call outside a run is a row of its own', () => {
  const rows = ungrantedRowsOf(
    [call('r-1'), call('r-2'), call('r-3', { subject: { holds: 'program', name: 'land' }, run: null, workflow: null, step: null })],
    null,
    '2026-12-03',
    () => true,
  );
  assert.deepEqual(
    rows.map((r) => [r.subject, r.step, r.request, r.count]),
    [
      [
        { kind: 'Agent', name: 'implement' },
        'implement',
        { verb: 'get', resource: 'runs', subresource: null, factory: 'acme', command: 'get' },
        2,
      ],
      [{ kind: 'Program', name: 'land' }, null, { verb: 'get', resource: 'runs', subresource: null, factory: 'acme', command: 'get' }, 1],
    ],
  );
  assert.ok(rows.every((r) => !('call' in r) && !('name' in r.request)));
});

test('two records that differ only in the factory the request reached are two rows', () => {
  const rows = ungrantedRowsOf(
    [call('r-1'), call('r-2', { request: { ...call('r-2').request, factory: 'beta' } })],
    null,
    '2026-12-03',
    () => true,
  );
  assert.deepEqual(
    rows.map((r) => [r.request.factory, r.count]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    [
      ['acme', 1],
      ['beta', 1],
    ],
  );
});

test('a call outside the days asked, and a call of a run not kept, is not counted', () => {
  const rows = ungrantedRowsOf(
    [call('r-1'), call('r-2', { at: '2026-11-01T10:00:00.000Z' }), call('r-3', { run: 'r-9' })],
    '2026-12-01',
    '2026-12-03',
    (run) => run !== 'r-9',
  );
  assert.deepEqual(
    rows.map((r) => r.count),
    [1],
  );
});

test('the query’s filters keep the records they name, a call outside a run included, and a repository keeps none', () => {
  const records = [
    call('r-1'),
    call('r-2', { factory: 'beta', workflow: 'quick', step: 'review' }),
    call('r-3', { subject: { holds: 'program', name: 'land' }, run: null, factory: 'beta', workflow: null, step: null }),
  ];
  const counted = (filters: Parameters<typeof ungrantedRowsOf>[4]) =>
    ungrantedRowsOf(records, null, '2026-12-03', () => true, filters).map((r) => r.subject.name);
  assert.deepEqual(counted({}), ['implement', 'implement', 'land']);
  assert.deepEqual(counted({ factory: 'beta' }), ['implement', 'land']);
  assert.deepEqual(counted({ factory: 'acme', agent: 'implement' }), ['implement']);
  assert.deepEqual(counted({ workflow: 'quick' }), ['implement']);
  assert.deepEqual(counted({ step: 'review' }), ['implement']);
  assert.deepEqual(counted({ repo: '/x' }), []);
});
