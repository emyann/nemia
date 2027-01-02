import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import { DECLINE_WORDS_MOST, type Proposal } from 'objects';
import { SnackbarRegion } from 'ui/ds';
import { phone } from 'ui/stories/phone';
import { grown, settled, snackbarShown } from 'ui/stories/play';
import { proposalQuery } from '@/lib/api/proposals';
import { declined, definitionsNow, FACTORY, proposal, seeded } from '../../../.storybook/fixtures/proposals';
import { ProposalCard } from './ProposalCard';

/** The proposal every story here draws. */
const NAME = 'nemia-d3cl1';

/** Words on two lines, the second with a name too long for a narrow column. */
const WORDS =
  'The plan step already has a reviewer.\nSee hire-a-reviewer-into-the-plan-step-of-the-build-workflow-of-this-factory-k3x9 instead.';

/**
 * The proposal's own part over `proposal`, in `form`, in a column of the window's width and tall enough to picture the open form, with
 * the snackbar the frame hosts.
 */
function OnProposal({ proposal: held, form }: { proposal: Proposal; form: 'page' | 'chat' }) {
  const [client] = useState(() => seeded([[proposalQuery(FACTORY, NAME).queryKey, held], ...definitionsNow]));
  return (
    <QueryClientProvider client={client}>
      <div className="@container/page min-h-[43rem]">
        <ProposalCard factory={FACTORY} name={NAME} form={form} />
      </div>
      <SnackbarRegion />
    </QueryClientProvider>
  );
}

/** The bodies the declines of a story were sent with. */
const sent: unknown[] = [];

/** The api's decline, which keeps the words it is sent as the api does. */
const declines = http.post('/api/namespaces/:namespace/proposals/:name/decline', async ({ request }) => {
  const body = (await request.json()) as { message?: string };
  sent.push(body);
  return HttpResponse.json(declined(NAME, body.message));
});

/** The api's refusal of a decline. */
const refuses = http.post('/api/namespaces/:namespace/proposals/:name/decline', () =>
  HttpResponse.json(
    {
      kind: 'Status',
      apiVersion: 'nemia/v1',
      status: 'Failure',
      code: 409,
      reason: 'Conflict',
      message: `${NAME} is applied, and only a waiting or an approved proposal is declined.`,
    },
    { status: 409 },
  ),
);

/**
 * Decline on a proposal, drawn where it stands on the proposal's part: the form it grows into, declined with words, refused, and what the
 * page then says. Pictured under reduced motion, so each is drawn at rest; Storybook shows the form grow out of the press and fold back
 * into it, once.
 */
const meta: Meta<typeof OnProposal> = {
  title: 'Factory/DeclineProposal',
  component: OnProposal,
  args: { proposal: proposal(NAME, 'waiting'), form: 'page' },
  beforeEach: () => {
    sent.length = 0;
  },
};
export default meta;

type Story = StoryObj<typeof OnProposal>;

/** Presses Decline and answers the form it grew into. */
const open = async (root: HTMLElement) => {
  await userEvent.click(await within(root).findByRole('button', { name: 'Decline' }));
  return grown('Decline');
};

/** The form stands inside the window, nothing in it is cut sideways, and it holds one filled press. */
const fits = async (form: HTMLElement) => {
  const box = form.getBoundingClientRect();
  await expect(box.left).toBeGreaterThanOrEqual(0);
  await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
  await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
  const body = form.querySelector<HTMLElement>('[data-slot="grow-surface-body"]')!;
  await expect(body.scrollWidth).toBe(body.clientWidth);
  await expect(form.querySelectorAll('[data-cut-button="press"]')).toHaveLength(1);
};

/** Open on the page: why, which may be left empty and takes no more than the api does; Escape folds it, the focus back on its press. */
export const Declining: Story = {
  tags: ['overlay'],
  play: async ({ canvasElement }) => {
    const form = await open(canvasElement);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(form).not.toBeInTheDocument());
    await expect(within(canvasElement).getByRole('button', { name: 'Decline' })).toHaveFocus();
    const again = await open(canvasElement);
    await fits(again);
    await expect(within(again).getByRole('textbox', { name: 'Why (optional)' })).toHaveAttribute('maxlength', String(DECLINE_WORDS_MOST));
    await expect(within(again).getByRole('button', { name: 'Decline' })).toBeEnabled();
  },
};

/** The same in a phone's window. */
export const DecliningNarrow: Story = {
  tags: ['overlay'],
  beforeEach: phone,
  play: async ({ canvasElement }) => fits(await open(canvasElement)),
};

/** Open on the card in the chat, in a phone's window. */
export const DecliningInChat: Story = {
  tags: ['overlay'],
  args: { form: 'chat' },
  beforeEach: phone,
  play: async ({ canvasElement }) => fits(await open(canvasElement)),
};

/** Declined with words: the api is sent them, the form folds, the page says them, and the focus is on the Status box's heading. */
export const DeclineWithWords: Story = {
  tags: ['network'],
  parameters: { msw: [declines] },
  play: async ({ canvasElement }) => {
    const form = await open(canvasElement);
    await userEvent.type(within(form).getByRole('textbox'), '  Twice is enough. ');
    await userEvent.click(within(form).getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(form).not.toBeInTheDocument());
    await expect(sent).toEqual([{ decided: { how: 'own' }, message: 'Twice is enough.' }]);
    await waitFor(() => expect(canvasElement.querySelector('[data-proposal-phase="declined"]')).not.toBeNull());
    await expect(canvasElement.querySelector('[data-proposal-message]')).toHaveTextContent('Twice is enough.');
    await expect(await snackbarShown(document.body)).toHaveTextContent(NAME);
    await waitFor(() => expect(canvasElement.querySelector('[data-proposal-decline]')).toBeNull());
    await expect(within(canvasElement).getByRole('heading', { name: 'status' })).toHaveFocus();
    await settled(canvasElement);
  },
};

/** Refused: the form stays with the words, and the refusal is said once, in it; opened again, it is empty and says none. */
export const DeclineRefused: Story = {
  tags: ['network', 'overlay'],
  parameters: { msw: [refuses] },
  play: async ({ canvasElement }) => {
    const typed = async () => {
      const form = await open(canvasElement);
      await expect(within(form).getByRole('textbox')).toHaveValue('');
      await expect(form.querySelector('[data-refused]')).toBeNull();
      await userEvent.type(within(form).getByRole('textbox'), 'Not now.');
      await userEvent.click(within(form).getByRole('button', { name: 'Decline' }));
      await waitFor(() => expect(form.querySelector('[data-refused]')).toHaveTextContent('is applied'));
      return form;
    };
    const form = await typed();
    await expect(within(form).getByRole('textbox')).toHaveValue('Not now.');
    await expect(canvasElement.querySelector('[data-proposal-refused]')).toBeNull();
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Decline' })).toBeNull());
    await typed();
  },
};

/** The words of who declined it stand in place of the machinery's sentence, their lines kept. */
export const DeclinedWithWords: Story = {
  args: { proposal: declined(NAME, WORDS, { how: 'relayed', of: 'ann' }) },
  play: async ({ canvasElement }) => {
    const said = canvasElement.querySelector<HTMLElement>('[data-proposal-message]')!;
    await expect(said.textContent).toBe(WORDS);
    await expect(canvasElement.querySelector('[data-decided="relayed"]')).toHaveTextContent("on ann's word");
    await expect(said.scrollWidth).toBeLessThanOrEqual(said.clientWidth);
  },
};

/** The same in a phone's window: the long name breaks and nothing is cut. */
export const DeclinedWithWordsNarrow: Story = {
  ...DeclinedWithWords,
  beforeEach: phone,
};
