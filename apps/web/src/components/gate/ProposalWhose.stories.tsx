import { useState } from 'react';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import type { Decided } from 'objects';
import { SnackbarRegion } from 'ui/ds';
import { grown, settled } from 'ui/stories/play';
import { proposalQuery } from '@/lib/api/proposals';
import { declined, definitionsNow, FACTORY, proposal, seeded } from '../../../.storybook/fixtures/proposals';
import { ProposalCard } from './ProposalCard';

/** The form it is drawn in, and how wide. */
type Args = { form: 'page' | 'chat'; width: number };

/** The proposal every story here draws. */
const NAME = 'nemia-wh0s3';

/** What the board has read: the proposal waiting, and the definitions it changes. */
const waitingRead = () => seeded([[proposalQuery(FACTORY, NAME).queryKey, proposal(NAME, 'waiting')], ...definitionsNow]);

/** The proposal as `client` has read it, in `form`, `width` wide. */
function Read({ client, form, width }: Args & { client: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <div data-holder className="@container/page" style={{ width, maxWidth: '100%' }}>
        <ProposalCard factory={FACTORY} name={NAME} form={form} />
      </div>
      <SnackbarRegion />
    </QueryClientProvider>
  );
}

/** It waiting. */
function Waiting(args: Args) {
  const [client] = useState(waitingRead);
  return <Read client={client} {...args} />;
}

/** What an answer was sent with. */
type Sent = { message?: string; decided: Decided };
const sent: Sent[] = [];

/** The api's approval and decline, each answered with the decision it was sent. */
const answers = [
  http.post('/api/namespaces/:namespace/proposals/:name/approve', async ({ request }) => {
    const body = (await request.json()) as Sent;
    sent.push(body);
    const made = proposal(NAME, 'applied');
    const approvedBy = { by: 'person', at: made.metadata.creationTimestamp, decided: body.decided };
    return HttpResponse.json({ ...made, status: { ...made.status, approvedBy } });
  }),
  http.post('/api/namespaces/:namespace/proposals/:name/decline', async ({ request }) => {
    const body = (await request.json()) as Sent;
    sent.push(body);
    return HttpResponse.json(declined(NAME, body.message, body.decided));
  }),
];

/** A proposal judged on another's word, in a phone's column: said beside the presses, sent with the one pressed, and then said of it. */
const meta: Meta<typeof Waiting> = {
  title: 'Factory/ProposalWhose',
  component: Waiting,
  args: { form: 'chat', width: 328 },
  tags: ['network'],
  parameters: { msw: answers },
  beforeEach: () => {
    sent.length = 0;
  },
};
export default meta;

type Story = StoryObj<typeof Waiting>;

/** Says it is ann's decision, and reads that nothing runs past the column. */
const onAnns = async (root: HTMLElement) => {
  await userEvent.click(await within(root).findByRole('button', { name: 'For someone else' }));
  await expect(root.querySelector('[data-proposal-approve]')).toBeDisabled();
  await userEvent.keyboard('ann');
  const holder = root.querySelector('[data-holder]')!;
  await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
};

/** Named, before either press. */
export const Named: Story = {
  play: async ({ canvasElement }) => {
    await onAnns(canvasElement);
    await settled(canvasElement);
  },
};

/** Approved on a user's word, on its page, which then says so under who approved it. */
export const Approved: Story = {
  args: { form: 'page' },
  play: async ({ canvasElement }) => {
    await onAnns(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('button', { name: /^Approve/ }));
    await waitFor(() => expect(canvasElement.querySelector('[data-decided="relayed"]')).toHaveTextContent("on ann's word"));
    await waitFor(() => expect(canvasElement.querySelector('[data-proposal-phase="applied"]')).not.toBeNull());
    await expect(sent).toEqual([{ decided: { how: 'relayed', of: 'ann' } }]);
    await settled(canvasElement);
  },
};

/** Declined on a user's word. */
export const Declined: Story = {
  play: async ({ canvasElement }) => {
    await onAnns(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Decline' }));
    const form = await grown('Decline');
    await userEvent.type(within(form).getByRole('textbox'), 'Not now.');
    await userEvent.click(within(form).getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-proposal-phase="declined"]')).not.toBeNull());
    await expect(sent).toEqual([{ decided: { how: 'relayed', of: 'ann' }, message: 'Not now.' }]);
    await settled(canvasElement);
  },
};

/** The read of `UndoneAfterAnother`, which its play moves as an approval given elsewhere does. */
const elsewhere = waitingRead();

/** Approved elsewhere while the field stood open with nobody named: the undo answers nothing, so it goes. */
export const UndoneAfterAnother: Story = {
  args: { form: 'page' },
  parameters: {
    msw: [http.post('/api/namespaces/:namespace/proposals/:name/undo', () => HttpResponse.json(proposal('nemia-und0', 'waiting')))],
  },
  render: (args) => <Read client={elsewhere} {...args} />,
  play: async ({ canvas, canvasElement }) => {
    const key = proposalQuery(FACTORY, NAME).queryKey;
    elsewhere.setQueryData(key, proposal(NAME, 'waiting'));
    await userEvent.click(await canvas.findByRole('button', { name: 'For someone else' }));
    elsewhere.setQueryData(key, proposal(NAME, 'applied'));
    await userEvent.click(await canvas.findByRole('button', { name: 'Propose undo' }));
    await waitFor(() => expect(elsewhere.getQueryData(proposalQuery(FACTORY, 'nemia-und0').queryKey)).toBeDefined());
    await settled(canvasElement);
  },
};
