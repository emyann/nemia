import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { RunView } from '@/lib/api/judged';
import type { MarkSize } from '../../../contracts/graph-mark.contract';
import { GraphMark, type GraphRun } from './GraphMark';
import { CODES } from './stories.fixture';
import { ON_CARD } from 'ui/stories/grounds';

/**
 * GraphMark's card node by how many cards it filed, a row each: not reached, none, 1 and 12. One story a size, and one where the node
 * ends its row and is named at its side.
 */
const meta: Meta<{ size: MarkSize }> = { title: 'Look/GraphMark/Cards' };
export default meta;

type Story = StoryObj<{ size: MarkSize }>;

type Shape = RunView['graph'];

/** A card node once for each item, over the lane the run goes on by. */
const OVER_A_LANE: Shape = {
  roots: ['outline'],
  nodes: [
    { name: 'outline', kind: 'step' },
    { name: 'shelve', kind: 'card', forEach: 'outline.cards' },
    { name: 'sort', kind: 'condition' },
    { name: 'draft', kind: 'step' },
  ],
  edges: [
    { from: 'outline', to: 'shelve', kind: 'after' },
    { from: 'outline', to: 'sort', kind: 'after' },
    { from: 'sort', to: 'draft', kind: 'route', route: 'whole' },
  ],
};

/** A card node that ends the graph. */
const AT_THE_END: Shape = {
  roots: ['outline'],
  nodes: [
    { name: 'outline', kind: 'step' },
    { name: 'shelve', kind: 'card' },
  ],
  edges: [{ from: 'outline', to: 'shelve', kind: 'after' }],
};

/** The rows: how many cards the node filed, null where the run has not reached it. */
const ROWS = [null, 0, 1, 12] as const;

/** A run of `graph` whose card node filed `filed` cards. */
const runOf = (graph: Shape, filed: number | null) =>
  ({
    steps: graph.nodes.map((node) => {
      if (filed === null) return { name: node.name, ...(node.name === 'outline' ? CODES.alive : CODES.todo) };
      if (node.kind !== 'card') return { name: node.name, ...CODES.done };
      const cards = Array.from({ length: filed }, (_, i) => ({ card: `c-${i}`, act: 'create' as const }));
      return { name: node.name, ...CODES.done, reason: 'Sent' as const, sent: { cards, at: '2026-12-24T10:00:00.000Z' } };
    }),
    graph,
    gates: [],
    cancelledAt: null,
    holding: null,
  }) satisfies GraphRun;

/** The graph at `size`, a row for each of `ROWS`. */
const rows = (graph: Shape, size: MarkSize) => (
  <div style={{ ...ON_CARD, display: 'inline-flex', flexDirection: 'column', gap: 24 }}>
    {ROWS.map((filed) => (
      <div key={String(filed)} data-row={String(filed)}>
        <GraphMark size={size} run={runOf(graph, filed)} />
      </div>
    ))}
  </div>
);

/** Each row's mark, count and sentence, and that the count moves no node; `figures` are the counts beside the node, a row each. */
async function expectCounted(root: HTMLElement, figures: ReadonlyArray<string | null> = [null, null, '1', '12']) {
  const row = (filed: number | null) => root.querySelector<HTMLElement>(`[data-row="${filed}"]`)!;
  const markOf = (filed: number | null) => row(filed).querySelector('[data-step="shelve"]')?.getAttribute('data-mark');
  const countOf = (filed: number | null) => row(filed).querySelector('[data-figure]')?.textContent ?? null;
  const saidOf = (filed: number | null) => row(filed).querySelector('[data-graph-mark]')?.getAttribute('aria-label');
  await expect(ROWS.map(markOf)).toEqual(['todo', 'off', 'done', 'done']);
  await expect(ROWS.map(countOf)).toEqual(figures);
  await expect(saidOf(0)).toContain('shelve no card');
  await expect(saidOf(1)).toContain('shelve filed 1 card');
  await expect(saidOf(12)).toContain('shelve filed 12 cards');
  const line = row(0).querySelector('[data-arrow="outline->shelve"]');
  await expect(line?.getAttribute('data-state'), 'the run walked to a node that did nothing').toBe('gone');
  const places = ROWS.map((filed) => {
    const box = row(filed).getBoundingClientRect();
    return [...row(filed).querySelectorAll('[data-step]')].map((node) => {
      const at = node.getBoundingClientRect();
      return [at.left - box.left, at.top - box.top];
    });
  });
  for (const place of places) await expect(place, 'a count moves no node').toEqual(places[0]);
}

/** At xs, with no names. */
export const Xs: Story = {
  args: { size: 'xs' },
  render: ({ size }) => rows(OVER_A_LANE, size),
  play: ({ canvasElement }) => expectCounted(canvasElement),
};

/** At s, as the runs list draws it. */
export const S: Story = {
  args: { size: 's' },
  render: ({ size }) => rows(OVER_A_LANE, size),
  play: ({ canvasElement }) => expectCounted(canvasElement),
};

/** At m, as the run page draws it: the words under the node say what it filed, and no figure stands beside it. */
export const M: Story = {
  args: { size: 'm' },
  render: ({ size }) => rows(OVER_A_LANE, size),
  play: async ({ canvasElement }) => {
    await expectCounted(canvasElement, [null, null, null, null]);
    const under = [...canvasElement.querySelectorAll('[data-named="shelve"]')].map((name) => name.lastElementChild?.textContent);
    await expect(under).toEqual(['pending', 'no card', '1 card', '12 cards']);
  },
};

/** At s, the node an end of the graph: its name at its side starts past the count. */
export const NamedAtItsSide: Story = {
  args: { size: 's' },
  render: ({ size }) => rows(AT_THE_END, size),
  play: async ({ canvasElement }) => {
    await expectCounted(canvasElement);
    for (const count of canvasElement.querySelectorAll('[data-figure]')) {
      const name = count.parentElement!.querySelector('[data-named="shelve"]')!;
      await expect(name.getBoundingClientRect().left).toBeGreaterThanOrEqual(count.getBoundingClientRect().right);
      const box = count.closest('[data-graph-mark]')!.getBoundingClientRect();
      await expect(name.getBoundingClientRect().right, 'the name is inside the graph').toBeLessThanOrEqual(box.right);
    }
  },
};
