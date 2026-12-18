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

/** The step's spend, `spent` of `cap` dollars. */
const capped = (spent: number, cap: number) => ({
  spent: { usd: spent, measured: 1, unmeasured: 0, said: `$${spent.toFixed(2)}` },
  budget: { usd: cap, said: `$${cap}`, of: `$${spent.toFixed(2)} of $${cap}`, over: false },
});

const framed = (width: number) => (args: Parameters<typeof StepRow>[0]) => (
  <div style={{ width, maxWidth: '100%' }}>
    <StepRow {...args} />
  </div>
);

/** A step that signed off: its agent, its fact — its state — and when it ended. */
export const Done: Story = {
  args: closed(CODES.done, [tryOf(1, CODES.done, true, PLAN)]),
  render: framed(880),
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole('article', { name: 'design' });
    await expect(row.querySelector('[data-step-row-fact]')).not.toBeNull();
    await expect(row.querySelector('[data-step-row-spend]')).toBeNull();
  },
};

/** The same at a narrow column: the fact and the end take a second line. */
export const DoneNarrow: Story = { args: Done.args, render: framed(360) };

/** A step past 70% of its cap shows its spend. */
export const SpendPastTheLine: Story = {
  args: (() => {
    const step = { ...stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]), read: false as const, tries: [], ...capped(21.4, 25) };
    return { run: runOf(step), step: step.name };
  })(),
  render: framed(880),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step-row-spend]')).not.toBeNull();
  },
};

/** A step under 70% of its cap shows none: the law is proved, the story holds the wiring. */
export const SpendUnderTheLine: Story = {
  args: (() => {
    const step = { ...stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]), read: false as const, tries: [], ...capped(12.5, 25) };
    return { run: runOf(step), step: step.name };
  })(),
  render: framed(880),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step-row-spend]')).toBeNull();
  },
};

const SENT_LONG = (() => {
  const { run, step } = closed(CODES.done, [tryOf(1, CODES.done, true, PLAN)]);
  const sent = { run: 'start-the-nightly-build-of-the-docs-and-the-board-with-a-long-name-e2e0', at: '2026-10-12T17:30:00.000Z' };
  return { run: { ...run, steps: run.steps.map((s) => ({ ...s, sent })) }, step };
})();

/** A step whose fact is a long run id it started, at a wide width. */
export const LongFact: Story = { args: SENT_LONG, render: framed(880) };

/** The same long fact at a narrow column: it wraps beside the spend and time, and nothing clips or scrolls sideways. */
export const LongFactNarrow: Story = {
  args: SENT_LONG,
  render: framed(360),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[data-step-row]')!;
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  },
};

/** A step waiting on you: its state and nothing read of what it asks. */
export const Waiting: Story = { args: closed(CODES.gate, [tryOf(1, CODES.gate, false, PLAN)]), render: framed(880) };

/** The same at a narrow column. */
export const WaitingNarrow: Story = { args: Waiting.args, render: framed(360) };

/** A step still to come: a name and its state. */
export const ToCome: Story = { args: closed(CODES.come, []), render: framed(880) };

/** A step still to come, at a narrow column. */
export const ToComeNarrow: Story = { args: ToCome.args, render: framed(360) };

/** A press on the row opens the step in the side sheet: the address gains `bar=step:…`. */
export const Press: Story = {
  args: closed(CODES.done, [tryOf(1, CODES.done, true, PLAN)]),
  render: framed(880),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: /design/ }));
    await waitFor(() => expect(document.querySelector<HTMLElement>('[data-story-ground]')?.dataset.at).toContain('step'));
  },
};
