import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { catalogsQuery } from '@/lib/api/catalogs';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { MARKETPLACE, SKILL_REPOSITORY } from '../../../.storybook/fixtures/catalogs';
import { CatalogsPage } from './CatalogsPage';
import { refusal } from '../../../.storybook/fixtures/refusal';

/** The Library's Catalogs, its read seeded; one story a state: none yet, one of each shape, and an add the api refuses. */
const meta: Meta<typeof CatalogsPage> = {
  title: 'Pages/CatalogsPage',
  component: CatalogsPage,
  args: {},
  render: () => (
    <Suspense>
      <div style={{ width: 720 }}>
        <CatalogsPage />
      </div>
    </Suspense>
  ),
};
export default meta;

type Story = StoryObj<typeof CatalogsPage>;

/** Seeds the page's read with `catalogs`. */
const seededWith = (catalogs: (typeof MARKETPLACE | typeof SKILL_REPOSITORY)[]) => [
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

/** A marketplace and a skill repository: each with its trust label in ink, its shape, its item count and its source. */
export const Two: Story = {
  decorators: seededWith([MARKETPLACE, SKILL_REPOSITORY]),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-catalog]')).toHaveLength(2);
    await expect(canvasElement.querySelector('[data-catalog="acme-market"] [data-trust]')?.getAttribute('data-trust')).toBe('trusted');
    await expect(canvasElement.querySelector('[data-catalog="my-skills"] [data-trust]')?.getAttribute('data-trust')).toBe('unreviewed');
  },
};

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
