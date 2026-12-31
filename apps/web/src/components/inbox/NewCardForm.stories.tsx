import type { ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import type { Card, CardList } from 'objects';
import { SnackbarRegion } from 'ui/ds';
import { newCardClient } from '../../../.storybook/fixtures/newCard';
import { FACTORY } from '../../../.storybook/fixtures/proposals';
import { snackbarShown } from 'ui/stories/play';
import { NewCardForm } from './NewCardForm';
import { floating } from '../../../.storybook/floating';

type Args = ComponentProps<typeof NewCardForm>;

/** The form of `args` in a sheet's width; `said` draws the snackbar the frame hosts beside it. */
const drawn = (args: Args, said = false) => (
  <QueryClientProvider client={newCardClient()}>
    <div style={{ width: 448 }} className="bg-surface-container p-4">
      <NewCardForm {...args} />
    </div>
    {said && <SnackbarRegion />}
  </QueryClientProvider>
);

/** The new card's form, which the side sheet of New card loads as it first opens. */
const meta: Meta<typeof NewCardForm> = { title: 'Store/NewCardForm', component: NewCardForm, decorators: [floating], tags: ['network'] };
export default meta;

type Story = StoryObj<typeof NewCardForm>;

/** The sheet's whole form, drawn in a sheet's width: every field of a new card and the one filled press, File card. */
export const Form: Story = {
  args: { shown: FACTORY, onDone: () => undefined },
  render: (args) => drawn(args),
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
  parameters: { msw: [http.post('/api/namespaces/:namespace/cards', () => HttpResponse.json(lacking, { status: 201 })), readAgain] },
  args: { shown: FACTORY, onDone: () => undefined },
  render: (args) => drawn(args, true),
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
