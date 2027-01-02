import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { compared } from 'ui/stories/filesFrame';
import { fits, gateIn, Placed, pressIn, saysPress, type GateArgs } from '../../../.storybook/gate';
import { budgets, gateHandlers, gateSent } from '../../../.storybook/fixtures/gate';
import { CARDS, OWED, owed } from 'ui/stories/asked';
import { KEEP } from 'ui/stories/questions';
import { inHours, user } from '../../../.storybook/gateRole';
import { settled } from 'ui/stories/play';

/**
 * What holds the answers of a gate of files: words still being written, which no press goes past, and a viewer who may not answer, or
 * whom the api did not name. What moves is `Run/GateOwedAnswer`'s.
 */
const meta: Meta<GateArgs> = {
  title: 'Run/GateOwedHeld',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { files: owed(OWED.home), place: 'page', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

const ROLE = { name: 'signer', holders: [user('owner')] };

const answer = (root: HTMLElement, name: string) => gateIn(root).getByRole('radio', { name });
const left = (root: HTMLElement, count: number) =>
  waitFor(() => expect(root.querySelector('[data-files-left]')).toHaveAttribute('data-files-left', String(count)));

/** Opens the words of a no on the file shown and writes them, without giving them. */
const writes = async (root: HTMLElement, words: string) => {
  await userEvent.click(answer(root, 'Decline'));
  const box = await waitFor(() => gateIn(root).getByRole('textbox', { name: 'What is wrong' }));
  await waitFor(() => expect(box).toHaveFocus());
  await userEvent.type(box, words);
  return box;
};

/** Accepted, then a no being written: the press waits and so does Send back; given, the no goes with its words. */
export const WordsOpen: Story = {
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    await compared(canvasElement);
    await userEvent.click(answer(canvasElement, 'Accept'));
    await expect(pressIn(canvasElement)).toBeEnabled();
    const box = await writes(canvasElement, 'The rail is cut.');
    await left(canvasElement, 1);
    await expect(pressIn(canvasElement)).toBeDisabled();
    await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(gate.getByText(`Not answered: ${OWED.home.path}`)).toBeVisible());
    await userEvent.click(within(box.closest('form')!).getByRole('button', { name: 'Decline' }));
    await saysPress(canvasElement, 'Send back');
    await expect(gate.getByRole('textbox', { name: 'A word for the next try' })).toBeVisible();
    await userEvent.click(pressIn(canvasElement));
    await waitFor(() =>
      expect(gateSent.approve).toEqual({
        decided: { how: 'own' },
        files: [{ path: OWED.home.path, content: OWED.home.content, answer: 'decline', message: 'The rail is cut.' }],
      }),
    );
    await settled(canvasElement);
  },
};

/** Accept all while a no is being written: that file is left, its words still in their box, the press waits for it, and
 * the no taken back leaves it unanswered. */
export const AcceptAllKeeps: Story = {
  args: { files: owed(OWED.home, OWED.runs, OWED.removed) },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    const box = await writes(canvasElement, 'The rail is cut.');
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: 'Accept all' }));
    await left(canvasElement, 1);
    await expect(box).toHaveValue('The rail is cut.');
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: 'Cancel' }));
    await left(canvasElement, 1);
    await expect(answer(canvasElement, 'Accept')).not.toBeChecked();
    await expect(pressIn(canvasElement)).toBeDisabled();
    await settled(canvasElement);
  },
};

/** A viewer who does not hold the role, at a gate that asks more than files: all of it read, with no control to answer by. */
export const NotYoursAll: Story = {
  args: { role: ROLE, viewer: 'kim', questions: [KEEP], changes: CARDS, budgets: budgets(true) },
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    await compared(canvasElement);
    await expect(gate.getByText(KEEP.title)).toBeVisible();
    await expect(canvasElement.querySelectorAll('[data-change]')).toHaveLength(CARDS.length);
    await expect(canvasElement.querySelector('[data-budget]')).toBeVisible();
    await expect(canvasElement.querySelector('[data-gate-press], [data-send-back], [data-file-answer]')).toBeNull();
    await expect(gate.queryByRole('checkbox')).toBeNull();
    await expect(gate.queryByRole('textbox')).toBeNull();
    await expect(canvasElement.querySelector('[data-questions] :is(fieldset, input, textarea, button)')).toBeNull();
    await expect(canvasElement.querySelector('[data-questions]')).toHaveAttribute('data-questions-state', 'open');
  },
};
export const NotYoursAllNarrow: Story = {
  args: { ...NotYoursAll.args, width: 360 },
  play: async (context) => {
    await NotYoursAll.play!(context);
    await fits(context.canvasElement);
  },
};

/** A viewer the last read names, whose hold has ended since: the files are read, with nothing to answer or press. */
export const HoldEnded: Story = {
  args: { role: { name: 'signer', holders: [user('owner'), user('kim', inHours(-1))] }, viewer: 'kim' },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-gate-holder]')).toHaveTextContent('owner');
    await expect(canvasElement.querySelector('[data-file-answer], [data-gate-press], [data-send-back], [data-accept-all]')).toBeNull();
  },
};

/** The api did not say who the viewer is: the answers are offered, and the api judges them. */
export const ViewerUnread: Story = {
  args: { role: ROLE, viewer: null },
  parameters: { msw: [http.get('/api/selfsubjectreview', () => new HttpResponse(null, { status: 503 })), ...gateHandlers()] },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await waitFor(() => expect(answer(canvasElement, 'Accept')).toBeEnabled());
    await expect(pressIn(canvasElement)).toBeVisible();
  },
};
