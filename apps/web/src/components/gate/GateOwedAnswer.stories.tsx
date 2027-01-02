import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import { compared } from 'ui/stories/filesFrame';
import { fits, gateIn, Placed, pressIn, saysPress, type GateArgs } from '../../../.storybook/gate';
import { budgets, gateHandlers, gateSent } from '../../../.storybook/fixtures/gate';
import { OWED, owed } from 'ui/stories/asked';
import { KEEP } from 'ui/stories/questions';
import { settled } from 'ui/stories/play';

/**
 * What a person does with the files of a gate, and what is sent for it. What moves: the count rolls, the plate shown is cut, and the words
 * of a decline unfold under it.
 */
const meta: Meta<GateArgs> = {
  title: 'Run/GateOwedAnswer',
  tags: ['network'],
  parameters: { msw: gateHandlers() },
  args: { files: owed(OWED.home, OWED.runs, OWED.removed), place: 'page', width: 720 },
  render: (args) => <Placed {...args} />,
};
export default meta;

type Story = StoryObj<GateArgs>;

/** The answers of the file in the frame, or of the row at `path`. */
const answersOf = (root: HTMLElement, path?: string) =>
  within(root.querySelector<HTMLElement>(`[data-file-answer="${path === undefined ? 'frame' : `row:${path}`}"]`)!);
const accept = (root: HTMLElement, path?: string) => answersOf(root, path).getByRole('radio', { name: 'Accept' });
const decline = (root: HTMLElement, path?: string) => answersOf(root, path).getByRole('radio', { name: 'Decline' });

/** Waits until `count` files are said to be left. */
const left = (root: HTMLElement, count: number) =>
  waitFor(() => expect(root.querySelector('[data-files-left]')).toHaveAttribute('data-files-left', String(count)));

/** Declines the file in the frame with `words`. */
const declineWith = async (root: HTMLElement, words: string) => {
  await userEvent.click(decline(root));
  const box = await waitFor(() => gateIn(root).getByRole('textbox', { name: 'What is wrong' }));
  await waitFor(() => expect(box).toHaveFocus());
  const form = within(box.closest('form')!);
  await expect(form.getByRole('button', { name: 'Decline' })).toBeDisabled();
  await userEvent.type(box, words);
  await userEvent.click(form.getByRole('button', { name: 'Decline' }));
};

/** The gate says what the api took. */
const taken = (root: HTMLElement, words: RegExp) =>
  waitFor(() => expect(root.querySelector('[data-gate="taken"]')).toHaveTextContent(words));

/** Enter on Accept twice: each goes on to the next file and leaves the focus on Accept, and the press waits for the third. */
export const Accepting: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    accept(canvasElement).focus();
    await userEvent.keyboard('{Enter}');
    await left(canvasElement, 2);
    await expect(accept(canvasElement)).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await left(canvasElement, 1);
    await expect(accept(canvasElement)).toHaveFocus();
    const plates = gateIn(canvasElement);
    await expect(plates.getByRole('button', { name: `${OWED.home.path}, accepted` })).toBeVisible();
    await expect(plates.getByRole('button', { name: `${OWED.removed.path}, shown` })).toBeVisible();
    await expect(pressIn(canvasElement)).toBeDisabled();
    await settled(canvasElement);
  },
};

/** The words of a no being written, in place under the file. */
export const Declining: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await userEvent.click(decline(canvasElement));
    await waitFor(() => expect(gateIn(canvasElement).getByRole('textbox', { name: 'What is wrong' })).toHaveFocus());
    await userEvent.keyboard('The action is under the fold.');
    await settled(canvasElement);
  },
};
export const DecliningNarrow: Story = {
  args: { width: 360 },
  play: async (context) => {
    await Declining.play!(context);
    await fits(context.canvasElement);
  },
};

/** One declined with words and the rest accepted: the press sends the work back, with each answer at its content and nothing beside. */
export const Declined: Story = {
  args: { questions: [KEEP], budgets: budgets(true) },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await declineWith(canvasElement, 'The action is under the fold.');
    await left(canvasElement, 2);
    await expect(canvasElement.querySelector('[data-send-back]')).toBeNull();
    await userEvent.click(accept(canvasElement));
    await userEvent.click(accept(canvasElement));
    await left(canvasElement, 0);
    await saysPress(canvasElement, 'Send back');
    await userEvent.click(pressIn(canvasElement));
    await taken(canvasElement, /try 2 asked/);
    await expect(gateSent.approve).toEqual({
      decided: { how: 'own' },
      files: [
        { path: OWED.home.path, content: OWED.home.content, answer: 'decline', message: 'The action is under the fold.' },
        { path: OWED.runs.path, content: OWED.runs.content, answer: 'accept' },
        { path: OWED.removed.path, content: null, answer: 'accept' },
      ],
    });
    await settled(canvasElement);
  },
};

/** Accept all takes what is left: the file declined before stays declined, its words under it. */
export const AcceptAllButOne: Story = {
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await declineWith(canvasElement, 'The action is under the fold.');
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: 'Accept all' }));
    await left(canvasElement, 0);
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: `${OWED.home.path}, declined` }));
    await expect(canvasElement.querySelector('[data-declined-words]')).toHaveTextContent('The action is under the fold.');
    await saysPress(canvasElement, 'Send back');
    await compared(canvasElement);
    await settled(canvasElement);
  },
};

/** Accept all with none declined: the press approves, with one accept a file. */
export const AcceptAllSent: Story = {
  args: { files: owed(OWED.home, OWED.font) },
  play: async ({ canvasElement }) => {
    await userEvent.click(gateIn(canvasElement).getByRole('button', { name: 'Accept all' }));
    await left(canvasElement, 0);
    await saysPress(canvasElement, 'Approve');
    await userEvent.click(pressIn(canvasElement));
    await taken(canvasElement, /approved, try 1/);
    await expect(gateSent.approve).toEqual({
      decided: { how: 'own' },
      files: [OWED.home, OWED.font].map(({ path, content }) => ({ path, content, answer: 'accept' })),
    });
    await settled(canvasElement);
  },
};

/** Going on to a file with no preview takes the focus to its own Accept, and back to the frame from the last. */
export const OnToARow: Story = {
  args: { files: owed(OWED.home, OWED.font) },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    accept(canvasElement).focus();
    await userEvent.keyboard('{Enter}');
    await left(canvasElement, 1);
    await expect(accept(canvasElement, OWED.font.path)).toHaveFocus();
    await settled(canvasElement);
  },
};

/** Send back with none answered: its words are said of every file, and it asks nothing of the session. */
export const SentBackWhole: Story = {
  play: async ({ canvasElement }) => {
    const gate = gateIn(canvasElement);
    await userEvent.click(gate.getByRole('button', { name: 'Send back' }));
    await userEvent.type(await gate.findByRole('textbox', { name: 'What to change' }), 'Draw them again.');
    await expect(gate.queryByRole('radio', { name: 'A new session' })).toBeNull();
    await userEvent.click(gate.getByRole('button', { name: 'Send it back' }));
    await taken(canvasElement, /try 2 asked/);
    await expect(gateSent.approve).toEqual({
      decided: { how: 'own' },
      message: 'Draw them again.',
      files: [OWED.home, OWED.runs, OWED.removed].map(({ path, content }) => ({ path, content, answer: 'decline' })),
    });
    await settled(canvasElement);
  },
};

/** The gate read again once the branch moved its one file, as an event on the story's ground says. */
function Moved(args: GateArgs) {
  const [content, setContent] = useState('first');
  useEffect(() => {
    const move = () => setContent('second');
    window.addEventListener('story-branch-moves', move);
    return () => window.removeEventListener('story-branch-moves', move);
  }, []);
  return <Placed {...args} files={owed({ ...OWED.home, content })} />;
}

/** A file served again at another content is left again: what was said of it was of another picture. */
export const BranchMoves: Story = {
  render: (args) => <Moved {...args} />,
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await userEvent.click(accept(canvasElement));
    await left(canvasElement, 0);
    await expect(pressIn(canvasElement)).toBeEnabled();
    await fireEvent(window, new Event('story-branch-moves'));
    await left(canvasElement, 1);
    await expect(accept(canvasElement)).not.toBeChecked();
    await expect(pressIn(canvasElement)).toBeDisabled();
    await settled(canvasElement);
  },
};
