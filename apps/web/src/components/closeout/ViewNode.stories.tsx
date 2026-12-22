import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { page } from 'vitest/browser';
import { Label } from '@/components/ui/ds';
import type { View } from '@/lib/viewParts';
import { shapedRun } from '../../../.storybook/fixtures/viewParts';
import { Unread } from '../../../.storybook/unread';
import { ViewNode, type Made } from './ViewNode';

const RUN = shapedRun();
const CLOSEOUT = RUN.step.closeout!;

/** The view of the reviewing step's closeout, which holds a node of every part. */
const VIEW = CLOSEOUT.view as unknown as View;

/** What the machinery made of the reviewing step's shaped fields, and what it gave. */
const MADE = {
  step: RUN.step.name,
  awaiting: true,
  questions: (name) => CLOSEOUT.questions.find((q) => q.field === name)?.questions ?? null,
  budgets: RUN.step.gate?.budgets ?? null,
  changes: RUN.step.gate?.changes ?? null,
  asks: RUN.step.stepAsks ?? null,
  output: CLOSEOUT.output,
  headed: false,
} satisfies Made;

/** A view's nodes drawn by the board's registry: the board's own component for each part the catalog names. */
const meta: Meta<{ view: View }> = {
  title: 'Run/ViewNode',
  args: { view: VIEW },
  render: ({ view }) => (
    <Unread>
      <div style={{ maxWidth: 720 }} className="space-y-6">
        {(view.elements[view.root]?.children ?? []).map((key) => (
          <section key={key} data-view-part={view.elements[key]?.type} className="min-w-0 space-y-2">
            <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
              {view.elements[key]?.type}
            </Label>
            <ViewNode view={view} at={key} made={MADE} />
          </section>
        ))}
      </div>
    </Unread>
  ),
};
export default meta;

type Story = StoryObj<{ view: View }>;

/** The catalog, drawn: every part under its name, the changes as the gate judged them with each definition's diff. */
export const Catalog: Story = {
  play: async ({ canvasElement }) => {
    const parts = [...canvasElement.querySelectorAll('[data-view-part]')].map((part) => part.getAttribute('data-view-part'));
    await expect(new Set(parts).size).toBe(15);
    await expect(canvasElement.querySelector('[data-view-undrawn]')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-change-object]').length).toBe(2);
  },
};

/** What the api serves is what is drawn: a view that makes the first field a tag and names a part this board does not have. */
export const Served: Story = {
  args: {
    view: {
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['field:found', 'field:later'] },
        'field:found': { type: 'Tag', props: { word: 'two rules disagree' }, children: [] },
        'field:later': { type: 'Chart', props: {}, children: [] },
      },
    } as unknown as View,
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-words]')?.textContent).toBe('two rules disagree');
    await expect(canvasElement.querySelector('[data-view-undrawn]')?.textContent).toBe('The board draws no `Chart` yet.');
  },
};

/** A group's own two children: a text, and a tag. */
const GROUP = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: {}, children: ['group'] },
    group: { type: 'Group', props: { title: 'Findings' }, children: ['field:one', 'field:two'] },
    'field:one': {
      type: 'Prose',
      props: { text: 'The first thing, said in a sentence long enough to wrap in a narrow column.' },
      children: [],
    },
    'field:two': { type: 'Tag', props: { word: 'two rules disagree' }, children: [] },
  },
} as unknown as View;

/** That the group is headed by its title, and its tag is as wide as its words and no wider than the column. */
async function grouped(canvasElement: HTMLElement) {
  const group = canvasElement.querySelector('[data-view-group]');
  await expect(group).toHaveAttribute('data-view-group', 'Findings');
  await expect(group?.querySelector('h3')?.textContent).toBe('Findings');
  const tag = canvasElement.querySelector('[data-words]');
  await expect(tag?.textContent).toBe('two rules disagree');
  await expect(tag?.getBoundingClientRect().width).toBeLessThan(240);
  await expect(group?.scrollWidth).toBeLessThanOrEqual(group?.clientWidth ?? 0);
}

/** A group: its children under a title, a tag at its own width. */
export const Group: Story = {
  args: { view: GROUP },
  play: async ({ canvasElement }) => grouped(canvasElement),
};

/** The same in a phone's window: the text wraps, and nothing is clipped. */
export const GroupNarrow: Story = {
  args: { view: GROUP },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => grouped(canvasElement),
};

/** A view of what the step asks alone. */
const ASKS = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: {}, children: ['field:asks'] },
    'field:asks': { type: 'Asks', props: { field: 'asks' }, children: [] },
  },
} as unknown as View;

/**
 * Reads the asks drawn: each with its state in a word, and nothing wider than its box.
 * @param canvasElement The story's box.
 */
const asked = async (canvasElement: HTMLElement) => {
  const rows = [...canvasElement.querySelectorAll<HTMLElement>('[data-ask]')];
  await expect(rows.map((row) => row.querySelector('[data-slot="tag"]')?.textContent)).toEqual(['open', 'met', 'open', 'open', 'done']);
  await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
};

/** What a step asks around its gate: a wait at work, one met, one never met on its own, a thing to do open and one done. */
export const Asks: Story = {
  args: { view: ASKS },
  play: async ({ canvasElement }) => asked(canvasElement),
};

/** The same in a phone's window: the state goes under the words, and long names wrap. */
export const AsksNarrow: Story = { ...Asks, beforeEach: GroupNarrow.beforeEach! };
