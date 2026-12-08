import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import type { Token } from '@/lib/api/tokens';
import { TokensReading, TokenTable } from './TokenTable';
import { saysReading } from '../../../.storybook/unread';

/**
 * The store's standing tokens: the owner's laptop, a user bound to a Role of one factory, a user bound store-wide, and one that has
 * expired.
 */
const TOKENS: Token[] = [
  {
    name: 'laptop',
    user: 'owner',
    mintedBy: 'owner',
    userRoles: [{ kind: 'ClusterRole', name: 'admin' }],
    createdAt: '2026-11-02T09:14:00.000Z',
    expired: false,
  },
  {
    name: 'scribe',
    user: 'scribe',
    mintedBy: 'owner',
    userRoles: [{ kind: 'ClusterRole', name: 'view', namespace: 'nemia' }],
    createdAt: '2026-11-12T16:40:00.000Z',
    expiresAt: '2027-02-12T16:40:00.000Z',
    expired: false,
  },
  {
    name: 'ci',
    user: 'ci',
    mintedBy: 'owner',
    userRoles: [{ kind: 'ClusterRole', name: 'edit' }],
    createdAt: '2026-10-01T08:00:00.000Z',
    expiresAt: '2026-11-01T08:00:00.000Z',
    expired: true,
  },
];

/** The tokens on Settings, one story a state: listed, in a narrow frame and a wide one, and read. */
const meta: Meta<typeof TokenTable> = {
  title: 'Store/TokenTable',
  component: TokenTable,
  args: { tokens: TOKENS },
  render: (args) => (
    <div style={{ width: 960 }}>
      <TokenTable {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof TokenTable>;

/** Every row opens its token in the sheet, and none carries a Retire. */
export const Listed: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-token-retire]')).toBeNull();
    await expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(TOKENS.length);
    await expect(canvasElement.querySelectorAll('tbody tr[data-interactive]')).toHaveLength(TOKENS.length);
  },
};

/** A 360 frame: the name and when it expires, the columns it can hold whole. */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ width: 360 }}>
      <TokenTable {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        within(canvasElement)
          .getAllByRole('columnheader')
          .map((each) => each.textContent),
      ).toEqual(['Name', 'Expires']),
    );
  },
};

/** A 768 frame: every column, the minted time on one line. */
export const Wide: Story = {
  render: (args) => (
    <div style={{ width: 768 }}>
      <TokenTable {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        within(canvasElement)
          .getAllByRole('columnheader')
          .map((each) => each.textContent),
      ).toEqual(['Name', 'User', 'Roles', 'Minted', 'Expires']),
    );
    for (const cell of canvasElement.querySelectorAll<HTMLElement>('[data-token-minted] time'))
      await expect(cell.getClientRects().length).toBeLessThanOrEqual(1);
  },
};

/** The tokens still read: the shape of their table. */
export const Reading: Story = {
  render: () => (
    <div style={{ width: 880 }}>
      <TokensReading />
    </div>
  ),
  play: saysReading('Reading the tokens…'),
};
