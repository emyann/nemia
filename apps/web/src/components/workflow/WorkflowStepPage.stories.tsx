import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { WorkflowStepPage as StepRead } from 'objects';
import { storeQuery } from '@/lib/api/store';
import { stepQuery, workflowQuery } from '@/lib/api/workflows';
import { WorkflowStepPage } from './WorkflowStepPage';
import { skippedHeadings } from '../../../.storybook/play';
import { yourStore } from '../../../.storybook/fixtures/agents';
import { BUILD } from '../../../.storybook/fixtures/workflows';
import { SIGNED_OFF } from '../../../.storybook/fixtures/files';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';

/** The step `review` of the workflow `build`, read in the stories' factory: the api's answer, as its read decodes it. */
const REVIEW: StepRead = {
  workflow: 'build',
  from: 'repo',
  dir: '/src/shop/flows/build',
  step: 'review',
  body: 'Read the change against its plan, and pass it or ask for another round.',
  source: '---\nkind: step\nagent: reviewer\n---\nRead the change against its plan, and pass it or ask for another round.\n',
  keys: [
    { key: 'agent', value: 'reviewer', meaning: 'what is attached to this node to do its work' },
    { key: 'after', value: 'implement', meaning: 'the steps that must finish first' },
  ],
  agentSkills: null,
  factory: FACTORY,
  layers: {
    agent: 'You review a change.',
    instructions: '## Your role\n\nYou read a change.\n\n### What you refuse\n\nA weakened test.',
    custom: '### Mine\n\nBe terse.',
    factory: null,
    agentSkills: [],
    policy: '### true — on GitHub\n\nRead the change against its plan.\n\n#### Either way\n\nSay why.',
    addedSkills: [],
    fence: [],
    task: null,
    via: 'prompt',
  },
  hired: null,
  hiredIn: [],
  hiring: { refused: null, agents: [{ name: 'reviewer', description: 'Reads a change, and passes it or asks for another.' }] },
  skillsFrom: [],
  recentRuns: [],
};

/** Where the page is read: the stories' factory, on the repository it names. */
const PLACE = { factory: FACTORY };

/**
 * A workflow's step, read in a factory: its trail in its head (the factory, its workflows, the workflow and the step), its agent, what a
 * run of it will be told, and its file. Its reads are seeded under the keys the page asks them by (`stepQuery`, and `storeQuery` for
 * your workflows' folder), so it asks the network nothing.
 */
const meta: Meta<typeof WorkflowStepPage> = {
  title: 'Pages/WorkflowStepPage',
  component: WorkflowStepPage,
  args: { from: 'repo', workflow: 'build', step: 'review', place: PLACE },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [stepQuery('repo', 'build', 'review', PLACE).queryKey, REVIEW],
        [
          workflowQuery('repo', 'build', PLACE).queryKey,
          {
            ...BUILD,
            steps: BUILD.steps.map((one) => (one.name === 'review' ? { ...one, output: SIGNED_OFF } : one)),
            nodes: [{ name: 'review', keys: { kind: 'step', agent: 'reviewer' } }],
          },
        ],
        [storeQuery.queryKey, yourStore],
      ])}
    >
      <WorkflowStepPage {...args} />
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof WorkflowStepPage>;

/** The step's page: its trail ends at the step, and its workflow's level leads up to the workflow's page. */
export const InAFactory: Story = {
  play: async ({ canvasElement }) => {
    const trail = await within(canvasElement).findByRole('navigation', { name: 'Where you are' });
    await waitFor(() =>
      expect(
        within(trail)
          .getAllByRole('listitem')
          .map((level) => level.textContent),
      ).toEqual([FACTORY, 'Workflows', 'build', 'review']),
    );
    await userEvent.click(within(trail).getByRole('link', { name: 'build' }));
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-story-ground]')?.getAttribute('data-at')).toBe(
        `/factories/${FACTORY}/workflows/repo/build`,
      ),
    );
  },
};

/**
 * What a run of the step will be told, its agent's words opened: each layer an h2 straight under the page's h1, the words of each an h3
 * whatever depth they write their headings at, so axe's `heading-order` holds the page.
 */
export const ToldInOrder: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(await within(canvasElement).findByText('Read them'));
    const fold = canvasElement.querySelector('[data-will-be-told]')!;
    await expect(fold.querySelector('[data-layer="policy"] h2')?.textContent, 'each layer an h2').toBe("5. The step's policy");
    await expect(fold.querySelector('[data-layer="instructions"] [data-markdown] h3')?.textContent, 'its `##` one under').toBe('Your role');
    await expect(skippedHeadings(canvasElement), 'no level skipped').toEqual([]);
  },
};

/** The step's file gains what it signs off with: the agent's field, then the step's, a rule between, each declarer linked to its file. */
export const SignsOffWith: Story = {
  play: async ({ canvasElement }) => {
    const table = await within(canvasElement).findByRole('table', { name: 'Signs off with' });
    const fields = [...table.querySelectorAll('[data-field]')].map((field) => field.textContent);
    await expect(fields).toEqual(['notes', 'again']);
    await expect(table.querySelectorAll('[data-signs-row][data-ruled]')).toHaveLength(1);
    await expect(table.querySelector('[data-file-link="reviewer.schema.json"]')).toHaveAttribute(
      'href',
      expect.stringContaining('file=reviewer.schema.json'),
    );
  },
};

/** The same at 360 px: each row stacks its field, its type, its words and its declarer, and nothing runs past the column. */
export const SignsOffWithNarrow: Story = {
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('table', { name: 'Signs off with' });
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
