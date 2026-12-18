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

/** The five workflows' graphs, as the api serves them. */
const GRAPHS: Record<string, Shape> = {
  build: {
    roots: ['design'],
    nodes: [
      { name: 'design', kind: 'step' },
      { name: 'next', kind: 'condition' },
      { name: 'implement', kind: 'step' },
      { name: 'review', kind: 'step' },
      { name: 'land', kind: 'wait' },
      { name: 'start-parts', kind: 'workflow', workflow: 'build', forEach: 'next.parts' },
    ],
    edges: [
      { from: 'design', to: 'next', kind: 'after' },
      { from: 'next', to: 'implement', kind: 'route', route: 'spec' },
      { from: 'implement', to: 'review', kind: 'after' },
      { from: 'review', to: 'implement', kind: 'loop', rounds: 5 },
      { from: 'review', to: 'land', kind: 'after' },
      { from: 'next', to: 'start-parts', kind: 'route', route: 'cut' },
    ],
  },
  quick: {
    roots: ['implement'],
    nodes: [
      { name: 'implement', kind: 'step' },
      { name: 'review', kind: 'step' },
      { name: 'land', kind: 'wait' },
    ],
    edges: [
      { from: 'implement', to: 'review', kind: 'after' },
      { from: 'review', to: 'implement', kind: 'loop', rounds: 2 },
      { from: 'review', to: 'land', kind: 'after' },
    ],
  },
  intake: {
    roots: ['intake'],
    nodes: [
      { name: 'intake', kind: 'step' },
      { name: 'next', kind: 'condition' },
      { name: 'to-build', kind: 'workflow', workflow: 'build' },
      { name: 'to-quick', kind: 'workflow', workflow: 'quick' },
    ],
    edges: [
      { from: 'intake', to: 'next', kind: 'after' },
      { from: 'next', to: 'to-build', kind: 'route', route: 'build' },
      { from: 'next', to: 'to-quick', kind: 'route', route: 'quick' },
    ],
  },
  'front-door': {
    roots: ['door'],
    nodes: [
      { name: 'door', kind: 'condition' },
      { name: 'answer', kind: 'step' },
      { name: 'backlog', kind: 'card' },
      { name: 'to-build', kind: 'workflow', workflow: 'build' },
      { name: 'to-intake', kind: 'workflow', workflow: 'intake' },
      { name: 'to-quick', kind: 'workflow', workflow: 'quick' },
    ],
    edges: [
      { from: 'door', to: 'answer', kind: 'route', route: 'answer' },
      { from: 'door', to: 'backlog', kind: 'route', route: 'backlog' },
      { from: 'door', to: 'to-build', kind: 'route', route: 'build' },
      { from: 'door', to: 'to-intake', kind: 'route', route: 'intake' },
      { from: 'door', to: 'to-quick', kind: 'route', route: 'quick' },
    ],
  },
  janitor: {
    roots: ['tidy'],
    nodes: [
      { name: 'tidy', kind: 'step' },
      { name: 'clean-inbox', kind: 'command' },
      { name: 'file-cards', kind: 'command' },
    ],
    edges: [
      { from: 'tidy', to: 'clean-inbox', kind: 'after' },
      { from: 'tidy', to: 'file-cards', kind: 'after' },
    ],
  },
  alphabet: {
    roots: ['a'],
    nodes: [
      { name: 'step', kind: 'step' },
      { name: 'condition', kind: 'condition' },
      { name: 'workflow', kind: 'workflow', workflow: 'quick' },
      { name: 'card', kind: 'card' },
      { name: 'command', kind: 'command' },
      { name: 'wait', kind: 'wait' },
      { name: 'once-each', kind: 'workflow', workflow: 'build', forEach: 'step.parts' },
    ],
    edges: [
      { from: 'step', to: 'condition', kind: 'after' },
      { from: 'condition', to: 'workflow', kind: 'route', route: 'a' },
      { from: 'condition', to: 'card', kind: 'route', route: 'b' },
      { from: 'card', to: 'command', kind: 'after' },
      { from: 'command', to: 'wait', kind: 'after' },
      { from: 'wait', to: 'once-each', kind: 'after' },
      { from: 'command', to: 'step', kind: 'loop', rounds: 5 },
      { from: 'wait', to: 'card', kind: 'loop', rounds: 3 },
    ],
  },
};

/** The gates of each workflow: the step whose approval follows it. */
const GATES: Record<string, Array<{ step: string }>> = {
  build: [{ step: 'design' }],
  intake: [{ step: 'next' }],
  janitor: [{ step: 'tidy' }],
  alphabet: [{ step: 'step' }],
};

/** A workflow alone as GraphMark takes it. */
const workflowOf = (name: string) => ({ graph: GRAPHS[name], gates: GATES[name] ?? [] });

type Mark = keyof typeof CODES;

/**
 * A run of `name`'s workflow with each step at the mark `marks` gives it (hollow by default); `cancelled` calls the run off, which
 * draws every step at rest; `round` puts `implement` on a round of its loop.
 */
function runOf(name: string, marks: Record<string, Mark>, extra: { cancelled?: boolean; round?: number; held?: boolean } = {}) {
  const graph = GRAPHS[name];
  return {
    steps: graph.nodes.map((node) => ({
      name: node.name,
      ...CODES[marks[node.name] ?? 'todo'],
      note: extra.round && node.name === 'implement' ? `round ${extra.round} of 5` : null,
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

/** Build, drawn alone at xs: its shape in ink, no names. */
export const BuildXs: Story = {
  args: { size: 'xs' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('build')} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-named]').length, 'xs names nothing').toBe(0);
    await expect(canvasElement.querySelectorAll('[data-run-steps]').length, 'a workflow alone is no run').toBe(0);
  },
};

/** Build alone at s: names in small caps, its end named at its side. */
export const BuildS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('build')} />),
};

/** Build alone at m: each node's name, what it does, the route words, its loop's count. */
export const BuildM: Story = {
  args: { size: 'm' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('build')} />),
  play: async ({ canvasElement }) => {
    const text = canvasElement.textContent ?? '';
    for (const word of ['spec', 'cut', 'routes', 'waits', 'hands off, once each', '×5']) await expect(text).toContain(word);
    const link = canvasElement.querySelector('[data-named="start-parts"] .underline');
    await expect(link?.textContent, 'a hand-off is named by the workflow it starts, underlined').toBe('build');
  },
};

/** Front-door at s: five lanes, each end named at its side so the lanes pack tight. */
export const FrontDoorS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('front-door')} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-label="side"]').length, "each lane's end at its side").toBe(5);
  },
};

/** Front-door at m. */
export const FrontDoorM: Story = {
  args: { size: 'm' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('front-door')} />),
};

/** Intake at s: a gate's tick after the condition, two hand-offs. */
export const IntakeS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('intake')} />),
};

/** Quick at s: a chain with its loop. */
export const QuickS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('quick')} />),
};

/** Janitor at s: a step and two commands. */
export const JanitorS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('janitor')} />),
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
    const names = ['a', 'b', 'c', 'd', 'e', 'f'];
    const all = {
      roots: ['a'],
      nodes: GRAPHS.alphabet.nodes.slice(0, 6).map((node, i) => ({ ...node, name: names[i] })),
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
    await expect(canvasElement.querySelectorAll('[data-step-pulse]').length, 'only a node at work is ringed').toBe(6);
    await expect(canvasElement.querySelectorAll('[data-step]').length).toBe(48);
  },
};

/** Build, at its design gate: design waits on you, its tick yellow. */
export const DesignWaitsOnYou: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('build', { design: 'yours' })} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step="design"]')?.getAttribute('data-mark')).toBe('yours');
    await expect(canvasElement.querySelector('[data-gate="design"]')?.getAttribute('stroke')).toContain('yours');
  },
};

/** Build, at work on implement: its node a size larger and ringed, the walked lines solid, the lane not taken dashed and faded. */
export const ImplementAtWork: Story = {
  args: { size: 's' },
  render: ({ size }) =>
    onCard(<GraphMark size={size} run={runOf('build', { design: 'done', next: 'done', implement: 'alive', 'start-parts': 'off' })} />),
  play: async ({ canvasElement }) => {
    const style = canvasElement.querySelector('[data-step="implement"] [data-grow]')!.getAttribute('style') ?? '';
    await expect(Number(/scale\(([\d.]+)\)/.exec(style)?.[1])).toBeCloseTo(0.95 * 1.15, 3);
    await expect(canvasElement.querySelector('[data-arrow="design->next"]')?.getAttribute('data-dashed'), 'walked: solid').toBe('false');
    const lane = canvasElement.querySelector('[data-arrow="next->start-parts"]')!;
    await expect(lane.hasAttribute('data-faded'), 'a lane not taken fades').toBe(true);
    await expect(lane.getAttribute('data-dashed')).toBe('true');
    await expect(canvasElement.querySelectorAll('[data-step-pulse]').length).toBe(1);
  },
};

/** Review waits for a run slot: drawn by its corners. */
export const ReviewWaitsForASlot: Story = {
  args: { size: 's' },
  render: ({ size }) =>
    onCard(<GraphMark size={size} run={runOf('build', { design: 'done', next: 'done', implement: 'done', review: 'waits' })} />),
};

/** At work on implement's second round: the loop is solid violet and says 2/5. */
export const RoundTwo: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    onCard(
      <GraphMark size={size} run={runOf('build', { design: 'done', next: 'done', implement: 'alive', review: 'done' }, { round: 2 })} />,
    ),
  play: async ({ canvasElement }) => {
    const loop = canvasElement.querySelector('[data-arrow="loop:review->implement"]')!;
    await expect(loop.getAttribute('data-dashed')).toBe('false');
    await expect(loop.getAttribute('data-state')).toBe('alive');
    await expect(canvasElement.querySelector('[data-loop-label]')?.textContent).toBe('2/5');
  },
};

/** Land waits on CI: the wait node by its corners. */
export const LandWaitsOnCi: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        run={runOf('build', { design: 'done', next: 'done', implement: 'done', review: 'done', land: 'waits', 'start-parts': 'off' })}
      />,
    ),
};

/** A finished run: every node filled. */
export const Done: Story = {
  args: { size: 's' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        run={runOf('build', { design: 'done', next: 'done', implement: 'done', review: 'done', land: 'done', 'start-parts': 'off' })}
      />,
    ),
};

/** Implement failed: red, the rest hollow. */
export const ImplementFailed: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('quick', { implement: 'failure' })} />),
};

/** A run called off: every step at rest. */
export const Cancelled: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('quick', {}, { cancelled: true })} />),
  play: async ({ canvasElement }) => {
    await expect([...canvasElement.querySelectorAll('[data-step]')].every((node) => node.getAttribute('data-mark') === 'rest')).toBe(true);
  },
};

/** Front-door routed to build: four lanes faded, one solid. */
export const RoutedToBuild: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        run={runOf('front-door', {
          door: 'done',
          answer: 'off',
          backlog: 'off',
          'to-build': 'done',
          'to-intake': 'off',
          'to-quick': 'off',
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
  render: ({ size }) => onCard(<GraphMark size={size} run={runOf('build', {}, { held: true })} />),
};

/** At work, at xs: as a run's row draws it. */
export const AtWorkXs: Story = {
  args: { size: 'xs' },
  render: ({ size }) =>
    onCard(<GraphMark size={size} run={runOf('build', { design: 'done', next: 'done', implement: 'alive', 'start-parts': 'off' })} />),
};

/** At work, at m: the agent and the state word under each name. */
export const AtWorkM: Story = {
  args: { size: 'm' },
  render: ({ size }) => {
    const run = runOf('build', { design: 'done', next: 'done', implement: 'alive', 'start-parts': 'off' });
    const named = new Map(
      run.steps.map((step) => [
        step.name,
        { agent: step.name === 'implement' ? 'implementer' : null, said: step.name === 'design' ? '12m · $1.20' : '' },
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
        run={runOf('quick', { implement: 'done', review: 'alive' })}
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
    await expect(stops).toEqual(['implement', 'review', 'land']);
    atRest();
  },
};

/** A run listed without its graph: its steps in a row, and what to do. */
export const Ungraphed: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} run={{ ...runOf('quick', { implement: 'done' }), graph: undefined as never }} />),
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
    const run = runOf('quick', {});
    const graph = {
      ...run.graph,
      edges: [
        { from: 'implement', to: 'review', kind: 'after' },
        { from: 'review', to: 'implement', kind: 'after' },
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
      <GraphMark size={size} run={runOf('build', { design: 'done', next: 'done', implement: 'alive', 'start-parts': 'off' })} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-run-steps]')!.parentElement!;
    await expect(box.scrollWidth, 'wider than its room').toBeGreaterThan(box.clientWidth);
    await expect(document.documentElement.scrollWidth, 'the page does not scroll sideways').toBeLessThanOrEqual(window.innerWidth);
    await expect(canvasElement.querySelector('[data-column]')!.getBoundingClientRect().width).toBe(360);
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

/** Quick at s, started by a trigger: a bolt at the left, a dotted line to its first node, nothing named under it. */
export const QuickStartedByTriggerS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('quick')} starts={['cards']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
    await expect(canvasElement.querySelector('[data-start="cards"]')).not.toBeNull();
    await expect(canvasElement.textContent, 'unlabelled at s').not.toContain('Trigger');
  },
};

/** Intake at s, started by a schedule: a clock at the left. */
export const IntakeScheduledS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('intake')} starts={['time']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
    await expect(canvasElement.querySelector('[data-start="time"]')).not.toBeNull();
  },
};

/** Build at m with agents named under its steps, started by a trigger and a schedule, each said under its glyph. */
export const BuildMStarted: Story = {
  args: { size: 'm' },
  render: ({ size }) =>
    onCard(
      <GraphMark
        size={size}
        workflow={workflowOf('build')}
        starts={['cards', 'time']}
        named={
          new Map([
            ['design', { agent: 'planner · opus', said: '' }],
            ['implement', { agent: 'builder · sonnet', said: '' }],
          ])
        }
      />,
    ),
  play: async ({ canvasElement }) => {
    const text = canvasElement.textContent ?? '';
    for (const word of ['Trigger', 'Schedule', 'planner · opus', 'builder · sonnet']) await expect(text).toContain(word);
    await leadMeetsFirstNode(canvasElement);
  },
};

/** Front-door at s, started by a trigger, as the Workflows page draws it: the dotted line meets its door's circle. */
export const FrontDoorStartedByTriggerS: Story = {
  args: { size: 's' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('front-door')} starts={['cards']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
  },
};

/** Front-door at m, started by a trigger and a schedule: the dotted line meets its door's circle. */
export const FrontDoorStartedM: Story = {
  args: { size: 'm' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('front-door')} starts={['cards', 'time']} />),
  play: async ({ canvasElement }) => {
    await leadMeetsFirstNode(canvasElement);
  },
};

/** Front-door at m, started by a trigger alone. */
export const FrontDoorStartedByTriggerM: Story = {
  args: { size: 'm' },
  render: ({ size }) => onCard(<GraphMark size={size} workflow={workflowOf('front-door')} starts={['cards']} />),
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
        workflow={workflowOf('quick')}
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
    await expect(stops).toEqual(['implement', 'review', 'land']);
    atRest();
  },
};

/** Build's graph with what its steps are handed, as the api serves it (design's spec, implement's change), and what its loop hands back. */
const WITH_HANDOFFS: Shape = {
  ...GRAPHS.build,
  edges: GRAPHS.build.edges.map((edge) => (edge.kind === 'loop' ? { ...edge, thing: 'findings' } : edge)),
  handoffs: [
    { from: 'design', to: 'implement', kind: 'consumes', thing: 'spec' },
    { from: 'design', to: 'review', kind: 'consumes', thing: 'spec' },
    { from: 'implement', to: 'review', kind: 'consumes', thing: 'change' },
  ],
};

/** A run of build with its handoffs. */
const handedRun = (marks: Record<string, Mark>, extra: { round?: number } = {}) => ({
  ...runOf('build', marks, extra),
  graph: WITH_HANDOFFS,
});

const FINISHED: Record<string, Mark> = {
  design: 'done',
  next: 'done',
  implement: 'done',
  review: 'done',
  land: 'done',
  'start-parts': 'off',
};

/** The arcs of a graph: each handoff and the line it is drawn in. */
const arcsOf = (root: HTMLElement) =>
  [...root.querySelectorAll<SVGElement>('[data-handoff]')].map((arc) => `${arc.dataset.handoff} ${arc.dataset.line}`).sort();

/** Build's graph at m whose nodes a press picks, as a run page's does. */
function PickableBuild({ marks, start, round }: { marks: Record<string, Mark>; start: string | null; round?: number }) {
  const [picked, setPicked] = useState<string | null>(start);
  return <GraphMark size="m" run={handedRun(marks, { round })} picked={picked} wrap={pressStep((step) => setPicked(step), picked)} />;
}

/** Pressing each node in turn moves no node and no chip leaves the graph's box. */
async function expectPickMovesNothing(root: HTMLElement, userEvent: { click: (el: Element) => Promise<void> }, last: string) {
  const group = root.querySelector<HTMLElement>('[data-graph-mark]')!;
  const where = () => [...root.querySelectorAll('[data-step]')].map((node) => JSON.stringify(node.getBoundingClientRect()));
  const before = where();
  const height = group.getBoundingClientRect().height;
  for (const name of ['implement', 'review', 'land', last]) {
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

/** A finished build with design picked: its spec carried to implement and review, solid, one chip, and a pick moves nothing. */
export const HandoffsMakerPicked: Story = {
  args: { size: 'm' },
  render: () => onCard(<PickableBuild marks={FINISHED} start="design" />),
  play: async ({ canvasElement, userEvent }) => {
    await expect(arcsOf(canvasElement)).toEqual(['design->implement:spec declared', 'design->review:spec declared']);
    await expect(canvasElement.querySelectorAll('[data-packet="spec"]').length, 'one chip for the lane').toBe(1);
    await expectPickMovesNothing(canvasElement, userEvent, 'design');
  },
};

/** A finished build on its second round, implement picked: it takes the spec and the findings and makes the change, all on one row. */
export const HandoffsBothWays: Story = {
  args: { size: 'm' },
  render: () => onCard(<PickableBuild marks={FINISHED} start="implement" round={2} />),
  play: async ({ canvasElement, userEvent }) => {
    await expect(arcsOf(canvasElement)).toEqual([
      'design->implement:spec declared',
      'implement->review:change declared',
      'review->implement:findings loop',
    ]);
    await expectPickMovesNothing(canvasElement, userEvent, 'implement');
  },
};

/** Round two, implement at work and picked: its spec solid, the loop's findings dashed, the change it will make dotted. */
export const HandoffsTakerPicked: Story = {
  args: { size: 'm' },
  render: () =>
    onCard(
      <PickableBuild
        marks={{ design: 'done', next: 'done', implement: 'alive', review: 'done', 'start-parts': 'off' }}
        start="implement"
        round={2}
      />,
    ),
  play: async ({ canvasElement }) => {
    await expect(arcsOf(canvasElement)).toEqual([
      'design->implement:spec declared',
      'implement->review:change ahead',
      'review->implement:findings loop',
    ]);
  },
};

/** Design waits on you, picked: what it will hand on is dotted, not handed yet. */
export const HandoffsWaiting: Story = {
  args: { size: 'm' },
  render: () => onCard(<PickableBuild marks={{ design: 'yours' }} start="design" />),
  play: async ({ canvasElement }) => {
    await expect(arcsOf(canvasElement)).toEqual(['design->implement:spec ahead', 'design->review:spec ahead']);
  },
};

/** A 360 pixel box: the graph fits its box at xs, each chip the page alone, named for a reader. */
export const HandoffsNarrow: Story = {
  args: { size: 'm' },
  render: () => (
    <div style={{ ...ON_CARD, width: 360 }} data-box>
      <GraphMark size="m" fit run={handedRun(FINISHED)} picked="design" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-mark]')?.getAttribute('data-size')).toBe('xs');
    const chip = canvasElement.querySelector('[data-packet="spec"]')!;
    await expect(chip.getAttribute('aria-label')).toBe('spec');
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
      <GraphMark size="m" fit run={handedRun(FINISHED)} picked="design" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-mark]')?.getAttribute('data-size')).toBe('m');
    await expect(canvasElement.querySelector('[data-packet="spec"]')?.textContent).toBe('spec');
  },
};

/** A 600 pixel box: the graph fits at s, names in small caps, each chip the page and the thing's name on lanes of 16 pixels. */
export const HandoffsMid: Story = {
  args: { size: 'm' },
  render: () => (
    <div style={{ ...ON_CARD, width: 600 }}>
      <GraphMark size="m" fit run={handedRun(FINISHED)} picked="design" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-graph-mark]')?.getAttribute('data-size')).toBe('s');
    await expect(canvasElement.querySelector('[data-packet="spec"]')?.textContent).toBe('spec');
  },
};
