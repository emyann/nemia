import { expect, within } from 'storybook/test';

/**
 * Reads that the last buttons of a floating surface are `names`, in that order as they are read, from the left and, where they wrap, down,
 * and that the last of them ends at the surface's right.
 * @param surface The surface, open and still.
 * @param names What the buttons say, Cancel first and the action last.
 */
export const buttonsRight = async (surface: HTMLElement, names: readonly string[]) => {
  const last = within(surface).getAllByRole('button').slice(-names.length);
  await expect(last.map((one) => one.textContent)).toEqual(names);
  const boxes = last.map((one) => one.getBoundingClientRect());
  const outOfOrder = boxes.filter((box, at) => {
    const before = boxes[at - 1];
    return before !== undefined && box.left < before.right && box.top < before.bottom;
  });
  await expect(outOfOrder).toEqual([]);
  await expect(surface.getBoundingClientRect().right - boxes.at(-1)!.right).toBeLessThan(32);
};
