/** What the stories of the look's fields share: the check that a field's input fills the cut field it stands in. */
import { expect } from 'storybook/test';
import { page } from 'vitest/browser';

/**
 * Reads a field's input against its box: it spans the box's whole inner width, less the control at its end where there is one, and a
 * click at the box's right edge, half way down, lands on it and focuses it.
 * @param input The field's input, inside its cut field.
 */
export async function fillsItsBox(input: HTMLElement) {
  const box = input.closest<HTMLElement>('[data-cut-field]')!;
  const end = box.querySelector<HTMLElement>('[data-cut-end]');
  const room = end === null ? box.clientWidth : end.getBoundingClientRect().left - box.getBoundingClientRect().left;
  await expect(input.getBoundingClientRect().width).toBeGreaterThanOrEqual(room - (end === null ? 1 : 12));
  if (end !== null) return;
  const edge = box.getBoundingClientRect();
  const hit = document.elementFromPoint(edge.right - 4, edge.top + edge.height / 2);
  await expect(hit).toBe(input);
  await page.elementLocator(box).click({ position: { x: edge.width - 4, y: edge.height / 2 } });
  await expect(input).toHaveFocus();
}
