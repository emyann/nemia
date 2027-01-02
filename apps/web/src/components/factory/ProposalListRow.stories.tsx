import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CutFrame } from '@/components/look';
import { ProposalListRow, WaitingProposal } from './ProposalListRow';
import { FACTORY, LIST_ZONE, LISTED, listed } from '../../../.storybook/fixtures/proposals';

/** The owner's proposal that waits, and the rows a day holds, as the list draws each. */
const [WAITING, APPLIED, FROM_A_RUN, , DECLINED] = [LISTED[0], LISTED[1], LISTED[2], LISTED[3], LISTED[4]];
const FAILED = LISTED[6];

/** What a story draws: a proposal of the list, where and how wide it is drawn, and whether its Review is filled (a waiting frame's). */
type Args = ComponentProps<typeof ProposalListRow> & { filled?: boolean; width?: number };

/** A row of the list inside the frame of its day. */
const row = (args: Args) => (
  <div data-holder style={{ width: args.width ?? 900, maxWidth: '100%' }}>
    <CutFrame>
      <ul>
        <ProposalListRow factory={args.factory} proposal={args.proposal} timeZone={args.timeZone} />
      </ul>
    </CutFrame>
  </div>
);

/**
 * A proposal in the factory's Proposals list: a row of a day, one story a case (applied by the owner, with no message line, proposed by an
 * agent from a run's step, declined with nobody recorded, declined by a user with a muted message, stale with a muted message, failed
 * with its message in the error colour), and the yellow frame of one that waits.
 */
const meta: Meta<Args> = {
  title: 'Factory/ProposalListRow',
  component: ProposalListRow,
  args: { factory: FACTORY, proposal: APPLIED, timeZone: LIST_ZONE },
  render: (args) => row(args),
};
export default meta;

type Story = StoryObj<Args>;

/**
 * That the row's message is drawn in the colour of `toned`: a probe with that class beside it computes the same colour.
 * @param canvasElement The story's canvas.
 * @param toned The colour class the message's colour is compared against.
 */
async function expectTone(canvasElement: HTMLElement, toned: string) {
  const message = canvasElement.querySelector('[data-proposal-message]');
  if (message === null) throw new Error('the row draws no message: give the story a proposal with one');
  const probe = document.createElement('span');
  probe.className = toned;
  canvasElement.append(probe);
  try {
    await expect(getComputedStyle(message).color).toBe(getComputedStyle(probe).color);
  } finally {
    probe.remove();
  }
}

/** Proposed and approved by the owner, with the chips of three objects and their counts; its message is not drawn, its tag says it. */
export const Applied: Story = {
  args: { proposal: { ...APPLIED, status: { ...APPLIED.status, message: 'applied as a new revision.' } } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-message]')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-object-chip]')).toHaveLength(3);
    await expect(canvasElement.querySelector('[data-judged="approved"]')?.textContent).toContain('owner');
    await expect(canvasElement.querySelector('[data-decided="own"]')).toHaveTextContent('own decision');
  },
};

/** Proposed by the agent grace from the `implement` step of a run: the step links to that run's step page. */
export const ProposedByAnAgentFromARun: Story = {
  args: { proposal: FROM_A_RUN },
  play: async ({ canvasElement }) => {
    const step = canvasElement.querySelector('[data-proposed-by] a');
    await expect(step?.textContent).toBe('implement');
    await expect(step?.getAttribute('href')).toBe(`/factories/${FACTORY}/runs/board-a-story-r2d2/steps/implement`);
    await expect(canvasElement.querySelector('[data-actor="agent"]')).not.toBeNull();
    const labels = [...canvasElement.querySelectorAll('[data-who-label]')].map((label) => Math.round(label.getBoundingClientRect().left));
    await expect(labels).toHaveLength(2);
    await expect(new Set(labels).size).toBe(1);
  },
};

/** Declined on an old record that names nobody who declined it. */
export const DeclinedNotRecorded: Story = {
  args: { proposal: DECLINED },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-judged="declined"]')?.textContent).toContain('not recorded');
    await expect(canvasElement.querySelector('[data-decided]')).toBeNull();
  },
};

/** Declined by a user, named, on another's word, their words under the title in place of the machinery's sentence. */
export const DeclinedByAUser: Story = {
  args: {
    proposal: listed(
      'person-d1',
      'declined',
      '2026-12-05T10:00:00.000Z',
      'Hire a reviewer into plan.',
      [{ kind: 'Hire', name: 'build.plan', verb: 'create' }],
      {
        declinedBy: {
          user: 'sam',
          at: '2026-12-05T11:00:00.000Z',
          message: 'The plan step already has a reviewer.',
          decided: { how: 'relayed', of: 'ann' },
        },
        message: 'it was declined.',
      },
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-judged="declined"]')?.textContent).toContain('sam');
    await expect(canvasElement.querySelector('[data-decided="relayed"]')).toHaveTextContent("on ann's word");
    await expect(canvasElement.querySelector('[data-proposal-message]')).toHaveTextContent('The plan step already has a reviewer.');
    await expectTone(canvasElement, 'text-on-surface-variant');
  },
};

/** The same row in a phone's column: one line under another, and nothing runs past it. */
export const DeclinedByAUserNarrow: Story = {
  args: { ...DeclinedByAUser.args, width: 328 },
  play: async ({ canvasElement }) => {
    const holder = canvasElement.querySelector('[data-holder]')!;
    await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
    const held = canvasElement.querySelector('[data-decided]')!.getBoundingClientRect();
    await expect(held.right).toBeLessThanOrEqual(holder.getBoundingClientRect().right);
  },
};

/** Stale: the machinery's message under the title, muted. */
export const Stale: Story = {
  args: {
    proposal: listed(
      'person-st4l1',
      'stale',
      '2026-12-02T09:00:00.000Z',
      'Hire a reviewer into plan.',
      [{ kind: 'Hire', name: 'build.plan', verb: 'create' }],
      { message: 'build moved since it was proposed.' },
    ),
  },
  play: async ({ canvasElement }) => {
    await expectTone(canvasElement, 'text-on-surface-variant');
  },
};

/** Failed: the machinery's message under the title, in the error colour. */
export const Failed: Story = {
  args: { proposal: FAILED },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-message]')?.textContent).toContain('propose it again');
    await expectTone(canvasElement, 'text-error');
  },
};

/** Waiting on the person: the yellow frame, its Review the filled button. */
export const Waiting: Story = {
  args: { proposal: WAITING, filled: true },
  render: (args) => (
    <ul style={{ width: 840 }}>
      <WaitingProposal factory={args.factory} proposal={args.proposal} filled={args.filled === true} timeZone={args.timeZone} />
    </ul>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-cut-button]')).toHaveLength(1);
    await expect(canvasElement.textContent).toContain('Proposed by owner at 3:11 PM, 27 Nov');
  },
};
