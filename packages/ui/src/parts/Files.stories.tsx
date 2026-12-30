import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { atRest } from '../../stories/play.ts';
import { owedFiles, type AnsweredFile } from '../facts/gateOwed.ts';
import { OWED, owed } from '../../stories/asked.ts';
import { compared, lineOf } from '../../stories/filesFrame.ts';
import { EVERY_KIND } from '../../stories/handed.ts';
import { Files } from './Files.tsx';
import { fits, PartAt, type PartArgs } from '../../stories/partAt.tsx';

const ASKED = owed(OWED.home, OWED.runs, OWED.text, OWED.font);

/** Two files as they were answered: one accepted, one declined with words. */
const SAID = owedFiles([OWED.home, OWED.runs]).map((file, at) => ({
  ...file,
  said: {
    at: '2026-10-12T17:09:00.000Z',
    actor: { kind: 'user', user: 'operator' },
    answer: at === 0 ? ('accept' as const) : ('decline' as const),
    words: at === 0 ? null : 'The action is under the fold.',
  },
})) satisfies AnsweredFile[];

/** The files a step hands on, or that its gate asks a yes for, in one frame: read, answered, and as they were answered. */
const meta: Meta<PartArgs> = {
  title: 'Run/Files',
  args: { answers: false, width: 720, onWrite: fn() },
  render: (args) => (
    <PartAt {...args} data={{ files: EVERY_KIND, owed: ASKED }}>
      {(context) => <Files context={context} which={args.answers ? 'asked' : 'handed'} />}
    </PartAt>
  ),
};
export default meta;

type Story = StoryObj<PartArgs>;

/** Where the frame and its strip stand. */
const placesOf = (root: HTMLElement) =>
  ['[data-ticked-frame]', '[data-slot="carousel-scroller"]'].map((part) => root.querySelector(part)!.getBoundingClientRect());

/** That the strip stands at the right of the frame, no taller than it but for the room of a focus ring at each end. */
const beside = async (root: HTMLElement) => {
  const [frame, strip] = placesOf(root);
  await expect(strip.left).toBeGreaterThanOrEqual(frame.right);
  await expect(strip.height).toBeLessThanOrEqual(frame.height + 13);
};

/** That the strip stands under the frame. */
const under = async (root: HTMLElement) => {
  const [frame, strip] = placesOf(root);
  await expect(strip.top).toBeGreaterThanOrEqual(frame.bottom);
};

/** What is said over the line of the file shown. */
const saidIn = (root: HTMLElement) => root.querySelector('[data-file-said]');

/** Read only, every kind of file: pictures before texts, a chip for what the frame cannot show, and what is no longer served. */
export const Read: Story = {
  play: async ({ canvas, canvasElement }) => {
    await compared(canvasElement);
    await expect(canvas.getByText('1 change · 3 pictures · 2 texts')).toBeVisible();
    await expect(canvasElement.querySelector('[data-answer]')).toBeNull();
    await expect(canvas.getByRole('link', { name: 'trace.zip · 2.3 MB' })).toHaveAttribute('target', '_blank');
    await expect(canvasElement.querySelector('[data-artifact="pruned"]')).toHaveTextContent('old/shot.png — pruned');
    await expect(canvasElement.querySelector('[data-artifact="path"]')).toHaveTextContent('RESPONSE.md');
    await fits(canvasElement);
  },
};

/** Read only, in a phone's column. */
export const ReadNarrow: Story = { ...Read, args: { width: 360 } };

/** Read only, in the main view's width: the strip beside the frame. */
export const ReadWide: Story = {
  ...Read,
  args: { width: 1000 },
  play: async (played) => {
    await Read.play!(played);
    await beside(played.canvasElement);
  },
};

/** Answered: an answer goes on to the next file left, the focus kept where it was given. */
export const Answer: Story = {
  args: { answers: true },
  play: async ({ args, canvasElement, userEvent }) => {
    await compared(canvasElement);
    await expect(lineOf(canvasElement)).toHaveTextContent('home.png');
    await expect(saidIn(canvasElement)).toHaveTextContent('Home, its first row sent with no yellow edge');
    await expect(canvasElement.querySelector('[data-owed-row]')).toHaveTextContent('The face the numbers are set in');
    await userEvent.click(canvasElement.querySelector('[data-file-answer="frame"] [data-answer="accept"]')!);
    const { path, content } = OWED.home;
    await expect(args.onWrite).toHaveBeenLastCalledWith(
      'files',
      expect.objectContaining({ drafts: [expect.objectContaining({ path, content, answer: 'accept' })] }),
    );
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('runs.png'));
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-answer', 'accept'));
    const frame = within(canvasElement.querySelector<HTMLElement>('[data-file-answer="frame"]')!);
    await userEvent.click(frame.getByRole('radio', { name: 'Decline' }));
    await userEvent.type(await frame.findByRole('textbox'), 'It hides the action.');
    await userEvent.click(frame.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('ink.yaml'));
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-answer', 'decline'));
    atRest();
  },
};

/** Answered in the gate's whole width: the strip beside the frame, an answer still going on to the next file. */
export const AnswerWide: Story = {
  args: { answers: true, width: 1000 },
  play: async ({ canvasElement, userEvent }) => {
    await compared(canvasElement);
    await beside(canvasElement);
    await userEvent.click(canvasElement.querySelector('[data-file-answer="frame"] [data-answer="accept"]')!);
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('runs.png'));
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-answer', 'accept'));
    await compared(canvasElement);
    await fits(canvasElement);
    atRest();
  },
};

/** Answered in a phone's column: the strip under the frame, with an arrow to each side. */
export const AnswerNarrow: Story = {
  args: { answers: true, width: 360 },
  render: (args) => (
    <PartAt {...args} data={{ owed: owed(OWED.added, OWED.home, OWED.runs, OWED.phone, OWED.text) }}>
      {(context) => <Files context={context} which="asked" />}
    </PartAt>
  ),
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(lineOf(canvasElement)).toHaveTextContent('1440 × 900'));
    await expect(saidIn(canvasElement)).toHaveTextContent('New The inbox with nothing in it.');
    await under(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Scroll left' })).toHaveAttribute('aria-disabled', 'true');
    await expect(canvas.getByRole('button', { name: 'Scroll right' })).toHaveAttribute('aria-disabled', 'false');
    await fits(canvasElement);
  },
};

/** As they were answered, read only: the yes or the no of each, and the words of a no. */
export const Answered: Story = {
  render: (args) => (
    <PartAt {...args} data={{ answered: SAID }}>
      {(context) => <Files context={context} which="asked" />}
    </PartAt>
  ),
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(canvasElement.querySelector('[data-answered="accept"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-file-answer]')).toBeNull();
    await expect(saidIn(canvasElement)).toHaveTextContent('Home, its first row sent with no yellow edge');
    await fits(canvasElement);
  },
};

/** As they were answered, in the main view's width. */
export const AnsweredWide: Story = {
  ...Answered,
  args: { width: 1000 },
  play: async (played) => {
    await Answered.play!(played);
    await beside(played.canvasElement);
  },
};

/** As they were answered, in a phone's column. */
export const AnsweredNarrow: Story = { ...Answered, args: { width: 360 } };
