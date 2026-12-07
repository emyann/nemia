/**
 * GraphMark's layout on real graphs (`src/lib/graphMark.ts`): the laws of `contracts/graph-mark.contract.ts` held on the workflows the
 * board draws, at each size, and the layering its proof leans on (`columnsAssumed`). `markLayout`'s laws are `bounded` by the verifier
 * (no counterexample up to four nodes), which these graphs carry on to the real ones.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { brokenOn } from '@emyann/tsverify';
import { columnsAssumed, type MarkEdge, type MarkNode, type MarkSize } from '../contracts/graph-mark.contract.ts';
import { markLayout } from '../src/lib/graphMark.ts';

const nodes = (...names: Array<[string, MarkNode['kind']]>) => names.map(([name, kind]) => ({ name, kind, word: name }));

const BUILD = {
  nodes: nodes(
    ['design', 'step'],
    ['next', 'condition'],
    ['implement', 'step'],
    ['review', 'step'],
    ['land', 'wait'],
    ['start-parts', 'workflow'],
  ),
  edges: [
    { from: 'design', to: 'next', kind: 'after' },
    { from: 'next', to: 'implement', kind: 'route' },
    { from: 'implement', to: 'review', kind: 'after' },
    { from: 'review', to: 'implement', kind: 'loop' },
    { from: 'review', to: 'land', kind: 'after' },
    { from: 'next', to: 'start-parts', kind: 'route' },
    { from: 'design', to: 'implement', kind: 'input' },
  ] satisfies MarkEdge[],
};

const FRONT_DOOR = {
  nodes: nodes(
    ['door', 'condition'],
    ['a', 'step'],
    ['b', 'card'],
    ['c', 'workflow'],
    ['d', 'workflow'],
    ['e', 'workflow'],
    ['f', 'command'],
  ),
  edges: ['a', 'b', 'c', 'd', 'e'].map((to) => ({ from: 'door', to, kind: 'route' as const })),
};

const SIZES: MarkSize[] = ['xs', 's', 'm'];

describe('markLayout on the graphs the board draws', () => {
  for (const [name, graph] of Object.entries({ BUILD, FRONT_DOOR })) {
    for (const size of SIZES) {
      test(`${name} at ${size}: every node drawn once, none folded, none on another, all inside the room`, () => {
        const layout = markLayout(graph.nodes, graph.edges, size);
        assert.deepEqual(layout.points.map((point) => point.name).sort(), graph.nodes.map((node) => node.name).sort());
        const places = layout.points.map((point) => `${point.x},${point.y}`);
        assert.equal(new Set(places).size, places.length, 'no two share a place');
        for (const point of layout.points) {
          assert.ok(point.x > 0 && point.x < layout.width && point.y > 0 && point.y < layout.height, point.name);
        }
      });
      test(`${name} at ${size}: a node right of what it waits on, a line for each edge but an input's, a loop above the row`, () => {
        const layout = markLayout(graph.nodes, graph.edges, size);
        const at = (node: string) => layout.points.find((point) => point.name === node)!;
        for (const edge of graph.edges) {
          if (edge.kind === 'input') continue;
          assert.ok(
            layout.lines.some((line) => line.from === edge.from && line.to === edge.to && line.kind === edge.kind),
            edge.from + edge.to,
          );
          if (edge.kind !== 'loop') assert.ok(at(edge.from).column < at(edge.to).column, `${edge.from} before ${edge.to}`);
        }
        assert.equal(layout.lines.length, graph.edges.filter((edge) => edge.kind !== 'input').length);
        const loop = layout.lines.find((line) => line.kind === 'loop');
        if (loop) {
          const top = Math.min(...[...loop.path.matchAll(/[VH]\s?([\d.]+)/g)].filter((m) => m[0].startsWith('V')).map((m) => Number(m[1])));
          assert.ok(top < Math.min(at(loop.from).y, at(loop.to).y), 'the loop runs above its row');
        }
      });
    }
  }
  test('names: none at xs, one for each node at s and m, a side name only at s and only for an end', () => {
    assert.ok(markLayout(BUILD.nodes, BUILD.edges, 'xs').points.every((point) => point.label === 'none'));
    assert.ok(markLayout(BUILD.nodes, BUILD.edges, 'm').points.every((point) => point.label === 'below'));
    const s = markLayout(FRONT_DOOR.nodes, FRONT_DOOR.edges, 's');
    assert.deepEqual(
      s.points.filter((point) => point.label === 'side').map((point) => point.name),
      ['a', 'b', 'c', 'd', 'e', 'f'].filter((name) => name !== 'f'),
      'the five lanes of a fork are named at their side; the node with no edge is placed in the first column below',
    );
  });
  test('a graph without its edges, or with a cycle, is a column each in its order with no line, and the cycle said', () => {
    const none = markLayout(BUILD.nodes, null, 's');
    assert.deepEqual(
      none.points.map((point) => point.column),
      [0, 1, 2, 3, 4, 5],
    );
    assert.equal(none.lines.length, 0);
    assert.equal(none.cycle, null);
    const round: MarkEdge[] = [
      { from: 'design', to: 'next', kind: 'after' },
      { from: 'next', to: 'design', kind: 'after' },
    ];
    const cyclic = markLayout(BUILD.nodes, round, 's');
    assert.equal(cyclic.lines.length, 0);
    assert.ok(cyclic.cycle?.includes('design'));
    assert.deepEqual(
      cyclic.points.map((point) => point.column),
      [0, 1, 2, 3, 4, 5],
    );
  });
  test('a fan-in stands right of every parent, and the layering the proof leans on keeps its declared laws', () => {
    const fan = nodes(['a', 'step'], ['b', 'step'], ['c', 'step'], ['d', 'step']);
    const edges: MarkEdge[] = [
      { from: 'a', to: 'b', kind: 'after' },
      { from: 'a', to: 'c', kind: 'after' },
      { from: 'b', to: 'd', kind: 'after' },
      { from: 'c', to: 'd', kind: 'after' },
      { from: 'd', to: 'a', kind: 'loop' },
    ];
    const layout = markLayout(fan, edges, 's');
    assert.deepEqual(
      layout.points.map((point) => point.column),
      [0, 1, 1, 2],
    );
    assert.deepEqual(
      brokenOn(columnsAssumed, [
        [['a', 'b', 'c', 'd'], edges],
        [['a', 'b'], null],
        [
          ['a', 'b'],
          [
            { from: 'a', to: 'b', kind: 'after' },
            { from: 'b', to: 'a', kind: 'route' },
          ],
        ],
        [BUILD.nodes.map((node) => node.name), BUILD.edges],
        [['a'], [{ from: 'a', to: 'a', kind: 'after' }]],
        [[], []],
      ]).map((broken) => broken.law),
      [],
    );
  });
});
