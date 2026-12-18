import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { StepRow } from './StepRow';
import { CODES, PLAN, runOf, stepOf, tryOf } from '../../../.storybook/fixtures/steps';

/** A step of a run's page, closed: what the run says of it alone, a story a state, each at a narrow width and at a wide one. */
const meta: Meta<typeof StepRow> = { title: 'Run/StepRow', component: StepRow };
export default meta;
type Story = StoryObj<typeof StepRow>;

const closed = (codes: Parameters<typeof stepOf>[0], tries: Parameters<typeof stepOf>[1]) => {
  const step = { ...stepOf(codes, tries), read: false as const, tries: [] };
  return { run: runOf(step), step: step.name };
};

const framed = (width: number) => (args: Parameters<typeof StepRow>[0]) => (
  <div style={{ width, maxWidth: '100%' }}>
    <StepRow {...args} />
  </div>
);

/** A step that signed off: its state, agent, round and cost, and its one line. */
export const Done: Story = {
  args: closed(CODES.done, [tryOf(1, CODES.done, true, PLAN)]),
  render: framed(880),
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole('article', { name: 'design' });
    await expect(row.querySelector('[data-step-row-line]')).not.toBeNull();
    await expect(row.querySelector('img')).toBeNull();
  },
};

/** The same at a narrow column: the facts take a second line and the sign-off wraps under them. */
export const DoneNarrow: Story = { args: Done.args, render: framed(360) };

/** A step waiting on you, closed: its state and nothing read of what it asks. */
export const Waiting: Story = { args: closed(CODES.gate, [tryOf(1, CODES.gate, false, PLAN)]), render: framed(880) };

/** A step still to come: a name and its state, no line. */
export const ToCome: Story = {
  args: closed(CODES.come, []),
  render: framed(360),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step-row-line]')).toBeNull();
  },
};

/** A press on the row opens the step in the side sheet: the address gains `bar=step:…`. */
export const Press: Story = {
  args: closed(CODES.done, [tryOf(1, CODES.done, true, PLAN)]),
  render: framed(880),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: /design/ }));
    await waitFor(() => expect(document.querySelector<HTMLElement>('[data-story-ground]')?.dataset.at).toContain('step'));
  },
};
