import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { packagesSeeded } from '../../../.storybook/fixtures/addOns';
import { DOCS_PAGES } from '@/lib/docs';
import { TemplatesPage } from './TemplatesPage';

/** The Library's Templates, its reads seeded: `mill`, with an add-on for it and a factory made from it. */
const meta: Meta<typeof TemplatesPage> = {
  title: 'Pages/TemplatesPage',
  component: TemplatesPage,
  args: {},
  render: () => (
    <Suspense>
      <div style={{ width: 960 }}>
        <TemplatesPage />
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

type Story = StoryObj<typeof TemplatesPage>;

/** One template: its name a link to its page, its counts, the add-ons for it and the factories made from it. */
export const One: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-template="mill"] a')?.getAttribute('href')).toBe('/templates/mill');
    await expect(canvasElement.querySelector('[data-template-fact="Factories"]')).toHaveTextContent('1 factory');
    await expect(canvasElement.querySelector('[data-template="mill"] [data-trust="official"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-catalog-line] a')?.getAttribute('href')).toBe(DOCS_PAGES.catalog);
  },
};

/** The same at 360 px: the card stacks and the catalog line wraps, nothing clipped. */
export const Narrow: Story = {
  render: () => (
    <Suspense>
      <div className="@container/page" style={{ width: 360 }}>
        <TemplatesPage />
      </div>
    </Suspense>
  ),
};
