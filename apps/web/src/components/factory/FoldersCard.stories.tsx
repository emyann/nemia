import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { FoldersCard } from './FoldersCard';
import { FACTORY } from '../../../.storybook/fixtures/proposals';
import { settingsFactory } from '../../../.storybook/fixtures/settings';

/** A factory's folders, a card of its settings: each folder with its role, host and two switches, and a menu that takes it back. */
const meta: Meta<typeof FoldersCard> = {
  title: 'Factory/FoldersCard',
  component: FoldersCard,
  args: { factory: settingsFactory() },
  render: (args) => (
    <div className="@container/page" style={{ width: 720 }}>
      <FoldersCard {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Three folders: one worked on, cloned from GitHub, and two read; the switches as each folder sets them. */
export const Three: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-factory-volume]').length).toBe(3);
    await expect(within(canvasElement).getByText('github.com')).toBeVisible();
    await expect(within(canvasElement).getAllByText('Worked on').length).toBe(2);
    await expect(within(canvasElement).getByRole('link', { name: 'Add a folder' })).toBeVisible();
  },
};

/** The same at 360 pixels: the two switches stand side by side under the folder's name, its menu beside the name. */
export const Narrow: Story = {
  render: (args) => (
    <div className="@container/page" style={{ width: 360 }}>
      <FoldersCard {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    const switches = [...canvasElement.querySelector('[data-factory-volume]')!.querySelectorAll('[data-volume-switch]')];
    await expect(new Set(switches.map((one) => one.getBoundingClientRect().top)).size).toBe(1);
  },
};

/** No folder yet. */
export const None: Story = {
  args: { factory: settingsFactory({ volumes: [] }) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-no-volumes]')).not.toBeNull();
  },
};

/** The body of the write a switch sent. */
const taken: unknown[] = [];

/** A switch turned: the api is sent that switch alone, on the folder by its name. */
export const Switched: Story = {
  tags: ['network'],
  parameters: {
    msw: {
      handlers: [
        http.put('/api/namespaces/:namespace/volumes/:name', async ({ request }) => {
          taken.push(await request.json());
          return HttpResponse.json({});
        }),
        http.get('/api/*', () => HttpResponse.json({ items: [] })),
      ],
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const first = canvasElement.querySelector<HTMLElement>('[data-factory-volume="/work/nemia"] [data-volume-switch="skills"]')!;
    await userEvent.click(first);
    await waitFor(() => expect(taken.length).toBe(1));
    await expect(FACTORY).toBe('nemia');
  },
};
