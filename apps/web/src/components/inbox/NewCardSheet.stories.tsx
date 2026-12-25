import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import type { Card, CardList } from 'objects';
import { SnackbarRegion } from '@/components/ui/ds';
import { factoriesQuery } from '@/lib/api/factories';
import { inboxPageQuery } from '@/lib/api/inbox';
import { FACTORY, factoryView, seeded } from '../../../.storybook/fixtures/proposals';
import { snackbarShown } from '../../../.storybook/play';
import { NewCard, NewCardForm } from './NewCardSheet';

/**
 * The page's New card over a store that holds the factory `nemia` and two labels in use; `form` draws the sheet's form alone, and
 * `said` the snackbar the frame hosts beside it.
 */
const drawn = (factory?: string, form = false, said = false) => (
  <QueryClientProvider
    client={seeded([
      [factoriesQuery.queryKey, [factoryView(FACTORY)]],
      [
        inboxPageQuery({ limit: 1 }).queryKey,
        {
          entries: [],
          counts: { notStarted: 0, blocked: 0, waiting: 0, working: 0, done: 0, failed: 0, cancelled: 0 },
          labels: [
            { key: 'area', value: 'board', cards: 4 },
            { key: 'work', value: 'feature', cards: 2 },
          ],
          next: null,
          remaining: 0,
        },
      ],
    ])}
  >
    {form ? (
      <div style={{ width: 448 }} className="bg-surface-container p-4">
        <NewCardForm shown={factory} onDone={() => undefined} />
      </div>
    ) : (
      <NewCard factory={factory} />
    )}
    {said && <SnackbarRegion />}
  </QueryClientProvider>
);

/** The page's New card, the one filled press of the Inbox, and the side sheet it opens: the new card's fields. */
const meta: Meta<typeof NewCard> = { title: 'Store/NewCardSheet', component: NewCard, tags: ['network'] };
export default meta;

type Story = StoryObj<typeof NewCard>;

/** The press alone, as the page's head draws it. */
export const Closed: Story = {
  args: { factory: undefined },
  render: (args) => drawn(args.factory),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'New card' })).toBeVisible();
  },
};

/** Pressed: the sheet opens with every field of a new card in the look's cut field, and File card the one filled press. */
export const Open: Story = {
  args: { factory: FACTORY },
  render: (args) => drawn(args.factory),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'New card' }));
    const sheet = await within(document.body).findByRole('dialog', { name: 'New card' });
    await waitFor(() => expect(within(sheet).getByRole('textbox', { name: 'Title' })).toBeVisible());
    await expect(within(sheet).getByRole('textbox', { name: 'Details' })).toBeVisible();
    await expect(within(sheet).getByRole('combobox', { name: 'Run it after' })).toBeVisible();
    await expect(within(sheet).getByRole('combobox', { name: 'Labels' })).toBeVisible();
    await expect(within(sheet).getByRole('button', { name: 'File card' })).toBeDisabled();
    await userEvent.type(within(sheet).getByRole('textbox', { name: 'Title' }), 'Decode the reads');
    await expect(within(sheet).getByRole('button', { name: 'File card' })).toBeEnabled();
  },
};

/** The sheet's whole form, drawn in a sheet's width: every field of a new card and the one filled press, File card. */
export const Form: Story = {
  args: { factory: FACTORY },
  render: (args) => drawn(args.factory, true),
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await waitFor(() => expect(form.getByRole('textbox', { name: 'Title' })).toBeVisible());
    await expect(form.getByRole('textbox', { name: 'Details' })).toBeVisible();
    await expect(form.getByRole('combobox', { name: 'Run it after' })).toBeVisible();
    await expect(form.getByRole('combobox', { name: 'Labels' })).toBeVisible();
    await expect(form.getByRole('button', { name: 'File card' })).toBeDisabled();
  },
};

/** The card the stand-in api files, which lacks the two label keys its factory requires: `team`, which takes two values, and `area`. */
const lacking = {
  apiVersion: 'nemia/v1',
  kind: 'Card',
  metadata: { name: 'decode-the-reads', namespace: FACTORY, creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: '1' },
  spec: { body: 'Decode the reads' },
  status: {
    state: 'filed',
    runs: [],
    inPlay: true,
    phase: 'notStarted',
    asks: [],
    followedBy: [],
    chained: false,
    title: 'Decode the reads',
    file: 'decode-the-reads.md',
    labelsMissing: [
      { key: 'team', takes: ['core', 'web'] },
      { key: 'area', takes: [] },
    ],
  },
} satisfies Card;

/** The labels in use read again once a card is filed, which the inbox's every read is: the same two labels, and no card listed. */
const readAgain = http.get('/api/cards', () =>
  HttpResponse.json({
    apiVersion: 'nemia/v1',
    kind: 'CardList',
    metadata: {
      counts: { notStarted: 0, blocked: 0, waiting: 0, working: 0, done: 0, failed: 0, cancelled: 0 },
      labelsInUse: [
        { key: 'area', value: 'board', cards: 4 },
        { key: 'work', value: 'feature', cards: 2 },
      ],
    },
    items: [],
  } satisfies CardList),
);

/**
 * Filed without the labels its factory requires: the card is filed all the same, and the snackbar the frame hosts names it and each key
 * it lacks, with the values its factory takes.
 */
export const FiledLabelsMissing: Story = {
  args: { factory: FACTORY },
  parameters: { msw: [http.post('/api/namespaces/:namespace/cards', () => HttpResponse.json(lacking, { status: 201 })), readAgain] },
  render: (args) => drawn(args.factory, true, true),
  play: async ({ canvasElement, userEvent }) => {
    const form = within(canvasElement);
    await waitFor(() => expect(form.getByRole('textbox', { name: 'Title' })).toBeVisible());
    await userEvent.type(form.getByRole('textbox', { name: 'Title' }), 'Decode the reads');
    await userEvent.click(form.getByRole('button', { name: 'File card' }));
    const said = await snackbarShown(canvasElement.ownerDocument.body);
    await expect(said).toHaveTextContent('decode-the-reads');
    await expect(said).toHaveTextContent('team (core, web), area');
  },
};
