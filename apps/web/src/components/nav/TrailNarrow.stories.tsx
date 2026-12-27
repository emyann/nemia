import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { RunTrail } from '../run/RunPage';
import { FACTORY } from '../../../.storybook/fixtures/proposals';

/** Where a deep page is, in a phone's column. */
const meta: Meta<typeof RunTrail> = {
  title: 'Frame/TrailNarrow',
  component: RunTrail,
  args: { runId: 'r-k3p9q', name: 'board: a deep page says where it is', step: 'implement' },
  parameters: { at: `/factories/${FACTORY}/runs/r-k3p9q/steps/implement` },
  render: (args) => (
    <div className="@container/page" style={{ width: 328 }}>
      <RunTrail {...args} />
    </div>
  ),
};
export default meta;

/** A run's step: it wraps between its levels, each line after the first opening on the chevron that leads to it, none ending in one. */
export const RunStep: StoryObj<typeof RunTrail> = {
  play: async ({ canvasElement }) => {
    const levels = [...canvasElement.querySelectorAll('[data-slot="breadcrumb"]')];
    await expect(new Set(levels.map((level) => level.getBoundingClientRect().top)).size, 'it wraps').toBeGreaterThan(1);
    await expect(levels.map((level) => getComputedStyle(level, '::before').content !== 'none')).toEqual([false, true, true, true]);
    for (const after of canvasElement.querySelectorAll('[data-slot="breadcrumb-separator"]'))
      await expect(after, 'no chevron after a level').not.toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
