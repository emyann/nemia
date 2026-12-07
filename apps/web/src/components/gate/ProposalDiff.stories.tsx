import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { Proposal, ProposalChange } from 'objects';
import { useProposalFields } from '@/lib/useProposalFields';
import { ProposalDiff } from './ProposalDiff';
import {
  FACTORY,
  definitionsNow,
  hireMade,
  hireRemoved,
  proposal,
  reviewGrown,
  rulesEdited,
  toolsChanged,
  seeded,
} from '../../../.storybook/fixtures/proposals';

/** A story's args: the proposal and its first change. */
const argsOf = (p: Proposal) => ({ factory: FACTORY, proposal: p, change: p.status.changes[0] });

/** The diff of one change of a proposal, read as its page reads it (`useProposalFields`). */
function Diff({ factory, proposal, change }: { factory: string; proposal: Proposal; change: ProposalChange }) {
  const entry = useProposalFields(factory, proposal).find((e) => e.change.resource === change.resource && e.change.name === change.name);
  return entry ? <ProposalDiff proposal={proposal} entry={entry} /> : null;
}

/** The diff `args` asks for, the definitions it changes seeded as they stand unless `unread`. */
const drawn = (args: { factory: string; proposal: Proposal; change: ProposalChange }, unread = false) => (
  <QueryClientProvider client={seeded(unread ? [] : definitionsNow)}>
    <div style={{ width: 520 }}>
      <Diff {...args} />
    </div>
  </QueryClientProvider>
);

/** How many lines of `kind` the diff draws. */
const linesOf = (canvasElement: HTMLElement, kind: string) => canvasElement.querySelectorAll(`[data-line="${kind}"]`).length;

/**
 * What a proposal changes in one definition, under the line its card gives it: a workflow's two fields changed, against it as it stands,
 * the step's body line by line with its context; one line of the factory's rules edited, against its rules as they stand; a hire made,
 * all added and edged as it widens access; a hire removed, all removed; and the definition as it stands still out.
 */
const meta: Meta<typeof Diff> = {
  title: 'Factory/ProposalDiff',
  component: Diff,
  args: argsOf(reviewGrown('grace-m2ml8', 'waiting')),
  render: (args) => drawn(args),
};
export default meta;

type Story = StoryObj<typeof Diff>;

/** build's review step grown by a paragraph and its implement step's model changed: each under its path. */
export const Changed: Story = {
  args: argsOf(reviewGrown('grace-m2ml8', 'waiting')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-diff-field]').length).toBe(2);
    await expect(linesOf(canvasElement, 'hunk')).toBe(1);
    await expect(canvasElement.textContent).not.toContain('Set against');
    const counts = [...canvasElement.querySelectorAll('[data-diff-field] [data-diff-count]')].map((c) => c.textContent);
    await expect(counts).toEqual(['+1 −1', '+15 −0']);
  },
};

/** One line of the factory's rules edited: that line removed and added, the lines around it kept, under the factory's rules. */
export const FactoryRules: Story = {
  args: argsOf(rulesEdited('nemia-r1l3s')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector(`[data-diff-field="factory ${FACTORY} · rules"]`)).not.toBeNull();
    await expect(linesOf(canvasElement, 'removed')).toBe(1);
    await expect(linesOf(canvasElement, 'added')).toBe(1);
    await expect(linesOf(canvasElement, 'context')).toBe(4);
  },
};

/** A hire the proposal makes: every field added, edged in yours as it widens access while it waits. */
export const Made: Story = {
  args: argsOf(hireMade('nemia-m4d3h')),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-diff-widens]')).not.toBeNull();
    await expect(linesOf(canvasElement, 'added')).toBe(3);
    await expect(linesOf(canvasElement, 'removed') + linesOf(canvasElement, 'context')).toBe(0);
  },
};

/** A hire the proposal removes: every field it held removed. */
export const Removed: Story = {
  args: argsOf(hireRemoved('nemia-r3m0v')),
  play: async ({ canvasElement }) => {
    await expect(linesOf(canvasElement, 'removed')).toBe(2);
    await expect(linesOf(canvasElement, 'added')).toBe(0);
  },
};

/** An agent's tools changed: read as a set, one in and three out, and Show it as lines draws the numbered lines in its place. */
export const ToolsAsASet: Story = {
  args: argsOf(toolsChanged('nemia-t00l5')),
  play: async ({ canvasElement, userEvent }) => {
    await expect(canvasElement.querySelector('[data-diff-set]')?.textContent).toBe('1 in, 3 out, 3 kept');
    await expect(linesOf(canvasElement, 'removed')).toBe(3);
    await expect(canvasElement.querySelector('[data-line="added"]')?.hasAttribute('data-now')).toBe(false);
    const toggle = [...canvasElement.querySelectorAll('button')].find((b) => b.textContent === 'Show it as lines');
    if (toggle === undefined) throw new Error('the set offers no Show it as lines');
    await userEvent.click(toggle);
    await expect(linesOf(canvasElement, 'removed')).toBe(1);
    await expect(canvasElement.querySelector('[data-line="removed"]')?.hasAttribute('data-was')).toBe(true);
    await expect(canvasElement.textContent).toContain('Hide the lines');
  },
};

/** The hire as it stands still out: the shape of a field's diff. */
export const Reading: Story = {
  args: argsOf(proposal('nemia-k3p9q', 'waiting')),
  render: (args) => drawn(args, true),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-diff-reading]')).not.toBeNull();
  },
};
