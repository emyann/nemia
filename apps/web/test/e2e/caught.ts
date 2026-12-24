/** How a test catches a part as it moves: the look's (`motion.test.ts`), and the pages that hold a move's wiring (`pages/`). */
import { errors, type JSHandle, type Page } from 'playwright';
import { refusedBy } from './checks.ts';

/** The longest a move, or the end of one, has to come once it is caused: the longest takes 350 ms, and the rest is a loaded machine's. */
export const COMES_MS = 5_000;

/** Each of what `part` finds, as a refusal says it: its `data-` attributes, its box, and what still moves it. */
const shownOf = (page: Page, part: string) =>
  page.locator(part).evaluateAll((all) =>
    all.map((one) => {
      const { left, top, width, height } = one.getBoundingClientRect();
      const moves = one.getAnimations({ subtree: true }).map((move) => `${move.playState} at ${move.currentTime}`);
      const said = [...one.attributes].filter(({ name }) => name.startsWith('data-')).map(({ name, value }) => `${name}="${value}"`);
      return `<${one.localName} ${said.join(' ')}> at ${[left, top, width, height].map(Math.round).join(' ')}, moves: ${moves.join('; ') || 'none'}`;
    }),
  );

/**
 * Waits for `wait` to be met, `timeout` at the longest, and refuses it by its name, with what the page shows of `part`, where it is not.
 * @param page The page waited on.
 * @param assertion What is waited for, as the refusal names it.
 * @param part What of the page the refusal says, by its selector.
 * @param wait The wait, given the bound to take.
 * @param timeout How long it has, in milliseconds.
 */
export async function met<T>(page: Page, assertion: string, part: string, wait: (timeout: number) => Promise<T>, timeout = COMES_MS) {
  try {
    return await wait(timeout);
  } catch (err) {
    if (!(err instanceof errors.TimeoutError)) throw err;
    throw refusedBy(assertion, { kind: 'NeverCame', timeout, showed: await shownOf(page, part) });
  }
}

/**
 * Has the page watch for a move before what causes it: resolves once the page watches, so that the press after it cannot come first, with
 * what waits for the answer, bounded as `met` is. A `page.evaluate` left unawaited before the press gives no such order: the browser may
 * hand the page the key first, and a watch that starts once the move is over waits for ever.
 * @param page The page that watches.
 * @param assertion The move, as the refusal names it.
 * @param part What moves, by its selector.
 * @param watching The page's own watch, started: a list it puts its answer in once it has it.
 * @param timeout How long the answer has once it is asked for, in milliseconds.
 */
export async function watched<T>(page: Page, assertion: string, part: string, watching: Promise<JSHandle<T[]>>, timeout = COMES_MS) {
  const answers = await watching;
  return async () => {
    await met(page, assertion, part, (timeout) => page.waitForFunction((all) => all.length > 0, answers, { timeout }), timeout);
    const [answer] = await answers.jsonValue();
    return answer;
  };
}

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
 * Presses `press`, by its selector or the function that does it, once the page watches, and catches the move of what `part` finds first at
 * its first frame: held still by the page itself, so that no loaded machine misses it, read at its two ends and let go. Where the part
 * does not move within `patience` frames, none.
 */
export async function caught(page: Page, press: string | (() => Promise<void>), part: string, patience = 60) {
  const watching = await page.evaluateHandle(
    ({ part, patience }) => ({
      move: new Promise<{ ms: number; from: At; to: At } | null>((done) => {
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
    }),
    { part, patience },
  );
  if (typeof press === 'string') await page.locator(press).first().click();
  else await press();
  return watching.evaluate(({ move }) => move) satisfies Promise<Move | null>;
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
