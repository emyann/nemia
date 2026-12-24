/**
 * What the canvases read of a routed run (src/lib/routing.ts): a step's sentence read for its route or its card, the route each condition
 * took, the graph's conditions and workflow nodes, a condition's routes, and the routes that lead to a node.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { nodeKinds, routedOf, routesOf, routesTo, takenRoutes } from '../src/lib/routing.ts';
import type { RunGraph } from '../src/lib/api/graph.ts';

test('routedOf reads the words the listing writes of a routed step, and nothing else', () => {
  assert.deepEqual(routedOf('routed: web'), { kind: 'routed', route: 'web' });
  assert.deepEqual(routedOf('skipped (triage: web)'), { kind: 'skipped', condition: 'triage', route: 'web' });
  assert.equal(routedOf('sent → r-1-handoff'), null, "what a node sent is the step's own sent, not read from its sentence");
  assert.deepEqual(routedOf('awaiting approval · proposes docs'), { kind: 'proposes', route: 'docs' });
  assert.equal(routedOf('skipped'), null, 'a skipped node whose condition is not said names no route');
  assert.equal(routedOf('unverified · done'), null);
});

test("takenRoutes: a condition's own word first, else the route a node it passed by names", () => {
  const taken = takenRoutes([
    { name: 'triage', message: 'routed: web' },
    { name: 'judge', message: 'unverified' },
    { name: 'docs', message: 'skipped (judge: backend)' },
    { name: 'backend', message: 'skipped (triage: elsewhere)' },
  ]);
  assert.deepEqual(
    [...taken],
    [
      ['triage', 'web'],
      ['judge', 'backend'],
    ],
  );
});

test("nodeKinds and routesOf: a graph's conditions and workflow nodes, a condition's routes and its ends", () => {
  const graph: RunGraph = {
    roots: ['plan'],
    edges: [
      { from: 'plan', to: 'triage', kind: 'after' },
      { from: 'triage', to: 'web', kind: 'route', route: 'web' },
      { from: 'triage', to: 'handoff', kind: 'route', route: 'web' },
      { from: 'triage', to: 'api', kind: 'route', route: 'backend' },
    ],
    nodes: [
      { name: 'plan', kind: 'step' },
      { name: 'triage', kind: 'condition', ends: ['docs'] },
      { name: 'handoff', kind: 'workflow', workflow: 'dev' },
    ],
  };
  assert.deepEqual([...nodeKinds(graph).keys()], ['triage', 'handoff'], 'a plain step is none of them');
  assert.deepEqual(routesOf(graph, 'triage'), ['web', 'backend', 'docs']);
  assert.deepEqual(routesOf({ roots: [], edges: [], nodes: [] }, 'triage'), [], 'a plain graph has no routes');
});

test('routesTo: the routes that lead to a node, both where two do, none where a plain edge does', () => {
  const graph: RunGraph = {
    roots: ['design'],
    edges: [
      { from: 'design', to: 'next', kind: 'after' },
      { from: 'next', to: 'implement', kind: 'route', route: 'spec' },
      { from: 'next', to: 'start-parts', kind: 'route', route: 'cut' },
      { from: 'next', to: 'notes', kind: 'route', route: 'spec' },
      { from: 'next', to: 'notes', kind: 'route', route: 'cut' },
      { from: 'implement', to: 'review', kind: 'after' },
      { from: 'again', to: 'notes', kind: 'route', route: 'cut' },
    ],
    nodes: [],
  };
  const rows: [string, string[]][] = [
    ['implement', ['spec']],
    ['start-parts', ['cut']],
    ['notes', ['spec', 'cut']],
    ['next', []],
    ['review', []],
  ];
  for (const [node, routes] of rows) assert.deepEqual(routesTo(graph, node), routes, node);
});
