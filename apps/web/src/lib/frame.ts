/**
 * A canvas's frame and what shows in it: whether it is laid out, whether a card is in view under React Flow's transform, and where to
 * move the view to bring one into it. Pure, for the factories' canvas (`FactoriesCanvas`) and its node test.
 */

/** React Flow's transform: the pan across and down, in the frame's pixels, and the zoom. */
type Transform = readonly [x: number, y: number, zoom: number];

/** How big a frame is drawn, in its own pixels. */
export type Size = { width: number; height: number };

/** A card's box on the canvas, in the canvas's units. */
export type Box = { x: number; y: number; width: number; height: number };

/**
 * How big `el` is laid out, in its own pixels: 0 × 0 while it is hidden or off the page.
 * @param el The element the frame is drawn in, by its client width and height.
 */
export const sizeOf = (el: { clientWidth: number; clientHeight: number }) => ({ width: el.clientWidth, height: el.clientHeight });

/** How much of the frame a card brought into view may take across or down, at most. */
const ROOM = 0.9;

/**
 * Whether a frame measured `size` is laid out: wider and taller than nothing. A frame hidden, taken off the page, or squeezed flat by
 * what is drawn beside it measures 0, and a view aimed at its middle then puts every card above and left of it.
 */
export const sized = ({ width, height }: Size) => width > 0 && height > 0;

/** `box` as it is drawn in the frame under `transform`. */
function drawn(box: Box, [x, y, zoom]: Transform) {
  return { x: box.x * zoom + x, y: box.y * zoom + y, width: box.width * zoom, height: box.height * zoom };
}

/**
 * Whether all of `box` is drawn inside a frame of `size` under `transform`.
 * @param box The card's box on the canvas, in the canvas's units.
 * @param transform React Flow's transform: the pan, in the frame's pixels, and the zoom.
 * @param size How big the frame is drawn, in its own pixels.
 */
export function wholeInView(box: Box, transform: Transform, size: Size) {
  const at = drawn(box, transform);
  return at.x >= 0 && at.y >= 0 && at.x + at.width <= size.width && at.y + at.height <= size.height;
}

/**
 * Where a side `length` long starting at `start`, at `zoom`, is drawn on an axis of the frame `room` long: its middle in the frame's
 * middle when it fits, else its start at the frame's start, so a card taller or wider than the frame shows its head.
 */
function aim(start: number, length: number, room: number, zoom: number) {
  return length * zoom <= room ? room / 2 - (start + length / 2) * zoom : -start * zoom;
}

/**
 * The view that brings `box` into a frame of `size` from `transform`, in the room below the first `top` pixels of it, which the panels
 * drawn over its top take: at the zoom it has, or zoomed out only as far as it must be to fit, never past `minZoom`; its middle in the
 * room's middle, or, on a side it does not fit even then, its left at the room's left or its top at the room's top. Null when all of it
 * is in that room already, and when the frame has no room below its panels — hidden, squeezed flat, or a strip — which has no middle
 * to aim at: a caller that must bring the card into view waits until the frame has one.
 * @param box The card's box on the canvas, in the canvas's units.
 * @param transform React Flow's transform now: the pan, in the frame's pixels, and the zoom.
 * @param size How big the frame is drawn, in its own pixels.
 * @param minZoom The least zoom the view may take to fit the card.
 * @param top How many pixels at the frame's top the panels drawn over it take: none by default.
 */
export function revealView(box: Box, transform: Transform, size: Size, minZoom: number, top = 0) {
  const room = { width: size.width, height: size.height - top };
  const [x, y, now] = transform;
  if (!sized(room) || wholeInView(box, [x, y - top, now], room)) return null;
  const zoom = Math.max(minZoom, Math.min(now, (ROOM * room.width) / box.width, (ROOM * room.height) / box.height));
  return { x: aim(box.x, box.width, room.width, zoom), y: top + aim(box.y, box.height, room.height, zoom), zoom };
}
