import { type ComponentProps, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import type { Card } from 'objects';
import { SnackbarRegion } from 'ui/ds';
import { factoriesQuery } from '@/lib/api/factories';
import { cardBodyQuery } from '@/lib/api/inbox';
import { storeQuery } from '@/lib/api/store';
import { factoryWorkflowsQuery } from '@/lib/api/workflows';
import type { CardRefusal } from '@/lib/inbox';
import { buttonsRight } from '../../../.storybook/buttonsRight';
import { yourStore } from '../../../.storybook/fixtures/agents';
import { listing, offering } from '../../../.storybook/fixtures/factories';
import { mayAll, pickWorkflow, waysOut } from '../../../.storybook/fixtures/remedies';
import { noRuns } from '../../../.storybook/fixtures/runs';
import { FACTORY, factoryView, queuedCard, seeded, unstartedCard } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { phone } from 'ui/stories/phone';
import { takenForGood } from 'ui/stories/play';
import { CardActions } from './CardActions';
import { Refused } from './InboxParts';

/** What each write of a Start sent the stand-in api, newest last: the card's name and, for a start, its body. */
const sent: { queue: string[]; start: { name: string; body: unknown }[] } = { queue: [], start: [] };

/** The card `name` as the api serves it, its body the brief a start sends. */
const served = (name: string) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Card',
    metadata: { name, namespace: FACTORY, creationTimestamp: '2026-11-15T18:00:00.000Z', resourceVersion: '1' },
    spec: { body: 'Decode the reads.\n', workflow: 'build' },
    status: {
      state: 'filed',
      runs: [],
      inPlay: true,
      phase: 'notStarted',
      asks: [],
      followedBy: [],
      chained: false,
      title: name,
      file: `${name}.md`,
    },
  }) satisfies Card;

/** The api taking a card's body read, its queueing and its start, each kept in `sent`. */
const answers = [
  http.get('/api/cards/:name', ({ params }) => HttpResponse.json(served(String(params.name)))),
  http.post('/api/namespaces/:namespace/cards/:name/queue', ({ params }) => {
    sent.queue.push(String(params.name));
    return HttpResponse.json(served(String(params.name)));
  }),
  http.post('/api/namespaces/:namespace/cards/:name/start', async ({ params, request }) => {
    sent.start.push({ name: String(params.name), body: await request.json() });
    return HttpResponse.json({ id: 'decode-the-reads-r4nd', card: String(params.name) }, { status: 201 });
  }),
];

/** A chain of two cards: the first filed, and the second queued behind it. */
const FIRST = { ...unstartedCard('first-slice', FACTORY), chained: true, followedBy: ['second-slice'] };
const SECOND = {
  ...queuedCard('second-slice', FACTORY, 1),
  chained: true,
  phase: 'blocked' as const,
  waits: [{ card: 'first-slice', kind: 'waiting' as const, state: 'filed' as const, stalled: false }],
};

/** A card's one Start and its menu, over a store that holds the factory `nemia`. */
const meta: Meta<typeof CardActions> = {
  title: 'Store/CardActions',
  component: CardActions,
  tags: ['network'],
  parameters: { msw: answers },
  args: { entry: unstartedCard('decode-the-reads', FACTORY), chain: null, stuck: false, onRefused: fn() },
  render: (args) => (
    <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(FACTORY)]]])}>
      <div style={{ width: 340, display: 'flex', gap: 8 }}>
        <CardActions {...args} />
      </div>
      <SnackbarRegion />
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof CardActions>;

/** A card filed and not started: its Start and its menu button. */
export const Filed: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: 'More actions on decode-the-reads' })).toBeVisible();
  },
};

/** The menu open: start now, edit, what it runs after, what it reads, its name and remove. */
export const MenuOpen: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'More actions on decode-the-reads' }));
    const menu = await within(document.body).findByRole('menu');
    await expect(within(menu).getByRole('menuitem', { name: 'Run it after…' })).toBeVisible();
    await expect(within(menu).getByRole('menuitem', { name: 'Runs it reads…' })).toBeVisible();
  },
};

/** Start on a card that waits on one not done: it queues it, which starts nothing ahead of its chain. */
export const StartChained: Story = {
  args: {
    entry: {
      ...unstartedCard('second-slice', FACTORY),
      chained: true,
      phase: 'blocked',
      waits: [{ card: 'first-slice', kind: 'waiting', state: 'filed', stalled: false }],
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    sent.queue.length = 0;
    sent.start.length = 0;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(sent.queue).toEqual(['second-slice']));
    await expect(sent.start).toEqual([]);
  },
};

/** Start on a free card that names its factory and workflow: it starts it with its body as the brief, in one press, and says so. */
export const StartFree: Story = {
  play: async ({ canvasElement, userEvent }) => {
    sent.queue.length = 0;
    sent.start.length = 0;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(sent.start).toHaveLength(1));
    await expect(sent.start[0]).toMatchObject({ name: 'decode-the-reads', body: { workflow: 'build', brief: 'Decode the reads.\n' } });
    await expect(sent.queue).toEqual([]);
    await waitFor(() => expect(within(document.body).getByText('Card decode-the-reads will start')).toBeVisible());
  },
};

/** The menu of a queued card whose chain still holds a filed card: Start chain… offers it. */
export const MenuChainOpen: Story = {
  args: { entry: SECOND, chain: [FIRST, SECOND] },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'More actions on second-slice' }));
    const menu = await within(document.body).findByRole('menu');
    await expect(within(menu).getByRole('menuitem', { name: 'Start chain…' })).toBeVisible();
  },
};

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
export const ChainOpen: Story = {
  tags: ['network', 'overlay'],
  decorators: [
    (Story) => (
      <div style={{ minHeight: 420 }}>
        <Story />
      </div>
    ),
  ],
  args: { entry: SECOND, chain: [FIRST, SECOND] },
  play: async ({ canvasElement }) => {
    const sheet = await chainSheet(canvasElement);
    await expect(within(sheet).getByRole('checkbox')).toBeChecked();
    await buttonsRight(sheet, ['Cancel', 'Start the chosen']);
  },
};

/** The same in a phone's window. */
export const ChainOpenNarrow: Story = { ...ChainOpen, beforeEach: phone };

/** Cancel closes the sheet and queues nothing; Start the chosen queues each chosen card and closes it. */
export const ChainStarted: Story = {
  args: { entry: SECOND, chain: [FIRST, SECOND] },
  play: async ({ canvasElement }) => {
    sent.queue.length = 0;
    const page = within(document.body);
    await userEvent.click(within(await chainSheet(canvasElement)).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    await expect(sent.queue).toEqual([]);
    await userEvent.click(within(await chainSheet(canvasElement)).getByRole('button', { name: 'Start the chosen' }));
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    await expect(sent.queue).toEqual(['first-slice']);
  },
};

/** The menu of a queued card whose chain has nothing left to start, its first card working: no Start chain…. */
export const MenuChainUnderway: Story = {
  args: { entry: SECOND, chain: [{ ...FIRST, state: 'running', phase: 'working', startedAs: ['first-slice-r1'] }, SECOND] },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'More actions on second-slice' }));
    const menu = await within(document.body).findByRole('menu');
    await expect(within(menu).getByRole('menuitem', { name: 'Copy its name' })).toBeVisible();
    await expect(within(menu).queryByRole('menuitem', { name: 'Start chain…' })).toBeNull();
  },
};

/** A Remove still out, its menu closed: the menu's button waits and opens nothing until the card is gone. */
export const Removing: Story = {
  parameters: { msw: [http.delete('/api/namespaces/:namespace/cards/:name', async () => delay('infinite'))] },
  play: async ({ canvasElement, userEvent }) => {
    const more = within(canvasElement).getByRole('button', { name: 'More actions on decode-the-reads' });
    await userEvent.click(more);
    await userEvent.click(await within(document.body).findByRole('menuitem', { name: 'Remove' }));
    await waitFor(() => expect(more.querySelector('[data-pending]')).not.toBeNull());
    await waitFor(() => expect(within(document.body).queryByRole('menu')).toBeNull());
    await userEvent.click(more);
    await expect(within(document.body).queryByRole('menu')).toBeNull();
  },
};

/** A change of what it runs after, refused: the cards it ran after are back, and the api's words are handed on. */
export const AfterRefused: Story = {
  tags: ['network', 'overlay'],
  decorators: [
    (Story) => (
      <div style={{ minHeight: 420 }}>
        <Story />
      </div>
    ),
  ],
  args: { entry: { ...unstartedCard('decode-the-reads', FACTORY), after: ['first-slice'] } },
  parameters: {
    msw: [
      http.get('/api/namespaces/:namespace/cards/:name', ({ params }) => HttpResponse.json(served(String(params.name)))),
      http.put('/api/namespaces/:namespace/cards/:name', () => HttpResponse.json(refusal(409, 'it is being written'), { status: 409 })),
    ],
  },
  play: async ({ args, canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'More actions on decode-the-reads' }));
    await userEvent.click(await within(document.body).findByRole('menuitem', { name: 'Run it after…' }));
    await takenForGood(await within(document.body).findByRole('dialog'));
    const list = await within(document.body).findByRole('list', { name: 'Runs after' });
    await userEvent.click(within(list).getByRole('button', { name: 'Take first-slice off' }));
    await waitFor(() =>
      expect(args.onRefused).toHaveBeenLastCalledWith(
        expect.objectContaining({ action: 'from', message: expect.stringContaining('being written') }),
      ),
    );
    await waitFor(() => expect(within(list).getByText('first-slice')).toBeVisible());
  },
};

/** The api refusing the first start of a card for its workflow, with another to pick, and taking the next. */
const refusesOnce = [
  ...noRuns,
  mayAll(),
  http.get('/api/cards/:name', ({ params }) => HttpResponse.json(served(String(params.name)))),
  http.post('/api/namespaces/:namespace/cards/:name/start', async ({ params, request }) => {
    sent.start.push({ name: String(params.name), body: await request.json() });
    return sent.start.length === 1
      ? HttpResponse.json(
          refusal(422, 'the factory offers no workflow build', {
            causes: [{ reason: 'FieldValueNotFound', field: 'payload.workflow' }],
            remedies: waysOut([pickWorkflow(['mend', 'tidy'])]),
          }),
          { status: 422 },
        )
      : HttpResponse.json({ id: 'decode-the-reads-r4nd', card: String(params.name) }, { status: 201 });
  }),
];

/** The actions of a card whose page keeps what was refused and draws it beside them, as the Inbox does. */
function Kept({ entry, ...rest }: ComponentProps<typeof CardActions>) {
  const [kept, setKept] = useState<CardRefusal | null>(null);
  return (
    <div style={{ width: 360 }}>
      <CardActions {...rest} entry={entry} onRefused={(refused) => setKept(refused === null ? null : { ...refused, entry })} />
      <Refused refusal={kept} onDone={() => setKept(null)} />
    </div>
  );
}

/**
 * Loads the ways out before the story draws: a refusal draws them lazily (`LazyBlocked`), and their module, fetched and transformed cold,
 * can take longer than a read's wait. What the story waits on is then what the refusal shows.
 */
const waysOutLoaded = async () => {
  await import('../remedy/Blocked');
  return {};
};

/** A start refused from its form, the form closed since: the way out still starts the card, with the workflow picked and its brief. */
export const RefusedThenClosed: Story = {
  loaders: [waysOutLoaded],
  parameters: { msw: refusesOnce },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, [offering()]],
        [storeQuery.queryKey, yourStore],
        [factoryWorkflowsQuery({ factory: FACTORY, repo: '/work/nemia' }).queryKey, [listing('build')]],
        [cardBodyQuery('decode-the-reads').queryKey, 'Decode the reads.\n'],
      ])}
    >
      <Kept {...args} />
      <SnackbarRegion />
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    sent.start.length = 0;
    const page = within(document.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'More actions on decode-the-reads' }));
    await userEvent.click(await page.findByRole('menuitem', { name: 'Start now, ahead of its chain' }));
    const sheet = within(await page.findByRole('dialog', { name: 'Start decode-the-reads' }));
    await userEvent.click(await sheet.findByRole('button', { name: 'Start' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-refused="start"]')).not.toBeNull());
    await userEvent.click(sheet.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    const refused = within(canvasElement.querySelector<HTMLElement>('[data-refused="start"]')!);
    await userEvent.click(await refused.findByRole('button', { name: /Workflows/ }));
    await userEvent.click(await page.findByRole('option', { name: 'tidy' }));
    const press = refused.getByRole('button', { name: 'Pick a workflow' });
    await waitFor(() => expect(press).toBeEnabled());
    await userEvent.click(press);
    await waitFor(() => expect(sent.start).toHaveLength(2));
    await expect(sent.start[1]).toMatchObject({ name: 'decode-the-reads', body: { workflow: 'tidy', brief: 'Decode the reads.\n' } });
    await waitFor(() => expect(canvasElement.querySelector('[data-refused]')).toBeNull());
  },
};
