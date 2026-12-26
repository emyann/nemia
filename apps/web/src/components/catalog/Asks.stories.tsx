import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { page } from 'vitest/browser';
import { shapedRun } from '../../../.storybook/fixtures/viewParts';
import { Asks } from './Asks';

/** What a step asks around its gate, read only: a wait at work, one met, one never met on its own, a thing to do open and one done. */
const meta: Meta<typeof Asks> = {
  title: 'Run/Asks',
  component: Asks,
  args: { asks: shapedRun().step.stepAsks ?? [], state: 'settled' },
  play: async ({ canvasElement }) => {
    const rows = [...canvasElement.querySelectorAll('[data-ask]')];
    await expect(rows.map((row) => row.getAttribute('data-ask-stands'))).toEqual(['waits', 'met', 'never', 'toDo', 'done']);
    await expect(canvasElement.querySelector('[role="checkbox"], input'), 'read only').toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
export default meta;

/** With room, the state sits at the row's end. */
export const Wide: StoryObj<typeof Asks> = {};

/** While the step waits on the person, each line says what the approval would hold. */
export const Open: StoryObj<typeof Asks> = { args: { state: 'open' } };

/** In a phone's window the state goes under the words, and long names wrap. */
export const Narrow: StoryObj<typeof Asks> = {
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
};
