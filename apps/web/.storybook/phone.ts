/** A phone's window for a story, its `beforeEach`: what opens over the page lays out by the window, not by the story's column. */
import { page } from 'vitest/browser';

/** Sets the window to 360 by 800 pixels, and answers what puts it back. */
export const phone = async () => {
  const { innerWidth, innerHeight } = window;
  await page.viewport(360, 800);
  return async () => {
    await page.viewport(innerWidth, innerHeight);
  };
};
