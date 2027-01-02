import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Body } from 'ui/ds';
import { CutDialog } from '@/components/look';
import { RoleForm } from './RoleForm';

/** A form of the Roles page, in the dialog it is asked in, while what it sent is out. */
const meta: Meta<typeof RoleForm> = {
  title: 'Factory/RoleForm',
  component: RoleForm,
  tags: ['overlay'],
  args: {
    label: 'A form',
    write: { pending: true, error: null, close: fn(), forget: fn() },
    not: 'Not sent',
    verb: 'Send',
    isDisabled: false,
    onSend: fn(),
    children: <Body size="medium">Its fields</Body>,
  },
  render: (args) => (
    <div style={{ minHeight: 'calc(100dvh - 3rem)' }}>
      <CutDialog kind="yours" title="A dialog" isOpen pending={args.write.pending} onClose={args.write.close}>
        <RoleForm {...args} />
      </CutDialog>
    </div>
  ),
};
export default meta;

/** The write is out: Cancel and Escape close nothing. */
export const Pending: StoryObj<typeof RoleForm> = {
  play: async ({ args }) => {
    const dialog = within(await within(document.body).findByRole('dialog', { name: 'A dialog' }));
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await expect(args.write.close).not.toHaveBeenCalled();
  },
};
