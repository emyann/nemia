import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { Card } from 'objects';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { factoriesQuery } from '@/lib/api/factories';
import { buttonsRight } from '../../../.storybook/buttonsRight';
import { FACTORY, factoryView, queuedCard, seeded, unstartedCard } from '../../../.storybook/fixtures/proposals';
import { phone } from 'ui/stories/phone';
import { takenForGood } from 'ui/stories/play';
import { CardActions } from './CardActions';

/** The name of each card the stand-in api was asked to queue, newest last. */
const queued: string[] = [];

/** A chain of two cards: the first filed, and the second queued behind it. */
const FIRST = { ...unstartedCard('first-slice', FACTORY), chained: true, followedBy: ['second-slice'] };
const SECOND = {
  ...queuedCard('second-slice', FACTORY, 1),
  chained: true,
  phase: 'blocked' as const,
  waits: [{ card: 'first-slice', kind: 'waiting' as const, state: 'filed' as const, stalled: false }],
};

/** The sheet Start chain… opens from a card's menu: which cards of its chain to start, and the press that queues them. */
const meta: Meta<typeof CardActions> = {
  title: 'Store/CardActionsChain',
  component: CardActions,
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/namespaces/:namespace/cards/:name/queue', ({ params }) => {
        const name = String(params.name);
        queued.push(name);
        return HttpResponse.json({
          apiVersion: 'nemia/v1',
          kind: 'Card',
          metadata: { name, namespace: FACTORY, creationTimestamp: '2026-11-15T18:00:00.000Z', resourceVersion: '2' },
          spec: { body: 'Slice it.\n', workflow: 'build' },
          status: {
            state: 'queued',
            runs: [],
            inPlay: true,
            phase: 'notStarted',
            asks: [],
            followedBy: [],
            chained: true,
            title: name,
            file: `${name}.md`,
          },
        } satisfies Card);
      }),
    ],
  },
  args: { entry: SECOND, chain: [FIRST, SECOND], stuck: false, onRefused: fn() },
  render: (args) => (
    <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(FACTORY)]]])}>
      <CardActions {...args} />
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof CardActions>;

/** Opens Start chain… of `second-slice` from its menu, and answers its sheet once it stands still. */
const chainSheet = async (canvas: HTMLElement) => {
  const page = within(document.body);
  await userEvent.click(within(canvas).getByRole('button', { name: 'More actions on second-slice' }));
  await userEvent.click(await page.findByRole('menuitem', { name: 'Start chain…' }));
  const sheet = await page.findByRole('dialog');
  await takenForGood(sheet);
  return sheet;
};

/** Start chain… open: the cards to start, each chosen, then Cancel and Start the chosen at the right. */
export const Open: Story = {
  tags: ['overlay'],
  decorators: [
    (Story) => (
      <div style={{ minHeight: 420 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const sheet = await chainSheet(canvasElement);
    await expect(within(sheet).getByRole('checkbox')).toBeChecked();
    await buttonsRight(sheet, ['Cancel', 'Start the chosen']);
  },
};

/** The same in a phone's window. */
export const OpenNarrow: Story = { ...Open, beforeEach: phone };

/** Cancel closes the sheet and queues nothing; Start the chosen queues each chosen card and closes it. */
export const Started: Story = {
  play: async ({ canvasElement }) => {
    queued.length = 0;
    const page = within(document.body);
    await userEvent.click(within(await chainSheet(canvasElement)).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    await expect(queued).toEqual([]);
    await userEvent.click(within(await chainSheet(canvasElement)).getByRole('button', { name: 'Start the chosen' }));
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    await expect(queued).toEqual(['first-slice']);
  },
};
