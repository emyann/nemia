import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { OwedRow } from './OwedRow.tsx';

/** A file with no preview, by its name. */
const meta: Meta<typeof OwedRow> = {
  title: 'Run/OwedRow',
  component: OwedRow,
  args: { file: { path: 'theme/ink.yaml', url: '/theme/ink.yaml', mark: 'New', says: 'The ink of the dark theme.' }, children: null },
  render: (args) => (
    <ul className="w-80">
      <OwedRow {...args} />
    </ul>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Added, with what its step said of it: its name opens it in a new tab. */
export const Added: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link')).toHaveAttribute('target', '_blank');
  },
};
