import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { RunView } from '@/lib/api/judged';
import type { MarkSize } from '../../../contracts/graph-mark.contract';
import { GraphMark, type GraphRun } from './GraphMark';
import { CODES } from './stories.fixture';
import { ON_CARD } from 'ui/stories/grounds';

/**
 * GraphMark's lanes: the field each hands on and its count, and what a node that acts once for each item made of its list. A step hands
 * its closeout to a card node, and through a condition to a node that starts a run for each chapter.
 */
const meta: Meta<{ size: MarkSize }> = { title: 'Look/GraphMark/Lanes' };
export default meta;

type Story = StoryObj<{ size: MarkSize }>;

type Shape = RunView['graph'];
type GraphStep = GraphRun['steps'][number];

const AT = '2026-12-24T10:00:00.000Z';

/** What the list of chapters is called, how many it and the list of cards hold, null for none known. */
type Handed = { field?: string; chapters: number | null; cards: number | null };

/** The graph, each lane saying what the api serves on it. */
const shapeOf = ({ field = 'chapters', chapters, cards }: Handed) =>
  ({
    roots: ['outline'],
    nodes: [
      { name: 'outline', kind: 'step' },
      { name: 'shelve', kind: 'card', forEach: 'plan.cards' },
      { name: 'sort', kind: 'condition' },
      { name: 'draft', kind: 'step' },
      { name: 'split', kind: 'workflow', workflow: 'chapter', forEach: `plan.${field}` },
    ],
    edges: [
      { from: 'outline', to: 'shelve', kind: 'after', field: 'cards', ...(cards === null ? {} : { count: cards }) },
      { from: 'outline', to: 'sort', kind: 'after', field: 'handsOver' },
      { from: 'sort', to: 'draft', kind: 'route', route: 'whole' },
      { from: 'sort', to: 'split', kind: 'route', route: 'cut', field, ...(chapters === null ? {} : { count: chapters }) },
    ],
  }) satisfies Shape;

/** What each step stands at; `shelve` and `split` sent what they were handed where they are said to have. */
const runOf = (handed: Handed, codes: Record<string, Omit<GraphStep, 'name'>>) => {
  const graph = shapeOf(handed);
  return {
    steps: graph.nodes.map((node) => ({ name: node.name, ...(codes[node.name] ?? CODES.done) })),
    graph,
    gates: [],
    cancelledAt: null,
    holding: null,
    taken: new Map(codes.draft === CODES.off ? [['sort', 'cut']] : codes.split === CODES.off ? [['sort', 'whole']] : []),
  } satisfies GraphRun;
};

const SENT = { ...CODES.done, reason: 'Sent' } as const;
const runs = (n: number) => ({
  ...SENT,
  sent: { runs: Array.from({ length: n }, (_, i) => ({ part: `c-${i}`, run: `r-${i}`, at: AT })) },
});
const cards = (n: number) => ({
  ...SENT,
  sent: { cards: Array.from({ length: n }, (_, i) => ({ card: `c-${i}`, act: 'create' as const })), at: AT },
});

/** A run whose outline cut its work in `n`: before its nodes act, at the outline's gate, and once they have. */
const before = (n: number) =>
  runOf({ chapters: n, cards: n }, { outline: CODES.yours, shelve: CODES.todo, sort: CODES.todo, draft: CODES.todo, split: CODES.todo });
const after = (n: number) => runOf({ chapters: n, cards: n }, { shelve: cards(n), draft: CODES.off, split: runs(n) });

/** The rows of a split: five at the gate, then 0, 1 and 5 once the nodes have acted. */
const ROWS = [
  ['gate', before(5)],
  ['0', after(0)],
  ['1', after(1)],
  ['5', after(5)],
] as const;

const rows = (size: MarkSize) => (
  <div style={{ ...ON_CARD, display: 'inline-flex', flexDirection: 'column', gap: 24 }}>
    {ROWS.map(([row, run]) => (
      <div key={row} data-row={row}>
        <GraphMark size={size} run={run} />
      </div>
    ))}
  </div>
);

const one = (size: MarkSize, run: GraphRun) => (
  <div style={{ ...ON_CARD, display: 'inline-flex' }}>
    <GraphMark size={size} run={run} />
  </div>
);

const textOf = (root: Element, selector: string) => root.querySelector(selector)?.textContent ?? null;
const wordOn = (root: Element, to: string) => textOf(root, `[data-lane-label="${to}"] [data-lane-word]`);
const countOn = (root: Element, to: string) => textOf(root, `[data-lane-label="${to}"] [data-lane-count]`);
const titleOn = (root: Element, to: string) => root.querySelector(`[data-lane-label="${to}"]`)?.getAttribute('title');
const underOf = (root: Element, name: string) => root.querySelector(`[data-named="${name}"]`)?.lastElementChild?.textContent;
const saidOf = (root: Element) => root.querySelector('[data-graph-mark]')?.getAttribute('aria-label') ?? '';

/** Each row's nodes stand where the first row's do, and nothing of a count or a lane's word is moving. */
async function expectStill(root: HTMLElement) {
  const places = [...root.querySelectorAll('[data-row]')].map((row) => {
    const box = row.getBoundingClientRect();
    return [...row.querySelectorAll('[data-step]')].map((node) => {
      const at = node.getBoundingClientRect();
      return [at.left - box.left, at.top - box.top];
    });
  });
  for (const place of places) await expect(place, 'a count moves no node').toEqual(places[0]);
  const drawn = [...root.querySelectorAll('[data-lane-label], [data-figure]')];
  await expect(drawn.length).toBeGreaterThan(0);
  await expect(drawn.flatMap((label) => label.getAnimations({ subtree: true }))).toEqual([]);
}

/** Whether a word is cut short of its text. */
const isCut = (word: Element) => word.scrollWidth > word.clientWidth;

/** A run that cut its work in five, at m: the route's word with the count, a list of none, and a field that is no list. */
export const CutM: Story = {
  args: { size: 'm' },
  render: ({ size }) => one(size, runOf({ chapters: 5, cards: 0 }, { shelve: cards(0), draft: CODES.off, split: runs(5) })),
  play: async ({ canvasElement: root }) => {
    await expect([wordOn(root, 'split'), countOn(root, 'split'), underOf(root, 'split')]).toEqual(['cut', '5', '5 runs']);
    await expect([wordOn(root, 'shelve'), countOn(root, 'shelve'), underOf(root, 'shelve')]).toEqual(['cards', null, 'no card']);
    await expect([wordOn(root, 'sort'), countOn(root, 'sort')]).toEqual(['handsOver', null]);
    await expect(isCut(root.querySelector('[data-lane-label="sort"] [data-lane-word]')!), 'a word of nine letters is whole').toBe(false);
    await expect([titleOn(root, 'split'), titleOn(root, 'shelve'), titleOn(root, 'sort')]).toEqual([
      'cut: hands on chapters, 5',
      'hands on cards, none',
      'hands on handsOver',
    ]);
    await expect(saidOf(root)).toContain('split started 5 runs');
    await expect(saidOf(root)).toContain('outline hands cards on to shelve, none; outline hands handsOver on to sort; sort hands chapters');
    await expect(root.querySelector('[data-figure]'), 'no figure where the lane says it').toBeNull();
    await expectStill(root);
  },
};

/** The splits at m: at the gate the lanes say what is about to go; after, the nodes say what they made. */
export const SplitM: Story = {
  args: { size: 'm' },
  render: ({ size }) => rows(size),
  play: async ({ canvasElement }) => {
    const all = [...canvasElement.querySelectorAll('[data-row]')];
    await expect(all.map((row) => countOn(row, 'split'))).toEqual(['5', null, '1', '5']);
    await expect(all.map((row) => countOn(row, 'shelve'))).toEqual(['5', null, '1', '5']);
    await expect(all.map((row) => underOf(row, 'split'))).toEqual(['pending', 'no run', '1 run', '5 runs']);
    await expect(all.map((row) => underOf(row, 'shelve'))).toEqual(['pending', 'no card', '1 card', '5 cards']);
    await expectStill(canvasElement);
  },
};

/** Each row's figures at a size with no lane words, the same before the nodes act and after. */
async function expectFigures(root: HTMLElement) {
  const all = [...root.querySelectorAll('[data-row]')];
  for (const node of ['split', 'shelve'])
    await expect(all.map((row) => textOf(row, `[data-figure="${node}"]`))).toEqual(['5', null, '1', '5']);
  await expect(all.map((row) => row.querySelector('[data-step="split"]')?.getAttribute('data-mark'))).toEqual([
    'todo',
    'off',
    'done',
    'done',
  ]);
  await expect(root.querySelector('[data-lane-label]')).toBeNull();
  await expectStill(root);
}

/** The splits at s, as the runs list draws them: the count beside the node. */
export const SplitS: Story = {
  args: { size: 's' },
  render: ({ size }) => rows(size),
  play: async ({ canvasElement }) => {
    await expectFigures(canvasElement);
    for (const figure of canvasElement.querySelectorAll('[data-figure="split"]')) {
      const name = figure.parentElement!.querySelector('[data-named="split"]')!;
      await expect(name.getBoundingClientRect().left).toBeGreaterThanOrEqual(figure.getBoundingClientRect().right);
    }
  },
};

/** The splits at xs, with no names. */
export const SplitXs: Story = {
  args: { size: 'xs' },
  render: ({ size }) => rows(size),
  play: ({ canvasElement }) => expectFigures(canvasElement),
};

/** The condition took the other route: the lane's word goes quiet as its line does, and its count is not said. */
export const TurnedDown: Story = {
  args: { size: 'm' },
  render: ({ size }) => one(size, runOf({ chapters: 5, cards: 1 }, { shelve: cards(1), draft: CODES.alive, split: CODES.off })),
  play: async ({ canvasElement: root }) => {
    await expect([wordOn(root, 'split'), countOn(root, 'split')]).toEqual(['cut', null]);
    await expect(root.querySelector('[data-lane-label="split"]')).toHaveAttribute('data-untaken');
    await expect(root.querySelector('[data-lane-label="draft"]')).not.toHaveAttribute('data-untaken');
    await expect(saidOf(root)).not.toContain('on to split');
  },
};

/** A workflow alone: the fields and the route's words, and no count. */
export const WorkflowM: Story = {
  args: { size: 'm' },
  render: ({ size }) => (
    <div style={{ ...ON_CARD, display: 'inline-flex' }}>
      <GraphMark size={size} workflow={{ graph: shapeOf({ chapters: null, cards: null }), gates: [{ step: 'outline' }] }} />
    </div>
  ),
  play: async ({ canvasElement: root }) => {
    await expect(['shelve', 'sort', 'draft', 'split'].map((to) => wordOn(root, to))).toEqual(['cards', 'handsOver', 'whole', 'cut']);
    await expect(root.querySelector('[data-lane-count], [data-figure]')).toBeNull();
    await expect(saidOf(root)).toContain('sort hands chapters on to split');
  },
};

/** The graph with the step joined to the splitting node by a field longer than its lane. */
const LONG: Shape = {
  roots: ['outline'],
  nodes: [
    { name: 'outline', kind: 'step' },
    { name: 'split', kind: 'workflow', workflow: 'chapter', forEach: 'plan.chaptersToWrite' },
  ],
  edges: [{ from: 'outline', to: 'split', kind: 'after', field: 'chaptersToWrite', count: 12 }],
};

/** A field longer than its lane: the word is cut, the count whole, and the title says both. */
export const LongField: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    one(size, {
      steps: [
        { name: 'outline', ...CODES.done },
        { name: 'split', ...runs(12) },
      ],
      graph: LONG,
      gates: [],
      cancelledAt: null,
    }),
  play: async ({ canvasElement: root }) => {
    const label = root.querySelector('[data-lane-label="split"]')!;
    await expect(isCut(label.querySelector('[data-lane-word]')!)).toBe(true);
    await expect(isCut(label.querySelector('[data-lane-count]')!)).toBe(false);
    await expect(countOn(root, 'split')).toBe('12');
    await expect(titleOn(root, 'split')).toBe('hands on chaptersToWrite, 12');
  },
};
