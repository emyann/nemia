import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { HELD_BINDINGS } from '../../../.storybook/fixtures/roles';
import { RoleBindings } from './RoleBindings';

/** The bindings on the Roles page: what each grants, and to whom. */
const meta: Meta<typeof RoleBindings> = {
  title: 'Store/RoleBindings',
  component: RoleBindings,
  args: { bindings: HELD_BINDINGS },
  render: (args) => (
    <div style={{ width: 960 }}>
      <RoleBindings {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof RoleBindings>;

/** One binding for each kind of subject: an agent, a step, a program, and a program of one factory in a store-wide binding. */
export const Subjects: Story = {
  play: async ({ canvasElement }) => {
    const subjects = [...canvasElement.querySelectorAll('[data-binding-subjects]')].map((cell) => cell.textContent);
    await expect(subjects).toEqual(['agent critic, step build.review', 'program land', 'agent operator', 'program land in nemia']);
    const where = [...canvasElement.querySelectorAll('[data-binding-where]')].map((cell) => cell.textContent);
    await expect(where).toEqual(['nemia', 'nemia', 'store-wide', 'store-wide']);
  },
};

/** No binding is read. */
export const None: Story = {
  args: { bindings: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('tbody tr[data-binding]')).toHaveLength(0);
  },
};
