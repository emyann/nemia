/** What a story reads of the board's one dialog (`CutDialog`) once it is open: its colours, its buttons, and that nothing runs past it. */
import { expect, userEvent, waitFor, within } from 'storybook/test';

/** The open dialog, once it has settled and its second beat is over. */
export const settled = async () => {
  const box = await waitFor(() => {
    const found = document.querySelector<HTMLElement>('[data-cut-dialog][data-settled]');
    if (!found) throw new Error('the dialog has not settled');
    return found;
  });
  await waitFor(() => expect(box.getAnimations({ subtree: true }).filter((one) => one.playState === 'running')).toEqual([]));
  const dialog = within(box).queryByRole('alertdialog') ?? within(box).getByRole('dialog');
  return { box, dialog, held: within(dialog) };
};

/** The colour `name`, a variable of the theme's or a meaning's, has here. */
const colourOf = (name: string) => {
  const probe = document.body.appendChild(document.createElement('i'));
  probe.style.color = `var(--${name})`;
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
};

/** Reads that the tab and the action of the open dialog are the colour `name`, and that its buttons are `names`. */
export const wears = async (name: string, names: readonly string[]) => {
  const { box, held } = await settled();
  const hue = colourOf(name);
  await expect(getComputedStyle(box.querySelector('[data-dialog-tab]')!).color).toBe(hue);
  await expect(getComputedStyle(box.querySelector('[data-dialog-deck] [data-cut-shape]')!).backgroundColor).toBe(hue);
  await expect(held.getAllByRole('button').map((one) => one.textContent)).toEqual(names);
};

/** Reads that nothing of the open dialog runs past it, nor past the window. */
export const fits = async () => {
  const { box, held } = await settled();
  const edge = box.getBoundingClientRect();
  await expect(edge.left).toBeGreaterThanOrEqual(16);
  await expect(edge.right).toBeLessThanOrEqual(window.innerWidth - 16);
  const inside = [...held.getAllByRole('button'), box.querySelector('[data-dialog-tab]')!];
  const past = inside.filter((one) => {
    const { left, right, bottom } = one.getBoundingClientRect();
    return left < edge.left || right > edge.right || bottom > edge.bottom;
  });
  await expect(past).toEqual([]);
  await expect([...box.querySelectorAll('[data-cut-shape]')].filter((one) => one.scrollWidth > one.clientWidth)).toEqual([]);
};

/** Whether the lines beside the tab are drawn. */
export const hatched = () => document.querySelector('[data-tab-hatch]')!.getClientRects().length > 0;

/** Presses the scrim, past the dialog, which keeps the focus. */
export const pressOutside = async () => {
  await userEvent.click(document.querySelector('[data-slot="modal-overlay"]')!);
  await waitFor(() => expect(document.querySelector('[data-cut-dialog]')).toContainElement(document.activeElement as HTMLElement));
};
