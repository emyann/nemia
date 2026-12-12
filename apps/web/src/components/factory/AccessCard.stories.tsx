import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { AccessCard } from './AccessCard';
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
        http.put('*/api/factories/:name/access', () => HttpResponse.json({ factory: FACTORY, mode: 'refuse', dryRun: true, refused: [] })),
        http.get('*/api/*', () => HttpResponse.json({ items: [] })),
      ],
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('radio', { name: /Enforce/ }));
    await waitFor(() => expect(document.body.querySelector('[data-access-dialog]')).not.toBeNull());
    await expect(within(canvasElement).getByRole('radio', { name: /Watch/ })).toBeChecked();
  },
};
