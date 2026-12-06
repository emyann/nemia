import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { Proposal } from 'objects';
import { ProposalDiff } from './ProposalDiff';
import { FACTORY, definitionsNow, hireMade, hireRemoved, proposal, reviewGrown, seeded } from '../../../.storybook/fixtures/proposals';

/** The diff of `p`'s first change, the definitions it changes seeded as they stand unless `unread`. */
const drawn = (p: Proposal, unread = false) => {
  const change = p.status.changes[0];
  return (
    <QueryClientProvider client={seeded(unread ? [] : definitionsNow)}>
      <div style={{ width: 520 }}>{change && <ProposalDiff factory={FACTORY} proposal={p} change={change} />}</div>
    </QueryClientProvider>
  );
};

/** The lines of each kind the diff draws. */
const linesOf = (canvasElement: HTMLElement, kind: string) => canvasElement.querySelectorAll(`[data-line="${kind}"]`).length;

/**
 * What a proposal changes in one definition, under the line its card gives it: a workflow's two fields changed, against it as it stands,
 * the step's body line by line with its context; a hire made, all added and edged as it widens access; a hire removed, all removed; and the
 * definition as it stands still out.
 */
const meta: Meta<typeof ProposalDiff> = {
  title: 'Factory/ProposalDiff',
  component: ProposalDiff,
};
export default meta;

type Story = StoryObj<typeof ProposalDiff>;

/** build's review step grown by a paragraph and its implement step's model changed: each under its path. */
export const Changed: Story = {
  render: () => drawn(reviewGrown('grace-m2ml8', 'waiting')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-diff-field]').length).toBe(2);
    await expect(linesOf(canvasElement, 'hunk')).toBe(1);
  },
};

/** A hire the proposal makes: every field added, edged in yours as it widens access while it waits. */
export const Made: Story = {
  render: () => drawn(hireMade('nemia-m4d3h')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-diff-widens]')).not.toBeNull();
    await expect(linesOf(canvasElement, 'added')).toBe(3);
    await expect(linesOf(canvasElement, 'removed') + linesOf(canvasElement, 'context')).toBe(0);
  },
};

/** A hire the proposal removes: every field it held removed. */
export const Removed: Story = {
  render: () => drawn(hireRemoved('nemia-r3m0v')),
  play: async ({ canvasElement }) => {
    await expect(linesOf(canvasElement, 'removed')).toBe(2);
    await expect(linesOf(canvasElement, 'added')).toBe(0);
  },
};

/** The hire as it stands still out: the shape of a field's diff. */
export const Reading: Story = {
  render: () => drawn(proposal('nemia-k3p9q', 'waiting'), true),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-diff-reading]')).not.toBeNull();
  },
};
