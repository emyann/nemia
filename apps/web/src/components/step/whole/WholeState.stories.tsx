import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settled } from 'ui/stories/play';
import type { PAGES } from '../../../../.storybook/fixtures/stepWhole';
import { fits, lineOver, Region, stepAt, viewDrawn, WholePage } from '../../../../.storybook/stepWhole';
import { WholeState } from './WholeState';

/** What a story draws: the place the step stands in, and the width of the region. */
type Args = { place: keyof typeof PAGES; width: number };

/** What there is to say of a step beside its state, in place of a closeout it has not given. */
const meta: Meta<Args> = {
  title: 'Run/StepState',
  args: { place: 'checking', width: 784 },
  parameters: { at: stepAt('land') },
  render: (args) => <Region {...args} draw={(at) => <WholeState {...at} title={null} headed />} />,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A step not started: what it will take can be read, and it hands out nothing yet. */
export const NoCloseout: Story = {
  args: { place: 'toCome', width: 1152 },
  render: (args) => <WholePage {...args} viewer="owner" />,
  parameters: { at: stepAt('implement') },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(viewDrawn(canvasElement)).toBe('state');
    await expect(canvasElement.querySelector('[data-step-main]'), 'nothing to say takes no room').not.toBeVisible();
    const session = canvas.getByRole('link', { name: 'Open the session' });
    await expect(session, 'words are kept for it there').toHaveAttribute('href', expect.stringMatching(/\/steps\/implement\/session$/));
    await expect(canvasElement.querySelector('[data-plate-side="out"] [data-chip]')).toBeNull();
    await userEvent.click(canvas.getByRole('radio', { name: /spec/ }));
    await waitFor(() => expect(lineOver(canvasElement)).toContain('from design'));
    await expect(canvasElement.querySelector('[data-chip-view="out:root"]')).not.toBeNull();
    await settled(canvasElement);
    await fits(canvasElement);
  },
};

/** The same in a phone's column. */
export const NoCloseoutNarrow: Story = { ...NoCloseout, args: { place: 'toCome', width: 360 } };

/** A step whose own check waits on a condition: which, with where it stands. */
export const WaitsOnConditions: Story = {
  parameters: { at: stepAt('design') },
  play: async ({ canvasElement }) => expect(canvasElement.querySelectorAll('[data-waits-on]')).toHaveLength(1),
};

/** A closeout that did not read: why, and the statement as it came. */
export const Unreadable: Story = { args: { place: 'unreadable' } };

/** An earlier try of a node with no session: the title, the state and the message are all that try's. */
export const EarlierTry: Story = {
  args: { place: 'doneAgain', width: 1152 },
  render: (args) => <WholePage {...args} viewer="owner" />,
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent('Exit 1: the branch does not hold its base');
    await expect(canvasElement.querySelector('[data-step-state]')).toHaveAttribute('data-step-state', 'failed');
    await expect(canvasElement.querySelector('[data-state-word]')).toHaveTextContent('Try 1: failed');
    await expect(canvasElement).not.toHaveTextContent(/exit 0: merged/i);
  },
};
