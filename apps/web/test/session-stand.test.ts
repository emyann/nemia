/**
 * How far a step's session is, off a run as the api serves it (src/lib/sessionStand.ts): what `sessionStandIn` hands the rule, which its
 * contract proves (contracts/session-stand.contract.ts) — the node's kind off the run's graph, its agent, its task and its attempts.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { NodeKind } from 'objects';
import { sessionStandIn } from '../src/lib/sessionStand.ts';
import { ranOnce, runWith } from './markup.fixture.ts';

/** A run whose graph draws `build` as `kind`, or draws no node. */
const drawn = (kind: NodeKind | null) => ({
  graph: { roots: [], edges: [], nodes: kind === null ? [] : [{ name: 'build', kind }] },
});

/** The step `build`, a task of it filed and an attempt started, given no agent. */
const filed = { ...runWith(null).steps[0], name: 'build', spec: null, check: null, taskId: 't-1', attempts: ranOnce };

test('a command at work runs no session, by its kind in the graph', () => {
  assert.equal(sessionStandIn(drawn('command'), filed), 'none');
});

test('a condition with no agent is judged by a session once a task of it is filed', () => {
  assert.equal(sessionStandIn(drawn('condition'), filed), 'started');
  assert.equal(sessionStandIn(drawn('condition'), { ...filed, taskId: null }), 'none');
});

test('a step the graph does not name is a step, its session as far as its task and its attempts are', () => {
  const waiting = { ...filed, attempts: { count: 0, latest: null }, tries: [] };
  assert.equal(sessionStandIn(drawn(null), filed), 'started');
  assert.equal(sessionStandIn(drawn(null), waiting), 'unstarted');
  assert.equal(sessionStandIn(drawn(null), { ...waiting, taskId: null }), 'unfiled');
});
