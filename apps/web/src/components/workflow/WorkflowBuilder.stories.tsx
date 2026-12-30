import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { onceDrawn, settled } from 'ui/stories/play';
import type { WorkflowListing } from '@/lib/api/workflows';
import { WorkflowBuilder } from './WorkflowBuilder';
import { QUICK } from '../../../.storybook/fixtures/workflows';
import { saysReading, Unread } from '../../../.storybook/unread';

/** A workflow of one step, as the api lists it. */
const LISTING: WorkflowListing = {
  name: 'build',
  from: 'repo',
  dir: '/code/app/flow',
  description: 'Build a card.',
  body: null,
  steps: [],
  graph: { roots: [], edges: [], nodes: [] },
  schemas: [],
  folderTeam: false,
  version: '1',
  error: null,
  unfilled: null,
  nodes: [],
};

/** The workflow builder: here while the keys a step may set are read, the shape of the step's fields beside its graph. */
const meta: Meta<typeof WorkflowBuilder> = {
  title: 'Factory/WorkflowBuilder',
  component: WorkflowBuilder,
  args: { workflow: LISTING, onClose: fn() },
  render: (args) => (
    <Unread>
      <div style={{ width: 960, height: 560 }}>
        <WorkflowBuilder {...args} />
      </div>
    </Unread>
  ),
};
export default meta;

/** The keys still read. */
export const ReadingTheKeys: StoryObj<typeof meta> = { play: saysReading('Reading keys…') };

/**
 * A workflow with its edges drawn, and another step picked: the canvas draws its steps again, and an edge's button is the same one before
 * and after, so a press under way as they are drawn again still takes its edge away.
 */
export const DrawnAgain: StoryObj<typeof meta> = {
  args: { workflow: QUICK },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = await onceDrawn(canvasElement, () => canvas.queryByRole('button', { name: 'Remove the edge implement → review' }));
    await userEvent.click(await onceDrawn(canvasElement, () => canvasElement.querySelector('.react-flow__node[data-id="land"]')));
    await expect(button).toBeInTheDocument();
    await settled(canvasElement);
    await expect(button).toBeInTheDocument();
  },
};

/** A step being added under a name the workflow holds: its field says so, and Add is off until the name is free and there are words. */
export const AddsAStep: StoryObj<typeof meta> = {
  args: { workflow: QUICK },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await onceDrawn(canvasElement, () => canvas.queryByRole('button', { name: 'Add a step' })));
    const form = within(canvas.getByRole('form', { name: 'Add a step' }));
    const name = form.getByRole('textbox', { name: 'Step name' });
    await userEvent.type(form.getByRole('textbox', { name: 'Instructions' }), 'Check it.');
    await userEvent.type(name, 'verify');
    await expect(form.getByRole('button', { name: 'Add' })).toBeEnabled();
    await userEvent.clear(name);
    await userEvent.type(name, 'land');
    await expect(name).toBeInvalid();
    await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled();
    await settled(canvasElement);
  },
};
