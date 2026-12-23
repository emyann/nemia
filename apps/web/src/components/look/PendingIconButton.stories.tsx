import { MoreHorizontal, Trash2 } from 'lucide-react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { atRest, tabTo } from '../../../.storybook/play';
import { Menu } from '@/components/ui/ds';
import { PendingIconButton } from './PendingIconButton';
import { ON_CARD, ROW } from './stories.fixture';

/** The kit's icon button whose press may be still out: it draws the look's wait for its icon and takes no press. */
const meta: Meta<typeof PendingIconButton> = {
  title: 'Look/PendingIconButton',
  component: PendingIconButton,
  args: { pending: true, icon: Trash2, 'aria-label': 'Remove' },
};
export default meta;

type Story = StoryObj<typeof PendingIconButton>;

/** Still out in the kit's variants, beside one at rest: none is drawn disabled. */
export const Variants: Story = {
  render: (args) => (
    <div style={{ ...ON_CARD, ...ROW, display: 'flex' }}>
      <PendingIconButton {...args} variant="standard" size="xsmall" aria-label="Standard" />
      <PendingIconButton {...args} variant="outlined" size="small" aria-label="Outlined" />
      <PendingIconButton {...args} variant="tonal" size="small" aria-label="Tonal" />
      <PendingIconButton {...args} variant="standard" size="small" pending={false} aria-label="At rest" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const name of ['Standard', 'Outlined', 'Tonal']) {
      const button = within(canvasElement).getByRole('button', { name: new RegExp(`^${name}`) });
      await expect(button).toBeEnabled();
      await expect(button.querySelector('[data-pending]'), `${name} draws the look's wait`).not.toBeNull();
    }
    await expect(within(canvasElement).getByRole('button', { name: 'At rest' }).querySelector('[data-pending]')).toBeNull();
  },
};

/** As a menu's trigger, while what the menu asked for is out: no click and no key opens the menu, and it keeps the focus. */
export const OpensNoMenu: Story = {
  render: (args) => (
    <div style={ON_CARD}>
      <Menu
        items={[{ id: 'remove', label: 'Remove' }]}
        triggerButton={
          <PendingIconButton {...args} data-press-story icon={MoreHorizontal} variant="standard" size="small" aria-label="More" />
        }
      />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const button = within(canvasElement).getByRole('button', { name: /^More/ });
    await tabTo(userEvent, 'pressStory');
    for (const key of ['{Enter}', ' ', '{ArrowDown}']) {
      await userEvent.keyboard(key);
      await expect(within(document.body).queryByRole('menu'), `${key} opens nothing`).toBeNull();
    }
    await userEvent.click(button);
    await expect(within(document.body).queryByRole('menu')).toBeNull();
    await expect(button).toHaveFocus();
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    atRest();
  },
};
