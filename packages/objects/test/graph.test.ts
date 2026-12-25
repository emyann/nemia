import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Schema } from 'effect';
import { ObjectGraph } from '../src/graph.ts';

test('a graph without nodes is refused', () => {
  assert.throws(() => Schema.decodeUnknownSync(ObjectGraph)({ roots: [], edges: [] }));
});

test('a lane says the field it hands on and its count, or neither, and never a count that is text', () => {
  const lanes = [
    { from: 'plan', to: 'next', kind: 'after', field: 'verdict' },
    { from: 'next', to: 'cut', kind: 'route', route: 'cut', field: 'parts', count: 0 },
    { from: 'next', to: 'build', kind: 'route', route: 'whole' },
  ];
  const decode = (edges: readonly unknown[]) => Schema.decodeUnknownSync(ObjectGraph)({ roots: ['plan'], edges, nodes: [] }).edges;
  assert.deepEqual(decode(lanes), lanes);
  assert.throws(() => decode([{ ...lanes[1], count: '5' }]));
});

test('a card node and a once-per-part workflow node keep their kind and mark', () => {
  const graph = Schema.decodeUnknownSync(ObjectGraph)({
    roots: ['next'],
    edges: [],
    nodes: [
      { name: 'backlog', kind: 'card', card: 'patch' },
      { name: 'cut', kind: 'workflow', workflow: 'build', forEach: 'design.parts' },
    ],
  });
  assert.equal(graph.nodes[0]?.kind, 'card');
  assert.equal(graph.nodes[1]?.forEach, 'design.parts');
});
