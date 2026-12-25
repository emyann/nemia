import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { agentQuery } from '@/lib/api/agents';
import { keyFormQuery } from '@/lib/api/builder';
import { HIRED, PAPER } from '../../../.storybook/fixtures/files';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { atRest } from '../../../.storybook/play';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { keyForm } from '../../../.storybook/fixtures/reviewer';
import { scales } from '../../../.storybook/scales';
import { WorkflowFiles } from './WorkflowFiles';

const PLACE = { factory: FACTORY, repo: '/work/nemia' };

/** A workflow's Files tab, one story a file that is open: the folder's tree beside it, read in the stories' factory. */
const meta: Meta<typeof WorkflowFiles> = {
  title: 'Pages/WorkflowFiles',
  component: WorkflowFiles,
  args: { workflow: PAPER, place: PLACE, asked: {} },
  render: (args) => (
    <QueryClientProvider client={seeded([...scales, [agentQuery('repo', 'reviewer', PLACE).queryKey, HIRED]])}>
      <div className="@container/page" style={{ width: 1100 }}>
        <WorkflowFiles {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** WORKFLOW.md opens first where the address names no file: its keys, then its body, and no node marked on the map. */
export const Page: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('region', { name: 'WORKFLOW.md' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-tile][aria-pressed="true"]')).toBeNull();
    atRest();
  },
};

/** A step's file under what the factory gives it: the model its agent runs on, its effort with its level, and its context. */
export const StepInItsFactory: Story = {
  args: {
    workflow: {
      ...PAPER,
      steps: PAPER.steps.map((step) =>
        step.name === 'check' ? { ...step, spec: { ...step.spec, model: 'sonnet', effort: 'high', context: 200_000 } } : step,
      ),
    },
    asked: { file: 'check.md' },
  },
  play: async ({ canvasElement }) => {
    const given = within(canvasElement).getByRole('region', { name: 'In this factory' });
    await expect(within(given).getByText(/^sonnet/)).toHaveTextContent('sonnet · high · 200k (from reviewer)');
    await expect(within(given).getByRole('img', { name: '3 of 5' }), 'the effort has its level').toBeVisible();
    atRest();
  },
};

/** A schema file says in one line which closeout it joins. */
export const Schema: Story = {
  args: { asked: { file: 'check.schema.json' } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-joins]')).toHaveTextContent('Joins the closeout of check.');
    await expect(canvasElement.querySelectorAll('[data-signs-row]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-signs-row="again"] [data-file-link]')).toHaveTextContent('check.schema.json');
    atRest();
  },
};

/** A file two steps use is listed under each; the copy the address names, under `check`, is the one that is open. */
export const UsedTwice: Story = {
  args: {
    workflow: {
      ...PAPER,
      nodes: PAPER.nodes.map((node) => (node.name === 'draft' ? { ...node, keys: { ...node.keys, output: 'check.schema.json' } } : node)),
    },
    asked: { file: 'check.schema.json', under: 'check' },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-file-row="check.md>check.schema.json"]')).toHaveAttribute('aria-selected', 'true');
    await expect(canvasElement.querySelector('[data-file-row="draft.md>check.schema.json"]')).not.toHaveAttribute('aria-selected', 'true');
    atRest();
  },
};

/** The hired agent's own file, its read refused: the page says so in the file's place. */
export const AgentUnread: Story = {
  tags: ['network'],
  args: { asked: { file: 'reviewer.md', agent: 'reviewer' } },
  parameters: { msw: [http.get('/api/*', () => HttpResponse.json(refusal(500, 'the folder could not be listed'), { status: 500 }))] },
  render: (args) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(keyFormQuery.queryKey, keyForm);
    return (
      <QueryClientProvider client={client}>
        <div className="@container/page" style={{ width: 1100 }}>
          <WorkflowFiles {...args} />
        </div>
      </QueryClientProvider>
    );
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText(/could not be listed/)).toBeVisible());
    await expect(within(canvasElement).queryByText(/^Reading/)).toBeNull();
  },
};
