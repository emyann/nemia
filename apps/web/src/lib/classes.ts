/**
 * The class strings several features share, each a whole literal (the colours are `meaning.ts`'s): one writer for a button, a
 * field or the floor's frame, so two features never draw the same part from two copies.
 */

/** A button that does what its form or card is for. */
export const BUTTON =
  'bg-primary px-3 py-1.5 text-body-medium font-medium text-on-primary hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-primary';

/** A button beside the primary one, ringed on the card's surface. */
export const BUTTON_SECONDARY =
  'bg-surface-container-low text-on-surface ring-1 ring-outline ring-inset hover:bg-surface-container-high disabled:hover:bg-surface-container-low';

/** A choice drawn as its box: the kit's radio and its words, framed, the frame lit while it is chosen (an agent's prompt, a prune). */
export const CHOICE = 'items-start border border-outline-variant px-3 py-2 data-selected:border-primary';

/** A chip's own box: a word in the mono face on one line, its colours the caller's. */
export const CHIP = 'inline-flex items-center px-1.5 py-0.5 font-mono leading-none whitespace-nowrap';

/** The frame a floor (a canvas of nodes) is drawn in. */
export const FLOOR_BOX = 'overflow-hidden border border-outline-variant';

/** The floor of a run's page, one of the pages read most: ruled above and below and boxed by nothing, so a node on it is a first box. */
export const FLOOR_RULED = 'overflow-hidden border-y border-outline-variant';

/** The frame's left and right edge, the same on every page: the grid's own and the strip of tabs'. */
export const FRAME_EDGE = 'px-3 @lg/page:px-6';

/**
 * The frame's one content area: fluid between the edges up to `--frame-max`, centred in the page's column past it. The grid,
 * the head's row and the tabs strip take it.
 */
export const FRAME_AREA = 'mx-auto w-full max-w-(--frame-max)';

/** The kit dialog's shell for a cut frame: it draws no surface of its own, and keeps the scrim, the focus trap and Escape. */
export const CUT_MODAL = 'max-h-[calc(100dvh-2rem)] w-fit max-w-[calc(100vw-2rem)] min-w-0 overflow-visible bg-transparent p-0 shadow-none';

/**
 * How a sheet's panel grows out of the press that opened it and shrinks back into it: from the press's middle, which the overlay above it
 * says as `--press-x` and `--press-y`, offsets from the window's middle; drawn at once under reduced motion. The kit's dialog grows from
 * its control too (`ui/ds/motion.ts`), and the two would play one after the other: this one is kept, and the last four lines set the
 * kit's aside on this panel: its transition, its start box, its layer and its fades.
 */
export const GROWS_FROM_PRESS = [
  'mx-4 data-morph:origin-[calc(50%+var(--press-x,0px))_calc(50%+var(--press-y,0px))]',
  'origin-[calc(50%+var(--press-x,0px))_calc(50%+var(--press-y,0px))]',
  'data-entering:animate-in data-entering:fade-in-0 data-entering:zoom-in-75 data-entering:duration-medium-2 data-entering:ease-emphasized-decelerate',
  'data-exiting:animate-out data-exiting:fade-out-0 data-exiting:zoom-out-75 data-exiting:duration-short-4',
  'motion-reduce:data-entering:animate-none motion-reduce:data-exiting:animate-none',
  'motion-safe:transition-none',
  '[--motion-from:none]!',
  '*:data-[slot=morph-layer]:hidden *:opacity-100!',
  'motion-safe:not-data-morph:data-entering:opacity-100 motion-safe:not-data-morph:data-exiting:opacity-100',
].join(' ');
