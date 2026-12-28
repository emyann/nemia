/**
 * The search dialog grows out of its button and shrinks back into it, as the board's dialogs do (`packages/ui/DESIGN.md`, *Motion*).
 * Opened by the keyboard it fades. Closing is CSS (`styles/board.css`), towards the start kept here as `--search-from`. Every page runs
 * this.
 */

/** Where a box stands in the window. */
type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/**
 * The transform, about its top left corner, that lays the dialog on the button it was opened from.
 * @param button where the button stands
 * @param dialog where the dialog rests, open
 */
export const fromTransform = (button: Box, dialog: Box) =>
  `translate(${button.left - dialog.left}px, ${button.top - dialog.top}px) scale(${button.width / dialog.width}, ${button.height / dialog.height})`;

/** How long the dialog takes to open, and how: Material's emphasized decelerate, as the board's. */
const OPENS = { duration: 300, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' };

/**
 * Plays the dialog as it opens, and keeps where it started for the way back.
 * @param dialog the search dialog, just opened
 * @param button the button that opened it, or null for the keyboard
 */
function opened(dialog: HTMLDialogElement, button: Element | null) {
  const from = button ? fromTransform(button.getBoundingClientRect(), dialog.getBoundingClientRect()) : 'none';
  dialog.style.setProperty('--search-from', from);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  dialog.animate([{ opacity: 0 }, { opacity: 1 }], { ...OPENS, pseudoElement: '::backdrop' });
  if (!button) return void dialog.animate([{ opacity: 0 }, { opacity: 1 }], OPENS);
  dialog.animate([{ transform: from }, { transform: 'none' }], OPENS);
  dialog.querySelector('.dialog-frame')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], OPENS);
}

const dialog = typeof document === 'undefined' ? null : document.querySelector<HTMLDialogElement>('site-search dialog');
if (dialog) {
  let pressed: Element | null = null;
  document.addEventListener(
    'click',
    ({ target }) => (pressed = target instanceof Element ? target.closest('site-search button[data-open-modal]') : null),
    { capture: true },
  );
  new MutationObserver(() => {
    if (dialog.open) opened(dialog, pressed);
    pressed = null;
  }).observe(dialog, { attributeFilter: ['open'] });
}
