/**
 * A canvas's frame: how big it is drawn and whether it is laid out. Pure, for `useFrameSize` and its node test.
 */

/** How big a frame is drawn, in its own pixels. */
export type Size = { width: number; height: number };

/**
 * How big `el` is laid out, in its own pixels: 0 × 0 while it is hidden or off the page.
 * @param el The element the frame is drawn in, by its client width and height.
 */
export const sizeOf = (el: { clientWidth: number; clientHeight: number }) => ({ width: el.clientWidth, height: el.clientHeight });

/**
 * Whether a frame measured `size` is laid out: wider and taller than nothing. A frame hidden, taken off the page, or squeezed flat by
 * what is drawn beside it measures 0, and a view aimed at its middle then puts every card above and left of it.
 */
export const sized = ({ width, height }: Size) => width > 0 && height > 0;
