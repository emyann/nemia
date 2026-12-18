import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { CheckLine } from './CheckLine';

const check = (name: string, verdict: { result: 'passed' | 'failed'; exit: number }) =>
  ({
    name,
    command: 'npm test',
    started: null,
    ended: null,
    taskId: `t-${name}`,
    verdict,
    unblock: null,
    oomKilled: null,
    refused: null,
  }) as never;

/** A check of a try, by its name and its verdict. */
const meta: Meta<typeof CheckLine> = { title: 'Run/StepSide/CheckLine', component: CheckLine, args: {} };
export default meta;

/** Two checks of one try: each says which it is, so a pass and a refusal are told apart. */
export const Named: StoryObj<typeof CheckLine> = {
  render: () => (
    <div className="bg-background p-4" style={{ width: 420 }}>
      <CheckLine check={check('probe', { result: 'passed', exit: 0 })} />
      <CheckLine check={check('local', { result: 'failed', exit: 1 })} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-check="probe"]')?.textContent).toContain('passed');
    await expect(canvasElement.querySelector('[data-check="local"]')?.textContent).toContain('exit 1');
  },
};
