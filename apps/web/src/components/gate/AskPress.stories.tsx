import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { CutDialog, CutPress } from '@/components/look';
import { AskPress } from './AskPress';

type Args = ComponentProps<typeof AskPress> & { onSend: () => void };

/** A form with nothing in it but its press. */
const Asking = ({ onSend, ...press }: Args) => (
  <form
    id={press.form}
    aria-label="Answer"
    onSubmit={(event) => {
      event.preventDefault();
      onSend();
    }}
  >
    <AskPress {...press} />
  </form>
);

/** What sends an answer: outlined under its fields on a page, and the deck's filled press in a dialog. */
const meta: Meta<Args> = {
  title: 'Run/AskPress',
  args: { form: 'answer-design', pending: false, held: false, children: 'Answer and continue', onSend: fn() },
  render: (args) => <Asking {...args} />,
};
export default meta;
type Story = StoryObj<Args>;

/** On a page, waiting on a field: what it waits on is said on its hover. */
export const Held: Story = {
  args: { held: true, why: 'Not answered: When does it start?' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button')).toBeDisabled();
    await expect(canvas.getByTitle(/When does it start/)).toBeVisible();
  },
};

/** In a dialog it stands in the deck, and sends the form it names. */
export const InADialog: Story = {
  tags: ['overlay'],
  render: (args) => (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CutDialog kind="yours" title="Answer design" isOpen onClose={fn()}>
        <Asking {...args} />
      </CutDialog>
    </div>
  ),
  play: async ({ args }) => {
    await userEvent.click(within(document.body).getByRole('button', { name: 'Answer and continue' }));
    await expect(args.onSend).toHaveBeenCalledOnce();
  },
};

/** Beside a fix, whose press is the dialog's filled one: it is outlined. */
export const BesideAFix: Story = {
  args: { quiet: true },
  tags: ['overlay'],
  render: (args) => (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CutDialog kind="yours" title="Answer design" isOpen onClose={fn()}>
        <div className="flex flex-col items-start gap-3">
          <CutPress>Check again</CutPress>
          <Asking {...args} />
        </div>
      </CutDialog>
    </div>
  ),
  play: async () => {
    const press = within(document.body).getByRole('button', { name: 'Answer and continue' });
    await expect(press).not.toHaveAttribute('data-cut-button');
  },
};
