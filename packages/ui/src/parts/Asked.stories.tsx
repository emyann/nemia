import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor } from 'storybook/test';
import { ASKS, budgetsOf, CARDS, OWED, owed } from '../../stories/asked.ts';
import { compared } from '../../stories/filesFrame.ts';
import { fits, PartAt, type PartArgs } from '../../stories/partAt.tsx';
import { atRest } from '../../stories/play.ts';
import { KEEP, TOLD } from '../../stories/questions.ts';
import { contextOf } from '../../stories/viewContext.ts';
import type { ViewPlain } from '../facts/viewContext.ts';
import type { View } from '../facts/viewParts.ts';
import { ViewNode } from './ViewNode.tsx';

/** A view with a text at each end, and every part a person answers between them. */
const VIEW = {
  root: 'root',
  elements: {
    root: {
      type: 'Stack',
      props: {},
      children: ['before', 'files', 'field:asks', 'field:cards', 'field:open', 'field:caps', 'after'],
    },
    before: { type: 'Prose', props: { text: 'Finished runs are read for months, and their transcripts almost never.' }, children: [] },
    files: { type: 'ChangedFiles', props: {}, children: [] },
    'field:asks': { type: 'Asks', props: { field: 'asks' }, children: [] },
    'field:cards': { type: 'Changes', props: { items: { $state: '/output/cards' } }, children: [] },
    'field:open': { type: 'Questions', props: { field: 'open' }, children: [] },
    'field:caps': { type: 'Budgets', props: {}, children: [] },
    after: { type: 'Prose', props: { text: 'Nothing is removed before you say so.' }, children: [] },
  },
} as unknown as View;

const DATA: Partial<ViewPlain['data']> = {
  output: { cards: [], open: [{}], asks: [{}], caps: [] },
  questions: { open: [KEEP] },
  asks: [ASKS.toDo],
  changes: CARDS,
  budgets: budgetsOf('proposed'),
  owed: owed(OWED.home, OWED.runs),
};

/** The heading over each part that waits for an answer, in the order drawn. */
const headed = (root: HTMLElement) => [...root.querySelectorAll('[data-asked]')].map((one) => one.getAttribute('aria-label'));

/** What a person answers in a view, each part under its own heading and parted by a hairline while it waits. */
const meta: Meta<PartArgs & { state: 'open' | 'settled' }> = {
  title: 'Run/Asked',
  args: { answers: true, width: 860, state: 'open', onWrite: fn() },
  render: ({ state, ...args }) =>
    args.answers ? (
      <PartAt {...args} data={DATA}>
        {(context) => <ViewNode view={VIEW} at="root" context={context} />}
      </PartAt>
    ) : (
      <div className="@container/view" style={{ width: args.width, maxWidth: '100%' }}>
        <ViewNode view={VIEW} at="root" context={contextOf({ state, data: DATA })} />
      </div>
    ),
};
export default meta;

type Story = StoryObj<PartArgs & { state: 'open' | 'settled' }>;

/** To answer: Accept all says yes to every file left, and puts the focus on the first answer. */
export const Answer: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await compared(canvasElement);
    await expect(headed(canvasElement)).toEqual(['Changed files', 'For you to do', 'Confirm', 'Decide', 'Budgets']);
    await expect(canvasElement.querySelector('[data-files-left="2"]')).not.toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Accept all' }));
    await expect(canvasElement.querySelector('[data-files-left="0"]')).not.toBeNull();
    await expect(canvas.queryByRole('button', { name: 'Accept all' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-answer', 'accept'));
    await fits(canvasElement);
    atRest();
  },
};

/** To answer, in a phone's column. */
export const AnswerNarrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await fits(canvasElement);
  },
};

/** Read by a viewer who may not answer: nothing to press, and the changes and budgets say themselves whose they are. */
export const Read: Story = {
  args: { answers: false },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(headed(canvasElement)).toEqual(['Changed files', 'To do', 'Questions']);
    await expect(canvasElement.querySelector('[data-accept-all]')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-gate-changes], [data-gate-budgets]').length).toBe(2);
    await expect(canvasElement.querySelector('[data-view-field="caps"]')).toBeNull();
    await fits(canvasElement);
  },
};

/** Read, in a phone's column. */
export const ReadNarrow: Story = { args: { answers: false, width: 360 }, play: Read.play! };

/** Once it is answered, each field is headed by its own title, as any other. */
export const Settled: Story = {
  args: { answers: false, state: 'settled' },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(headed(canvasElement)).toEqual([]);
    await expect(canvasElement.querySelector('[data-view-field="open"] h3')).toHaveTextContent('Open');
  },
};

/** Two fields that ask: one is headed by the title its schema gives it, and one given none by `Decide`, never by its name. */
export const SeveralFields: Story = {
  render: (args) => (
    <PartAt
      {...args}
      data={{ output: { scope: [{}], when: [{}] }, questions: { scope: [KEEP], when: [TOLD] }, titles: { scope: 'Scope' } }}
    >
      {(context) => (
        <ViewNode
          view={
            {
              root: 'root',
              elements: {
                root: { type: 'Stack', props: {}, children: ['field:scope', 'field:when'] },
                'field:scope': { type: 'Questions', props: { field: 'scope' }, children: [] },
                'field:when': { type: 'Questions', props: { field: 'when' }, children: [] },
              },
            } as unknown as View
          }
          at="root"
          context={context}
        />
      )}
    </PartAt>
  ),
  play: async ({ canvasElement }) => expect(headed(canvasElement)).toEqual(['Scope', 'Decide']),
};
