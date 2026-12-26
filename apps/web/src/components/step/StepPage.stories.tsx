import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { RunDetail } from '@/lib/runView';
import { FACTORY } from '../../../.storybook/fixtures/proposals';
import { CODES, PLAN, runOf, stepOf, tryOf } from '../../../.storybook/fixtures/steps';
import { Scaled } from '../../../.storybook/scales';
import { Unread } from '../../../.storybook/unread';
import { StepWhole } from './StepPage';

/** A step signed off by its session. */
const DONE = runOf(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]));

/** The same step, its run in a factory with a name. */
const IN_A_FACTORY = { ...DONE, factory: FACTORY } satisfies RunDetail;

/** The address of that run's step, under its factory. */
const STEP = `/factories/${FACTORY}/runs/r-1/steps/design`;

/** The same step as a command, which runs no session. */
const COMMAND = { ...DONE, graph: { ...DONE.graph, nodes: [{ name: 'design', kind: 'command' }] } } satisfies RunDetail;

/** The page's column, `width` pixels wide. */
const column = (width: number) =>
  function Column({ run }: { run: RunDetail }) {
    return (
      <Unread>
        <Scaled>
          <div data-column className="@container/page bg-background" style={{ width }}>
            <StepWhole run={run} step={run.steps[0]} />
          </div>
        </Scaled>
      </Unread>
    );
  };

/** Refuses a page wider than its column. */
const fits = async (canvas: HTMLElement) => {
  const page = canvas.querySelector('[data-column]')!;
  await expect(page.scrollWidth, 'nothing is wider than the page').toBeLessThanOrEqual(page.clientWidth);
};

/** A step's own page: its header and its part, with the way to its session where it runs one. */
const meta: Meta<{ run: RunDetail }> = {
  title: 'Run/StepPage',
  parameters: { at: '/runs/r-1/steps/design?try=design:1' },
  render: column(1152),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A step with a session, in a factory: `Open the session` leads to it there, the try the address shows kept, and no talk is drawn here. */
export const WithASession: Story = {
  args: { run: IN_A_FACTORY },
  parameters: { at: `${STEP}?try=design:1` },
  play: async ({ canvasElement, canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Open the session' })).toHaveAttribute('href', `${STEP}/session?try=design%3A1`);
    await expect(canvasElement.querySelector('[data-session-talk]')).toBeNull();
    await fits(canvasElement);
  },
};

/** The same on a phone. */
export const WithASessionNarrow: Story = { ...WithASession, args: { run: IN_A_FACTORY }, render: column(360) };

/** A step that runs no session: no way to one is offered. */
export const NoSession: Story = {
  args: { run: COMMAND },
  play: async ({ canvasElement, canvas }) => {
    await expect(canvas.queryByRole('link', { name: 'Open the session' })).toBeNull();
    await fits(canvasElement);
  },
};
