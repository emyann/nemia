import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_NAMESPACE } from 'objects';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { factoriesQuery } from '@/lib/api/factories';
import { offering } from '../../../.storybook/fixtures/factories';
import { DELETED, PRODUCTS } from '../../../.storybook/fixtures/products';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { FileFilters } from './FileFilters';

/** The filters in a page's column `width` pixels wide. */
const at = (width: number) => {
  const Filters: NonNullable<Story['render']> = (args) => {
    return (
      <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [Object.assign({}, offering(), { name: 'mill' })]]])}>
        <div className="@container/page" style={{ width }}>
          <FileFilters {...args} />
        </div>
      </QueryClientProvider>
    );
  };
  return Filters;
};

/** What narrows the Files page's list: a factory, a run, a state and an origin. */
const meta: Meta<typeof FileFilters> = {
  title: 'Store/FileFilters',
  component: FileFilters,
  args: { search: {}, files: PRODUCTS, partial: false, onMove: fn() },
};
export default meta;

type Story = StoryObj<typeof FileFilters>;

/** Nothing chosen: the deleted factory the files name is offered after those that are there. */
export const Unset: Story = {
  render: at(1100),
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Factory/ }));
    await userEvent.click(await screen.findByRole('option', { name: `${DELETED} (deleted)` }));
    await expect(args.onMove).toHaveBeenLastCalledWith({ from: DELETED, namespace: undefined });
    const origin = within(canvasElement).getByRole('button', { name: /Origin/ });
    await userEvent.click(origin);
    await userEvent.click(await screen.findByRole('option', { name: 'Deleted runs' }));
    await expect(args.onMove).toHaveBeenLastCalledWith({ owner: 'removed' });
    await waitFor(() => expect(origin).toHaveFocus());
    await settled(canvasElement);
  },
};

/** Chosen, at 360 px, with more files to read: one under another, and what Factory offers meanwhile. */
export const ChosenNarrow: Story = {
  args: { search: { from: DELETED, state: 'kept', owner: 'removed' }, partial: true },
  render: at(360),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-files-partial]')).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: /State/ })).toHaveTextContent('Kept');
  },
};

/** The default factory chosen, which holds the files kept from deleted ones, and two ids typed as one run: both are said. */
export const Said: Story = {
  args: { search: { namespace: DEFAULT_NAMESPACE }, partial: true },
  render: at(360),
  play: async ({ canvasElement, args }) => {
    await userEvent.type(within(canvasElement).getByRole('combobox', { name: 'Run' }), 'run-a run-b{Enter}');
    await waitFor(() => expect(canvasElement.querySelector('[data-run-refused]')).toBeVisible());
    await expect(args.onMove).not.toHaveBeenCalled();
    await expect(canvasElement.querySelector('[data-files-default]')).toBeVisible();
    await settled(canvasElement);
  },
};
