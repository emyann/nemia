import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Catalog, CatalogWrite } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { catalogQuery } from '@/lib/api/catalogs';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { addPlan, MARKETPLACE, PACKAGES, SKILL_REPOSITORY } from '../../../.storybook/fixtures/catalogs';
import { upgradeHandler } from '../../../.storybook/fixtures/applied';
import { factoryNamesQuery } from '@/lib/api/factories';
import { CatalogPage } from './CatalogPage';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { grown } from 'ui/stories/play';

/** One catalog's page, its read seeded; one story a state: a marketplace, a skill repository with an installed skill, and a label set. */
const meta: Meta<typeof CatalogPage> = {
  title: 'Pages/CatalogPage',
  component: CatalogPage,
  args: { name: 'my-skills' },
};
export default meta;

type Story = StoryObj<typeof CatalogPage>;

/** A story of `catalog`'s page in a column `width` pixels wide, its read seeded, and the factories the Add sheet offers. */
const of = (catalog: Catalog, width = 800) => ({
  args: { name: catalog.metadata.name },
  render: (args: { name: string }) => (
    <QueryClientProvider
      client={seeded([
        [catalogQuery(catalog.metadata.name).queryKey, catalog],
        [factoryNamesQuery.queryKey, ['forge', 'mill']],
      ])}
    >
      <Suspense>
        <div style={{ width }}>
          <CatalogPage {...args} />
        </div>
      </Suspense>
    </QueryClientProvider>
  ),
});

/** A plugin marketplace: its plugins with what each says it is for, none installable here, so no Installed answer. */
export const Marketplace: Story = {
  ...of(MARKETPLACE),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-item]')).toHaveLength(2);
    await expect(canvasElement.querySelector('[data-item="formatter"]')?.textContent).toContain('plugin');
  },
};

/** A skill repository: each skill says whether it is installed in the library. */
export const Skills: Story = {
  ...of(SKILL_REPOSITORY),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-item="tidy"]')?.textContent).toContain('yes');
    await expect(canvasElement.querySelector('[data-item="packer"]')?.textContent).toContain('no');
  },
};

/** The catalog the api answers a read with: the fixture, until the story's write moves its label. */
let held: Catalog = SKILL_REPOSITORY;

/** Trusted chosen on a skill repository that was unreviewed: the api is sent the spec whole at the resourceVersion read. */
export const TrustChanged: Story = {
  ...of(SKILL_REPOSITORY),
  tags: ['network'],
  parameters: {
    msw: [
      http.get('/api/catalogs/my-skills', () => HttpResponse.json(held)),
      http.put('/api/catalogs/my-skills', async ({ request }) => {
        const sent = (await request.json()) as CatalogWrite;
        if (sent.metadata.resourceVersion !== '42' || sent.spec.trust !== 'trusted' || sent.spec.source !== '/home/me/skills')
          return HttpResponse.json(refusal(422, 'the request is not what the page should send'), { status: 422 });
        held = { ...SKILL_REPOSITORY, spec: { ...SKILL_REPOSITORY.spec, trust: 'trusted' } };
        return HttpResponse.json(held);
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: /Trust/ }));
    await userEvent.click(await within(document.body).findByRole('option', { name: 'trusted' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-trust="trusted"]')).not.toBeNull());
  },
};

/** Remove answered on the catalog's page: the question grows down from the press, and the removal goes back to Catalogs. */
export const RemovedLeaves: Story = {
  ...of(MARKETPLACE),
  tags: ['network'],
  parameters: { msw: [http.delete('/api/catalogs/acme-market', () => HttpResponse.json(MARKETPLACE))] },
  play: async ({ canvasElement }) => {
    const press = within(canvasElement).getByRole('button', { name: 'Remove acme-market' });
    const top = press.getBoundingClientRect().top;
    await userEvent.click(press);
    const asked = await grown('Remove acme-market?');
    await expect(Math.abs(asked.getBoundingClientRect().top - top)).toBeLessThan(3);
    await userEvent.click(within(asked).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(document.querySelector('[data-story-ground]')?.getAttribute('data-at')).toBe('/catalogs'));
  },
};

/** A repository of packages: Add on each add-on and block, on a template its page and a factory made from it, and how many use each. */
export const Packages: Story = {
  ...of(PACKAGES),
  parameters: { msw: { handlers: [upgradeHandler(addPlan())] } },
  tags: ['network'],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-item="sdlc"]')?.querySelector('button')).toBeNull();
    const create = within(canvasElement).getByRole('link', { name: 'Create a factory from sdlc' });
    const to = new URL(create.getAttribute('href')!, location.origin);
    await expect([to.pathname, to.searchParams.get('template')]).toEqual(['/new-factory', 'sdlc@nemia-packages']);
    const leads = [...canvasElement.querySelectorAll('[data-item] a')].map((link) => new URL((link as HTMLAnchorElement).href).pathname);
    await expect(leads.map(decodeURIComponent), 'a template alone has a page').toEqual(['/templates/sdlc@nemia-packages', '/new-factory']);
    await expect(canvasElement.querySelectorAll('[data-item] button')).toHaveLength(11);
    await expect(canvasElement.querySelector('[data-item="writer"]')).toHaveTextContent('1');
    const heads = within(canvasElement).getAllByRole('columnheader');
    await expect(heads.map((head) => head.textContent)).toEqual(['Name', 'Kind', 'Description', 'Installed', 'Used by', 'Add']);
    for (const head of heads) await expect(head).toHaveClass('uppercase');
    await expect(within(canvasElement).getByRole('link', { name: 'Catalogs' })).toHaveAttribute('href', '/catalogs');
  },
};

/** The same in a phone's column: the table keeps its own box. */
export const PackagesNarrow: Story = {
  ...of(PACKAGES, 360),
  parameters: { msw: { handlers: [upgradeHandler(addPlan())] } },
  tags: ['network'],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-item] button')).toHaveLength(11);
  },
};

/** Add on a block opens its sheet over the page. */
export const PackagesAdd: Story = {
  ...of(PACKAGES),
  parameters: { msw: { handlers: [upgradeHandler(addPlan())] } },
  tags: ['network', 'overlay'],
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add writer' }));
    await expect(await within(document.body).findByRole('dialog', { name: 'Add writer' })).toBeInTheDocument();
  },
};
