import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { ACCESS_BINDINGS, ACCESS_ROLES, accessStands, acts, FACTORY } from '../../../.storybook/fixtures/roles';
import { settled } from 'ui/stories/play';
import { heldBindingOf, heldRoleOf } from '@/lib/roles';
import { AddAccess } from './AddAccess';

/** The Roles page's floating action: a menu of both acts, and one act alone. */
const meta: Meta<typeof AddAccess> = {
  title: 'Factory/AddAccess',
  component: AddAccess,
  tags: ['network'],
  parameters: { msw: acts() },
  beforeEach: accessStands,
  args: {
    factory: FACTORY,
    roles: ACCESS_ROLES.map(heldRoleOf),
    bindings: ACCESS_BINDINGS.map(heldBindingOf),
    taken: ACCESS_ROLES.map((role) => role.metadata.name),
    mayCreate: true,
  },
  render: (args) => (
    <div style={{ minHeight: 240, display: 'flex', alignItems: 'end', justifyContent: 'end' }}>
      <AddAccess {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof AddAccess>;

/** Both: Escape folds the menu; each item opens its dialog, which Escape closes, and the focus is back on the floating button. */
export const Both: Story = {
  play: async ({ canvas, canvasElement }) => {
    const fab = canvas.getByRole('button', { name: 'Add access' });
    await userEvent.click(fab);
    await expect(fab).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    await expect(fab).toHaveAttribute('aria-expanded', 'false');
    await expect(fab).toHaveFocus();
    for (const name of ['Bind a role', 'Create a role']) {
      await userEvent.click(fab);
      await userEvent.click(await canvas.findByRole('button', { name }));
      await within(document.body).findByRole('dialog', { name });
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(fab).toHaveFocus());
    }
    await settled(canvasElement);
  },
};

/** One alone: the floating button says it, and opens its dialog at once. */
export const OneAlone: Story = {
  args: { roles: [] },
  play: async ({ canvas, canvasElement }) => {
    const fab = canvas.getByRole('button', { name: 'Create a role' });
    await userEvent.click(fab);
    await within(document.body).findByRole('dialog', { name: 'Create a role' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(fab).toHaveFocus());
    await settled(canvasElement);
  },
};
