import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, waitFor, within } from 'storybook/test';
import { FileStrip, type FrameFile } from './FileStrip.tsx';
import { NO_PICTURE, ON_CARD, PAGE_BEFORE, PAGE_PICTURE, PHONE_PICTURE } from '../../stories/grounds.ts';

const KINDS: FrameFile[] = [
  { id: 'page', kind: 'picture', name: 'page.png', src: PAGE_PICTURE, thumb: PAGE_PICTURE, full: PAGE_PICTURE, says: null },
  {
    id: 'pair',
    kind: 'pair',
    name: 'page at rest',
    before: PAGE_BEFORE,
    after: PAGE_PICTURE,
    thumb: PAGE_PICTURE,
    full: { before: PAGE_BEFORE, after: PAGE_PICTURE },
    says: null,
  },
  { id: 'phone', kind: 'picture', name: 'phone.png', src: PHONE_PICTURE, thumb: PHONE_PICTURE, full: PHONE_PICTURE, says: null },
  { id: 'notes', kind: 'text', name: 'notes.md', says: null },
  { id: 'check', kind: 'text', name: 'check.stdout', says: null },
];

/** Fifty pictures, each at an address of its own. */
const FIFTY: FrameFile[] = Array.from({ length: 50 }, (_, i) => ({
  id: `p${i + 1}`,
  kind: 'picture',
  name: `page-${i + 1}.png`,
  src: `${PAGE_PICTURE}#${i + 1}`,
  thumb: `${PAGE_PICTURE}#${i + 1}`,
  full: PAGE_PICTURE,
  says: null,
}));

/** A strip that shows the file it is told to, in the container its plates are sized by; `height` is that of a frame it stands beside. */
function Kept({ shown: first, onShow, files, width, height }: Parameters<typeof FileStrip>[0] & { width: number; height?: number }) {
  const [shown, setShown] = useState(first);
  return (
    <div style={{ ...ON_CARD, display: 'block', width }}>
      <div className="@container/files">
        <div style={height === undefined ? undefined : { height, width: 168 }}>
          <FileStrip
            files={files}
            shown={shown}
            onShow={(id) => {
              onShow(id);
              setShown(id);
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** The strip under the files frame: a plate a file, the one shown full and cut. */
const meta: Meta<typeof FileStrip> = {
  title: 'Look/FileStrip',
  component: FileStrip,
  args: { files: KINDS, shown: 'page', onShow: fn() },
  render: (args) => <Kept {...args} width={620} />,
};
export default meta;

type Story = StoryObj<typeof FileStrip>;

/** The plates of a strip, in their order. */
const platesOf = (canvasElement: HTMLElement) => [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="carousel-item"]')];

/** What each plate says: its number, and its word where it has no picture. */
const wordsOf = (canvasElement: HTMLElement) =>
  platesOf(canvasElement).map((plate) =>
    ['number', 'word'].flatMap((part) => plate.querySelector(`[data-plate-${part}]`)?.getAttribute(`data-plate-${part}`) ?? []).join(' '),
  );

/** A picture, a pair with its mark, a markdown note and a log; a press shows a file, and a key held with Ctrl is left to the page. */
export const EachKind: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('img')).toHaveLength(3));
    await expect(canvasElement.querySelectorAll('[data-pair-mark]')).toHaveLength(1);
    await expect(wordsOf(canvasElement)).toEqual(['01', '02', '03', '04 md', '05 log']);
    await userEvent.click(canvas.getByRole('button', { name: 'page at rest' }));
    await expect(args.onShow).toHaveBeenCalledWith('pair');
    const press = canvas.getByRole('button', { name: 'page at rest, shown' });
    await expect(press).toBeVisible();
    const heard = fn();
    window.addEventListener('keydown', heard);
    press.focus();
    await userEvent.keyboard('{Control>}b{/Control}');
    window.removeEventListener('keydown', heard);
    await expect(heard).toHaveBeenCalledWith(expect.objectContaining({ key: 'b', ctrlKey: true }));
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}');
    await expect(args.onShow).toHaveBeenCalledTimes(1);
    await expect(press).toHaveFocus();
    press.blur();
  },
};

/** Scrolls `plate` into the strip's view, and on to the strip's end as soon as the browser has seen it there. */
const scrolledPast = async (scroller: HTMLElement, plate: HTMLElement) => {
  await new Promise<void>((resolve) => {
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        resolve();
      },
      { root: scroller },
    );
    seen.observe(plate);
    scroller.scrollLeft += plate.getBoundingClientRect().left - scroller.getBoundingClientRect().left;
  });
  scroller.scrollLeft = scroller.scrollWidth;
};

/**
 * Fifty files: only the plates near the ones in view have their pictures, and the last one shown is brought into view with its own, those
 * the strip scrolled past having none.
 */
export const Fifty: Story = {
  args: { files: FIFTY, shown: 'p1' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('img')).not.toBeNull());
    await expect(canvasElement.querySelectorAll('img').length).toBeLessThan(20);
    const [first, middle, last] = [0, 25, 49].map((at) => platesOf(canvasElement)[at]);
    await expect(last.querySelector('img')).toBeNull();
    const scroller = canvasElement.querySelector<HTMLElement>('[data-slot="carousel-scroller"]')!;
    await scrolledPast(scroller, middle);
    last.querySelector('button')!.click();
    const strip = scroller.getBoundingClientRect();
    await waitFor(() => expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(strip.right));
    await waitFor(() => expect(last.querySelector('img')).not.toBeNull());
    await expect(middle.querySelector('img')).toBeNull();
    await expect(canvasElement.querySelectorAll('img').length).toBeLessThan(50);
    await expect(first.getBoundingClientRect().right).toBeLessThan(strip.left);
  },
};

/**
 * Beside a frame, in 48rem or more: a column that scrolls down and never sideways, with no arrows. Down shows the plate under the one shown
 * and brings it whole into view, Up the one above, and at an end neither leaves the strip.
 */
export const Column: Story = {
  args: { files: FIFTY, shown: 'p3' },
  render: (args) => <Kept {...args} width={800} height={420} />,
  play: async ({ canvas, canvasElement, args, userEvent }) => {
    const scroller = canvasElement.querySelector<HTMLElement>('[data-slot="carousel-scroller"]')!;
    const whole = (at: number) => {
      const [strip, plate] = [scroller, platesOf(canvasElement)[at]].map((part) => part.getBoundingClientRect());
      return plate.top >= strip.top && plate.bottom <= strip.bottom;
    };
    await expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
    await expect(canvas.queryByRole('button', { name: 'Scroll right' })).toBeNull();
    await waitFor(() => expect(whole(2)).toBe(true));
    platesOf(canvasElement)[2].querySelector('button')!.focus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expect(args.onShow).toHaveBeenLastCalledWith('p5');
    await waitFor(() => expect(whole(4)).toBe(true));
    await expect(platesOf(canvasElement)[4]).toContainElement(document.activeElement as HTMLElement);
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}');
    await expect(args.onShow).toHaveBeenLastCalledWith('p1');
    await expect(platesOf(canvasElement)[0]).toContainElement(document.activeElement as HTMLElement);
    await waitFor(() => expect(scroller.scrollTop).toBeLessThanOrEqual(6));
    await waitFor(() => expect(platesOf(canvasElement)[0].querySelector('img')).not.toBeNull());
    (document.activeElement as HTMLElement).blur();
  },
};

/** Files a person answered: a check or a cross beside the number, which the plate's name says too, and none on the one left. */
export const Answered: Story = {
  args: { files: [{ ...KINDS[0], answered: 'accepted' }, { ...KINDS[1], answered: 'declined' }, KINDS[2]], shown: 'phone' },
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('img')).toHaveLength(3));
    await expect(canvas.getByRole('button', { name: 'page.png, accepted' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'page at rest, declined' })).toBeVisible();
    await expect(canvasElement.querySelectorAll('[data-plate-answered]')).toHaveLength(2);
  },
};

/** A picture that could not be read: its extension in its place. */
export const PlateFailed: Story = {
  args: {
    files: [KINDS[0], { id: 'gone', kind: 'picture', name: 'gone.png', src: NO_PICTURE, thumb: NO_PICTURE, full: NO_PICTURE, says: null }],
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(wordsOf(canvasElement)).toEqual(['01', '02 png']));
  },
};
