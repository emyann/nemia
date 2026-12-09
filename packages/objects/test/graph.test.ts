import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Schema } from 'effect';
import { ObjectGraph } from '../src/graph.ts';

test('a graph without nodes is refused', () => {
  assert.throws(() => Schema.decodeUnknownSync(ObjectGraph)({ roots: [], edges: [] }));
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
