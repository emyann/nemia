/**
 * What the stories of a step's session share: the page's column it is drawn in (`sessionColumn`), and the check that it fits there
 * (`fitsColumn`).
 */
import { expect } from 'storybook/test';
import { Session } from '../src/components/step/session/SessionPage';
import type { RunDetail } from '../src/lib/runView';

/**
 * The page's column, as tall as a window leaves it, which the page fills.
 * @param width How wide it is, in pixels.
 */
export const sessionColumn = (width: number) =>
  function Column({ run }: { run: RunDetail }) {
    return (
      <div
        data-column
        className="@container/page bg-background"
        style={{ width, height: 640, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}
      >
        <Session run={run} step={run.steps[0]} />
      </div>
    );
  };

/**
 * Refuses a page wider or taller than its column: nothing scrolls sideways, and the talk alone scrolls down.
 * @param canvas The story's canvas.
 */
export const fitsColumn = async (canvas: HTMLElement) => {
  const page = canvas.querySelector('[data-column]')!;
  await expect(page.scrollWidth, 'nothing is wider than the page').toBeLessThanOrEqual(page.clientWidth);
  await expect(page.scrollHeight, 'and nothing is under its foot').toBeLessThanOrEqual(page.clientHeight);
};
