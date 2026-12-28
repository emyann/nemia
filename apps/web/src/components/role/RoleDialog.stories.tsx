import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Body } from 'ui/ds';
import { RoleDialog, RoleForm } from './RoleDialog';

/** A dialog of the Roles page over the form it holds, while what it sent is out. */
const meta: Meta<typeof RoleDialog> = {
  title: 'Factory/RoleDialog',
  component: RoleDialog,
  tags: ['overlay'],
  render: (args) => (
    <div style={{ minHeight: 752 }}>
      <RoleDialog {...args} />
    </div>
  ),
};
export default meta;

/** The write is out: the cross, Cancel and Escape close nothing. */
export const Pending: StoryObj<typeof RoleDialog> = {
  args: {
    title: 'A dialog',
    isOpen: true,
    pending: true,
    onClose: fn(),
    children: (
      <RoleForm
        label="A form"
        write={{ pending: true, error: null, close: fn(), forget: fn() }}
        not="Not sent"
        verb="Send"
        isDisabled={false}
        onSend={fn()}
      >
        <Body size="medium">Its fields</Body>
      </RoleForm>
    ),
  },
  play: async ({ args }) => {
    const dialog = within(await within(document.body).findByRole('dialog', { name: 'A dialog' }));
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect(args.onClose).not.toHaveBeenCalled();
  },
};
