import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import { Body } from '@/components/ui/ds';
import { declinedOf, GateChangeRows, type Unchecked } from './GateChanges';

/** The changes the card node behind the gate would carry out, `declined` marking those an approval declined. */
const changesOf = (declined: readonly string[] = []) =>
  [
    ['create', 'tidy-the-inbox', 'Tidy the inbox: a card each for the three stale labels, each read from the stats of last week'],
    ['create', 'a-very-long-name-that-has-no-room-in-a-narrow-column-and-must-be-cut-before-it-scrolls', 'Cut the long names'],
    ['patch', 'move-the-reads', 'Move the reads'],
  ].map(([action, name, title]) => ({
    node: 'file-cards',
    kind: 'Card' as const,
    action: action as 'create' | 'patch',
    name: name,
    title: title,
    declined: declined.includes(name),
  }));

/** The rows over what the person unchecked, and what an approval would send of it. */
function Chosen({ approved, width }: { approved: boolean; width: number }) {
  const [unchecked, setUnchecked] = useState<Unchecked>(new Set());
  const changes = changesOf(approved ? ['move-the-reads'] : []);
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <GateChangeRows step="next" changes={changes} unchecked={unchecked} onUnchecked={approved ? undefined : setUnchecked} />
      {!approved && (
        <Body size="small" component="p" data-sent className="font-mono">
          {JSON.stringify(declinedOf(changes, unchecked))}
        </Body>
      )}
    </div>
  );
}

/**
 * The changes at a gate, a story a state: proposed (each a yes, a press turns one into a no), approved (read only, the declined one
 * said), each wide and in a 360 px column. Nothing moves: a choice changes in place.
 */
const meta: Meta<typeof Chosen> = {
  title: 'Run/GateChanges',
  args: { approved: false, width: 640 },
  render: (args) => <Chosen {...args} />,
};
export default meta;

type Story = StoryObj<typeof Chosen>;

const sent = (root: HTMLElement) => root.querySelector('[data-sent]')?.textContent;

/** Proposed: every change starts as a yes, so an approval declines none; unchecked, one is sent as declined, and checked again, none. */
export const Proposed: Story = {
  play: async ({ canvasElement }) => {
    const boxes = within(canvasElement).getAllByRole('checkbox');
    await expect(boxes.length).toBe(3);
    for (const box of boxes) await expect(box).toBeChecked();
    await expect(sent(canvasElement)).toBe('[]');
    await userEvent.click(boxes[2]);
    await expect(boxes[2]).not.toBeChecked();
    await expect(sent(canvasElement)).toBe('[{"node":"file-cards","name":"move-the-reads"}]');
    await userEvent.click(boxes[2]);
    await expect(sent(canvasElement)).toBe('[]');
    atRest();
  },
};

/** Proposed, every change declined: the approval still stands, and sends all three. */
export const AllDeclined: Story = {
  play: async ({ canvasElement }) => {
    for (const box of within(canvasElement).getAllByRole('checkbox')) await userEvent.click(box);
    await expect((sent(canvasElement)?.match(/"name"/g) ?? []).length).toBe(3);
    atRest();
  },
};

/** The same in a narrow column (360 px): the words wrap or are cut with the whole on hover, and nothing scrolls sideways. */
export const ProposedNarrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    atRest();
  },
};

/** Approved: the rows read only, the change the approval declined said so. */
export const Approved: Story = {
  args: { approved: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('checkbox')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-change]').length).toBe(3);
    await expect(canvasElement.querySelector('[data-change="file-cards/move-the-reads"]:not([data-yes])')).not.toBeNull();
  },
};

/** Approved in a 360 px column. */
export const ApprovedNarrow: Story = { ...Approved, args: { approved: true, width: 360 } };
