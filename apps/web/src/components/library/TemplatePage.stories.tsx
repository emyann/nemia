import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { packagesSeeded } from '../../../.storybook/fixtures/addOns';
import { MILL_SOURCE } from '../../../.storybook/fixtures/templates';
import { saysReading } from '../../../.storybook/unread';
import { templateQuery, templatesQuery } from '@/lib/api/templates';
import { TemplatePage } from './TemplatePage';

/** A template's page in the Library, its reads seeded: `mill`, its workflows and agents, an add-on for it and a factory made from it. */
const meta: Meta<typeof TemplatePage> = {
  title: 'Pages/TemplatePage',
  component: TemplatePage,
  args: { name: 'mill' },
  render: (args) => (
    <Suspense>
      <div style={{ width: 1100 }}>
        <TemplatePage {...args} />
      </div>
    </Suspense>
  ),
  decorators: [
    (Story) => (
      <QueryClientProvider client={packagesSeeded()}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof TemplatePage>;

/** `mill`: its three workflows with their shapes, its agents, the factory made from it and the add-on for it; one way to make one more. */
export const Mill: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-template-workflow]')).toHaveLength(3);
    await expect(canvasElement.querySelectorAll('[data-template-agent]')).toHaveLength(2);
    await expect(canvasElement.querySelector('[data-template-add-on="inspect"] a')?.getAttribute('href')).toBe('/add-ons/inspect');
    await expect(canvasElement.querySelector('[data-made-from]')).toHaveTextContent('2.0.0');
    await expect(within(canvasElement).getByRole('link', { name: 'Create a factory' })).toHaveAttribute(
      'href',
      '/new-factory?template=mill',
    );
  },
};

/** `blank`, the empty template a factory made from none stands on: the form offers it as No template, so its page leads to no form. */
export const Blank: Story = {
  args: { name: 'blank' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-template-page="blank"]')).toBeVisible();
    await expect(within(canvasElement).queryByRole('link', { name: 'Create a factory' })).toBeNull();
  },
};

/**
 * One a catalog lists: marked with its catalog's trust and not as Nemia's, the way back its catalog's, and Create on it by its whole
 * name.
 */
export const FromCatalog: Story = {
  args: { name: MILL_SOURCE },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('heading', { level: 1 })).toHaveTextContent(/^mill$/);
    await expect(page.getByRole('link', { name: 'alice-packages' })).toHaveAttribute('href', '/catalogs/alice-packages');
    await expect([...canvasElement.querySelectorAll('[data-trust]')].map((tag) => tag.getAttribute('data-trust'))).toEqual(['unreviewed']);
    const create = new URL(page.getByRole('link', { name: 'Create a factory' }).getAttribute('href')!, location.origin);
    await expect([create.pathname, create.searchParams.get('template')]).toEqual(['/new-factory', MILL_SOURCE]);
    await expect(canvasElement.querySelector('[data-template-workflow="grind"]')).toBeVisible();
    await expect(
      canvasElement.querySelector('[data-template-add-on="inspect"]'),
      "an add-on's need is matched by its own name",
    ).toBeVisible();
    const article = canvasElement.querySelector('[data-template-page]')!;
    await expect(article.scrollWidth, 'nothing runs past its room').toBeLessThanOrEqual(article.clientWidth);
  },
};

/** The same at a phone's width: the head wraps, and what stands beside the sections stacks under them. */
export const FromCatalogNarrow: Story = {
  ...FromCatalog,
  render: (args) => (
    <Suspense>
      <div className="@container/page" style={{ width: 360 }}>
        <TemplatePage {...args} />
      </div>
    </Suspense>
  ),
};

/** Only the template read: what is read beside it holds its place. */
const besideOut = () => {
  const client = packagesSeeded();
  const kept = new Set([templatesQuery.queryKey, templateQuery('mill').queryKey].map((key) => JSON.stringify(key)));
  client.removeQueries({ predicate: (query) => !kept.has(JSON.stringify(query.queryKey)) });
  return client;
};

/** The template read, its workflows, agents, factories and add-ons still out: each section holds the shape of its rows. */
export const BesideReading: Story = {
  render: (args) => (
    <QueryClientProvider client={besideOut()}>
      <Suspense>
        <div style={{ width: 1100 }}>
          <TemplatePage {...args} />
        </div>
      </Suspense>
    </QueryClientProvider>
  ),
  play: async (context) => {
    for (const label of ['Reading workflows…', 'Reading agents…', 'Reading factories…', 'Reading add-ons…'])
      await saysReading(label)(context);
  },
};
