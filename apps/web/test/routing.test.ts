/**
 * What the canvases read of a routed run (src/lib/routing.ts): the route a table or a person gave a condition, the route each condition
 * took, the graph's conditions and workflow nodes, a condition's routes, what each starts, and the routes that lead to a node.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { nodeKinds, routeGiven, routesOf, routeStartsOf, routesTo, takenRoutes } from '../src/lib/routing.ts';
import type { StepRoute } from 'objects';
import type { RunGraph } from '../src/lib/api/graph.ts';

/** A route taken, answered by `by`. */
const took = (route: string, by: 'table' | 'script' | 'judge' | 'person') => ({ kind: 'took', route, by }) satisfies StepRoute;

test('routeGiven: a route its table or a person gave, and none a session answered, only proposed, or of a node passed by', () => {
  const rows: [StepRoute | undefined, string | null][] = [
    [took('web', 'table'), 'web'],
    [took('web', 'person'), 'web'],
    [took('web', 'judge'), null],
    [took('web', 'script'), null],
    [{ kind: 'proposes', route: 'web', by: 'table' }, null],
    [{ kind: 'skipped', condition: 'triage', route: 'web' }, null],
    [undefined, null],
  ];
  for (const [route, given] of rows) assert.equal(routeGiven(route === undefined ? {} : { route }), given, JSON.stringify(route));
});

test('takenRoutes: the route of each condition that took one, whoever answered it', () => {
  const taken = takenRoutes([
    { name: 'plan' },
    { name: 'triage', route: took('web', 'table') },
    { name: 'judge', route: took('backend', 'judge') },
    { name: 'gated', route: { kind: 'proposes', route: 'docs', by: 'table' } },
    { name: 'docs', route: { kind: 'skipped', condition: 'judge', route: 'backend' } },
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

test('routeStartsOf: a step two routes start once with both, the ends of the run as one, and nothing a plain edge leads to', () => {
  const graph: RunGraph = {
    roots: ['choose'],
    edges: [
      { from: 'choose', to: 'notes', kind: 'route', route: 'small' },
      { from: 'choose', to: 'build', kind: 'route', route: 'small' },
      { from: 'choose', to: 'notes', kind: 'route', route: 'large' },
      { from: 'choose', to: 'tidy', kind: 'after' },
      { from: 'again', to: 'split', kind: 'route', route: 'large' },
    ],
    nodes: [{ name: 'choose', kind: 'condition', ends: ['none', 'later'] }],
  };
  assert.deepEqual(routeStartsOf(graph, 'choose'), [
    { step: 'notes', routes: ['small', 'large'] },
    { step: 'build', routes: ['small'] },
    { step: null, routes: ['none', 'later'] },
  ]);
  assert.deepEqual(
    routeStartsOf(graph, 'again'),
    [{ step: 'split', routes: ['large'] }],
    'a condition that never ends the run has no such row',
  );
});
