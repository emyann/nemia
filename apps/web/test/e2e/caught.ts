/** How a test catches a part as it moves: the look's (`motion.test.ts`), and the pages that hold a move's wiring (`pages/`). */
import type { Page } from 'playwright';

/** A box in the window, as a move starts from it or ends on it. */
type At = { left: number; top: number; width: number; height: number };

/** Whether two boxes are the same to the pixel. */
export const same = (a: At, b: At) => (['left', 'top', 'width', 'height'] as const).every((side) => Math.abs(a[side] - b[side]) <= 1);

/** The box of what `selector` finds first. */
export const boxOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { left, top, width, height };
    });

/** What a caught move of a part is: how long it takes, and the part's box at the move's first and last instants. */
type Move = { ms: number; from: At; to: At };

/**
 * Presses `press`, by its selector or the function that does it, and catches the move of what `part` finds first at its first frame: held
 * still by the page itself, so that no loaded machine misses it, read at its two ends and let go. Where the part does not
 * move within `patience` frames, none.
 */
export async function caught(page: Page, press: string | (() => Promise<void>), part: string, patience = 60) {
  const move = page.evaluate(
    ({ part, patience }) =>
      new Promise<{ ms: number; from: At; to: At } | null>((done) => {
        const box = (element: Element) => {
          const { left, top, width, height } = element.getBoundingClientRect();
          return { left, top, width, height };
        };
        let frames = 0;
        const look = () => {
          const element = document.querySelector(part);
          const moves = (element?.getAnimations() ?? []).filter((one) =>
            (one.effect as KeyframeEffect).getKeyframes().some((frame) => 'transform' in frame),
          );
          if (!element || moves.length === 0) return (frames += 1) > patience ? done(null) : requestAnimationFrame(look);
          const all = element.getAnimations();
          const ms = Number(moves[0].effect?.getComputedTiming().duration);
          const at = moves[0].currentTime;
          const read = (time: number) => {
            for (const one of all) {
              one.pause();
              one.currentTime = time;
            }
            return box(element);
          };
          const [from, to] = [read(0), read(ms - 0.001)];
          for (const one of all) {
            one.currentTime = at;
            one.play();
          }
          return done({ ms, from, to });
        };
        look();
      }),
    { part, patience },
  );
  if (typeof press === 'string') await page.locator(press).first().click();
  else await press();
  return move satisfies Promise<Move | null>;
}

/**
 * Presses `press` and answers, for each frame until the page has come to rest, or 120 of them, how far right of its place the page's
 * content was drawn, in pixels, and by how much the window could scroll sideways; read by the page itself.
 */
export async function pageSlides(page: Page, press: () => Promise<void>) {
  const frames = page.evaluate(
    () =>
      new Promise<{ x: number; over: number }[]>((done) => {
        const seen: { x: number; over: number }[] = [];
        const look = () => {
          const content = document.querySelector('[data-page-fade]');
          const { transform } = content ? getComputedStyle(content) : { transform: 'none' };
          const x = Number(transform.slice(7, -1).split(', ')[4] ?? 0);
          seen.push({ x, over: document.documentElement.scrollWidth - innerWidth });
          const settled = x === 0 && seen.some((frame) => frame.x !== 0);
          return settled || seen.length > 120 ? done(seen) : requestAnimationFrame(look);
        };
        look();
      }),
  );
  await press();
  return frames;
}
