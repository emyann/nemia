import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CutFrame } from '@/components/look';
import { ProposalListRow, WaitingProposal } from './ProposalListRow';
import { FACTORY, LIST_ZONE, LISTED, listed } from '../../../.storybook/fixtures/proposals';

/** The owner's proposal that waits, and the rows a day holds, as the list draws each. */
const [WAITING, APPLIED, FROM_A_RUN, , DECLINED] = [LISTED[0], LISTED[1], LISTED[2], LISTED[3], LISTED[4]];
const FAILED = LISTED[6];

/** A row of the list inside the frame of its day. */
const row = (proposal: NonNullable<typeof APPLIED>) => (
  <div style={{ width: 900 }}>
    <CutFrame>
      <ul>
        <ProposalListRow factory={FACTORY} proposal={proposal} timeZone={LIST_ZONE} />
      </ul>
    </CutFrame>
  </div>
);

/**
 * A proposal in the factory's Proposals list: a row of a day, one story a case (applied by the owner, proposed by an agent from a run's
 * step, declined with nobody recorded, declined by a user, failed with its message), and the yellow frame of one that waits.
 */
const meta: Meta<typeof ProposalListRow> = { title: 'Factory/ProposalListRow', component: ProposalListRow };
export default meta;

type Story = StoryObj<typeof ProposalListRow>;

/** Proposed and approved by the owner, with the chips of three objects and their counts. */
export const Applied: Story = {
  render: () => row(APPLIED!),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-object-chip]')).toHaveLength(3);
    await expect(canvasElement.querySelector('[data-judged="approved"]')?.textContent).toContain('owner');
  },
};

/** Proposed by the agent grace from the `implement` step of a run: the step links to that run's step page. */
export const ProposedByAnAgentFromARun: Story = {
  render: () => row(FROM_A_RUN!),
  play: async ({ canvasElement }) => {
    const step = canvasElement.querySelector('[data-proposed-by] a');
    await expect(step?.textContent).toBe('implement');
    await expect(step?.getAttribute('href')).toBe(`/factories/${FACTORY}/runs/board-a-story-r2d2/steps/implement`);
    await expect(canvasElement.querySelector('[data-actor="agent"]')).not.toBeNull();
  },
};

/** Declined on an old record that names nobody who declined it. */
export const DeclinedNotRecorded: Story = {
  render: () => row(DECLINED!),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-judged="declined"]')?.textContent).toContain('not recorded');
  },
};

/** Declined by a user, named. */
export const DeclinedByAUser: Story = {
  render: () =>
    row(
      listed(
        'person-d1',
        'declined',
        '2026-12-05T10:00:00.000Z',
        'Hire a reviewer into plan.',
        [{ kind: 'Hire', name: 'build.plan', verb: 'create' }],
        {
          declinedBy: { user: 'ada', at: '2026-12-05T11:00:00.000Z' },
        },
      ),
    ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-judged="declined"]')?.textContent).toContain('ada');
  },
};

/** Failed: the machinery's message under the title. */
export const Failed: Story = {
  render: () => row(FAILED!),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-message]')?.textContent).toContain('propose it again');
  },
};

/** Waiting on the person: the yellow frame, its Review the filled button. */
export const Waiting: Story = {
  render: () => (
    <ul style={{ width: 840 }}>
      <WaitingProposal factory={FACTORY} proposal={WAITING!} filled timeZone={LIST_ZONE} />
    </ul>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-cut-button]')).toHaveLength(1);
    await expect(canvasElement.textContent).toContain('Proposed by owner at 4:11 PM, 27 Nov');
  },
};
