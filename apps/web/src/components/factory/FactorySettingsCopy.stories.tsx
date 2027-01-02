import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { SnackbarRegion } from 'ui/ds';
import { atRest, settled, snackbarShown } from 'ui/stories/play';
import { homeLine } from '../../../.storybook/fixtures/factories';
import { FACTORY } from '../../../.storybook/fixtures/proposals';
import { settingsFactory, settingsSeeded, storageAnswer } from '../../../.storybook/fixtures/settings';
import { FactorySettings } from './FactorySettings';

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

/** A factory's settings once Copy session command is pressed in its ⋯: the menu is gone, and the snackbar announces what came of it. */
const meta: Meta<typeof FactorySettings> = {
  title: 'Pages/Factory settings copy',
  component: FactorySettings,
  tags: ['network', 'overlay'],
  args: { name: FACTORY, search: {} },
  parameters: { layout: 'fullscreen', msw: [storageAnswer] },
  render: (args) => (
    <QueryClientProvider client={settingsSeeded(settingsFactory())}>
      <div className="@container/page" style={{ maxWidth: 1100, minHeight: '100vh' }}>
        <FactorySettings {...args} />
      </div>
      <SnackbarRegion />
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof FactorySettings>;

/** Presses the copy in the page drawn in `canvasElement`, and reads the snackbar's announcement: `words`, once the page is at rest. */
const copied = async (canvasElement: HTMLElement, words: string) => {
  const page = within(canvasElement);
  await waitFor(() => expect(canvasElement.querySelector('[data-disk="files"]')).toHaveTextContent('412 files'));
  const more = page.getByRole('button', { name: 'More about this factory' });
  await userEvent.click(more);
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Copy session command' }));
  const said = within(await snackbarShown(canvasElement.ownerDocument.body)).getByRole('alert');
  await expect(said).toHaveAttribute('aria-live', 'polite');
  await expect(said).toHaveTextContent(words);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  await waitFor(() => expect(more, 'the focus goes back to what opened the menu').toHaveFocus());
  atRest();
  await settled(canvasElement);
};

/** It copied. */
export const Copied: Story = {
  beforeEach: copying(true),
  play: ({ canvasElement }) => copied(canvasElement, `Copied ${homeLine}`),
};

/** Neither the clipboard nor the selection took it: it says so, with the command to select. */
export const Failed: Story = {
  beforeEach: copying(false),
  play: ({ canvasElement }) => copied(canvasElement, `Could not copy ${homeLine}`),
};
