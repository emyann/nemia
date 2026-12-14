import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import type { WorkflowStepPage as StepRead } from 'objects';
import { agentQuery } from '@/lib/api/agents';
import { storeQuery } from '@/lib/api/store';
import { stepQuery, workflowQuery } from '@/lib/api/workflows';
import { WorkflowStepPage } from './WorkflowStepPage';
import { yourStore } from '../../../.storybook/fixtures/agents';
import { BUILD } from '../../../.storybook/fixtures/workflows';
import { SIGNED_OFF } from '../../../.storybook/fixtures/files';
import { reviewer } from '../../../.storybook/fixtures/reviewer';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';

/** The rules of one verdict for a tool: `count` of them, each scoped by a word and a number. */
const scoped = (verdict: 'allow' | 'deny', tool: string, word: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    rule: `${tool}(${word} ${i} *)`,
    verdict,
    tool,
    kind: 'scoped' as const,
    scope: `${word} ${i} *`,
  }));

/** A tool allowed or denied whole. */
const whole = (verdict: 'allow' | 'deny', tool: string) => ({ rule: tool, verdict, tool, kind: 'whole' as const, scope: null });

/** The step's own fence: five rules allowed, fifty-eight denied, over Bash, WebFetch and the whole tools. */
const OWN_RULES = [
  whole('allow', 'Read'),
  whole('allow', 'Grep'),
  whole('allow', 'Glob'),
  ...scoped('allow', 'Bash', 'git log', 2),
  ...scoped('deny', 'Bash', 'git push', 40),
  ...scoped('deny', 'WebFetch', 'domain:example', 15),
  whole('deny', 'Agent'),
  whole('deny', 'NotebookEdit'),
  whole('deny', 'Write'),
];

/** The agent's own fence: forty-five rules denied. */
const AGENT_RULES = scoped('deny', 'Bash', 'git commit', 45);

/** The step `review` of the workflow `build`, read in the stories' factory: the api's answer, as its read decodes it. */
const REVIEW: StepRead = {
  workflow: 'build',
  from: 'repo',
  dir: '/src/shop/flows/build',
  step: 'review',
  body: 'Read the change against its plan, and pass it or ask for another round.',
  source:
    '---\nkind: step\nagent: reviewer\nmodel: claude-sonnet-5-5\n---\nRead the change against its plan, and pass it or ask for another round.\n',
  keys: [
    { key: 'agent', value: 'reviewer', meaning: 'what is attached to this node to do its work' },
    { key: 'model', value: 'claude-sonnet-5-5', meaning: 'the model the session runs' },
  ],
  agentSkills: null,
  factory: FACTORY,
  layers: {
    agent: 'reviewer',
    instructions: '## Your role\n\nYou read a change.\n\n### What you refuse\n\nA weakened test.',
    custom: 'Be terse.',
    factory: null,
    agentSkills: ['review-a-change'],
    policy: 'Read the change against its plan.\n\nSay why.',
    addedSkills: [],
    fence: [],
    task: null,
    via: 'prompt',
  },
  hired: null,
  hiredIn: [],
  hiring: { refused: null, agents: [{ name: 'reviewer', description: 'Reads a change, and passes it or asks for another.' }] },
  shares: {
    agent: {
      skills: [{ name: 'review-a-change', from: 'factory', foundIn: null, description: 'How to review a change.' }],
      mcp: [],
      rules: AGENT_RULES,
    },
    step: {
      skills: Array.from({ length: 8 }, (_, i) => ({
        name: `skill-${i + 1}`,
        from: null,
        foundIn: `/src/shop/.claude/skills/skill-${i + 1}`,
        description: null,
      })),
      mcp: ['playwright', 'github'],
      rules: OWN_RULES,
    },
  },
  layerWords: [
    { layer: 'instructions', words: 412 },
    { layer: 'custom', words: 2 },
    { layer: 'folder', words: null },
    { layer: 'factory', words: 0 },
    { layer: 'policy', words: 8 },
  ],
  settings: [
    { key: 'model', value: 'claude-sonnet-5-5', from: 'step', agentValue: 'claude-opus-5-5' },
    { key: 'effort', value: 'high', from: 'agent', agentValue: null },
  ],
  checks: {
    chain: ['probe', 'parts', 'pictures', 'push', 'local', 'ci'].map((name, i) => ({
      name,
      condition: name === 'ci' ? 'ci' : null,
      after: i === 0 ? [] : [['probe', 'parts', 'pictures', 'push', 'local'][i - 1] ?? ''],
    })),
    retries: 2,
    failurePolicy: [{ action: 'FailStep', operator: 'In', codes: [78] }],
  },
  recentRuns: [{ id: 'run-1', brief: 'Add a cache', createdAt: '2026-12-01T10:00:00Z', factory: FACTORY, filed: true }],
};

/** A step whose file names no agent: its own words, nothing of an agent's. */
const NO_AGENT: StepRead = {
  ...REVIEW,
  keys: [],
  layers: { ...REVIEW.layers, agent: null, instructions: null, custom: null, agentSkills: [] },
  shares: { agent: null, step: { skills: [], mcp: [], rules: [] } },
  settings: [],
  checks: { chain: [], retries: null, failurePolicy: [] },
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

/** The page's column at `width` pixels, as the frame's main is: its parts lay out by the room it has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/** The page of `read` at `width` pixels, its reads seeded under the keys the page asks them by, so it asks the network nothing. */
const shaped = (args: Parameters<NonNullable<Story['render']>>[0], width: number, read: StepRead = REVIEW) => (
  <QueryClientProvider
    client={seeded([
      [stepQuery('repo', 'build', 'review', PLACE).queryKey, read],
      [
        workflowQuery('repo', 'build', PLACE).queryKey,
        {
          ...BUILD,
          steps: BUILD.steps.map((one) => (one.name === 'review' ? { ...one, output: REVIEW_SIGNED_OFF } : one)),
          nodes: [{ name: 'review', keys: { kind: 'step', agent: 'reviewer' } }],
        },
      ],
      [agentQuery('repo', 'reviewer', PLACE).queryKey, reviewer],
      [storeQuery.queryKey, yourStore],
    ])}
  >
    {column(width, <WorkflowStepPage {...args} />)}
  </QueryClientProvider>
);

/** No sideways scroll: nothing runs past the window. */
const fits = () =>
  expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(document.documentElement.clientWidth);

/**
 * A workflow's step, read in a factory: its head (the glyph and name, the agent, the graph with the step marked and the flow line), then
 * the tabs kept in the address: Overview, Agent, Skills, MCP, Tools and File. It edits and starts nothing.
 */
const meta: Meta<typeof WorkflowStepPage> = {
  title: 'Pages/WorkflowStepPage',
  component: WorkflowStepPage,
  args: { from: 'repo', workflow: 'build', step: 'review', place: PLACE },
  render: (args) => shaped(args, 1280),
};
export default meta;

type Story = StoryObj<typeof WorkflowStepPage>;

/** Overview: the tab row with its counts, the five layers in order (Read opens one), the checks chain and the keys. */
export const Overview: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await waitFor(() =>
      expect(page.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label') ?? tab.textContent)).toEqual([
        'Overview',
        'Agent',
        'Skills, 8',
        'MCP, 2',
        'Tools, 5 allowed, 58 denied',
        'File',
      ]),
    );
    await expect(
      [...canvasElement.querySelectorAll('[data-layer]')].map((row) => row.getAttribute('data-layer')),
      'the five layers, in order',
    ).toEqual(['instructions', 'custom', 'folder', 'factory', 'policy']);
    await expect(
      [...canvasElement.querySelectorAll('[data-check]')].map((row) => row.getAttribute('data-check')),
      'the checks, in order',
    ).toEqual(['probe', 'parts', 'pictures', 'push', 'local', 'ci']);
    await expect(canvasElement.querySelector('[data-check="ci"]')?.textContent).toContain('⧗');
    await expect(canvasElement.querySelector('[data-checks-policy]')?.textContent).toContain('retries 2');
    await expect(canvasElement.querySelector('[data-key="model"]')?.textContent).toContain('claude-opus-5-5');
    await userEvent.click(page.getByRole('button', { name: "Read The step's policy" }));
    const dialog = await within(document.body).findByRole('dialog');
    await expect(dialog.textContent).toContain('Say why.');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
  },
};

/** Agent: the agent as hired, the step's override beside its model, the agent's skill, its instructions and its fence; Fire beside it. */
export const Agent: Story = {
  args: { tab: 'agent' },
  render: (args) => shaped(args, 1280, { ...REVIEW, hired: 'reviewer' }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByText('Fire');
    await expect(canvasElement.querySelector('[data-step-agent]')?.textContent).toContain('reviewer');
    await waitFor(() => expect(canvasElement.textContent).toContain('the step says claude-sonnet-5-5'));
    await expect(canvasElement.querySelectorAll('[data-skill]').length, "the agent's one skill").toBe(1);
    await expect(canvasElement.querySelectorAll('[data-verdict="deny"] li').length, "the agent's fence").toBe(45);
  },
};

/** Tools: the step's own rules in Allowed and Denied, by tool; Denied hides the allowed, and typing Bash keeps the Bash groups. */
export const Tools: Story = {
  args: { tab: 'tools' },
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-verdict]').length).toBe(2);
    await expect(canvasElement.querySelector('[data-verdict="allow"] [data-rule]')?.className).toContain('border-diff-added-mark');
    await expect(canvasElement.querySelector('[data-verdict="deny"] [data-rule]')?.className).toContain('border-diff-removed-mark');
    await userEvent.click(page.getByRole('radio', { name: /Denied/ }));
    await waitFor(() => expect(canvasElement.querySelector('[data-verdict="allow"]')).toBeNull());
    await userEvent.click(page.getByRole('radio', { name: /All/ }));
    await userEvent.type(page.getByRole('textbox', { name: 'Filter' }), 'BASH');
    await waitFor(() =>
      expect([...new Set([...canvasElement.querySelectorAll('[data-tool]')].map((group) => group.getAttribute('data-tool')))]).toEqual([
        'Bash',
      ]),
    );
  },
};

/** File: the step's file, read-only. */
export const File: Story = {
  args: { tab: 'file' },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('review.md');
  },
};

/** At 360 pixels, Overview: the head, the Told rows and the keys stack, and the page does not scroll sideways. */
export const OverviewNarrow: Story = {
  render: (args) => shaped(args, 360),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findAllByRole('tab');
    await fits();
  },
};

/** At 360 pixels, Tools: the rules sit in one column and the page does not scroll sideways. */
export const ToolsNarrow: Story = {
  args: { tab: 'tools' },
  render: (args) => shaped(args, 360),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('textbox', { name: 'Filter' });
    await fits();
  },
};

/** At 360 pixels, Agent: its facts and fence stack, and the page does not scroll sideways. */
export const AgentNarrow: Story = {
  args: { tab: 'agent' },
  render: (args) => shaped(args, 360, { ...REVIEW, hired: 'reviewer' }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('Fire');
    await fits();
  },
};

/** A step whose file names no agent: Agent says so, and Skills, MCP and Tools read the step's own, none. */
export const NoAgent: Story = {
  args: { tab: 'agent' },
  render: (args) => shaped(args, 1280, NO_AGENT),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("This step's file names no agent.");
  },
};
