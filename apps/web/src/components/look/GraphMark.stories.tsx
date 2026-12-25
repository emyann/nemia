import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'react-aria-components';
import { expect } from 'storybook/test';
import type { RunView } from '@/lib/api/judged';
import { NODE_KINDS } from 'objects';
import { atRest } from '../../../.storybook/play';
import { cn, focusRing } from '@/components/ui/ds/utils';
import type { MarkSize } from '../../../contracts/graph-mark.contract';
import { GraphMark, pressStep, type GraphRun } from './GraphMark';
import { CODES, ON_CARD } from './stories.fixture';

/**
 * GraphMark, the one small graph: a workflow alone drawn in ink, and a run of it painted by its marks, each at xs, s and m. One story
 * a mode, size and state.
 */
const meta: Meta<{ size: MarkSize }> = { title: 'Look/GraphMark' };
export default meta;

type Story = StoryObj<{ size: MarkSize }>;

type Shape = RunView['graph'];

/**
 * The workflows the stories draw, made up, as the api serves a graph: `main`, a chain with a condition, a loop, a wait and a node that
 * runs once for each item; `short`, the tail of it, three nodes and the loop; `fan`, a condition with five lanes; and `alphabet`, one node
 * of each kind.
 */
const GRAPHS: Record<string, Shape> = {
  main: {
    roots: ['outline'],
    nodes: [
      { name: 'outline', kind: 'step' },
      { name: 'sort', kind: 'condition' },
      { name: 'draft', kind: 'step' },
      { name: 'proof', kind: 'step' },
      { name: 'print', kind: 'wait' },
      { name: 'chapters', kind: 'workflow', workflow: 'chapter', forEach: 'sort.chapters' },
    ],
    edges: [
      { from: 'outline', to: 'sort', kind: 'after' },
      { from: 'sort', to: 'draft', kind: 'route', route: 'whole' },
      { from: 'draft', to: 'proof', kind: 'after' },
      { from: 'proof', to: 'draft', kind: 'loop', rounds: 5 },
      { from: 'proof', to: 'print', kind: 'after' },
      { from: 'sort', to: 'chapters', kind: 'route', route: 'split' },
    ],
  },
  short: {
    roots: ['draft'],
    nodes: [
      { name: 'draft', kind: 'step' },
      { name: 'proof', kind: 'step' },
      { name: 'print', kind: 'wait' },
    ],
    edges: [
      { from: 'draft', to: 'proof', kind: 'after' },
      { from: 'proof', to: 'draft', kind: 'loop', rounds: 2 },
      { from: 'proof', to: 'print', kind: 'after' },
    ],
  },
  fan: {
    roots: ['sort'],
    nodes: [
      { name: 'sort', kind: 'condition' },
      { name: 'reply', kind: 'step' },
      { name: 'shelf', kind: 'card' },
      { name: 'to-letters', kind: 'workflow', workflow: 'letters' },
      { name: 'to-parcels', kind: 'workflow', workflow: 'parcels' },
      { name: 'to-returns', kind: 'workflow', workflow: 'returns' },
    ],
    edges: [
      { from: 'sort', to: 'reply', kind: 'route', route: 'reply' },
      { from: 'sort', to: 'shelf', kind: 'route', route: 'shelf' },
      { from: 'sort', to: 'to-letters', kind: 'route', route: 'letters' },
      { from: 'sort', to: 'to-parcels', kind: 'route', route: 'parcels' },
      { from: 'sort', to: 'to-returns', kind: 'route', route: 'returns' },
    ],
  },
  alphabet: {
    roots: ['a'],
    nodes: [
      { name: 'step', kind: 'step' },
      { name: 'condition', kind: 'condition' },
      { name: 'workflow', kind: 'workflow', workflow: 'letters' },
      { name: 'card', kind: 'card' },
      { name: 'command', kind: 'command' },
      { name: 'wait', kind: 'wait' },
      { name: 'once-each', kind: 'workflow', workflow: 'chapter', forEach: 'step.parts' },
      { name: 'join', kind: 'join' },
    ],
    edges: [
      { from: 'step', to: 'condition', kind: 'after' },
      { from: 'condition', to: 'workflow', kind: 'route', route: 'a' },
      { from: 'condition', to: 'card', kind: 'route', route: 'b' },
      { from: 'card', to: 'command', kind: 'after' },
      { from: 'command', to: 'wait', kind: 'after' },
      { from: 'wait', to: 'once-each', kind: 'after' },
      { from: 'once-each', to: 'join', kind: 'after' },
      { from: 'command', to: 'step', kind: 'loop', rounds: 5 },
      { from: 'wait', to: 'card', kind: 'loop', rounds: 3 },
    ],
  },
};

/** The gates of each workflow: the step whose approval follows it. */
const GATES: Record<string, Array<{ step: string }>> = {
  main: [{ step: 'outline' }],
  alphabet: [{ step: 'step' }],
};

/** A workflow alone as GraphMark takes it. */
const workflowOf = (name: string) => ({ graph: GRAPHS[name], gates: GATES[name] ?? [] });

type Mark = keyof typeof CODES;

/**
 * A run of `name`'s workflow with each step at the mark `marks` gives it (hollow by default); `cancelled` calls the run off, which
 * draws every step at rest; `round` puts `draft` on a round of its loop.
 */
function runOf(name: string, marks: Record<string, Mark>, extra: { cancelled?: boolean; round?: number; held?: boolean } = {}) {
  const graph = GRAPHS[name];
  return {
    steps: graph.nodes.map((node) => ({
      name: node.name,
      ...CODES[marks[node.name] ?? 'todo'],
      note: extra.round && node.name === 'draft' ? `round ${extra.round} of 5` : null,
    })),
    graph,
    gates: GATES[name] ?? [],
    cancelledAt: extra.cancelled ? '2026-12-01T10:00:00.000Z' : null,
    holding: extra.held ? { at: '2026-11-15T17:30:00.000Z', runs: [], word: 'held by you', advice: '', waitingOnYou: false } : null,
  } as unknown as GraphRun;
}

/** What a story draws, on a card's ground. */
const onCard = (node: ReactNode) => <div style={ON_CARD}>{node}</div>;

const NODES = (root: HTMLElement) => [...root.querySelectorAll<SVGElement>('[data-node][data-kind]')];

/** A workflow drawn alone at xs: its shape in ink, no names. */
export const AloneXs: Story = {
  args: { size: 'xs' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('main')} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-named]').length, 'xs names nothing').toBe(0);
    await expect(canvasElement.querySelectorAll('[data-run-steps]').length, 'a workflow alone is no run').toBe(0);
  },
};

/** A workflow alone at s: names in small caps, its end named at its side. */
export const AloneS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('main')} />),
};

/** A workflow alone at m: each node's name, what it does, the route words, its loop's count. */
export const AloneM: Story = {
  args: { size: 'm' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('main')} />),
  play: async ({ canvasElement }) => {
    const text = canvasElement.textContent ?? '';
    for (const word of ['whole', 'split', 'routes', 'waits', 'hands off, once each', '×5']) await expect(text).toContain(word);
    const link = canvasElement.querySelector('[data-named="chapters"] .underline');
    await expect(link?.textContent, 'a hand-off is named by the workflow it starts, underlined').toBe('chapter');
  },
};

/** Five lanes at s, each end named at its side so the lanes pack tight. */
export const LanesS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('fan')} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-label="side"]').length, "each lane's end at its side").toBe(5);
  },
};

/** Every kind of node at m, a gate's tick, a node that runs once for each item stacked, and two loops above the row. */
export const Alphabet: Story = {
  args: { size: 'm' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('alphabet')} />),
  play: async ({ canvasElement }) => {
    const kinds = new Set(NODES(canvasElement).map((node) => node.dataset.kind));
    for (const kind of NODE_KINDS) await expect(kinds.has(kind), kind).toBe(true);
    await expect(canvasElement.querySelector('[data-gate]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-each]'), 'stacked').not.toBeNull();
    const label = canvasElement.querySelector<HTMLElement>('[data-loop-label]')!;
    await expect(label.textContent).toMatch(/^×[35]$/);
    const top = canvasElement.querySelector<SVGElement>('[data-node][data-kind="step"]')!.getBoundingClientRect().top;
    await expect(label.getBoundingClientRect().top, 'the count stands above the row').toBeLessThan(top);
  },
};

/** Each kind of node at each of the eight marks, a row a mark. */
export const States: Story = {
  args: { size: 's' },
  render: ({ size }) => {
    const marks: Mark[] = ['done', 'alive', 'yours', 'failure', 'waits', 'todo', 'off'];
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const all = {
      roots: ['a'],
      nodes: GRAPHS.alphabet.nodes.filter((node) => node.name !== 'once-each').map((node, i) => ({ ...node, name: names[i] })),
      edges: [],
    } satisfies Shape;
    const rows = [...marks, 'rest'] as const;
    return (
      <div style={{ ...ON_CARD, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows.map((mark) => {
          const run = {
            steps: all.nodes.map((node) => ({ name: node.name, ...CODES[mark === 'rest' ? 'done' : mark], note: null })),
            graph: {
              ...all,
              edges: all.nodes.slice(1).map((node, i) => ({ from: all.nodes[i].name, to: node.name, kind: 'after' as const })),
            },
            gates: [],
            cancelledAt: mark === 'rest' ? '2026-12-01T10:00:00.000Z' : null,
            holding: null,
          } as unknown as GraphRun;
          return <GraphMark key={mark} size={size} run={run} />;
        })}
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-step-pulse]').length, 'only a node at work is ringed').toBe(7);
    await expect(canvasElement.querySelectorAll('[data-step]').length).toBe(56);
  },
};

/** A step at its gate waits on you, its tick yellow. */
export const WaitsOnYou: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('main', { outline: 'yours' })} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step="outline"]')?.getAttribute('data-mark')).toBe('yours');
    await expect(canvasElement.querySelector('[data-gate="outline"]')?.getAttribute('stroke')).toContain('yours');
  },
};

/** A step at work: its node a size larger and ringed, the walked lines solid, the lane not taken dashed and faded. */
export const AtWorkS: Story = {
  args: { size: 's' },
  render: ({ size }) =>
    onCard(<GraphMark size={size} run={runOf('main', { outline: 'done', sort: 'done', draft: 'alive', chapters: 'off' })} />),
  play: async ({ canvasElement }) => {
    const style = canvasElement.querySelector('[data-step="draft"] [data-grow]')!.getAttribute('style') ?? '';
    await expect(Number(/scale\(([\d.]+)\)/.exec(style)?.[1])).toBeCloseTo(0.95 * 1.15, 3);
    await expect(canvasElement.querySelector('[data-arrow="outline->sort"]')?.getAttribute('data-dashed'), 'walked: solid').toBe('false');
    const lane = canvasElement.querySelector('[data-arrow="sort->chapters"]')!;
    await expect(lane.hasAttribute('data-faded'), 'a lane not taken fades').toBe(true);
    await expect(lane.getAttribute('data-dashed')).toBe('true');
    await expect(canvasElement.querySelectorAll('[data-step-pulse]').length).toBe(1);
  },
};

/** At work on a loop's second round: the loop is solid violet and says 2/5. */
export const RoundTwo: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    onCard(<GraphMark size={size} run={runOf('main', { outline: 'done', sort: 'done', draft: 'alive', proof: 'done' }, { round: 2 })} />),
  play: async ({ canvasElement }) => {
    const loop = canvasElement.querySelector('[data-arrow="loop:proof->draft"]')!;
    await expect(loop.getAttribute('data-dashed')).toBe('false');
    await expect(loop.getAttribute('data-state')).toBe('alive');
    await expect(canvasElement.querySelector('[data-loop-label]')?.textContent).toBe('2/5');
  },
};

/** A finished run: every node filled. */
export const Done: Story = {
  args: { size: 's' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        run={runOf('main', { outline: 'done', sort: 'done', draft: 'done', proof: 'done', print: 'done', chapters: 'off' })}
      />,
    ),
};

/** A step failed: red, the rest hollow. */
export const Failed: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('short', { draft: 'failure' })} />),
};

/** A run called off: every step at rest. */
export const Cancelled: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('short', {}, { cancelled: true })} />),
  play: async ({ canvasElement }) => {
    await expect([...canvasElement.querySelectorAll('[data-step]')].every((node) => node.getAttribute('data-mark') === 'rest')).toBe(true);
  },
};

/** A route taken: four lanes faded, one solid. */
export const Routed: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        run={runOf('fan', {
          sort: 'done',
          reply: 'off',
          shelf: 'off',
          'to-letters': 'done',
          'to-parcels': 'off',
          'to-returns': 'off',
        })}
      />,
    ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-arrow][data-faded]').length).toBe(4);
    await expect(canvasElement.querySelectorAll('[data-arrow]:not([data-faded])').length).toBe(1);
  },
};

/** A held run: its first step not started by its corners. */
export const Held: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('main', {}, { held: true })} />),
};

/** At work, at xs: as a run's row draws it. */
export const AtWorkXs: Story = {
  args: { size: 'xs' },
  render: ({ size }) =>
    onCard(<GraphMark size={size} run={runOf('main', { outline: 'done', sort: 'done', draft: 'alive', chapters: 'off' })} />),
};

/** At work, at m: the agent and the state word under each name. */
export const AtWorkM: Story = {
  args: { size: 'm' },
  render: ({ size }) => {
    const run = runOf('main', { outline: 'done', sort: 'done', draft: 'alive', chapters: 'off' });
    const named = new Map(
      run.steps.map((step) => [
        step.name,
        { agent: step.name === 'draft' ? 'writer' : null, said: step.name === 'outline' ? '12m · $1.20' : '' },
      ]),
    );
    return onCard(<GraphMark size={size} run={run} named={named} />);
  },
};

/** A graph whose nodes are buttons: a press on one is the wrap's. */
export const Pressable: Story = {
  args: { size: 's' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        run={runOf('short', { draft: 'done', proof: 'alive' })}
        wrap={(node, step) => (
          <Button
            aria-label={`${step.name}, ${step.state}`}
            data-step-bar={step.name}
            className={cn('grid size-full place-items-center outline-none', focusRing())}
          >
            {node}
          </Button>
        )}
      />,
    ),
  play: async ({ userEvent }) => {
    const stops: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      await userEvent.tab();
      stops.push((document.activeElement as HTMLElement | null)?.dataset.stepBar ?? '');
    }
    await expect(stops).toEqual(['draft', 'proof', 'print']);
    atRest();
  },
};

/** A run listed without its graph: its steps in a row, and what to do. */
export const Ungraphed: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={{ ...runOf('short', { draft: 'done' }), graph: undefined as never }} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-error]')).not.toBeNull();
    await expect(canvasElement.querySelectorAll('[data-step]').length).toBe(3);
    await expect(canvasElement.querySelectorAll('[data-arrow]').length).toBe(0);
  },
};

/** A graph whose edges go round: every step drawn in order, no line, and what is wrong. */
export const Cycle: Story = {
  args: { size: 's' },
  render: ({ size }) => {
    const run = runOf('short', {});
    const graph = {
      ...run.graph,
      edges: [
        { from: 'draft', to: 'proof', kind: 'after' },
        { from: 'proof', to: 'draft', kind: 'after' },
      ],
    } as unknown as Shape;
    return onCard(<GraphMark size={size} run={{ ...run, graph }} />);
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-error]')).not.toBeNull();
    await expect(canvasElement.querySelectorAll('[data-step]').length).toBe(3);
    await expect(canvasElement.querySelectorAll('[data-arrow]').length).toBe(0);
  },
};

/** Nine steps in a chain at s: none folded. */
export const LongChain: Story = {
  args: { size: 's' },
  render: ({ size }) => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
    const graph = {
      roots: ['a'],
      nodes: names.map((name) => ({ name, kind: 'step' as const })),
      edges: names.slice(1).map((to, i) => ({ from: names[i], to, kind: 'after' as const })),
    } as unknown as Shape;
    const run = {
      steps: names.map((name, i) => ({ name, ...CODES[i < 5 ? 'done' : i === 5 ? 'alive' : 'todo'], note: null })),
      graph,
      gates: [],
      cancelledAt: null,
      holding: null,
    } as unknown as GraphRun;
    return onCard(<GraphMark size={size} run={run} />);
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-step]').length).toBe(9);
  },
};

/** An M graph in a 360 pixel column: the page does not scroll sideways, the graph scrolls inside its own box. */
export const WideAtNarrow: Story = {
  args: { size: 'm' },
  render: ({ size }) => (
    <div data-column style={{ width: 360, background: 'var(--md-sys-color-surface-container-low)', padding: 16 }}>
      <GraphMark size={size} run={runOf('main', { outline: 'done', sort: 'done', draft: 'alive', chapters: 'off' })} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-run-steps]')!.parentElement!;
    await expect(box.scrollWidth, 'wider than its room').toBeGreaterThan(box.clientWidth);
    await expect(document.documentElement.scrollWidth, 'the page does not scroll sideways').toBeLessThanOrEqual(window.innerWidth);
    await expect(canvasElement.querySelector('[data-column]')!.getBoundingClientRect().width).toBe(360);
  },
};

/** Every kind of node in a 360 pixel column, the join last: reached inside the graph's own box, the page still. */
export const AlphabetNarrow: Story = {
  args: { size: 'm' },
  render: ({ size }) => (
    <div data-column style={{ width: 360, background: 'var(--md-sys-color-surface-container-low)', padding: 16 }}>
      <GraphMark size={size} workflow={workflowOf('alphabet')} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const join = canvasElement.querySelector('[data-node][data-kind="join"]')!;
    const scrolls = [...canvasElement.querySelectorAll('*')].find(
      (el) => el.scrollWidth > el.clientWidth && el.contains(join) && el.clientWidth > 0,
    );
    if (scrolls) scrolls.scrollLeft = scrolls.scrollWidth;
    const column = canvasElement.querySelector('[data-column]')!.getBoundingClientRect();
    await expect(join.getBoundingClientRect().right, 'the join is reached').toBeLessThanOrEqual(column.right);
    await expect(document.documentElement.scrollWidth, 'the page does not scroll sideways').toBeLessThanOrEqual(window.innerWidth);
  },
};

/**
 * That the dotted line from what starts the workflow meets its first node's outline: its right end within a pixel and a half of the
 * outline's left edge, the node it meets the one at the line's height furthest left.
 * @param canvasElement The story's canvas.
 */
async function leadMeetsFirstNode(canvasElement: HTMLElement) {
  const lead = canvasElement.querySelector('[data-start-lead]')?.getBoundingClientRect();
  if (lead === undefined) throw new Error('the mark draws no lead: give the story a workflow with starts');
  const outlines = [...canvasElement.querySelectorAll('[data-graph-mark] > [data-kind] [data-grow]')].map((g) => g.getBoundingClientRect());
  const level = outlines.filter((box) => Math.abs(box.top + box.height / 2 - lead.top) < 2);
  const first = level.sort((a, b) => a.left - b.left)[0];
  await expect(first, 'a node stands at the height of the lead').toBeDefined();
  await expect(Math.abs(lead.right - (first?.left ?? Number.NaN)), "the lead's end meets the first node's outline").toBeLessThanOrEqual(
    1.5,
  );
}

/** At s, started by a trigger: a bolt at the left, a dotted line to its first node, nothing named under it. */
export const TriggeredS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('short')} starts={['cards']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
    await expect(canvasElement.querySelector('[data-start="cards"] [data-glyph="trigger"]')).not.toBeNull();
    await expect(canvasElement.textContent, 'unlabelled at s').not.toContain('Trigger');
  },
};

/** At s, started by a schedule: a clock at the left. */
export const ScheduledS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('main')} starts={['time']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
    await expect(canvasElement.querySelector('[data-start="time"] [data-glyph="schedule"]')).not.toBeNull();
  },
};

/** At m with agents named under its steps, started by a trigger and a schedule, each said under its glyph. */
export const StartedM: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        workflow={workflowOf('main')}
        starts={['cards', 'time']}
        named={
          new Map([
            ['outline', { agent: 'planner · opus', said: '' }],
            ['draft', { agent: 'writer · sonnet', said: '' }],
          ])
        }
      />,
    ),
  play: async ({ canvasElement }) => {
    const text = canvasElement.textContent ?? '';
    for (const word of ['Trigger', 'Schedule', 'planner · opus', 'writer · sonnet']) await expect(text).toContain(word);
    await leadMeetsFirstNode(canvasElement);
  },
};

/** Five lanes at s, started by a trigger, as the Workflows page draws them: the dotted line meets the condition's circle. */
export const LanesStartedS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('fan')} starts={['cards']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
  },
};

/** Five lanes at m, started by a trigger and a schedule: the dotted line meets the condition's circle. */
export const LanesStartedM: Story = {
  args: { size: 'm' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('fan')} starts={['cards', 'time']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
  },
};

/** A workflow's nodes as buttons, as its page wraps them: Tab reaches each step in turn. */
export const PressableWorkflow: Story = {
  args: { size: 's' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        workflow={workflowOf('short')}
        wrap={(node, step) => (
          <Button
            aria-label={step.name}
            data-step-bar={step.name}
            className={cn('grid size-full place-items-center outline-none', focusRing())}
          >
            {node}
          </Button>
        )}
      />,
    ),
  play: async ({ userEvent }) => {
    const stops: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      await userEvent.tab();
      stops.push((document.activeElement as HTMLElement | null)?.dataset.stepBar ?? '');
    }
    await expect(stops).toEqual(['draft', 'proof', 'print']);
    atRest();
  },
};

/** The main graph with what its steps are handed, as the api serves it (outline's plan, draft's pages), and what its loop hands back. */
const WITH_HANDOFFS: Shape = {
  ...GRAPHS.main,
  edges: GRAPHS.main.edges.map((edge) => (edge.kind === 'loop' ? { ...edge, thing: 'notes' } : edge)),
  handoffs: [
    { from: 'outline', to: 'draft', kind: 'consumes', thing: 'plan' },
    { from: 'outline', to: 'proof', kind: 'consumes', thing: 'plan' },
    { from: 'draft', to: 'proof', kind: 'consumes', thing: 'pages' },
  ],
};

/** A run of the main workflow with its handoffs. */
const handedRun = (marks: Record<string, Mark>, extra: { round?: number } = {}) => ({
  ...runOf('main', marks, extra),
  graph: WITH_HANDOFFS,
});

const FINISHED: Record<string, Mark> = {
  outline: 'done',
  sort: 'done',
  draft: 'done',
  proof: 'done',
  print: 'done',
  chapters: 'off',
};

/** The arcs of a graph: each handoff and the line it is drawn in. */
const arcsOf = (root: HTMLElement) =>
  [...root.querySelectorAll<SVGElement>('[data-handoff]')].map((arc) => `${arc.dataset.handoff} ${arc.dataset.line}`).sort();

/** The main graph at m whose nodes a press picks, as a run page's does. */
function Pickable({ marks, start, round }: { marks: Record<string, Mark>; start: string | null; round?: number }) {
  const [picked, setPicked] = useState<string | null>(start);
  return <GraphMark size="m" run={handedRun(marks, { round })} picked={picked} wrap={pressStep((step) => setPicked(step), picked)} />;
}

/** Pressing each node in turn moves no node and no chip leaves the graph's box. */
async function expectPickMovesNothing(root: HTMLElement, userEvent: { click: (el: Element) => Promise<void> }, last: string) {
  const group = root.querySelector<HTMLElement>('[data-graph-mark]')!;
  const where = () => [...root.querySelectorAll('[data-step]')].map((node) => JSON.stringify(node.getBoundingClientRect()));
  const before = where();
  const height = group.getBoundingClientRect().height;
  for (const name of ['draft', 'proof', 'print', last]) {
    await userEvent.click(root.querySelector<HTMLElement>(`[data-tile="${name}"]`)!);
    await expect(where(), `a pick of ${name} moves no node`).toEqual(before);
    await expect(group.getBoundingClientRect().height).toBe(height);
    const box = group.getBoundingClientRect();
    for (const chip of root.querySelectorAll('[data-packet]')) {
      const at = chip.getBoundingClientRect();
      await expect(at.left >= box.left && at.right <= box.right && at.top >= box.top && at.bottom <= box.bottom, 'a chip is inside').toBe(
        true,
      );
    }
  }
}

/** A finished run with outline picked: its plan carried to draft and proof, solid, one chip, and a pick moves nothing. */
export const HandoffsMakerPicked: Story = {
  args: { size: 'm' },
  render: () => onCard(<Pickable marks={FINISHED} start="outline" />),
  play: async ({ canvasElement, userEvent }) => {
    await expect(arcsOf(canvasElement)).toEqual(['outline->draft:plan declared', 'outline->proof:plan declared']);
    await expect(canvasElement.querySelectorAll('[data-packet="plan"]').length, 'one chip for the lane').toBe(1);
    await expectPickMovesNothing(canvasElement, userEvent, 'outline');
  },
};

/** A finished run on its second round, draft picked: it takes the plan and the notes and makes the pages, all on one row. */
export const HandoffsBothWays: Story = {
  args: { size: 'm' },
  render: () => onCard(<Pickable marks={FINISHED} start="draft" round={2} />),
  play: async ({ canvasElement, userEvent }) => {
    await expect(arcsOf(canvasElement)).toEqual(['draft->proof:pages declared', 'outline->draft:plan declared', 'proof->draft:notes loop']);
    await expectPickMovesNothing(canvasElement, userEvent, 'draft');
  },
};

/** Round two, draft at work and picked: its plan solid, the loop's notes dashed, the pages it will make dotted. */
export const HandoffsTakerPicked: Story = {
  args: { size: 'm' },
  render: () =>
    onCard(<Pickable marks={{ outline: 'done', sort: 'done', draft: 'alive', proof: 'done', chapters: 'off' }} start="draft" round={2} />),
  play: async ({ canvasElement }) => {
    await expect(arcsOf(canvasElement)).toEqual(['draft->proof:pages ahead', 'outline->draft:plan declared', 'proof->draft:notes loop']);
  },
};

/** Outline waits on you, picked: what it will hand on is dotted, not handed yet. */
export const HandoffsWaiting: Story = {
  args: { size: 'm' },
  render: () => onCard(<Pickable marks={{ outline: 'yours' }} start="outline" />),
  play: async ({ canvasElement }) => {
    await expect(arcsOf(canvasElement)).toEqual(['outline->draft:plan ahead', 'outline->proof:plan ahead']);
  },
};

/** A 360 pixel box: the graph fits its box at xs, each chip the page alone, named for a reader. */
export const HandoffsNarrow: Story = {
  args: { size: 'm' },
  render: () => (
    <div style={{ ...ON_CARD, width: 360 }} data-box>
      <GraphMark size="m" fit run={handedRun(FINISHED)} picked="outline" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-mark]')?.getAttribute('data-size')).toBe('xs');
    const chip = canvasElement.querySelector('[data-packet="plan"]')!;
    await expect(chip.getAttribute('aria-label')).toBe('plan');
    await expect(chip.textContent, 'no word drawn').toBe('');
    const scroller = canvasElement.querySelector<HTMLElement>('[data-box] > div > div > div')!;
    await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
  },
};

/** A 1280 pixel box: the graph at m, the chip's page and the thing's name. */
export const HandoffsWide: Story = {
  args: { size: 'm' },
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div style={{ ...ON_CARD, width: 1280 }}>
      <GraphMark size="m" fit run={handedRun(FINISHED)} picked="outline" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-mark]')?.getAttribute('data-size')).toBe('m');
    await expect(canvasElement.querySelector('[data-packet="plan"]')?.textContent).toBe('plan');
  },
};

/** A 600 pixel box: the graph fits at s, names in small caps, each chip the page and the thing's name on lanes of 16 pixels. */
export const HandoffsMid: Story = {
  args: { size: 'm' },
  render: () => (
    <div style={{ ...ON_CARD, width: 600 }}>
      <GraphMark size="m" fit run={handedRun(FINISHED)} picked="outline" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-mark]')?.getAttribute('data-size')).toBe('s');
    await expect(canvasElement.querySelector('[data-packet="plan"]')?.textContent).toBe('plan');
  },
};
