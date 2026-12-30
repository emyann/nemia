import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { StepView } from '../../lib/runView';
import { CODES, runOf, stepOf } from '../../../.storybook/fixtures/steps';
import { usedAt } from '../../../.storybook/fixtures/side';
import { Timeline } from './Timeline';

type Try = StepView['timeline'][number];
type Span = NonNullable<Try['session']>;

/** An instant of the story's day, `m` minutes and `s` seconds past 08:00. */
const at = (m: number, s = 0) => new Date(Date.UTC(2026, 8, 13, 8, m, s)).toISOString();

/** A session's or a check's task on the clock, ended. */
const span = (taskId: string, from: number, to: number, queued: string, ran: string) =>
  ({
    taskId,
    at: 'ended',
    filedAt: at(from),
    spawnedAt: at(from, 5),
    endedAt: at(to),
    attempts: 1,
    queuedMs: 5000,
    ranMs: null,
    queued,
    ran,
  }) satisfies Span;

/** A try that owns its session. */
const owns = (n: number, session: Span, check: Span | null, cost: number) =>
  ({ try: n, round: 1, session, sessionOf: null, said: null, check, used: usedAt(cost), skills: null }) satisfies Try;

/** A try that ran no session of its own: the sentence the api serves for it, and its turn, with what that used, where it answered. */
const shares = (n: number, said: string, answered?: { turn: Try['turn']; used: Try['used'] }) =>
  ({ try: n, round: 1, session: null, sessionOf: 1, said, check: null, used: null, skills: null, ...answered }) satisfies Try;

const answered = stepOf(CODES.checking, []);
const rechecked = { ...stepOf(CODES.checking, []), name: 'review' };

const run = {
  ...runOf(answered),
  steps: [
    {
      ...answered,
      name: 'interview',
      timeline: [
        owns(1, span('t-1', 0, 5, '5s', '4m55s'), null, 2.1),
        shares(2, "answered try 1's session: waited 6m00s for the answer, ran 9m00s", {
          turn: { asked: true, heldFrom: at(5), spawnedAt: at(11), endedAt: at(20) },
          used: usedAt(0.5),
        }),
        shares(3, "answered try 1's session: waited 4m00s for the answer, still running", {
          turn: { asked: true, heldFrom: at(20), spawnedAt: at(24), endedAt: null },
          used: { ...usedAt(0), cost: 'not measured', costUsd: null },
        }),
      ],
    },
    {
      ...rechecked,
      timeline: [
        owns(1, span('t-2', 0, 12, '5s', '11m55s'), span('c-2', 12, 13, '5s', '55s'), 1.35),
        shares(2, "its session is try 1's, checked again"),
      ],
    },
  ],
};

/**
 * A step's tries where one answered an earlier try's session, and a step where a recheck reached a try: each says which it is and what it
 * cost itself.
 */
const meta: Meta<typeof Timeline> = {
  title: 'Run/Timeline',
  component: Timeline,
  args: { run },
  render: (args) => (
    <div style={{ width: 1100, padding: 16 }}>
      <Timeline {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof Timeline>;

/** The interview step's tries 2 and 3 answered try 1's session, and the review step's try 2 was reached by a recheck. */
export const AnsweredAndRechecked: Story = {};

/** In a phone's column: the table scrolls under its arrows, and the column does not. */
export const Narrow: Story = {
  render: (args) => (
    <div data-column style={{ width: 360 }}>
      <Timeline {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Scroll right' })).toBeVisible();
    const wider = [...canvasElement.querySelectorAll('[data-column], [data-column] *')].filter(
      (one) => one.scrollWidth > one.clientWidth && getComputedStyle(one).overflowX === 'auto',
    );
    await expect(wider).toEqual([canvasElement.querySelector('[data-side-scroll]')]);
    const column = canvasElement.querySelector('[data-column]')!;
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};
