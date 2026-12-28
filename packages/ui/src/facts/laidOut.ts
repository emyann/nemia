/**
 * Where a part is laid out in a box, whatever the box is drawn under: a sheet or a dialog of the kit grows out of its press, so what it
 * holds is drawn small as it opens, and a rectangle of the window read then is not the part's own. Pure, for what scrolls a body as it
 * opens and its node test.
 */

/** What is read of a box: its rectangle in the window, and its own size, which no transform changes. */
type Box = { getBoundingClientRect: () => Pick<DOMRect, 'top' | 'left' | 'width' | 'height'>; offsetWidth: number; offsetHeight: number };

/**
 * `part`'s rectangle from `box`'s top-left corner, in the pixels `box` is laid out in.
 * @param box The box that holds the part, by its rectangle and its own size; one with no size is read as drawn at its own.
 * @param part What stands in it.
 */
export const laidOutIn = (box: Box, part: Pick<Box, 'getBoundingClientRect'>) => {
  const [from, at] = [box.getBoundingClientRect(), part.getBoundingClientRect()];
  const across = from.width / box.offsetWidth || 1;
  const down = from.height / box.offsetHeight || 1;
  return {
    top: (at.top - from.top) / down,
    left: (at.left - from.left) / across,
    width: at.width / across,
    height: at.height / down,
  };
};
