import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { SnackbarRegion } from 'ui/ds';
import { atRest, settled, snackbarShown } from 'ui/stories/play';
import { homeLine } from '../../../.storybook/fixtures/factories';
import { SessionMenu } from './SessionMenu';

/** While the story is drawn, a page whose clipboard and selection copy both take a text, or both refuse it. Returns what puts it back. */
const copying = (takes: boolean) => () => {
  const writeText = async () => {
    if (!takes) throw new Error('NotAllowedError');
  };
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  Object.defineProperty(document, 'execCommand', { value: () => takes, configurable: true });
  return () => {
    Reflect.deleteProperty(navigator, 'clipboard');
    Reflect.deleteProperty(document, 'execCommand');
  };
};

/** The ⋯ beside a factory's name, its one item pressed: the menu is gone, and the snackbar announces what came of the copy. */
const meta: Meta<typeof SessionMenu> = {
  title: 'Factory/SessionMenu',
  component: SessionMenu,
  tags: ['overlay'],
  args: { line: homeLine },
  render: (args) => (
    <div style={{ maxWidth: 400, minHeight: 'calc(100vh - 3rem)' }}>
      <SessionMenu {...args} />
      <SnackbarRegion />
    </div>
  ),
  beforeEach: copying(true),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const more = canvas.getByRole('button', { name: 'More about this factory' });
    await userEvent.click(more);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Copy session command' }));
    const said = within(await snackbarShown(canvasElement.ownerDocument.body)).getByRole('alert');
    await expect(said).toHaveAttribute('aria-live', 'polite');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(more, 'the focus goes back to what opened the menu').toHaveFocus());
    atRest();
    await settled(canvasElement);
  },
};
export default meta;

type Story = StoryObj<typeof SessionMenu>;

/** It copied. */
export const Copied: Story = {
  play: async (context) => {
    await meta.play?.(context);
    await expect(screen.getByRole('alert')).toHaveTextContent(`Copied ${homeLine}`);
  },
};

/** Neither the clipboard nor the selection took it: it says so, with the command to select. */
export const Failed: Story = {
  beforeEach: copying(false),
  play: async (context) => {
    await meta.play?.(context);
    await expect(screen.getByRole('alert')).toHaveTextContent(`Could not copy ${homeLine}`);
  },
};
