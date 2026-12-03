/**
 * The e2e on a React Flow canvas — the builder's: a gesture made as a person makes it, an edge drawn between two steps.
 */
import type { Locator, Page } from 'playwright';
import { expectCount, expectVisible, Refused, settled } from './checks.ts';

/**
 * An edge drawn on a builder, as a person drags it: from `from`'s right-hand dot to `to`'s left-hand dot, which makes `to` wait on `from` —
 * or, with `loop`, from the grey dot under `from` to the one under `to`, which makes `from` loop back to `to`. With the mouse, not
 * `dragTo`: a handle a drag cannot start from takes no pointer events until a drag is under way, so `dragTo`'s check that the target is
 * what the pointer would hit finds the node over it, and waits for ever.
 */
export async function drawEdge(page: Page, builder: Locator, from: string, to: string, loop = false) {
  await settled(page);
  const source = builder.locator(
    `.react-flow__node[data-id="${from}"] .react-flow__handle.source[data-handlepos="${loop ? 'bottom' : 'right'}"]`,
  );
  const target = builder.locator(
    `.react-flow__node[data-id="${to}"] .react-flow__handle.target[data-handlepos="${loop ? 'bottom' : 'left'}"]`,
  );
  await expectVisible(source, `${from}'s dot to draw from`);
  await expectVisible(target, `${to}'s dot to draw to`);
  await source.scrollIntoViewIfNeeded();
  const [a, b] = [await source.boundingBox(), await target.boundingBox()];
  if (!a || !b) throw new Refused(`${from}'s and ${to}'s dots are on the page to draw between`);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await expectCount(
    builder.locator(`.react-flow__edge[data-id="${loop ? 'loop:' : ''}${from}->${to}"]`),
    1,
    `the ${loop ? 'loop' : 'edge'} drawn from ${from} to ${to}`,
  );
}
