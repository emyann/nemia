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
  shares: { agent: null, step: { skills: [], mcp: [], rules: [] } },
  layerWords: [
    { layer: 'instructions', words: 0 },
    { layer: 'custom', words: 0 },
    { layer: 'folder', words: null },
    { layer: 'factory', words: 0 },
    { layer: 'policy', words: 0 },
  ],
  settings: [],
  recentRuns: [],
};

/** What `review` signs off with: the reviewer's field, then the one `review`'s own schema adds. */
const REVIEW_SIGNED_OFF = {
  ...SIGNED_OFF,
  file: 'review.schema.json',
  owners: { ...SIGNED_OFF.owners, again: { by: 'step' as const, name: 'review', file: 'review.schema.json' } },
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
            steps: BUILD.steps.map((one) => (one.name === 'review' ? { ...one, output: REVIEW_SIGNED_OFF } : one)),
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
