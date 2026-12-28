import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fireEvent, fn, waitFor, within } from 'storybook/test';
import type { Compared } from '../facts/filesFrame.ts';
import { PairCompare } from './PairCompare.tsx';
import { TickedFrame } from './TickedFrame.tsx';
import { NO_PICTURE, ON_CARD, PAGE_BEFORE, PAGE_GROWN, PAGE_PICTURE } from '../../stories/grounds.ts';

/** A pair that keeps how it is compared, as the files frame does. */
function Kept({ first, ...props }: { first: Compared } & Omit<Parameters<typeof PairCompare>[0], 'compared'>) {
  const [compared, setCompared] = useState(first);
  return (
    <div style={{ ...ON_CARD, display: 'block', width: 480 }}>
      <TickedFrame>
        <PairCompare
          {...props}
          compared={compared}
          onCompared={(next) => {
            props.onCompared(next);
            setCompared(next);
          }}
        />
      </TickedFrame>
    </div>
  );
}

/** A before and an after compared, in the frame that holds them. */
const meta: Meta<typeof PairCompare> = {
  title: 'Look/PairCompare',
  component: PairCompare,
  args: {
    name: 'inbox',
    before: PAGE_BEFORE,
    after: PAGE_PICTURE,
    fetchPriority: 'high',
    compared: { mode: 'wipe', side: 'before' },
    onCompared: fn(),
    onRead: fn(),
  },
  render: ({ compared, ...args }) => <Kept first={compared} {...args} />,
};
export default meta;

type Story = StoryObj<typeof PairCompare>;

/** Waits until the pair is drawn as `state`. */
const drawnAs = (canvasElement: HTMLElement, state: string) =>
  waitFor(() => expect(canvasElement.querySelector(`[data-pair-state="${state}"]`)).not.toBeNull());

/** The box a side's picture is drawn in. */
const boxOf = (canvasElement: HTMLElement, side: string) =>
  canvasElement.querySelector(`[data-pair-side="${side}"] img`)!.getBoundingClientRect();

/** The line follows the pointer, stops at the pictures' edges, and moves by the keys. */
export const Wipe: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await drawnAs(canvasElement, 'compared');
    const line = within(canvasElement).getByRole('slider', { name: 'Wipe line' });
    await expect(line).toHaveValue('500');
    const box = boxOf(canvasElement, 'before');
    const frame = canvasElement.querySelector('[data-pair-state]')!;
    const point = (clientX: number) => fireEvent.pointerMove(frame, { clientX, clientY: box.top + 20, pointerType: 'mouse' });
    await point(box.left + box.width / 4);
    await expect(Math.abs(Number(line.getAttribute('value')) - 250)).toBeLessThanOrEqual(3);
    await point(box.right + 40);
    await expect(line).toHaveValue('1000');
    await userEvent.tab();
    await expect(line).toHaveFocus();
    const keys = [
      ['{Home}', '0', '0% before'],
      ['{ArrowRight}', '20', '2% before'],
      ['{PageUp}', '120', '12% before'],
      ['{End}', '1000', '100% before'],
      ['{ArrowLeft}', '980', '98% before'],
    ] as const;
    for (const [key, value, words] of keys) {
      await userEvent.keyboard(key);
      await expect(line).toHaveValue(value);
      await expect(line).toHaveAttribute('aria-valuetext', words);
    }
    line.blur();
    await point(box.left + box.width / 2);
  },
};

/** Both side by side, at one scale. */
export const Side: Story = {
  args: { compared: { mode: 'side', side: 'before' } },
  play: async ({ canvasElement }) => {
    await drawnAs(canvasElement, 'compared');
    const [before, after] = [boxOf(canvasElement, 'before'), boxOf(canvasElement, 'after')];
    await expect(before.width).toBeCloseTo(after.width, 0);
    await expect(before.right).toBeLessThan(after.left);
  },
};

/** One in the other's place: a press swaps them, and the tag and the button's name with them. */
export const Blink: Story = {
  args: { compared: { mode: 'blink', side: 'before' } },
  play: async ({ canvasElement, args, userEvent }) => {
    await drawnAs(canvasElement, 'compared');
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Before')).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Show after' }));
    await expect(args.onCompared).toHaveBeenCalledWith({ mode: 'blink', side: 'after' });
    await expect(canvas.getByText('After')).toBeVisible();
    await expect(canvas.queryByText('Before')).toBeNull();
    await expect(canvas.getByRole('img', { name: 'inbox, after' })).toBeVisible();
    await expect(canvas.queryByRole('img', { name: 'inbox, before' })).toBeNull();
    const press = canvas.getByRole('button', { name: 'Show before' });
    await expect(press).toBeVisible();
    press.blur();
  },
};

/** Two sizes: one scale, from one top left corner. */
export const TwoSizes: Story = {
  args: { after: PAGE_GROWN },
  play: async ({ canvasElement, args }) => {
    await drawnAs(canvasElement, 'compared');
    const [before, after] = [boxOf(canvasElement, 'before'), boxOf(canvasElement, 'after')];
    await expect([before.left, before.top]).toEqual([after.left, after.top]);
    await expect(before.width).toBeCloseTo(after.width, 0);
    await expect(before.height / after.height).toBeCloseTo(900 / 1200, 2);
    await expect(args.onRead).toHaveBeenLastCalledWith({
      state: 'compared',
      before: { width: 1440, height: 900 },
      after: { width: 1440, height: 1200 },
    });
  },
};

/** A before that could not be read: the after alone, and why. */
export const BeforeFailed: Story = {
  args: { before: NO_PICTURE },
  play: async ({ canvasElement }) => {
    await drawnAs(canvasElement, 'after');
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('img')).toHaveLength(1);
    await expect(canvas.getByRole('img', { name: 'inbox, after' })).toBeVisible();
    await expect(canvas.getByText(/before could not/)).toBeVisible();
    await expect(canvas.queryByRole('slider')).toBeNull();
  },
};

/** An after that could not be read: the before alone, and why. */
export const AfterFailed: Story = {
  args: { after: NO_PICTURE },
  play: async ({ canvasElement }) => {
    await drawnAs(canvasElement, 'before');
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('img', { name: 'inbox, before' })).toBeVisible();
    await expect(canvas.getByText(/after could not/)).toBeVisible();
  },
};

/** Neither could be read: the words alone. */
export const NeitherRead: Story = {
  args: { before: NO_PICTURE, after: `${NO_PICTURE}AAAA` },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByText(/could not be read/)).toBeVisible());
    await expect(canvas.queryByRole('img')).toBeNull();
  },
};
