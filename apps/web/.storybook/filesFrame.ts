/** What the stories that draw a step's files in the look's frame read of it. */
import { expect, waitFor } from 'storybook/test';

/** The line under the frame. */
export const lineOf = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-file-line]')!;

/** Waits until the pair shown is compared, not the one held ahead. */
export const compared = (root: HTMLElement) =>
  waitFor(() => expect(root.querySelector(':not([data-ahead]) > [data-pair-state="compared"]')).not.toBeNull());

/** Refuses what stands past the sides of `place`, but the frame's ticks and what the strip scrolls. */
export const holds = async (place: HTMLElement) => {
  const sides = place.getBoundingClientRect();
  const past = [...place.querySelectorAll('[data-files-frame] *, [data-file-chips] *')].filter((one) => {
    if (one.closest('[data-slot="carousel-layer"], [data-slot="carousel-frame"], [aria-hidden="true"]')) return false;
    const box = one.getBoundingClientRect();
    return box.width > 0 && (box.right > sides.right + 6.5 || box.left < sides.left - 6.5);
  });
  await expect(past).toEqual([]);
};
