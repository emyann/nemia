import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { Body } from '../ds/index.ts';
import { SideScroll } from './SideScroll.tsx';

/** Five items, each `wide` pixels, 8 apart. */
const Items = ({ wide }: { wide: number }) => (
  <ul className="m-0 flex w-max list-none gap-2 p-0">
    {['One', 'Two', 'Three', 'Four', 'Five'].map((name) => (
      <Body key={name} component="li" data-side-item className="border border-outline-variant p-4" style={{ width: wide }}>
        {name}
      </Body>
    ))}
  </ul>
);

/** A box that holds more sideways than it shows: an arrow to each side in a row above it, the one that leads nowhere dimmed. */
const meta: Meta<{ width: number; wide: number; counted: boolean }> = {
  title: 'Look/SideScroll',
  args: { width: 480, wide: 200, counted: false },
  render: ({ width, wide, counted }) => (
    <div data-column style={{ width }}>
      <SideScroll label="Items" counted={counted}>
        <Items wide={wide} />
      </SideScroll>
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The box of the story and its two arrows.
 * @param root The story's root.
 */
const partsOf = (root: HTMLElement) => ({
  box: root.querySelector<HTMLElement>('[data-side-scroll]')!,
  left: root.querySelector<HTMLElement>('[aria-label="Scroll left"]')!,
  right: root.querySelector<HTMLElement>('[aria-label="Scroll right"]')!,
});

/**
 * Whether an arrow is dimmed, once the box has been read.
 * @param arrow The arrow.
 * @param dimmed What it must be.
 */
const dims = (arrow: HTMLElement, dimmed: boolean) => waitFor(() => expect(arrow.getAttribute('aria-disabled') === 'true').toBe(dimmed));

/** At its start: more to the right only. */
export const MoreAfter: Story = {
  play: async ({ canvasElement }) => {
    const { box, left, right } = partsOf(canvasElement);
    await dims(left, true);
    await dims(right, false);
    await expect(box).toHaveAttribute('tabindex', '0');
  },
};

/** Scrolled to its middle: more on both sides. */
export const MoreBothSides: Story = {
  play: async ({ canvasElement }) => {
    const { box, left, right } = partsOf(canvasElement);
    box.scrollLeft = 200;
    await dims(left, false);
    await dims(right, false);
  },
};

/** Everything shown: no arrow, and no stop of the keyboard. */
export const NothingMore: Story = {
  args: { wide: 80 },
  play: async ({ canvasElement }) => {
    const { box, left, right } = partsOf(canvasElement);
    await expect(left).toBeNull();
    await expect(right).toBeNull();
    await expect(box).not.toHaveAttribute('tabindex');
  },
};

/** Pressed until its end: the box moves the way the arrow points, and the arrow dims there and keeps the focus. */
export const PressToTheEnd: Story = {
  play: async ({ canvasElement }) => {
    const { box, left, right } = partsOf(canvasElement);
    await userEvent.click(right);
    await waitFor(() => expect(box.scrollLeft).toBe(432));
    await dims(left, false);
    await userEvent.click(right);
    await waitFor(() => expect(box.scrollLeft).toBe(box.scrollWidth - box.clientWidth));
    await dims(right, true);
    await expect(right).toHaveFocus();
    await userEvent.click(right);
    await expect(box.scrollLeft).toBe(box.scrollWidth - box.clientWidth);
  },
};

/** A row of whole items: it says which are in view, and a press brings the next one whole. */
export const Counted: Story = {
  args: { counted: true },
  play: async ({ canvasElement }) => {
    const { box, left, right } = partsOf(canvasElement);
    const said = () => canvasElement.querySelector('[data-side-said]')?.textContent;
    await expect(said()).toBe('1–2 of 5');
    await userEvent.click(right);
    await waitFor(() => expect(said()).toBe('3–4 of 5'));
    await waitFor(() => expect(box.scrollLeft).toBe(416));
    await userEvent.click(left);
    await waitFor(() => expect(said()).toBe('1–2 of 5'));
  },
};

/** In a phone's column: both arrows inside it, and the column scrolls nowhere. */
export const Narrow: Story = {
  args: { width: 360, counted: true },
  play: async ({ canvasElement }) => {
    const { left, right } = partsOf(canvasElement);
    const column = canvasElement.querySelector('[data-column]')!;
    const at = column.getBoundingClientRect();
    await expect(left.getBoundingClientRect().left).toBeGreaterThanOrEqual(at.left);
    await expect(right.getBoundingClientRect().right).toBeLessThanOrEqual(at.right);
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};
