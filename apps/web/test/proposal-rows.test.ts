/**
 * The board reads a factory's proposals two ways (`src/lib/api/proposals.ts`): the page's list as the JSON `ProposalList`, every
 * page, with no Table asked; and the proposals that wait as the rows of the Table, asked by phase, each row's cells read by their
 * column's name with its object's time, never a proposal's objects. An item whose phase is no phase, a row whose phase is no
 * phase, and a list answered whole where a Table was asked, are each an `UnreadAnswer`. Each read on a stand-in `fetch`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';
import { TABLE_ACCEPT } from 'objects';
import { proposalsQuery, waitingProposalsQuery } from '../src/lib/api/proposals.ts';
import { UnreadAnswer } from '../src/lib/api/read.ts';
import { apiAnswers } from './network.ts';

const COLUMNS = ['Name', 'Phase', 'Widens', 'Title', 'Proposed by', 'Changes'].map((name, i) => ({
  name,
  type: name === 'Widens' ? 'boolean' : name === 'Changes' ? 'integer' : 'string',
  format: name === 'Name' ? 'name' : '',
  description: `The ${name}.`,
  priority: i < 4 ? 0 : 1,
}));

/** A row of the proposal `name` in `phase`, made at `at`. */
const row = (name: string, phase: string, at: string, widens = false, title = '') => ({
  cells: [name, phase, widens, title, 'person', 1],
  object: { kind: 'PartialObjectMetadata', apiVersion: 'meta.k8s.io/v1', metadata: { name, namespace: 'acme', creationTimestamp: at } },
});

/** A page of the Table holding `rows`, saying `next` is the page after it where there is one. */
const tableOf = (rows: readonly unknown[], next?: string) => ({
  kind: 'Table',
  apiVersion: 'meta.k8s.io/v1',
  metadata: next === undefined ? {} : { continue: next },
  columnDefinitions: COLUMNS,
  rows,
});

/** A proposal as the list serves it: `name` in `phase`, made at `at`. */
const item = (name: string, phase: string, at: string) => ({
  apiVersion: 'nemia/v1',
  kind: 'Proposal',
  metadata: { name, namespace: 'acme', creationTimestamp: at, resourceVersion: '1' },
  spec: { title: 'Hire a reviewer.', objects: [{ kind: 'Hire', verb: 'create', metadata: { name: 'build.plan', namespace: 'acme' } }] },
  status: {
    phase,
    proposedBy: {},
    changes: [{ resource: 'hires', name: 'build.plan', verb: 'create', access: 'same', lines: { added: 2, removed: 0 } }],
    widens: false,
  },
});

/** A page of the JSON list holding `items`, saying `next` is the page after it where there is one. */
const listOf = (items: readonly unknown[], next?: string) => ({
  apiVersion: 'nemia/v1',
  kind: 'ProposalList',
  metadata: next === undefined ? {} : { continue: next },
  items,
});

const json = (value: unknown) => Response.json(value, { status: 200 });

test("a factory's proposals are read as the JSON list, every page, asked for no Table", async () => {
  const accepts: (string | null)[] = [];
  const asked: string[] = [];
  apiAnswers((url, sent) => {
    accepts.push(sent.headers.get('accept'));
    asked.push(url);
    return json(
      url.includes('continue=')
        ? listOf([item('p2', 'applied', '2026-11-02T00:00:00Z')])
        : listOf([item('p1', 'waiting', '2026-11-01T00:00:00Z')], 'next'),
    );
  });
  const items = await new QueryClient().fetchQuery(proposalsQuery('acme'));
  assert.deepEqual(
    items.map((p) => [p.metadata.name, p.status.phase, p.status.changes[0]?.lines]),
    [
      ['p1', 'waiting', { added: 2, removed: 0 }],
      ['p2', 'applied', { added: 2, removed: 0 }],
    ],
  );
  assert.equal(asked.length, 2);
  for (const accept of accepts) assert.notEqual(accept, TABLE_ACCEPT);
});

test('the waiting proposals are asked by phase, as rows', async () => {
  const asked: string[] = [];
  apiAnswers((url) => {
    asked.push(url);
    return json(tableOf([row('p1', 'waiting', '2026-11-01T00:00:00Z')]));
  });
  const rows = await new QueryClient().fetchQuery(waitingProposalsQuery('acme'));
  assert.deepEqual(
    rows.map((r) => r.name),
    ['p1'],
  );
  assert.ok(asked.every((url) => new URL(url, 'http://board.invalid').searchParams.get('fieldSelector') === 'status.phase=waiting'));
});

test('REFUSED: an item or a row whose phase is no phase, and a list answered whole to the waiting read, are each an UnreadAnswer', async () => {
  apiAnswers(() => json(listOf([item('p1', 'pending', '2026-11-01T00:00:00Z')])));
  await assert.rejects(new QueryClient().fetchQuery({ ...proposalsQuery('acme'), retry: false }), UnreadAnswer);
  apiAnswers(() => json(tableOf([row('p1', 'pending', '2026-11-01T00:00:00Z')])));
  await assert.rejects(new QueryClient().fetchQuery({ ...waitingProposalsQuery('acme'), retry: false }), UnreadAnswer);
  apiAnswers(() => json({ apiVersion: 'nemia/v1', kind: 'ProposalList', metadata: {}, items: [] }));
  await assert.rejects(new QueryClient().fetchQuery({ ...waitingProposalsQuery('acme'), retry: false }), UnreadAnswer);
});
