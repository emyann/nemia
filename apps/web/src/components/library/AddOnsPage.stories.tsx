import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { INSPECT, LEDGER, PICTURED, WIDE, iconHandler, marksIn, packagesSeeded } from '../../../.storybook/fixtures/addOns';
import { saysReading } from '../../../.storybook/unread';
import { forgetStored } from '@/lib/stored';
import { DOCS_PAGES } from '@/lib/docs';
import { AddOnsPage } from './AddOnsPage';
import { LibraryReading } from './LibraryReading';

/** The Library's Add-ons, their reads seeded: `inspect` for `mill`, and `ledger` for any factory; one story a state. */
const meta: Meta<typeof AddOnsPage> = {
  title: 'Pages/AddOnsPage',
  component: AddOnsPage,
  args: {},
  beforeEach: () => forgetStored('nemia.addons.layout'),
  render: () => (
    <Suspense>
      <div style={{ width: 1100 }}>
        <AddOnsPage />
      </div>
    </Suspense>
  ),
};
export default meta;

type Story = StoryObj<typeof AddOnsPage>;

/** Seeds the page's reads with `addOns`. */
const seededWith = (addOns = [INSPECT, LEDGER]) => [
  (Story: () => React.ReactNode) => (
    <QueryClientProvider client={packagesSeeded(addOns)}>
      <Story />
    </QueryClientProvider>
  ),
];

/** Two add-ons as cards: where each step goes, what each brings, what it works with and the factory that has it. */
export const Grid: Story = {
  decorators: seededWith(),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-ons-page]')?.getAttribute('data-layout')).toBe('grid');
    await expect(canvasElement.querySelector('[data-add-on="inspect"] [data-add-on-place="inspect"]')).toHaveTextContent(
      'inspect before pack, in cast',
    );
    await expect(canvasElement.querySelector('[data-add-on="ledger"]')).toHaveTextContent('Any factory');
    await expect(canvasElement.querySelector('[data-add-on="inspect"] [data-trust="official"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-catalog-line] a')?.getAttribute('href')).toBe(DOCS_PAGES.catalog);
  },
};

/** The same at 360 px: the cards stack, and the catalog line wraps above the layout choice. */
export const Narrow: Story = {
  decorators: seededWith(),
  render: () => (
    <Suspense>
      <div className="@container/page" style={{ width: 360 }}>
        <AddOnsPage />
      </div>
    </Suspense>
  ),
};

/** Three add-ons whose marks take one box: a square picture, a wide one drawn whole, and the plain mark of one that names none. */
export const Pictures: Story = {
  tags: ['network'],
  decorators: seededWith([PICTURED, WIDE, LEDGER]),
  parameters: { msw: { handlers: [iconHandler] } },
  render: () => (
    <Suspense>
      <div className="@container/page" data-column style={{ width: 1100 }}>
        <AddOnsPage />
      </div>
    </Suspense>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(marksIn(canvasElement)).toEqual([
        ['picture', 44, 44],
        ['picture', 44, 44],
        ['plain', 44, 44],
      ]),
    );
    const column = canvasElement.querySelector('[data-column]')!;
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};

/** The same at 360 px: each name and its tags wrap beside its mark, whose box keeps its size. */
export const PicturesNarrow: Story = {
  ...Pictures,
  render: () => (
    <Suspense>
      <div className="@container/page" data-column style={{ width: 360 }}>
        <AddOnsPage />
      </div>
    </Suspense>
  ),
};

/** List pressed: the same add-ons as rows, and the choice kept. */
export const List: Story = {
  decorators: seededWith(),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('radio', { name: 'List' }));
    await expect(within(canvasElement).getByRole('table', { name: 'Add-ons' })).toBeVisible();
    await expect(canvasElement.querySelectorAll('[role="row"][data-add-on]')).toHaveLength(2);
  },
};

/** No add-on built in: the page says so. */
export const None: Story = {
  decorators: seededWith([]),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-ons-none]')).not.toBeNull();
  },
};

/** The page while its read is out, as its route draws it: the shape of the library, named for a screen reader. */
export const Reading: Story = {
  render: () => (
    <div style={{ width: 1100 }}>
      <LibraryReading />
    </div>
  ),
  play: saysReading('Reading library…'),
};
