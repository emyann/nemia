import { Suspense } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Catalog } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { FloatingColumn } from '@/components/look';
import { catalogsQuery } from '@/lib/api/catalogs';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { MARKETPLACE, PACKAGES, SKILL_REPOSITORY } from '../../../.storybook/fixtures/catalogs';
import { CatalogsPage } from './CatalogsPage';
import { holding } from 'ui/stories/held';
import { grown, settled } from 'ui/stories/play';

/** The page in a column `width` pixels wide, as the frame's is, no taller than the page. */
const Column = ({ width }: { width: number }) => (
  <Suspense>
    <div className="@container/page flex flex-col" style={{ width }}>
      <FloatingColumn>
        <CatalogsPage />
      </FloatingColumn>
    </div>
  </Suspense>
);

/**
 * The Library's Catalogs, its read seeded, in a column whose floating layer holds the page's action; one story a state: none yet, one of
 * each shape, one added, and one removed or read again. The form itself is `AddCatalog`'s stories.
 */
const meta: Meta<typeof CatalogsPage> = {
  title: 'Pages/CatalogsPage',
  component: CatalogsPage,
  args: {},
  render: () => <Column width={1100} />,
};
export default meta;

type Story = StoryObj<typeof CatalogsPage>;

/** Seeds the page's read with `catalogs`. */
const seededWith = (catalogs: (typeof MARKETPLACE | typeof SKILL_REPOSITORY | typeof PACKAGES)[]) => [
  (Story: () => React.ReactNode) => (
    <QueryClientProvider client={seeded([[catalogsQuery.queryKey, catalogs]])}>
      <Story />
    </QueryClientProvider>
  ),
];

/** No catalog added: the page says so and names the press that adds one, which floats at its foot; no form is on the page. */
export const Empty: Story = {
  decorators: seededWith([]),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-catalogs-none]')).toHaveTextContent('Press Add a catalog');
    await expect(within(canvasElement).getByRole('button', { name: 'Add a catalog' })).toBeEnabled();
    await expect(within(canvasElement).queryByRole('textbox')).toBeNull();
  },
};

/** Three catalogs side by side: each card with its trust label, repository, and counts of what it holds, in reading order. */
export const Wide: Story = {
  decorators: seededWith([MARKETPLACE, SKILL_REPOSITORY, PACKAGES]),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-catalog]')).toHaveLength(3);
    await expect(canvasElement.querySelector('[data-catalog="acme-market"] [data-trust]')?.getAttribute('data-trust')).toBe('trusted');
    await expect(canvasElement.querySelector('[data-catalog="my-skills"] [data-trust]')?.getAttribute('data-trust')).toBe('unreviewed');
    await expect(canvasElement.querySelector('[data-catalog="nemia-packages"] [data-catalog-counts]')?.textContent).toBe(
      '1\xa0template · 2\xa0add-ons · 4\xa0workflows · 1\xa0agent · 4\xa0skills',
    );
    await expect(within(canvasElement).getByRole('link', { name: 'acme-market' }).getAttribute('href')).toBe('/catalogs/acme-market');
  },
};

/** The same at 360 px: the cards stack in one column, the repository breaks, and the action stands clear under the last card. */
export const Narrow: Story = { ...Wide, render: () => <Column width={360} /> };

/** The list the story below reads again. */
const reread = holding();

/** A catalog added from the floating action: the form waits until the page holds the new card, with no reload, then folds. */
export const AddedArrives: Story = {
  tags: ['network'],
  decorators: seededWith([MARKETPLACE]),
  beforeEach: reread.beforeEach,
  parameters: {
    msw: [
      http.get('/api/catalogs', async () => {
        await reread.wait();
        return listOf([MARKETPLACE, PACKAGES]);
      }),
      http.post('/api/catalogs', () => HttpResponse.json(PACKAGES, { status: 201 })),
    ],
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add a catalog' }));
    const plate = await grown('Add a catalog');
    await userEvent.type(within(plate).getByRole('textbox', { name: 'Source' }), 'nemia/packages');
    await userEvent.click(within(plate).getByRole('button', { name: 'Add' }));
    await reread.reached();
    await expect(plate.closest('[data-exiting]')).toBeNull();
    await expect(within(plate).getByRole('button', { name: 'Add' })).toHaveAttribute('aria-disabled', 'true');
    reread.letGo();
    await waitFor(() => expect(canvasElement.querySelector('[data-catalog="nemia-packages"]')).not.toBeNull());
    await waitFor(() => expect(plate).not.toBeInTheDocument());
    await settled(canvasElement);
  },
};

/** The skill repository as a later read finds it: one skill, a day on. */
const REREAD = {
  ...SKILL_REPOSITORY,
  status: { ...SKILL_REPOSITORY.status, readAt: '2026-12-05T11:30:00.000Z', items: SKILL_REPOSITORY.status.items.slice(0, 1) },
} satisfies Catalog;

/** What the api lists the catalogs with. */
const listOf = (items: Catalog[]) =>
  HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'CatalogList', metadata: { resourceVersion: '45' }, items });

/** The catalogs the api holds, for the story that removes them. */
let left: Catalog[] = [];

/** What that story's page reads the catalogs from, which its play redraws the list through. */
let held: QueryClient;

/** The removal that story holds. */
const removal = holding();

/** What has the focus the moment `asked` starts to fold or goes, before the browser draws another frame. */
const focusAsItFolds = (asked: HTMLElement) =>
  new Promise<Element | null>((resolve) => {
    const watch = new MutationObserver(() => {
      if (asked.isConnected && asked.closest('[data-exiting]') === null) return;
      watch.disconnect();
      resolve(document.activeElement);
    });
    watch.observe(document.body, { attributes: true, childList: true, subtree: true });
  });

/**
 * Each catalog removed from its card: it goes without a reload, the focus on the list as the question starts to fold, a frame waited for
 * by nothing; the last one's card goes before its removal is answered, and leaves the empty form, the focus on the list all the same.
 */
export const RemovedGoes: Story = {
  tags: ['network'],
  decorators: [
    (Story) => (
      <QueryClientProvider client={held}>
        <Story />
      </QueryClientProvider>
    ),
  ],
  beforeEach: () => {
    left = [MARKETPLACE, SKILL_REPOSITORY, PACKAGES];
    held = seeded([[catalogsQuery.queryKey, left]]);
    return removal.beforeEach();
  },
  parameters: {
    msw: [
      http.get('/api/catalogs', () => listOf(left)),
      http.delete('/api/catalogs/:name', async ({ params }) => {
        if (params.name === PACKAGES.metadata.name) await removal.wait();
        const gone = left.find((one) => one.metadata.name === params.name);
        left = left.filter((one) => one !== gone);
        return HttpResponse.json(gone);
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const list = page.getByRole('region', { name: 'Catalogs' });
    const removed = async (name: string) => {
      await userEvent.click(page.getByRole('button', { name: `Remove ${name}` }));
      const asked = await within(document.body).findByRole('alertdialog', { name: `Remove ${name}?` });
      const folds = focusAsItFolds(asked);
      await userEvent.click(within(asked).getByRole('button', { name: 'Remove' }));
      return folds;
    };
    const gone = (name: string) => waitFor(() => expect(canvasElement.querySelector(`[data-catalog="${name}"]`)).toBeNull());
    for (const name of ['acme-market', 'my-skills']) {
      await expect(await removed(name)).toBe(list);
      await gone(name);
      await expect(list).toHaveFocus();
    }
    const last = removed('nemia-packages');
    await removal.reached();
    held.setQueryData(catalogsQuery.queryKey, []);
    await gone('nemia-packages');
    await last;
    removal.letGo();
    await waitFor(() => expect(list).toHaveFocus());
    await waitFor(() => expect(canvasElement.querySelector('[data-catalogs-none]')).not.toBeNull());
  },
};

/** Update pressed: once the repository is read again, the card says the new time and what it now holds. */
export const UpdatedReads: Story = {
  tags: ['network'],
  decorators: seededWith([SKILL_REPOSITORY]),
  parameters: {
    msw: [http.post('/api/catalogs/my-skills/update', () => HttpResponse.json(REREAD)), http.get('/api/catalogs', () => listOf([REREAD]))],
  },
  play: async ({ canvasElement }) => {
    const read = () => canvasElement.querySelector('[data-catalog-read]')?.textContent;
    const before = read();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Update my-skills' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-catalog-counts]')?.textContent).toBe('1\xa0skill'));
    await expect(read()).not.toBe(before);
  },
};
