import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { factoriesQuery } from '@/lib/api/factories';
import { workflowQuery, workflowsQuery, type WorkflowListing } from '@/lib/api/workflows';
import { UNSET } from '@/lib/builder';
import { listing } from '../../../.storybook/fixtures/factories';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { WorkflowPage } from './WorkflowPage';

/** A workflow of the person's own, with no step yet. */
const TRIAGE: WorkflowListing = { ...listing('triage'), from: 'user', dir: '/work/nemia/mine/triage' };

/** A workflow's page, one story a state: one of the person's own, which the kit's Build opens in its builder, and one not listed. */
const meta: Meta<typeof WorkflowPage> = {
  title: 'Pages/Workflow',
  component: WorkflowPage,
  args: { from: 'user', name: 'triage', address: {}, building: false },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [workflowsQuery.queryKey, [TRIAGE]],
        [workflowQuery('user', 'triage').queryKey, TRIAGE],
      ])}
    >
      <div style={{ width: 880 }}>
        <WorkflowPage {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof WorkflowPage>;

/** One of yours: its folder, and the kit's small outlined Build beside Remove…. */
export const Yours: Story = {
  play: async ({ canvasElement }) => {
    const build = within(canvasElement).getByRole('button', { name: 'Build' });
    await expect(build).toHaveAttribute('data-variant', 'outlined');
  },
};

/** A name no workflow has: said not listed. */
export const NotListed: Story = {
  args: { name: 'nowhere' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button', { name: 'Build' })).toBeNull();
  },
};

/** A step of a workflow, its keys unset but what it follows. */
const step = (name: string, after: string[]) => ({
  name,
  spec: { ...UNSET, after },
  body: '',
  own: null,
  hired: null,
  layers: null,
  mcp: [],
});

/** A workflow of yours with two steps, drawn as its canvas and its rows. */
const WITH_STEPS: WorkflowListing = {
  ...TRIAGE,
  steps: [step('read', []), step('answer', ['read'])],
  graph: {
    roots: ['read'],
    edges: [{ from: 'read', to: 'answer', kind: 'after' }],
    nodes: [
      { name: 'read', kind: 'step' },
      { name: 'answer', kind: 'step' },
    ],
  },
};

/**
 * Two steps: React Flow's node wrapper holds the focus and the step's box takes the kit's ring (an outline); a row's name link, which
 * holds its own focus, rings too.
 */
export const WithSteps: Story = {
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [workflowsQuery.queryKey, [WITH_STEPS]],
        [workflowQuery('user', 'triage').queryKey, WITH_STEPS],
      ])}
    >
      <div style={{ width: 880 }}>
        <WorkflowPage {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-spec]')).not.toBeNull());
    for (let i = 0; i < 40 && !document.activeElement?.matches('.react-flow__node'); i += 1) await userEvent.tab();
    const box = document.activeElement!.querySelector<HTMLElement>('[data-spec]')!;
    await expect(getComputedStyle(box).outlineStyle, 'node box').toBe('solid');
    const link = within(canvasElement).getAllByRole('link', { name: 'read' }).at(-1)!;
    link.focus();
    await userEvent.tab({ shift: true });
    await userEvent.tab();
    await expect(document.activeElement).toBe(link);
    await expect(getComputedStyle(link).outlineStyle, 'row link').toBe('solid');
  },
};
