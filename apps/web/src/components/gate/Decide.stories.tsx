import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Chips, Commands, UnloadedSkills } from './Decide';

/**
 * What Decide marks on a branch's files, a story a state: the files the next agent reads as instructions, each the kit's outlined `Tag`
 * in its hairline, beside those that could make its check pass, outlined in yours; and those alone.
 */
const meta: Meta<typeof Chips> = {
  title: 'Run/Decide/Chips',
  component: Chips,
  args: { agentFacing: [], checkAffecting: [] },
  render: (args) => (
    <div style={{ width: 560, padding: 16 }}>
      <Chips {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof Chips>;

/** Both kinds of file, a long path among them wrapping in its tag. */
export const AgentFacingAndCheckAffecting: Story = {
  args: {
    agentFacing: ['README.md', 'prompts/implementer.md'],
    checkAffecting: ['package.json', 'packages/agent-orchestrator/test/a-test-whose-path-runs-longer-than-its-row-has-room-for.test.ts'],
  },
  play: async ({ canvasElement }) => {
    const marks = within(canvasElement);
    const note = marks.getByText('README.md').closest('[data-slot="tag"]');
    await expect(note).toHaveAttribute('data-chip', 'agent-facing');
    await expect(note).toHaveAttribute('title', 'the next agent reads this');
    const weighed = marks.getByText('package.json').closest('[data-slot="tag"]');
    await expect(weighed).toHaveAttribute('data-chip', 'check-affecting');
    await expect(weighed).toHaveAttribute('title', 'could make its check pass');
    const long = marks.getByText(/a-test-whose-path/).closest('[data-slot="tag"]');
    await expect(long?.getBoundingClientRect().left, "a long path stays in the files' column, beside its label, never under it").toBe(
      weighed?.getBoundingClientRect().left,
    );
    await expect(long?.getBoundingClientRect().right, 'a long path wraps inside the row').toBeLessThanOrEqual(
      canvasElement.querySelector('div')!.getBoundingClientRect().right,
    );
  },
};

/** The files that could make its check pass, and no file an agent reads. */
export const CheckAffectingOnly: Story = {
  args: { checkAffecting: ['packages/x/test/add.test.ts'] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-chip="agent-facing"]').length).toBe(0);
    await expect(canvasElement.querySelectorAll('[data-chip="check-affecting"]').length).toBe(1);
  },
};

/** The brief names a skill that no session of the run loaded: one line, in plain words. */
export const BriefNamesAnUnloadedSkill: StoryObj = {
  render: () => (
    <div style={{ width: 560, padding: 16 }}>
      <UnloadedSkills said="The brief names tsverify, which no session of this run loaded." />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const line = canvasElement.querySelector('[data-unloaded-skills]');
    await expect(line?.textContent).toContain('tsverify');
  },
};

/** The Commands section with no command, at a narrow and a wide width, by whether the run is still in flight. */
const noCommands = (moving: boolean) => (
  <div style={{ display: 'grid', gap: 16, padding: 16 }}>
    {[360, 720].map((width) => (
      <div key={width} data-width={width} style={{ width }}>
        <Commands commands={[]} moving={moving} />
      </div>
    ))}
  </div>
);

/** A run still in flight with no command yet: it says some may come. */
export const NoCommandsInFlight: StoryObj = {
  render: () => noCommands(true),
  play: async ({ canvasElement }) => {
    const said = within(canvasElement).getAllByText('None yet: the run is still moving.');
    await expect(said.length, 'the line at each width').toBe(2);
    await expect(canvasElement.querySelectorAll('[data-no-commands="finished"]').length).toBe(0);
  },
};

/** A finished run with no command: it never says it is still moving, only that nothing is left to decide. */
export const NoCommandsFinished: StoryObj = {
  render: () => noCommands(false),
  play: async ({ canvasElement }) => {
    const said = within(canvasElement).getAllByText('Nothing left to decide.');
    await expect(said.length, 'the line at each width').toBe(2);
    await expect(within(canvasElement).queryByText(/still moving/)).toBeNull();
  },
};
