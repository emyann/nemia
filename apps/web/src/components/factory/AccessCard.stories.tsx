import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { AccessCard } from './AccessCard';
import { holding } from 'ui/stories/held';
import { buttonsRight } from '../../../.storybook/buttonsRight';
import { saysPending } from '../../../.storybook/unread';
import { FACTORY, factoryView, seeded } from '../../../.storybook/fixtures/proposals';

/** A factory's access, a card of its settings: Watch or Enforce, the noted calls and the roles. */
const meta: Meta<typeof AccessCard> = {
  title: 'Factory/AccessCard',
  component: AccessCard,
  args: { factory: factoryView(FACTORY) },
  render: (args) => (
    <QueryClientProvider client={seeded([])}>
      <div style={{ width: 480 }}>
        <AccessCard {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Watch chosen, with its two links. */
export const Watching: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('radio', { name: /Watch/ })).toBeChecked();
    await expect(page.getByRole('link', { name: 'Noted calls' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Roles' })).toBeVisible();
  },
};

/** Enforce chosen. */
export const Enforcing: Story = {
  args: { factory: { ...factoryView(FACTORY), access: 'refuse' } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('radio', { name: /Enforce/ })).toBeChecked();
  },
};

/** Choosing Enforce asks the api for its dry run and opens the dialog; the choice stays Watch until it is confirmed. */
export const ChoosingEnforce: Story = {
  tags: ['network', 'overlay'],
  parameters: {
    msw: {
      handlers: [
        http.put('/api/factories/:name/access', () => HttpResponse.json({ factory: FACTORY, mode: 'refuse', dryRun: true, refused: [] })),
        http.get('/api/*', () => HttpResponse.json({ items: [] })),
      ],
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('radio', { name: /Enforce/ }));
    const dialog = await within(document.body).findByRole('dialog', { name: 'Enforce access?' });
    await expect(within(canvasElement).getByRole('radio', { name: /Watch/ })).toBeChecked();
    await buttonsRight(dialog, ['Not now', 'Enforce']);
  },
};

/** The dry run held in `ReadingCalls`. */
const dryRun = holding();

/** Enforce chosen, what it would refuse still read: the dialog says so. */
export const ReadingCalls: Story = {
  tags: ['network', 'overlay'],
  beforeEach: dryRun.beforeEach,
  render: (args) => (
    <QueryClientProvider client={seeded([])}>
      <div style={{ width: 480, minHeight: 640 }}>
        <AccessCard {...args} />
      </div>
    </QueryClientProvider>
  ),
  parameters: {
    msw: {
      handlers: [
        http.put('/api/factories/:name/access', async () => {
          await dryRun.wait();
          return HttpResponse.json({ factory: FACTORY, mode: 'refuse', dryRun: true, refused: [] });
        }),
        http.get('/api/*', () => HttpResponse.json({ items: [] })),
      ],
    },
  },
  play: async (context) => {
    await context.userEvent.click(within(context.canvasElement).getByRole('radio', { name: /Enforce/ }));
    await saysPending('Reading calls…')(context);
    await dryRun.reached();
  },
};

/** The switch held in `Switching`. */
const switched = holding();

/** Enforce pressed and its answer still out: Not now closes the dialog all the same, as Escape does. */
export const Switching: Story = {
  tags: ['network', 'overlay'],
  beforeEach: switched.beforeEach,
  parameters: {
    msw: {
      handlers: [
        http.put('/api/factories/:name/access', async ({ request }) => {
          const isDry = new URL(request.url).searchParams.has('dryRun');
          if (!isDry) await switched.wait();
          return HttpResponse.json({ factory: FACTORY, mode: 'refuse', dryRun: isDry, refused: [] });
        }),
        http.get('/api/*', () => HttpResponse.json({ items: [] })),
      ],
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('radio', { name: /Enforce/ }));
    const dialog = within(await within(document.body).findByRole('dialog', { name: 'Enforce access?' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Enforce' }));
    await switched.reached();
    await userEvent.click(dialog.getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
  },
};
