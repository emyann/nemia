import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import type { WorkflowStepPage as StepRead } from 'objects';
import { WorkflowStepPage } from './WorkflowStepPage';
import { NO_AGENT, PLACE, REVIEW, StepGround } from '../../../.storybook/fixtures/stepPage';

/** The page of `read` at `width` pixels, its reads seeded so it asks the network nothing. */
const shaped = (args: Parameters<NonNullable<Story['render']>>[0], width: number, read: StepRead = REVIEW) => (
  <StepGround read={read} width={width}>
    <WorkflowStepPage {...args} />
  </StepGround>
);

/** No sideways scroll: nothing runs past the column the page is drawn in, whatever the window around it. */
const fits = (canvasElement: HTMLElement) => {
  const column = canvasElement.querySelector<HTMLElement>('[data-ground]')!;
  return expect(column.scrollWidth, 'nothing runs past the column').toBeLessThanOrEqual(column.clientWidth);
};

/**
 * A workflow's step, read in a factory: its head (the glyph and name, the agent, the graph with the step marked and the flow line), then
 * the tabs kept in the address: Overview, Agent, Skills, MCP, Tools and File. It edits and starts nothing.
 */
const meta: Meta<typeof WorkflowStepPage> = {
  title: 'Pages/WorkflowStepPage',
  component: WorkflowStepPage,
  args: { from: 'repo', workflow: 'build', step: 'review', place: PLACE },
  render: (args) => shaped(args, 1100),
};
export default meta;

type Story = StoryObj<typeof WorkflowStepPage>;

/** Overview: the tab row with its counts, the five layers in order (Read opens one), the checks chain and the keys. */
export const Overview: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    for (const name of ['Overview', 'Agent', 'File', /^Skills\s*8$/, /^MCP\s*2$/, /^Tools\s*5\s*allowed,?\s*58\s*denied$/]) {
      await page.findByRole('tab', { name });
    }
    await expect(
      [...canvasElement.querySelectorAll('[data-layer]')].map((row) => row.getAttribute('data-layer')),
      'the five layers, in order',
    ).toEqual(['instructions', 'custom', 'folder', 'factory', 'policy']);
    await expect(
      [...canvasElement.querySelectorAll('[data-check]')].map((row) => row.getAttribute('data-check')),
      'the checks, in order',
    ).toEqual(['probe', 'parts', 'pictures', 'push', 'local', 'ci']);
    await expect(canvasElement.querySelector('[data-check="ci"] [data-waits]'), 'ci waits on its condition').not.toBeNull();
    await expect(canvasElement.querySelector('[data-checks-policy]')?.textContent).toContain('retries 2');
    await expect(canvasElement.querySelector('[data-key="model"]')?.textContent).toContain('opus');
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
  render: (args) => shaped(args, 1100, { ...REVIEW, hired: 'reviewer' }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByText('Fire');
    await expect(canvasElement.querySelector('[data-step-agent]')?.textContent).toContain('reviewer');
    await waitFor(() => expect(canvasElement.textContent).toContain('the step says sonnet'));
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
    const edge = (verdict: string) =>
      getComputedStyle(canvasElement.querySelector<HTMLElement>(`[data-verdict="${verdict}"] [data-rule]`)!).borderInlineStartColor;
    await expect(edge('allow'), "an allowed rule's edge is not a denied one's").not.toBe(edge('deny'));
    await userEvent.click(page.getByRole('radio', { name: /Denied/ }));
    await waitFor(() => expect(canvasElement.querySelector('[data-verdict="allow"]')).toBeNull());
    await userEvent.click(page.getByRole('radio', { name: /^All\s*\d/ }));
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
    await fits(canvasElement);
  },
};

/** At 360 pixels, Tools: the rules sit in one column and the page does not scroll sideways. */
export const ToolsNarrow: Story = {
  args: { tab: 'tools' },
  render: (args) => shaped(args, 360),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('textbox', { name: 'Filter' });
    await fits(canvasElement);
    const column = canvasElement.querySelector<HTMLElement>('[data-ground]')!.getBoundingClientRect();
    await waitFor(() =>
      expect(
        within(canvasElement).getByRole('tab', { selected: true }).getBoundingClientRect().right,
        'the open tab is scrolled into the row',
      ).toBeLessThanOrEqual(column.right + 1),
    );
  },
};

/** At 360 pixels, Agent: its facts and fence stack, and the page does not scroll sideways. */
export const AgentNarrow: Story = {
  args: { tab: 'agent' },
  render: (args) => shaped(args, 360, { ...REVIEW, hired: 'reviewer' }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('Fire');
    await fits(canvasElement);
  },
};

/** A step whose file names no agent: Agent says so, and Skills, MCP and Tools read the step's own, none. */
export const NoAgent: Story = {
  args: { tab: 'agent' },
  render: (args) => shaped(args, 1100, NO_AGENT),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("This step's file names no agent.");
  },
};
