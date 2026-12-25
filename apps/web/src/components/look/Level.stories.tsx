import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { Level } from './Level';
import { Sticker } from './Sticker';
import { ON_PLAIN } from './stories.fixture';

type Args = { size: NonNullable<ComponentProps<typeof Level>['size']>; scales: readonly number[] };

/** One of each level of a scale, a line a level, its pips before its words as a page writes them. */
const Lines = ({ size, scales }: Args) => (
  <div className="flex w-52 flex-col gap-2">
    {scales.flatMap((of) =>
      Array.from({ length: of }, (_, i) => (
        <Body key={`${of}-${i}`} size="medium" component="span" className="flex items-center gap-2">
          <Level level={i + 1} of={of} size={size} />
          <span className="shrink-0">level {i + 1}</span>
        </Body>
      )),
    )}
  </div>
);

/** A value's place on its scale as flat pips, in the ink of the text beside it, at three sizes. Nothing in it moves. */
const meta: Meta<Args> = {
  title: 'Look/Level',
  args: { scales: [3, 5] },
  render: (args) => (
    <div style={ON_PLAIN}>
      <Lines {...args} />
    </div>
  ),
};
export default meta;

/** How wide and how tall a pip of each size is, in pixels. */
const PIP: Record<Args['size'], [number, number]> = { small: [4, 9], medium: [6, 12], large: [8, 16] };

/**
 * Each scale's levels as the pips drawn filled and in all, and as a screen reader hears them; each pip as large as its size says, and cut,
 * an empty one too.
 */
const holds = async (canvas: HTMLElement, { scales, size }: Args) => {
  const levels = [...canvas.querySelectorAll('[data-level]')];
  await expect(
    levels.map((one) => [one.querySelectorAll('[data-pip="filled"]').length, one.children.length, one.getAttribute('aria-label')]),
  ).toEqual(scales.flatMap((of) => Array.from({ length: of }, (_, i) => [i + 1, of, `${i + 1} of ${of}`])));
  const pips = [...canvas.querySelectorAll<HTMLElement>('[data-pip]')];
  await expect([...new Set(pips.map((pip) => `${pip.offsetWidth}x${pip.offsetHeight}`))]).toEqual([PIP[size].join('x')]);
  await expect(pips.every((pip) => getComputedStyle(pip).clipPath.startsWith('polygon'))).toBe(true);
};

/** Small, before a word in a line. */
export const Small: StoryObj<Args> = {
  args: { size: 'small' },
  play: ({ canvasElement, args }) => holds(canvasElement, args),
};

/** Medium, as a ranked tile leads with it. */
export const Medium: StoryObj<Args> = {
  args: { size: 'medium' },
  play: ({ canvasElement, args }) => holds(canvasElement, args),
};

/** Large, as the agent's plate wears it, on a sticker's own ground, whose ink it takes. */
export const LargeOnASticker: StoryObj<Args> = {
  args: { size: 'large', scales: [6] },
  render: (args) => (
    <div style={ON_PLAIN}>
      <Sticker hue="grey" label="Effort">
        <Lines {...args} />
      </Sticker>
    </div>
  ),
  play: ({ canvasElement, args }) => holds(canvasElement, args),
};
