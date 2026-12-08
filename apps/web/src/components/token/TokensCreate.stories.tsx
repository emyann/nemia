import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { TokensCreate } from './TokensCreate';

/** The head's Create token, in a head of each width: the words where it is wide, the plus icon alone where it is narrow. */
const meta: Meta<typeof TokensCreate> = {
  title: 'Store/TokensCreate',
  component: TokensCreate,
  args: {},
};
export default meta;

type Story = StoryObj<typeof TokensCreate>;

/** A 40rem head: the words. */
export const Wide: Story = {
  render: () => (
    <div className="@container/head" style={{ width: '40rem' }}>
      <TokensCreate />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const press = within(canvasElement).getByRole('button', { name: 'Create token' });
    await expect(press).toHaveAttribute('aria-expanded', 'false');
  },
};

/** A 20rem head: the icon alone, still named Create token. */
export const Narrow: Story = {
  render: () => (
    <div className="@container/head" style={{ width: '20rem' }}>
      <TokensCreate />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const press = within(canvasElement).getByRole('button', { name: 'Create token' });
    await expect(press).toHaveAttribute('aria-expanded', 'false');
  },
};
