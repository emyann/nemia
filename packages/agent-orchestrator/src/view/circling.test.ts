/**
 * The nodes of a view that hold one another (`circling`): held to the plain way of finding them, which takes the nodes that hold none off
 * the list and looks again until no more go, over every graph of up to four nodes.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { circling } from './circling.ts';

type Node = { readonly key: string; readonly children: readonly string[] };

/** The nodes left once those that hold none of the others are taken off, again and again: none exactly where no node holds itself. */
const leftOf = (nodes: readonly Node[]) => {
  let left = nodes;
  for (;;) {
    const keys = new Set(left.map((node) => node.key));
    const next = left.filter((node) => node.children.some((child) => keys.has(child)));
    if (next.length === left.length) return left;
    left = next;
  }
};

/** `nodes` each held by what it held. */
const turned = (nodes: readonly Node[]) =>
  nodes.map(({ key }) => ({ key, children: nodes.filter(({ children }) => children.includes(key)).map((holder) => holder.key) }));

test('over the 66,066 graphs of one to four nodes, it names what the plain way leaves, but the nodes above every circle', () => {
  let graphs = 0;
  for (const size of [1, 2, 3, 4]) {
    const keys = ['a', 'b', 'c', 'd'].slice(0, size);
    for (let edges = 0; edges < 2 ** (size * size); edges += 1) {
      const nodes = keys.map((key, from) => ({ key, children: keys.filter((_, to) => (edges >> (from * size + to)) & 1) }));
      const plain = leftOf(nodes);
      const named = circling(nodes);
      assert.equal(named.length > 0, plain.length > 0, JSON.stringify(nodes));
      assert.deepEqual(
        named,
        leftOf(turned(plain)).map(({ key }) => key),
        JSON.stringify(nodes),
      );
      graphs += 1;
    }
  }
  assert.equal(graphs, 66_066);
});

test('a chain of ten that leads into a circle of two, one child named twice: the two are named and none of the chain', () => {
  const chain = Array.from({ length: 10 }, (_, i) => ({ key: `n${i}`, children: [i === 9 ? 'x' : `n${i + 1}`, 'leaf', 'leaf'] }));
  const circle = [
    { key: 'x', children: ['y', 'y', 'gone'] },
    { key: 'y', children: ['x'] },
    { key: 'leaf', children: [] },
  ];
  assert.deepEqual(circling([...chain, ...circle]), ['x', 'y']);
});
