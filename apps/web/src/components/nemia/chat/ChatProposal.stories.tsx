import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { Proposal } from 'objects';
import { proposalQuery } from '@/lib/api/proposals';
import { ChatProposal } from './ChatProposal';
import { FACTORY, definitionsNow, implementWidened, rulesMoved, seeded, widenedNow } from '../../../../.storybook/fixtures/proposals';

/** The chat's card of `p`, 440 px wide, read from a query client that holds it and the definitions it changes as they stand. */
const drawn = (p: Proposal) => (
  <QueryClientProvider client={seeded([[proposalQuery(FACTORY, p.metadata.name).queryKey, p], ...definitionsNow, ...widenedNow])}>
    <div style={{ width: 440 }}>
      <ChatProposal factory={FACTORY} name={p.metadata.name} />
    </div>
  </QueryClientProvider>
);

/**
 * A proposal under her words, in the proposal page's own part at 440 px (`4-narrow-chat`): the title at most three lines, each object
 * folded, Approve and Decline or Propose undo, and a link to the whole diff, with no diff of its own.
 */
const meta: Meta<typeof ChatProposal> = {
  title: 'Factory/ChatProposal',
  component: ChatProposal,
  args: { factory: FACTORY, name: 'person-w14y1' },
};
export default meta;

type Story = StoryObj<typeof ChatProposal>;

/** Waiting and widening access: its widening objects open, Approve and Decline. */
export const WaitingWidens: Story = {
  render: (args) => drawn(implementWidened(args.name)),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-diff]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-widens]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-title]')?.className).toContain('line-clamp-3');
    await expect(canvasElement.querySelector('[data-proposal-whole]')?.getAttribute('href')).toBe(
      `/factories/${FACTORY}/proposals/person-w14y1`,
    );
    await expect(canvasElement.querySelector('[data-proposal-approve]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-folds] svg[data-glyph]')).not.toBeNull();
  },
};

/** Applied: Propose undo in place of a judgement. */
export const Applied: Story = {
  args: { name: 'person-dplyg' },
  render: (args) => drawn(rulesMoved(args.name)),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposal-undo]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-approve], [data-proposal-decline]')).toBeNull();
  },
};
