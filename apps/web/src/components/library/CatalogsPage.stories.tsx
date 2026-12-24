import { Suspense } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Catalog } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { catalogsQuery } from '@/lib/api/catalogs';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { MARKETPLACE, PACKAGES, SKILL_REPOSITORY } from '../../../.storybook/fixtures/catalogs';
import { CatalogsPage } from './CatalogsPage';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { holding } from '../../../.storybook/held';

/**
 * The Library's Catalogs, its read seeded; one story a state: none yet, one of each shape, an add the api refuses, and one removed or read
 * again.
 */
const meta: Meta<typeof CatalogsPage> = {
  title: 'Pages/CatalogsPage',
  component: CatalogsPage,
  args: {},
  render: () => (
    <Suspense>
      <div className="@container/page" style={{ width: 1100 }}>
        <CatalogsPage />
      </div>
    </Suspense>
  ),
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

/** No catalog added: the page says so, and the form to add one is there, its Add held until a source is typed. */
export const Empty: Story = {
  decorators: seededWith([]),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-catalogs-none]')).not.toBeNull();
    await expect(within(canvasElement).getByRole('button', { name: 'Add' })).toBeDisabled();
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

/** The same at 360 px: the cards stack in one column, the repository breaks, the trust choice fills the row. */
export const Narrow: Story = {
  ...Wide,
  render: () => (
    <Suspense>
      <div className="@container/page" style={{ width: 360 }}>
        <CatalogsPage />
      </div>
    </Suspense>
  ),
};

/** A source typed, Trusted chosen and Add pressed: the api is sent both, the new card arrives and the source is cleared. */
export const AddedArrives: Story = {
  tags: ['network'],
  decorators: seededWith([MARKETPLACE]),
  parameters: {
    msw: [
      http.get('/api/catalogs', () =>
        HttpResponse.json({
          apiVersion: 'nemia/v1',
          kind: 'CatalogList',
          metadata: { resourceVersion: '43' },
          items: [MARKETPLACE, PACKAGES],
        }),
      ),
      http.post('/api/catalogs', async ({ request }) => {
        const body = (await request.json()) as { source: string; trust: string };
        sent.push(body);
        return HttpResponse.json(PACKAGES, { status: 201 });
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    sent.length = 0;
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Source' }), 'nemia/packages');
    await userEvent.click(form.getByRole('radio', { name: 'trusted' }));
    await userEvent.click(form.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-catalog="nemia-packages"]')).not.toBeNull());
    await expect(sent).toEqual([{ source: 'nemia/packages', trust: 'trusted' }]);
    await expect(form.getByRole('textbox', { name: 'Source' })).toHaveValue('');
  },
};

/** The bodies the api was sent, for the story above. */
const sent: { source: string; trust: string }[] = [];

/** A source typed and Add pressed for a repository the api refuses: its words are said under the form, and the list is kept. */
export const AddRefused: Story = {
  tags: ['network'],
  decorators: seededWith([MARKETPLACE]),
  parameters: {
    msw: [
      http.get('/api/catalogs', () =>
        HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'CatalogList', metadata: { resourceVersion: '41' }, items: [MARKETPLACE] }),
      ),
      http.post('/api/catalogs', () =>
        HttpResponse.json(refusal(422, '/home/me/notes is no catalog: it holds no marketplace file and no SKILL.md.'), { status: 422 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Source' }), '/home/me/notes');
    await userEvent.click(form.getByRole('button', { name: 'Add' }));
    await form.findByText(/is no catalog/);
    await expect(canvasElement.querySelectorAll('[data-catalog]')).toHaveLength(1);
  },
};

/** A skills.sh link to one skill: a catalog refuses it, and one press takes the link to the Library's Add. */
export const OneSkillRefused: Story = {
  tags: ['network'],
  decorators: seededWith([]),
  parameters: {
    msw: [
      http.get('/api/catalogs', () =>
        HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'CatalogList', metadata: { resourceVersion: '41' }, items: [] }),
      ),
      http.post('/api/catalogs', () =>
        HttpResponse.json(
          refusal(422, 'That page is one skill, and a catalog is a whole repository.', {
            causes: [{ reason: 'FieldValueNotSupported', field: 'source' }],
          }),
          { status: 422 },
        ),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    const link = 'https://www.skills.sh/acme/team-skills/tidy';
    await userEvent.type(form.getByRole('textbox', { name: 'Source' }), link);
    await userEvent.click(form.getByRole('button', { name: 'Add' }));
    const way = await form.findByRole('link', { name: 'Add to Library' });
    const to = new URL(way.getAttribute('href') ?? '', document.baseURI);
    await expect(to.pathname).toBe('/library');
    await expect(Object.fromEntries(to.searchParams)).toEqual({ add: 'skill', from: link });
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
      const asked = await within(document.body).findByRole('dialog', { name: `Remove ${name}?` });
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
