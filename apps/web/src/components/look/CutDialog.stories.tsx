import { useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Body } from 'ui/ds';
import { hatched, settled, pressOutside, wears } from '../../../.storybook/dialog';
import { CutDialog } from './CutDialog';
import { CutPress } from './CutButton';

type Args = ComponentProps<typeof CutDialog>;

/**
 * The board's one dialog: its three kinds, one with no action, one whose send is out and the widest; then opened from a press, which its
 * mark, its tab and its ticks move after (`test/e2e/motion.test.ts`). Its forms are `CutDialogForm`, a phone's window `CutDialogNarrow`.
 */
const meta: Meta<Args> = {
  title: 'Look/CutDialog',
  tags: ['overlay'],
  args: { isOpen: true, onClose: fn() },
  render: (args) => (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CutDialog {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<Args>;

const REMOVAL = {
  kind: 'final',
  title: 'Delete 3 cards for good?',
  question: 'They are removed from the inbox for everyone. This cannot be undone.',
  action: { label: 'Delete', cancel: 'Keep them', onPress: fn() },
} as const satisfies Partial<Args>;

/** What cannot be taken back: an alert dialog, in the failure colour. A press outside leaves it open, and Escape closes it. */
export const Final: Story = {
  args: REMOVAL,
  play: async ({ args }) => {
    await wears('meaning-failure', ['Keep them', 'Delete']);
    await expect(within(document.body).getByRole('alertdialog')).toHaveAccessibleName(REMOVAL.title);
    await pressOutside();
    await expect(args.onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    await expect(args.onClose).toHaveBeenCalledOnce();
  },
};

/** A decision that is the person's move, in yellow. */
export const Yours: Story = {
  args: {
    kind: 'yours',
    title: 'Approve the design?',
    question: 'Implement starts at once, with $14 to spend. You can still cancel the run.',
    action: { label: 'Approve', onPress: fn() },
  },
  play: async ({ args }) => {
    await wears('meaning-yours', ['Cancel', 'Approve']);
    await userEvent.click(within(document.body).getByRole('button', { name: 'Approve' }));
    await expect(args.action?.onPress).toHaveBeenCalledOnce();
  },
};

/** Any other question, in ink, the kind of a dialog that names none. A press outside closes it. */
export const Plain: Story = {
  args: {
    title: 'Leave without saving?',
    question: 'What you typed in this form is lost.',
    action: { label: 'Leave', cancel: 'Stay', onPress: fn() },
  },
  play: async ({ args }) => {
    await wears('md-sys-color-on-surface', ['Stay', 'Leave']);
    await expect(hatched()).toBe(true);
    await pressOutside();
    await expect(args.onClose).toHaveBeenCalledOnce();
  },
};

/** Words to read: nothing to send, so the deck holds Close alone. */
export const NoAction: Story = {
  args: { title: 'The words it was told', children: <Body size="medium">Buy bread before the market closes.</Body> },
  play: async ({ args }) => {
    const { held } = await settled();
    await expect(held.getAllByRole('button').map((one) => one.textContent)).toEqual(['Close']);
    await userEvent.click(held.getByRole('button', { name: 'Close' }));
    await expect(args.onClose).toHaveBeenCalledOnce();
  },
};

/** What it sent is out: neither a press outside nor Escape closes it, and its tab does not arm. */
export const Pending: Story = {
  args: { ...Yours.args, pending: true, action: { label: 'Approve', onPress: fn(), pending: true } },
  play: async ({ args }) => {
    const { held } = await settled();
    await expect(held.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await pressOutside();
    await userEvent.keyboard('{Escape}');
    await expect(args.onClose).not.toHaveBeenCalled();
  },
};

/** The widest, whose width is never past the window's. */
export const Wide: Story = {
  args: { ...Plain.args, width: 920 },
  play: async () => {
    const { box } = await settled();
    await expect(box.getBoundingClientRect().width).toBe(920);
  },
};

/** A press and the dialog it opens. */
function Pressed(args: Args) {
  const [isOpen, setOpen] = useState(false);
  return (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CutPress data-opens onPress={() => setOpen(true)}>
        Open
      </CutPress>
      <CutDialog {...args} isOpen={isOpen} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Closed, beside the press it grows from: what moves as it opens is read from here. */
export const Opens: Story = {
  args: { ...Yours.args, fromYours: true, isOpen: false },
  render: (args) => <Pressed {...args} />,
};
