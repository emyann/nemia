import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { holding } from 'ui/stories/held';
import { settled } from 'ui/stories/play';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoriesQuery } from '@/lib/api/factories';
import type { FilesSearch } from '@/lib/files';
import { offering } from '../../../.storybook/fixtures/factories';
import { CHART, DELETED, type Held, LONG, productHandlers, PRODUCTS, TOTALS } from '../../../.storybook/fixtures/products';
import { FilesPage } from './FilesPage';

/** What the story's api holds. */
const held: Held = { files: [], asked: [] };

/** The page in a column `width` pixels wide, as the frame's is, its filters kept as its address would. */
function Column({ width, asked }: { width: number; asked: FilesSearch }) {
  const [search, setSearch] = useState<FilesSearch>(asked);
  const [client] = useState(() => {
    const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    cache.setQueryData(
      factoriesQuery.queryKey,
      ['default', 'mill'].map((name) => Object.assign({}, offering(), { name })),
    );
    return cache;
  });
  return (
    <QueryClientProvider client={client}>
      <div className="@container/page" style={{ width }}>
        <FilesPage search={search} onMove={(to) => setSearch((was) => Object.assign({}, was, to))} />
      </div>
    </QueryClientProvider>
  );
}

/**
 * The files every run left, one story a state. What moves: a file that is removed and leaves the list folds, and the rows under it close
 * the gap (`test/e2e/motion.test.ts`); another filter and Show more draw the list at once.
 */
const meta: Meta<typeof Column> = {
  title: 'Pages/FilesPage',
  component: Column,
  tags: ['network'],
  args: { width: 1152, asked: {} },
  parameters: { msw: productHandlers(held) },
  beforeEach: () => {
    held.files = [...PRODUCTS];
    held.asked = [];
  },
};
export default meta;

type Story = StoryObj<typeof Column>;

/** The row of the file named `name`. */
const rowOf = (root: HTMLElement, { metadata }: (typeof PRODUCTS)[number]) =>
  root.querySelector<HTMLElement>(`[data-file="${metadata.name}"]`);

/** Every row is drawn, and the page is no wider than its column. */
const drawn = async (canvasElement: HTMLElement) => {
  await waitFor(() => expect(canvasElement.querySelectorAll('[data-file]')).toHaveLength(PRODUCTS.length));
  const page = canvasElement.querySelector('[data-files-page]')!;
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  for (const row of canvasElement.querySelectorAll('[data-file]')) await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
};

/** Asks to remove `file` from its row. */
const asks = async (canvasElement: HTMLElement, file: (typeof PRODUCTS)[number]) => {
  await userEvent.click(await within(canvasElement).findByRole('button', { name: `Remove ${file.spec.path}` }));
  const name = `Remove ${file.spec.path.slice(file.spec.path.lastIndexOf('/') + 1)} for good?`;
  return within(document.body).findByRole('alertdialog', { name });
};

/** Files kept, removed and lost: a kept one opens and downloads, a run that is gone is no link, and what all of them come to. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    await expect(canvasElement.querySelector('[data-files-totals]')).toHaveTextContent('7 files · 7.1 MB · 2 gone');
    const chart = within(rowOf(canvasElement, CHART)!);
    await expect(chart.getByRole('link', { name: 'order-weights.png' })).toHaveAttribute(
      'href',
      expect.stringContaining(`view=.product%2F${CHART.metadata.name}`),
    );
    await expect(chart.getByRole('link', { name: 'Download charts/order-weights.png' })).toBeVisible();
    await expect(chart.getByRole('link', { name: CHART.spec.run })).toHaveAttribute('href', `/runs/${CHART.spec.run}`);
    await expect(within(rowOf(canvasElement, TOTALS)!).queryByRole('link', { name: TOTALS.spec.run })).toBeNull();
  },
};

/** The same at 360 px: each row stacks, a long name is cut in its middle, and nothing scrolls sideways. */
export const Narrow: Story = { args: { width: 360 }, play: ({ canvasElement }) => drawn(canvasElement) };

/** The first read, held. */
const first = holding();

/** The list still read. */
export const FirstRead: Story = {
  beforeEach: first.beforeEach,
  parameters: {
    msw: [
      http.get('/api/products', async () => {
        await first.wait();
        return HttpResponse.error();
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    await first.reached();
    await expect(canvasElement.querySelector('[data-files-page]')).toHaveAttribute('data-files-page', 'reading');
  },
};

/** No file matches: the page says so, and Clear filters shows them all again. */
export const Empty: Story = {
  args: { asked: { namespace: DEFAULT_NAMESPACE, state: 'lost' } },
  play: async ({ canvasElement }) => {
    const clears = await within(canvasElement).findByRole('button', { name: 'Clear filters' });
    await userEvent.click(clears);
    await drawn(canvasElement);
    await userEvent.click(within(rowOf(canvasElement, CHART)!).getByRole('button', { name: 'mill' }));
    await waitFor(() => expect(held.asked.at(-1)).toBe('/api/namespaces/mill/products '));
    await userEvent.click(within(canvasElement).getByRole('button', { name: /State/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Lost' }));
    const factory = within(canvasElement).getByRole('button', { name: /Factory/ });
    await userEvent.click(factory);
    await userEvent.click(await screen.findByRole('option', { name: 'default' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-files-none]')).not.toBeNull());
    await waitFor(() => expect(factory).toHaveFocus());
    await settled(canvasElement);
  },
};

/** A press on a row's deleted factory: the list holds that factory's files alone, asked by its name as a deleted one. */
export const DeletedFactory: Story = {
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    await userEvent.click(within(rowOf(canvasElement, TOTALS)!).getByRole('button', { name: `${DELETED} (deleted)` }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-file]')).toHaveLength(2));
    await expect(held.asked.at(-1)).toBe(`/api/products spec.factory=${DELETED}`);
    await expect(within(canvasElement).getByRole('button', { name: /Factory/ })).toHaveTextContent(`${DELETED} (deleted)`);
    await expect(within(canvasElement).getByRole('region', { name: 'Files' })).toHaveFocus();
    await settled(canvasElement);
  },
};

/**
 * A file of a deleted run removed: its row goes and the focus lands on the next, the totals read again; the last one's removal puts it on
 * the list. One whose run is there stays, said Removed, with nothing to undo it, the focus on it.
 */
export const Removed: Story = {
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    const removes = async (file: (typeof PRODUCTS)[number]) =>
      userEvent.click(within(await asks(canvasElement, file)).getByRole('button', { name: 'Remove' }));
    await removes(LONG);
    await waitFor(() => expect(rowOf(canvasElement, LONG)).toBeNull());
    await waitFor(() => expect(rowOf(canvasElement, TOTALS)).toHaveFocus());
    await waitFor(() => expect(canvasElement.querySelector('[data-files-totals]')).toHaveTextContent('6 files'));
    await removes(TOTALS);
    await waitFor(() => expect(within(canvasElement).getByRole('region', { name: 'Files' })).toHaveFocus());
    await removes(CHART);
    const chart = rowOf(canvasElement, CHART)!;
    await waitFor(() => expect(chart.querySelector('[data-file-state]')).toHaveTextContent('Removed'));
    await waitFor(() => expect(chart).toHaveFocus());
    await expect(within(chart).queryByRole('button', { name: /^(Remove|Undo)/ })).toBeNull();
    await settled(canvasElement);
  },
};

/** Removing a file of a run still in play: the api's refusal is said in the question, which stays, and so does the row. */
export const Refused: Story = {
  tags: ['overlay'],
  parameters: {
    msw: [
      http.delete('/api/namespaces/:namespace/products/:name', () =>
        HttpResponse.json(
          {
            kind: 'Status',
            apiVersion: 'nemia/v1',
            status: 'Failure',
            code: 409,
            reason: 'Conflict',
            message: `${CHART.spec.run} is still in play: cancel it, or wait for its end.`,
          },
          { status: 409 },
        ),
      ),
      ...productHandlers(held),
    ],
  },
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    const surface = await asks(canvasElement, CHART);
    const [cancel, remove] = within(surface).getAllByRole('button');
    await expect([cancel?.textContent, remove?.textContent]).toEqual(['Cancel', 'Remove']);
    await expect(remove).not.toHaveFocus();
    await userEvent.click(remove);
    await waitFor(() => expect(surface.querySelector('[data-refused]')).toHaveTextContent(CHART.spec.run));
    await expect(rowOf(canvasElement, CHART)).not.toBeNull();
  },
};

/** Whether the list answers no more. */
let down = false;

/** A file removed, then the list does not read again: the rows stay, without it, and the page says so. */
export const RereadFails: Story = {
  beforeEach: () => {
    down = false;
  },
  parameters: {
    msw: [http.get('/api/products', () => (down ? HttpResponse.json({}, { status: 500 }) : undefined)), ...productHandlers(held)],
  },
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    down = true;
    await userEvent.click(within(await asks(canvasElement, LONG)).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).toBeVisible());
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-file]')).toHaveLength(PRODUCTS.length - 1));
    await waitFor(() => expect(rowOf(canvasElement, TOTALS)).toHaveFocus());
    await settled(canvasElement);
  },
};

/** More files than a page holds: Show more adds the next, and the page says which deleted factories it offers meanwhile. */
export const More: Story = {
  parameters: { msw: productHandlers(held, 4) },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-file]')).toHaveLength(4));
    await expect(canvasElement.querySelector('[data-files-partial]')).toBeVisible();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Show more' }));
    await drawn(canvasElement);
    await expect(canvasElement.querySelector('[data-files-partial]')).toBeNull();
    await userEvent.type(within(canvasElement).getByRole('combobox', { name: 'Run' }), `${TOTALS.spec.run}{Enter}`);
    await waitFor(() => expect(held.asked.at(-1)).toBe(`/api/products spec.run=${TOTALS.spec.run}`));
    await userEvent.clear(within(canvasElement).getByRole('combobox', { name: 'Run' }));
    await userEvent.keyboard('{Escape}');
    await drawn(canvasElement);
    await settled(canvasElement);
  },
};
