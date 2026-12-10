/**
 * The calls no role granted, counted by subject, place and call (`ungrantedRowsOf`, `ungrantedGroupsOf`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { UngrantedRecord } from './ungranted.model.ts';
import { ungrantedGroupsOf, ungrantedRowsOf } from './ungranted.ts';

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
  const rows = ungrantedRowsOf([
    call('r-1'),
    call('r-2'),
    call('r-3', { subject: { holds: 'program', name: 'land' }, run: null, workflow: null, step: null }),
  ]);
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
  const rows = ungrantedRowsOf([call('r-1'), call('r-2', { request: { ...call('r-2').request, factory: 'beta' } })]);
  assert.deepEqual(
    rows.map((r) => [r.request.factory, r.count]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    [
      ['acme', 1],
      ['beta', 1],
    ],
  );
});

test('a group says when its first and its last call were recorded, and the rows go most first, then by their words', () => {
  const groups = ungrantedGroupsOf([
    call('a', { at: '2026-12-03T10:00:00.000Z' }),
    call('b', { at: '2026-12-01T10:00:00.000Z' }),
    call('c', { at: '2026-12-05T10:00:00.000Z' }),
    call('d', { request: { ...call('d').request, verb: 'create', resource: 'cards' } }),
  ]);
  assert.deepEqual(
    groups.map((g) => [g.row.request.verb, g.row.count, g.firstAt, g.lastAt]),
    [
      ['get', 3, '2026-12-01T10:00:00.000Z', '2026-12-05T10:00:00.000Z'],
      ['create', 1, '2026-12-03T10:00:00.000Z', '2026-12-03T10:00:00.000Z'],
    ],
  );
});
