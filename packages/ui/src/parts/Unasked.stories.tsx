import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { OWED, owed, owedFile } from '../../stories/asked.ts';
import { fits, PartAt, type PartArgs } from '../../stories/partAt.tsx';
import { Files } from './Files.tsx';

const added = (path: string) => owedFile(path, { change: 'added', before: null });
const { added: inbox, font } = OWED;
const SHOWN = [inbox, added('board/wide.png'), { ...font, change: 'added' as const, before: null }];

/** The files a gate shows and nobody accepted, under those it asks about: read, one declined in place, and many of them. */
const meta: Meta<PartArgs & { shown: typeof SHOWN; more?: number }> = {
  title: 'Run/Unasked',
  args: { answers: false, width: 720, onWrite: fn(), shown: SHOWN },
  render: ({ shown, more, ...args }) => (
    <PartAt {...args} data={{ owed: { ...owed(), unasked: shown, ...(more === undefined ? {} : { unaskedMore: more }) } }}>
      {(context) => <Files context={context} which="asked" />}
    </PartAt>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Read only: a picture in the frame, a file with no preview by its name, and nothing to press. */
export const Read: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('region', { name: 'Unaccepted' })).toBeVisible();
    await expect(canvas.getByRole('region', { name: 'Unaccepted files, one at a time' })).toBeVisible();
    await expect(canvasElement.querySelector(`[data-owed-row="${font.path}"]`)).toBeVisible();
    await expect(canvas.queryByRole('button', { name: /^(Accept|Decline)/ })).toBeNull();
    await fits(canvasElement);
  },
};

/** Read only, in a phone's column. */
export const ReadNarrow: Story = { ...Read, args: { width: 360 } };

/** Read only, in the main view's width. */
export const ReadWide: Story = { ...Read, args: { width: 1000 } };

/** Decline opens the box for its words where it stood, which takes the focus; a picture is never accepted. */
export const Declining: Story = {
  args: { answers: true },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.queryByRole('radio', { name: 'Accept' })).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: `Decline ${inbox.path}` }));
    await waitFor(() => expect(canvas.getByRole('textbox', { name: 'What is wrong' })).toHaveFocus());
    await expect(canvas.getByRole('button', { name: 'Decline' })).toBeDisabled();
    await fits(canvasElement);
  },
};

/** The same in a phone's column. */
export const DecliningNarrow: Story = { ...Declining, args: { answers: true, width: 360 } };

/** Declined: the words are kept for the gate's press, and can be changed or taken back. */
export const Declined: Story = {
  args: { answers: true },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const decline = { name: `Decline ${inbox.path}` };
    await userEvent.click(canvas.getByRole('button', decline));
    await userEvent.type(await canvas.findByRole('textbox', { name: 'What is wrong' }), 'The title is cut.');
    await userEvent.click(canvas.getByRole('button', { name: 'Decline' }));
    const no = { path: inbox.path, content: inbox.content, answer: 'decline', words: 'The title is cut.' };
    await expect(args.onWrite).toHaveBeenLastCalledWith('files', { drafts: [no], writing: [] });
    const answer = within(canvasElement.querySelector<HTMLElement>('[data-unasked-answer]')!);
    await userEvent.click(answer.getByRole('button', { name: 'Undo' }));
    await expect(args.onWrite).toHaveBeenLastCalledWith('files', { drafts: [], writing: [] });
    await waitFor(() => expect(canvas.getByRole('button', decline)).toHaveFocus());
    await userEvent.click(canvas.getByRole('button', decline));
    await userEvent.type(await canvas.findByRole('textbox', { name: 'What is wrong' }), 'The title is cut.');
    await userEvent.click(canvas.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(canvas.getByText('The title is cut.')).toBeVisible());
    await fits(canvasElement);
  },
};

/** More than a phone's column holds and more than the gate serves: an arrow to each side of the strip, and a count of the rest. */
export const ManyNarrow: Story = {
  args: { width: 360, more: 20, shown: Array.from({ length: 12 }, (_, at) => added(`board/page-${at + 1}.png`)) },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('and 20 more')).toBeVisible();
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-unasked] [data-side-arrows] button').length).toBe(2));
    await fits(canvasElement);
  },
};
