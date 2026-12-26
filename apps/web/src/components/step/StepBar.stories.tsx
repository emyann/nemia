import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { Button } from '@/components/ui/ds';
import { StepBar, StepPanel } from './StepBar';
import { CODES, runOf, stepOf, tryOf } from '../../../.storybook/fixtures/steps';
import { settled } from '../../../.storybook/play';
import { Panel, panelAt, viewDrawn } from '../../../.storybook/stepWhole';
import { saysReading, Unread } from '../../../.storybook/unread';

/** A step at work, its session started. */
const AT_WORK = runOf(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)]));

/** A step's bar where its step is not there to draw yet, or at all, and as it moves from one step to another. */
const meta: Meta<typeof StepBar> = {
  title: 'Run/StepBar',
  component: StepBar,
  args: { run: 'r-1', step: 'design' },
  render: (args) => (
    <Unread>
      <div style={{ width: 420 }}>
        <StepBar {...args} />
      </div>
    </Unread>
  ),
};
export default meta;

/** The run still read. */
export const Reading: StoryObj<typeof meta> = {
  play: saysReading('Reading the run…'),
};

/** The step's read failed: the bar says so in the step's place, and draws no Reading for good. */
export const TheStepReadFailed: StoryObj<typeof meta> = {
  render: () => (
    <Unread>
      <div style={{ width: 420 }}>
        <StepPanel
          id={AT_WORK.id}
          name="design"
          run={{ ...AT_WORK, steps: AT_WORK.steps.map((step) => ({ ...step, read: false, tries: [] })) }}
          error={new Error('the api did not answer')}
        />
      </div>
    </Unread>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).not.toBeNull());
    await expect(canvasElement.ownerDocument.body.querySelector('[role="status"]')).toBeNull();
  },
};

/** A step the run does not have: the bar says so. */
export const NoSuchStep: StoryObj<typeof meta> = {
  render: () => (
    <Unread>
      <div style={{ width: 420 }}>
        <StepPanel id={AT_WORK.id} name="publish" run={AT_WORK} error={undefined} />
      </div>
    </Unread>
  ),
  play: async ({ canvasElement }) => expect(canvasElement.querySelector('[data-no-step]')).toHaveTextContent('has no step named publish'),
};

/** The panel, and what moves it between two steps of one run. */
function Moved() {
  const [step, move] = useState('design');
  return (
    <div className="space-y-2">
      <Button variant="outlined" onPress={() => move(step === 'design' ? 'intake' : 'design')}>
        Move
      </Button>
      <Panel place="closeout" step={step} width={400} height={700} viewer="owner" />
    </div>
  );
}

/** Scrolls the panel's body to its foot. */
const toFoot = async (canvas: HTMLElement) => {
  const body = canvas.querySelector('[data-bar-body]')!;
  body.scrollTop = body.scrollHeight;
  await expect(body.scrollTop, 'the panel is longer than its room').toBeGreaterThan(0);
};

/** Refuses a panel that opened anywhere but at its top, or that did not take the focus. */
const startsAfresh = async (canvas: HTMLElement) => {
  await expect(canvas.querySelector('[data-bar-body]')!.scrollTop, 'the panel stands at its top').toBe(0);
  await expect(canvas.querySelector('[data-bar]'), 'and has the focus').toHaveFocus();
};

/** Moved to another step and back: each time that step's first chip from the top, never what was pressed or scrolled to on the last. */
export const MovedToAnotherStep: StoryObj<typeof meta> = {
  parameters: { at: panelAt('design') },
  render: () => <Moved />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const move = canvas.getByRole('button', { name: 'Move' });
    await userEvent.click(canvas.getByRole('button', { name: 'Instructions' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('told'));
    await toFoot(canvasElement);
    await userEvent.click(move);
    await waitFor(() => expect(canvasElement.querySelector('[data-step-panel="intake"]')).not.toBeNull());
    await startsAfresh(canvasElement);
    await expect(viewDrawn(canvasElement)).toMatch(/^out:/);
    await userEvent.click(canvas.getByRole('button', { name: 'Instructions' }));
    await waitFor(() => expect(viewDrawn(canvasElement)).toBe('told'));
    await toFoot(canvasElement);
    await userEvent.click(move);
    await waitFor(() => expect(canvasElement.querySelector('[data-step-panel="design"]')).not.toBeNull());
    await startsAfresh(canvasElement);
    await expect(viewDrawn(canvasElement)).toBe('out:root');
    await settled(canvasElement);
  },
};
