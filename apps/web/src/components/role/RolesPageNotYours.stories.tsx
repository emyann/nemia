import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { FloatingColumn } from '@/components/look';
import { accessStands, acts, reads, ROWS } from '../../../.storybook/fixtures/roles';
import { RolesPage } from './RolesPage';

/** The store's Roles page for a viewer whose roles write none of it. */
const meta: Meta<typeof RolesPage> = {
  title: 'Pages/RolesPageNotYours',
  component: RolesPage,
  tags: ['network'],
  args: {},
  beforeEach: accessStands,
  parameters: { msw: [...acts({ no: ['clusterroles', 'clusterrolebindings'] }), ...reads([ROWS.storeWide])] },
  render: (args) => (
    <div className="@container/page flex flex-col" style={{ width: 1040 }}>
      <FloatingColumn>
        <RolesPage {...args} />
      </FloatingColumn>
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof RolesPage>;

/** Neither a role nor a binding of the store is theirs to write: no action floats, and nobody has Take back. */
export const Store: Story = {
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-roles-page="loaded"]')).not.toBeNull(), { timeout: 5000 });
    await expect(canvasElement.querySelectorAll('tr[data-binding]')).toHaveLength(3);
    await expect(canvas.queryByRole('button', { name: /^Take back/ })).toBeNull();
    await expect(canvas.queryByRole('button', { name: 'Add access' })).toBeNull();
    await expect(canvasElement.querySelector('[data-floating-layer]')).toBeEmptyDOMElement();
  },
};
