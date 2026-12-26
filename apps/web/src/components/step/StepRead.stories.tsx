import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { StepLoadFailed, StepRead } from './StepRead';

/** Draws the page, once the step is read. */
const page = fn(() => null);

/** What stands in place of a step's page, or its session's: here on its session's, with nothing read. */
const meta: Meta<typeof StepRead> = {
  title: 'Run/StepRead',
  component: StepRead,
  parameters: { at: '/runs/r-1/steps/design/session' },
  args: { runId: 'r-1', name: 'design', gone: true, session: true, children: page },
};
export default meta;

/** The run is gone: said under the session's own trail, no page drawn, and nothing asked of the api. */
export const RunGone: StoryObj<typeof meta> = {
  beforeEach: () => {
    page.mockClear();
  },
  play: async ({ canvasElement, canvas }) => {
    await expect(canvasElement.querySelector('[data-run-gone="r-1"]')).toBeVisible();
    await expect(canvas.getAllByRole('listitem').map((level) => level.textContent)).toEqual(['Runs', 'r-1', 'design', 'Session']);
    await expect(page).not.toHaveBeenCalled();
  },
};

/** The run could not be loaded: why, under the same trail. */
export const LoadFailed: StoryObj<typeof meta> = {
  render: ({ runId, name }) => <StepLoadFailed runId={runId} name={name} session error={new Error('the api did not answer')} />,
  play: async ({ canvasElement }) => expect(canvasElement.querySelector('[data-read-trouble]')).toBeVisible(),
};
