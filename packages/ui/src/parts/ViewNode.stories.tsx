import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { page } from 'vitest/browser';
import { Label } from '../ds/index.ts';
import type { ViewPlain } from '../facts/viewContext.ts';
import type { View } from '../facts/viewParts.ts';
import { contextOf } from '../../stories/viewContext.ts';
import { OWED, owed } from '../../stories/asked.ts';
import { CHANGES } from '../../stories/handed.ts';
import shaped from '../../stories/shaped.json' with { type: 'json' };
import { compared } from '../../stories/filesFrame.ts';
import { ViewNode } from './ViewNode.tsx';

/** The default view of the reviewing step's closeout, which holds a node of every part a field is drawn by. */
const BY_FIELD = shaped.view as unknown as View;

/**
 * That view with the parts only an author places, a table, a count, the first few of a list, the step's files and those a gate asks about.
 */
const VIEW = {
  root: 'root',
  elements: {
    ...BY_FIELD.elements,
    root: {
      type: 'Stack',
      props: {},
      children: [...(BY_FIELD.elements[BY_FIELD.root]?.children ?? []), 'table', 'count', 'first', 'files', 'asked'],
    },
    table: { type: 'Table', props: { rows: { $state: '/output/byStep' } }, children: [] },
    count: { type: 'Count', props: { items: { $state: '/output/evidence' }, one: 'run', many: 'runs' }, children: [] },
    first: { type: 'First', props: { title: 'Evidence', items: { $state: '/output/evidence' }, most: 2 }, children: [] },
    files: { type: 'Files', props: { title: 'Files to look at' }, children: [] },
    asked: { type: 'ChangedFiles', props: {}, children: [] },
  },
} as unknown as View;

/** What the machinery made of the reviewing step's shaped fields, and what it gave. */
const { view: _, ...DATA } = shaped;
const CONTEXT = contextOf({ state: 'open', data: { ...(DATA as unknown as ViewPlain['data']), files: CHANGES, owed: owed(OWED.home) } });

/** A view's nodes drawn by the registry: the component for each part the catalog names. */
const meta: Meta<{ view: View }> = {
  title: 'Run/ViewNode',
  args: { view: VIEW },
  render: ({ view }) => (
    <div style={{ maxWidth: 720 }} className="@container/view space-y-6">
      {(view.elements[view.root]?.children ?? []).map((key) => (
        <section key={key} data-view-part={view.elements[key]?.type} className="min-w-0 space-y-2">
          <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
            {view.elements[key]?.type}
          </Label>
          <ViewNode view={view} at={key} context={CONTEXT} />
        </section>
      ))}
    </div>
  ),
};
export default meta;

type Story = StoryObj<{ view: View }>;

/** The catalog, drawn: every part under its name, the changes as the gate judged them with each definition's diff. */
export const Catalog: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    const parts = [...canvasElement.querySelectorAll('[data-view-part]')].map((part) => part.getAttribute('data-view-part'));
    await expect(new Set(parts).size).toBe(20);
    await expect(canvasElement.querySelectorAll('[data-change-object]').length).toBe(2);
  },
};

/** What the api serves is what is drawn: a view that makes the first field a tag. */
export const Served: Story = {
  args: {
    view: {
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['field:found'] },
        'field:found': { type: 'Tag', props: { word: 'two rules disagree' }, children: [] },
      },
    } as unknown as View,
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-words]')?.textContent).toBe('two rules disagree');
  },
};

/** A group's own two children: a text, and a tag. */
const GROUP = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: {}, children: ['group'] },
    group: { type: 'Group', props: { title: 'Findings' }, children: ['field:summary', 'field:verdict'] },
    'field:summary': {
      type: 'Prose',
      props: { text: 'The first thing, said in a sentence long enough to wrap in a narrow column.' },
      children: [],
    },
    'field:verdict': { type: 'Tag', props: { word: 'two rules disagree' }, children: [] },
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
