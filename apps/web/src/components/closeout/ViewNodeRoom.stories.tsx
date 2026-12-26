import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { page } from 'vitest/browser';
import type { View } from '@/lib/viewParts';
import { compared } from '../../../.storybook/filesFrame';
import { CHANGES, HANDED_BY } from '../../../.storybook/fixtures/handed';
import { contextOf } from '../../../.storybook/fixtures/viewContext';
import { Unread } from '../../../.storybook/unread';
import { ViewNode } from './ViewNode';

const LONG =
  'A finished run keeps what a person reads months later: each closeout, its pictures and what it cost. One pass a night reads the store as it is and removes the transcripts and the worktrees of every run that ended more than a week ago, unless a person pinned it. The page of a run says what went and when, so nobody looks for a transcript that is gone, and the feed gets one line a night for all of them. A run that never ended is left alone until a person ends it, and a store with nothing past its time writes no line at all, that night or any other. A store that was moved keeps its own hours.';

/** What the view reads: a text of many lines, and a list whose first item is long. */
const OUTPUT = { approach: LONG, risks: [`${LONG} ${LONG}`, 'A clock set back keeps a record a day too long.'] };

/** A text, a list in a group, and the files handed on: each part whose density turns on the room it has. */
const VIEW = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: {}, children: ['field:approach', 'group', 'files'] },
    'field:approach': { type: 'Prose', props: { text: { $state: '/output/approach' } }, children: [] },
    group: { type: 'Group', props: { title: 'What may go wrong' }, children: ['field:risks'] },
    'field:risks': { type: 'List', props: { items: { $state: '/output/risks' } }, children: [] },
    files: { type: 'Files', props: { title: 'Files to look at' }, children: [] },
  },
} as unknown as View;

type Room = { width: number; readAll: ((field: string) => void) | null };

/** One view in containers of three widths, told the same facts in each: what is cut turns on the room alone. */
const meta: Meta<Room> = {
  title: 'Run/ViewNodeRoom',
  args: { width: 640, readAll: fn() },
  render: ({ width, readAll }) => (
    <Unread>
      <div className="@container/view" style={{ width, maxWidth: '100%' }}>
        <ViewNode
          view={VIEW}
          at="root"
          context={contextOf({ data: { run: HANDED_BY.run, output: OUTPUT, files: CHANGES }, does: { readAll } })}
        />
      </div>
    </Unread>
  ),
};
export default meta;

type Story = StoryObj<Room>;

/** Whether each box that may be cut is, in the order drawn. */
const cuts = (root: HTMLElement) => [...root.querySelectorAll('[data-cut-box]')].map((box) => box.scrollHeight > box.clientHeight);

/** Little room: the text and the long item are cut, and each says how to read all of it, at its field. */
export const Little: Story = {
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await compared(canvasElement);
    await expect(cuts(canvasElement)).toEqual([true, true, false]);
    await userEvent.click(canvas.getByRole('button', { name: 'All of it, Approach' }));
    await userEvent.click(canvas.getByRole('button', { name: 'All of it, Risks' }));
    await expect(args.readAll).toHaveBeenNthCalledWith(1, 'approach');
    await expect(args.readAll).toHaveBeenNthCalledWith(2, 'risks');
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The least, a phone's window. */
export const Narrow: Story = {
  args: { width: 360 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-read-all]').length).toBe(2);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** Room enough: nothing is cut, and nothing says there is more. */
export const Enough: Story = {
  args: { width: 900 },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(cuts(canvasElement)).toEqual([false, false, false]);
    await expect(canvasElement.querySelector('[data-read-all]')).toBeNull();
  },
};

/** Little room and no other whole to open, as on the step's page: nothing is cut, since nothing could reach the rest. */
export const NoOtherWhole: Story = {
  args: { readAll: null },
  play: async ({ canvasElement }) => {
    await compared(canvasElement);
    await expect(cuts(canvasElement)).toEqual([false, false, false]);
    await expect(canvasElement.querySelector('[data-read-all]')).toBeNull();
  },
};
