import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { viewCatalog } from '../../../.storybook/fixtures/views';
import { viewCatalogQuery } from '@/lib/api/views';
import { ViewCatalogList } from './ViewCatalogList';

/** What a list is drawn from: which half of the catalog, whether it was read, and the room it has. */
type Args = { list: 'parts' | 'shapes'; read: boolean; width: number };

/** The catalog's lists beside a view's and a schema's box, folded at first: each story opens one. */
const meta: Meta<Args> = {
  title: 'Factory/ViewCatalogList',
  args: { list: 'parts', read: true, width: 640 },
  render: ({ list, read, width }) => (
    <QueryClientProvider client={seeded(read ? [[viewCatalogQuery.queryKey, viewCatalog]] : [])}>
      <div data-width={width} style={{ maxWidth: width }}>
        <ViewCatalogList list={list} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** Opens the list `name` and answers it, inside its column. */
const opened = async (canvasElement: HTMLElement, name: string) => {
  const box = canvasElement.querySelector<HTMLElement>('[data-width]')!;
  await expect(within(box).queryByRole('listitem')).toBeNull();
  await userEvent.click(within(box).getByRole('button', { name }));
  await waitFor(() => expect(within(box).getAllByRole('listitem')[0]).toBeVisible());
  await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  return within(box);
};

/** The parts a view writes, each with its props, then those placed by a field's name. */
const saysTheParts: Story['play'] = async ({ canvasElement }) => {
  const list = await opened(canvasElement, 'Parts');
  await expect(list.getByText('items: list of any')).toBeVisible();
  await expect(within(list.getByRole('region', { name: 'By name' })).getByText('Budgets')).toBeVisible();
};

/** Parts, opened where there is room. */
export const Parts: Story = { play: saysTheParts };

/** Parts in a narrow column: each name over its line. */
export const PartsNarrow: Story = { args: { width: 360 }, play: saysTheParts };

/** Shapes, opened: each with the part that draws it. */
export const Shapes: Story = {
  args: { list: 'shapes' },
  play: async ({ canvasElement }) => {
    const list = await opened(canvasElement, 'Shapes');
    await expect(list.getByText('Questions')).toBeVisible();
  },
};

/** A read that failed says so in the list's place. */
export const Unread: Story = {
  args: { read: false },
  tags: ['network'],
  parameters: { msw: [http.get('/api/view-catalog', () => HttpResponse.json({ message: 'No catalog.' }, { status: 500 }))] },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Parts' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).not.toBeNull());
  },
};
