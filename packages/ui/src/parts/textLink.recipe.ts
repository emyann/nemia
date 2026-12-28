import { cn, focusRing } from '../ds/utils.ts';

/**
 * How the board's text link is drawn: the surface's ink and no line at rest, underlined a little under the line under the pointer and
 * with the keyboard on it, where it takes the kit's ring too.
 */
export const TEXT_LINK = cn(
  'text-on-surface no-underline decoration-on-surface underline-offset-4 hover:underline focus-visible:underline',
  focusRing(),
);
