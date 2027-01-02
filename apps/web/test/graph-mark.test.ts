/**
 * GraphMark's layout on real graphs (`src/lib/graphMark.ts`): the laws of `contracts/graph-mark.contract.ts` held on the workflows the
 * board draws, at each size, and the layering it calls (`columnsAssumed`). `markLayout`'s laws are tested here (`markLayoutTestedSpec`),
 * the verifier running out of time on them, each seen refusing the break it names.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { brokenOn, holds } from '@emyann/tsverify';
import { graphColumnTestedSpec } from '../contracts/graph-column.contract.ts';
import { columnsAssumed, markLayoutTestedSpec, type MarkEdge, type MarkNode, type MarkSize } from '../contracts/graph-mark.contract.ts';
import { GEOMETRY, graphColumn, markLayout, markNodesOf } from '../src/lib/graphMark.ts';

const nodes = (...names: Array<[string, MarkNode['kind']]>) => names.map(([name, kind]) => ({ name, kind, word: name }));

test('a workflow node is drawn by the workflow it starts, and a card node by its own name, whatever workflow its cards are for', () => {
  const served = [
    { name: 'to-build', kind: 'workflow' as const, workflow: 'build' },
    { name: 'file-cards', kind: 'card' as const, workflow: 'triage' },
  ];
  assert.deepEqual(
    markNodesOf({ roots: [], edges: [], nodes: served }, []).map((node) => node.word),
    ['build', 'file-cards'],
  );
});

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
    { from: 'design', to: 'implement', kind: 'consumes' },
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

/** A graph that ends on a node that starts a run for each item of a list. */
const SPLIT = {
  nodes: [...nodes(['outline', 'step']), { name: 'chapters', kind: 'workflow' as const, word: 'chapter', forEach: 'spec.parts' }],
  edges: [{ from: 'outline', to: 'chapters', kind: 'after' }] satisfies MarkEdge[],
};

const ALPHABET = {
  nodes: nodes(
    ['step', 'step'],
    ['condition', 'condition'],
    ['workflow', 'workflow'],
    ['card', 'card'],
    ['command', 'command'],
    ['wait', 'wait'],
    ['once-each', 'workflow'],
  ),
  edges: [
    { from: 'step', to: 'condition', kind: 'after' },
    { from: 'condition', to: 'workflow', kind: 'route' },
    { from: 'condition', to: 'card', kind: 'route' },
    { from: 'card', to: 'command', kind: 'after' },
    { from: 'command', to: 'wait', kind: 'after' },
    { from: 'wait', to: 'once-each', kind: 'after' },
    { from: 'command', to: 'step', kind: 'loop' },
    { from: 'wait', to: 'card', kind: 'loop' },
  ] satisfies MarkEdge[],
};

/** Nine steps, each after the one before it. */
const CHAIN = {
  nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((name) => ({ name, kind: 'step' as const, word: name })),
  edges: ['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((to, at) => ({ from: 'abcdefgh'[at], to, kind: 'after' as const })),
};

const SIZES: MarkSize[] = ['xs', 's', 'm'];

type Segment = { horizontal: boolean; fixed: number; from: number; to: number };

/** The straight pieces of a path of M, H and V. */
const segmentsOf = (path: string) => {
  const found: Segment[] = [];
  let x = 0;
  let y = 0;
  for (const [, op, first, second] of path.matchAll(/([MHV])(-?[\d.]+)(?: (-?[\d.]+))?/g)) {
    const n = Number(first);
    if (op === 'M') {
      x = n;
      y = Number(second);
    } else if (op === 'H') {
      found.push({ horizontal: true, fixed: y, from: x, to: n });
      x = n;
    } else {
      found.push({ horizontal: false, fixed: x, from: y, to: n });
      y = n;
    }
  }
  return found;
};

/** A graph whose join waits for the runs its split started, a step after it. */
const JOINED = {
  nodes: [...SPLIT.nodes, ...nodes(['join', 'join'], ['edit', 'step'])],
  edges: [
    ...SPLIT.edges,
    { from: 'chapters', to: 'join', kind: 'after' },
    { from: 'join', to: 'edit', kind: 'after' },
  ] satisfies MarkEdge[],
};

const GRAPHS = [BUILD, FRONT_DOOR, SPLIT, JOINED, ALPHABET];

const laws = Object.entries(markLayoutTestedSpec.ensures).map(
  ([name, law]) => [name, holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean] as const,
);

describe('the tested law of graphColumn', () => {
  const whole = holds(graphColumnTestedSpec.ensures.everyGraphWhole as never) as (run: { input: unknown[]; output: unknown }) => boolean;
  const TABLES = [[], [0], [5], [3, 9, 4], [168, 168], [32, 0, 84, 250, 84]];

  test('holds of each table of widths', () => {
    for (const widths of TABLES) assert.ok(whole({ input: [widths], output: graphColumn(widths) }), JSON.stringify(widths));
  });

  test('refuses a column narrower than its widest graph', () => {
    assert.equal(whole({ input: [[3, 9, 4]], output: 8 }), false);
  });
});

describe('the tested laws of markLayout', () => {
  test('at xs a node that ends the graph keeps room for a count of two figures, and a plain step none', () => {
    const roomAfter = (graph: { nodes: MarkNode[]; edges: MarkEdge[] }) => {
      const { points, width } = markLayout(graph.nodes, graph.edges, 'xs');
      return width - Math.max(...points.map((point) => point.x));
    };
    const plain = { ...SPLIT, nodes: nodes(['outline', 'step'], ['chapters', 'step']) };
    assert.ok(roomAfter(SPLIT) >= 10.2 * GEOMETRY.xs.k + 3 + 2 * 7.2);
    assert.ok(roomAfter(plain) < roomAfter(SPLIT));
  });

  test('a join keeps room for its count: twelve of fifteen before the next node at xs, and two lines under its name at m', () => {
    const xs = markLayout(JOINED.nodes, JOINED.edges, 'xs').points;
    const [join, edit] = ['join', 'edit'].map((name) => xs.find((point) => point.name === name)!.x);
    assert.ok(edit - join >= 7 * GEOMETRY.xs.k + 3 + '12/15'.length * 7.2 + GEOMETRY.xs.h);
    const m = markLayout(JOINED.nodes, JOINED.edges, 'm');
    assert.ok(m.height - m.points[0].y - GEOMETRY.m.h >= 3 * 16, 'its name, its count and a part');
  });
  test('hold of every graph the board draws, at each size, with and without its edges', () => {
    for (const graph of GRAPHS)
      for (const size of SIZES)
        for (const edges of [graph.edges, null])
          for (const under of [undefined, 0, 40]) {
            const input = [graph.nodes, edges, size, under];
            const output = markLayout(graph.nodes, edges, size, under);
            assert.deepEqual(
              laws.filter(([, law]) => !law({ input, output })).map(([name]) => name),
              [],
              size,
            );
          }
  });

  test('each law refuses the break it names', () => {
    type Layout = ReturnType<typeof markLayout>;
    const UNDER = 40;
    const laid = (edges: typeof BUILD.edges | null, size: MarkSize) => markLayout(BUILD.nodes, edges, size, UNDER);
    const withPoint = (layout: Layout, at: number, change: Partial<Layout['points'][number]>) => ({
      ...layout,
      points: layout.points.map((point, i) => (i === at ? { ...point, ...change } : point)),
    });
    const aLine = { from: 'x', to: 'y', kind: 'after', path: '' } as const;
    const first = laid(BUILD.edges, 's').points[0];
    const second = laid(BUILD.edges, 's').points[1];
    const design = laid(BUILD.edges, 's').points.findIndex((point) => point.name === 'design');
    const rows: Array<[string, typeof BUILD.edges | null, MarkSize, (layout: Layout) => Layout]> = [
      ['roomUnderTheLastRow', BUILD.edges, 's', (l) => ({ ...l, height: l.height - UNDER })],
      [
        'roomBetweenRows',
        BUILD.edges,
        's',
        (l) => ({
          ...l,
          points: l.points.map((point) => ({
            ...point,
            y: point.row === 0 ? point.y : (l.points.find((up) => up.column === point.column && up.row === 0)?.y ?? 0) + UNDER,
          })),
        }),
      ],
      ['everyNodeDrawnOnce', BUILD.edges, 's', (l) => ({ ...l, points: l.points.slice(1) })],
      ['noTwoShareAPlace', BUILD.edges, 's', (l) => withPoint(l, 1, { x: first.x, y: first.y })],
      ['insideItsBox', BUILD.edges, 's', (l) => ({ ...l, width: 0 })],
      ['aColumnIsOneUpright', BUILD.edges, 's', (l) => withPoint(l, 0, { x: second.x })],
      ['rightOfWhatItWaitsOn', BUILD.edges, 's', (l) => ({ ...l, points: l.points.map((point) => ({ ...point, column: 0 })) })],
      ['everyEdgeButInputIsALine', BUILD.edges, 's', (l) => ({ ...l, lines: [] })],
      ['noLineItHasNoEdgeFor', BUILD.edges, 's', (l) => ({ ...l, lines: [...l.lines, aLine] })],
      ['inItsOrderWithoutAnOrder', null, 's', (l) => ({ ...l, lines: [aLine] })],
      ['aCycleOnlyOfEdges', null, 's', (l) => ({ ...l, cycle: 'x' })],
      ['noNamesAtXs', BUILD.edges, 'xs', (l) => withPoint(l, 0, { label: 'below' })],
      ['everyNodeNamedAboveXs', BUILD.edges, 's', (l) => withPoint(l, 0, { label: 'none' })],
      ['namesApart', BUILD.edges, 's', (l) => ({ ...l, points: l.points.map((point) => ({ ...point, x: 10 })) })],
      ['aSideNameOnlyAtS', BUILD.edges, 'm', (l) => withPoint(l, 0, { label: 'side' })],
      ['aSideNameOnlyForAnEnd', BUILD.edges, 's', (l) => withPoint(l, design, { label: 'side' })],
    ];
    assert.deepEqual(rows.map(([name]) => name).sort(), laws.map(([name]) => name).sort(), 'a break for every law');
    for (const [name, edges, size, breakIt] of rows) {
      const output = breakIt(laid(edges, size));
      const refused = laws.filter(([, law]) => !law({ input: [BUILD.nodes, edges, size, UNDER], output })).map(([law]) => law);
      assert.ok(refused.includes(name), `${name} refuses its break: ${refused.join()}`);
    }
  });
});

describe('markLayout on the graphs the board draws', () => {
  for (const [name, graph] of Object.entries({ BUILD, FRONT_DOOR, ALPHABET, CHAIN })) {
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
          if (edge.kind === 'consumes') continue;
          assert.ok(
            layout.lines.some((line) => line.from === edge.from && line.to === edge.to && line.kind === edge.kind),
            edge.from + edge.to,
          );
          if (edge.kind !== 'loop') assert.ok(at(edge.from).column < at(edge.to).column, `${edge.from} before ${edge.to}`);
        }
        assert.equal(layout.lines.length, graph.edges.filter((edge) => edge.kind !== 'consumes').length);
        const loop = layout.lines.find((line) => line.kind === 'loop');
        if (loop) {
          const top = Math.min(...[...loop.path.matchAll(/[VH]\s?([\d.]+)/g)].filter((m) => m[0].startsWith('V')).map((m) => Number(m[1])));
          assert.ok(top < Math.min(at(loop.from).y, at(loop.to).y), 'the loop runs above its row');
        }
      });
    }
  }
  test('no segment of a line meets the room a name takes, and loops that overlap run at different heights', () => {
    for (const graph of GRAPHS) {
      for (const size of SIZES.filter((one) => one !== 'xs')) {
        const g = GEOMETRY[size];
        const layout = markLayout(graph.nodes, graph.edges, size);
        const boxes = layout.points.map((point) => {
          const word = graph.nodes.find((node) => node.name === point.name)!.word;
          return point.label === 'side'
            ? { name: point.name, x0: point.x + g.h + 6, x1: point.x + g.h + 6 + word.length * 7, y0: point.y - g.h, y1: point.y + g.h }
            : {
                name: point.name,
                x0: point.x - g.px / 2 + 10,
                x1: point.x + g.px / 2 - 10,
                y0: point.y + g.h,
                y1: point.y + g.h + g.label,
              };
        });
        const routes = size === 'm' ? graph.edges.filter((edge) => edge.kind === 'route') : [];
        for (const edge of routes) {
          const to = layout.points.find((point) => point.name === edge.to)!;
          const wide = Math.min('a-route-word'.length * 8, g.px / 2 - g.h - 16);
          boxes.push({
            name: 'the route word before ' + edge.to,
            x0: to.x - g.h - 6 - wide,
            x1: to.x - g.h - 6,
            y0: to.y - 15,
            y1: to.y - 4,
          });
        }
        for (const line of layout.lines) {
          for (const segment of segmentsOf(line.path)) {
            const lo = Math.min(segment.from, segment.to);
            const hi = Math.max(segment.from, segment.to);
            for (const box of boxes) {
              const [across0, across1, along0, along1] = segment.horizontal
                ? [box.y0, box.y1, box.x0, box.x1]
                : [box.x0, box.x1, box.y0, box.y1];
              const meets = segment.fixed > across0 && segment.fixed < across1 && hi > along0 && lo < along1;
              assert.ok(!meets, size + ': ' + line.from + ' to ' + line.to + ' runs through the name of ' + box.name);
            }
            const room = segment.horizontal ? layout.width : layout.height;
            assert.ok(lo >= 0 && hi <= room, size + ': ' + line.from + ' to ' + line.to + ' stays inside the room');
          }
        }
        for (const loop of layout.lines.filter((line) => line.kind === 'loop')) {
          for (const other of layout.lines.filter((line) => line !== loop)) {
            for (const one of segmentsOf(loop.path).filter((s) => !s.horizontal)) {
              for (const two of segmentsOf(other.path).filter((s) => !s.horizontal && s.fixed === one.fixed)) {
                const shared =
                  Math.min(one.from, one.to) < Math.max(two.from, two.to) && Math.min(two.from, two.to) < Math.max(one.from, one.to);
                assert.ok(
                  !shared,
                  size + ': the loop ' + loop.from + ' to ' + loop.to + ' shares a vertical with ' + other.from + ' to ' + other.to,
                );
              }
            }
          }
        }
        const heights = layout.lines
          .filter((line) => line.kind === 'loop')
          .map(
            (line) =>
              segmentsOf(line.path)
                .filter((s) => s.horizontal)
                .sort((a, b) => a.fixed - b.fixed)[0],
          );
        for (const [i, one] of heights.entries()) {
          for (const other of heights.slice(i + 1)) {
            const overlap =
              Math.min(one.from, one.to) < Math.max(other.from, other.to) && Math.min(other.from, other.to) < Math.max(one.from, one.to);
            assert.ok(!(overlap && one.fixed === other.fixed), size + ': two loops share a height where their spans overlap');
          }
        }
      }
    }
  });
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
