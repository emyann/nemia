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

/** The Commands section with no command, at `width`, by whether the run is still in flight. */
const noCommands = (moving: boolean, width: number) => (
  <div style={{ width, padding: 16 }}>
    <Commands commands={[]} moving={moving} />
  </div>
);

/** What a finished run's Commands say: that nothing is left to decide, never that it is still moving. */
const saysFinished = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await expect(within(canvasElement).getByText('Nothing left to decide.')).toBeVisible();
  await expect(within(canvasElement).queryByText(/still moving/)).toBeNull();
};

/** What a run in flight's Commands say: none yet, as it is still moving. */
const saysMoving = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await expect(within(canvasElement).getByText('None yet: the run is still moving.')).toBeVisible();
  await expect(canvasElement.querySelectorAll('[data-no-commands="finished"]').length).toBe(0);
};

/** A run still in flight with no command yet, in a narrow column: it says some may come. */
export const NoCommandsInFlightNarrow: StoryObj = { render: () => noCommands(true, 360), play: saysMoving };

/** The same, wide. */
export const NoCommandsInFlightWide: StoryObj = { render: () => noCommands(true, 960), play: saysMoving };

/** A finished run with no command, in a narrow column: nothing is left to decide. */
export const NoCommandsFinishedNarrow: StoryObj = { render: () => noCommands(false, 360), play: saysFinished };

/** The same, wide. */
export const NoCommandsFinishedWide: StoryObj = { render: () => noCommands(false, 960), play: saysFinished };
