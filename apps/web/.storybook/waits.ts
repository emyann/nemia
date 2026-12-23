import { expect, within } from 'storybook/test';

/**
 * Asserts that one press alone looks busy: `pressed` draws the look's wait and takes no press, and each of `others` is off, with none.
 * @param canvas The element that holds them all.
 * @param pressed The name of the button whose action is out.
 * @param others The names of the buttons beside it.
 */
export async function onlyWaits(canvas: HTMLElement, pressed: string, others: readonly string[]) {
  const button = within(canvas).getByRole('button', { name: pressed });
  await expect(button, `${pressed} waits`).toHaveAttribute('aria-disabled', 'true');
  await expect(button.querySelector('[data-pending]'), `${pressed} draws the wait`).not.toBeNull();
  for (const name of others)
    for (const other of within(canvas).getAllByRole('button', { name })) {
      await expect(other, `${name} is off`).toBeDisabled();
      await expect(other.querySelector('[data-pending]'), `${name} draws no wait`).toBeNull();
    }
}
