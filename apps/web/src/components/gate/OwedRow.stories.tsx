import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { OwedRow } from './OwedRow';

/** The row of a gate's file with no preview: a chip that opens it, how the branch changed it, and what is said of it. */
const meta: Meta<typeof OwedRow> = {
  title: 'Run/OwedRow',
  component: OwedRow,
  args: { path: 'theme/face.woff2', url: '/theme/face.woff2', says: undefined, children: <Body size="small">Accepted</Body> },
  render: (args) => (
    <ul className="max-w-full" style={{ width: 360 }}>
      <OwedRow {...args} />
    </ul>
  ),
};
export default meta;

type Story = StoryObj<typeof OwedRow>;

/** A modified file: its chip opens it in a new tab, and no word says it changed. */
export const Modified: Story = {
  play: async ({ canvasElement, args }) => {
    const link = within(canvasElement).getByRole('link');
    await expect(link).toHaveAttribute('href', args.url);
    await expect(link).toHaveAttribute('target', '_blank');
  },
};

/** A file the branch added, its long path cut in the chip and whole in its title, with the word beside or under it. */
export const Added: Story = {
  args: { path: 'theme/a-face-whose-name-is-as-long-as-a-file-can-reasonably-have.woff2', says: 'Added' },
  play: async ({ canvasElement, args }) => {
    await expect(within(canvasElement).getByText('Added')).toBeVisible();
    await expect(canvasElement.querySelector('[data-owed-row]')).toHaveAttribute('title', args.path);
  },
};
