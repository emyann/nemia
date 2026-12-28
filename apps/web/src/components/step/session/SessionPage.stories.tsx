import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse, sse } from 'msw';
import { expect, fn, waitFor, within } from 'storybook/test';
import type { StepTranscript } from 'objects';
import { transcriptPath } from '@/lib/api/steps';
import { unread } from '@/lib/following';
import type { RunDetail } from '@/lib/runView';
import { FACTORY } from '../../../../.storybook/fixtures/proposals';
import { CODES, PLAN, runOf, stepOf, tryOf } from '../../../../.storybook/fixtures/steps';
import { saysReading } from '../../../../.storybook/unread';
import { Session, SessionBody } from './SessionPage';

/** A step tried again, its second try's session at work. */
const AT_WORK = runOf(stepOf(CODES.work, [tryOf(1, CODES.refused, true, PLAN, false), tryOf(2, CODES.work, false, null)]));

/** The step signed off, its session ended, in a factory with a name. */
const ENDED = { ...runOf(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)])), factory: FACTORY } satisfies RunDetail;

/** The address of that run's step, under its factory. */
const ENDED_STEP = `/factories/${FACTORY}/runs/r-1/steps/design`;

/** A step filed, its session kept waiting for memory: no attempt of it has started. */
const QUEUED = runOf({
  ...stepOf(CODES.work, [{ ...tryOf(1, CODES.work, false, null), attempts: { count: 0, latest: null } }]),
  queuedFor: { task: 'session', wait: { for: 'memory', needBytes: 2 * 2 ** 30, roomBytes: 1.5 * 2 ** 30, keptBytes: 2.5 * 2 ** 30 } },
});

/** A command at work: a task of it filed and started, and no session. */
const COMMAND = (() => {
  const run = runOf(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)]));
  return { ...run, graph: { ...run.graph, nodes: [{ name: 'design', kind: 'command' }] } } satisfies RunDetail;
})();

/** A step filed and waiting for a slot, its session not begun, with words of a person's and of an agent's kept for it. */
const WAITING = (() => {
  const step = stepOf(CODES.come, [{ ...tryOf(1, CODES.come, false, null), attempts: { count: 0, latest: null } }]);
  return runOf({
    ...step,
    taskId: 't-design-1',
    said: [
      { at: '2026-10-12T17:00:00.000Z', attempt: 1, text: 'Keep the old address working for one release.', after: null, ahead: true },
      {
        at: '2026-10-12T17:01:00.000Z',
        attempt: 1,
        text: 'The agent operator writes, not the person: The kit already has the column.',
        after: null,
        ahead: true,
        from: { kind: 'agent', name: 'operator' },
        words: 'The kit already has the column.',
      },
    ],
  });
})();

/** What the session said, a line longer than a phone's column among it. */
const SAID = [
  'Reading the spec before I touch the page: what it promises today has to hold on the new one, word for word.',
  'The conversation moves whole. The step keeps its part and gains the way here.',
  'The talk now fills the column, and the box to answer it stays in view under it.',
];

/** The events of a conversation: what the session was told, then its words. */
const EVENTS: StepTranscript['events'] = [
  { id: 'u-1', at: '2026-10-12T17:02:00.000Z', role: 'user', kind: 'text', text: 'Give the conversation a page.' },
  ...SAID.map((text, i) => ({
    id: `a-${i}`,
    at: `2026-10-12T17:0${i + 3}:00.000Z`,
    role: 'assistant' as const,
    kind: 'text' as const,
    text,
  })),
];

/** The session's closeout, its last call. */
const SIGNED_OFF: StepTranscript['events'][number] = {
  id: 'toolu_closeout',
  at: '2026-10-12T17:06:30.000Z',
  role: 'assistant',
  kind: 'tool_use',
  tool: { name: 'StructuredOutput', input: { outcome: 'done', summary: PLAN.summary } },
};

/** Where the api answers the step's conversation. */
const TRANSCRIPT = transcriptPath('r-1', 'design');

/** Called for each stream of the conversation the page opens. */
const streamed = fn();

/** The api's answers for a session at work: its conversation, and its stream, held open and saying nothing. */
const live = [
  http.get(TRANSCRIPT, () => HttpResponse.json({ events: EVENTS, cursor: 'a-2', live: true, open: true } satisfies StepTranscript)),
  sse(`${TRANSCRIPT}/stream`, () => streamed()),
];

/** The api's answer for a session that ended: its conversation whole, with nothing to follow. */
const ended = [
  http.get(TRANSCRIPT, () =>
    HttpResponse.json({
      events: [...EVENTS, SIGNED_OFF],
      cursor: 'toolu_closeout',
      live: false,
      open: false,
    } satisfies StepTranscript),
  ),
];

/** The page's column, `width` pixels wide and as tall as a window leaves it, which the page fills. */
const column = (width: number) =>
  function Column({ run }: { run: RunDetail }) {
    return (
      <div
        data-column
        className="@container/page bg-background"
        style={{ width, height: 640, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}
      >
        <Session run={run} step={run.steps[0]} />
      </div>
    );
  };

/** Refuses a page wider or taller than its column: nothing scrolls sideways, and the talk alone scrolls down. */
const fits = async (canvas: HTMLElement) => {
  const page = canvas.querySelector('[data-column]')!;
  await expect(page.scrollWidth, 'nothing is wider than the page').toBeLessThanOrEqual(page.clientWidth);
  await expect(page.scrollHeight, 'and nothing is under its foot').toBeLessThanOrEqual(page.clientHeight);
};

/**
 * A step's session on its page: at work, ended, not started, and of a step that runs none, each at a wide width and at a phone's; and one
 * queued with nothing said to it yet.
 */
const meta: Meta<{ run: RunDetail }> = { title: 'Run/SessionPage', render: column(1152) };
export default meta;

type Story = StoryObj<typeof meta>;

/** At work: followed live through one stream, whose try it is, the composer in view under the talk, and the way back, its try kept. */
export const AtWork: Story = {
  tags: ['network'],
  args: { run: AT_WORK },
  parameters: { at: '/runs/r-1/steps/design/session?try=design:1', msw: { handlers: live } },
  beforeEach: () => {
    streamed.mockClear();
  },
  play: async ({ canvasElement, canvas }) => {
    await canvas.findByText(SAID[2]);
    await waitFor(() => expect(canvas.getByText('following live')).toBeVisible());
    await waitFor(() => expect(streamed).toHaveBeenCalledTimes(1));
    await expect(canvasElement.querySelector('[data-session-try]'), 'the current try, whatever the address shows').toHaveTextContent(
      'round 1 · try 2',
    );
    const box = within(canvas.getByRole('region', { name: 'Say something to design' })).getByRole('textbox', { name: 'Message' });
    const foot = canvasElement.querySelector('[data-column]')!.getBoundingClientRect().bottom;
    await expect(box.getBoundingClientRect().bottom, 'the composer is in view').toBeLessThan(foot);
    await expect(canvas.getByRole('link', { name: 'Open the step' })).toHaveAttribute('href', '/runs/r-1/steps/design?try=design%3A1');
    await expect(canvas.getByRole('link', { name: 'design' }), "and the trail's step leads there too").toHaveAttribute(
      'href',
      '/runs/r-1/steps/design?try=design%3A1',
    );
    await expect(canvasElement.querySelector('[data-band]'), 'and no band stands over it').toBeNull();
    await fits(canvasElement);
  },
};

/** At work on a phone: the header wraps, and the composer stays in view. */
export const AtWorkNarrow: Story = { ...AtWork, args: { run: AT_WORK }, render: column(360) };

/**
 * Ended, in a factory: a band says nothing more arrives, no composer, and the closeout leads to what the current try said on the step's
 * page. The trail names the factory, its runs, the run, the step and the session, and each way to the step stays under the factory and
 * keeps the tries the address shows.
 */
export const Ended: Story = {
  tags: ['network'],
  args: { run: ENDED },
  parameters: { at: `${ENDED_STEP}/session?try=design:1,plan:2`, msw: { handlers: ended } },
  play: async ({ canvasElement, canvas }) => {
    await expect(await canvas.findByRole('link', { name: 'Read it' })).toHaveAttribute('href', `${ENDED_STEP}?try=plan%3A2&chip=report`);
    const trail = within(canvas.getByRole('navigation', { name: 'Where you are' }));
    const levels = trail.getAllByRole('listitem').map((level) => level.textContent);
    await expect(levels).toEqual([FACTORY, 'Runs', expect.any(String), 'design', 'Session']);
    const kept = `${ENDED_STEP}?try=design%3A1%2Cplan%3A2`;
    await expect(trail.getByRole('link', { name: 'design' }), "the trail's step leads to its page").toHaveAttribute('href', kept);
    await expect(canvas.getByRole('link', { name: 'Open the step' }), 'and so does the way back').toHaveAttribute('href', kept);
    await expect(canvasElement.querySelector('[data-band="stopped"]')).toBeVisible();
    await expect(canvas.queryByRole('textbox'), 'no composer').toBeNull();
    await expect(canvas.queryByText('following live')).toBeNull();
    const talk = canvasElement.querySelector('[data-session-talk]')!.getBoundingClientRect();
    const told = canvas.getByText('What it was told').getBoundingClientRect();
    await expect(told.top, 'the first row is whole under the band').toBeGreaterThanOrEqual(talk.top);
    await fits(canvasElement);
  },
};

/** Ended, on a phone. */
export const EndedNarrow: Story = { ...Ended, args: { run: ENDED }, render: column(360) };

/** Not started: the words kept for it are its talk, each under who said it, and the composer takes more. */
export const NotStarted: Story = {
  args: { run: WAITING },
  play: async ({ canvasElement, canvas }) => {
    await expect(canvas.getByText(/You said, before it started/)).toBeVisible();
    await expect(canvas.getByText(/operator · agent, before it started/)).toBeVisible();
    await expect(canvas.getByText('The kit already has the column.')).toBeVisible();
    await expect(canvas.getByRole('textbox', { name: 'Message' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-band]'), 'and no band says it stopped').toBeNull();
    await fits(canvasElement);
  },
};

/** The same on a phone. */
export const NotStartedNarrow: Story = { ...NotStarted, args: { run: WAITING }, render: column(360) };

/** A step that runs no session, though a task of it is at work: it says so, with no band and no composer, and asks for no conversation. */
export const NoSession: Story = {
  args: { run: COMMAND },
  play: async ({ canvasElement, canvas }) => {
    await expect(canvas.getByText('This step runs no session.')).toBeVisible();
    await expect(canvasElement.querySelector('[data-band]')).toBeNull();
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await fits(canvasElement);
  },
};

/** The same on a phone. */
export const NoSessionNarrow: Story = { ...NoSession, args: { run: COMMAND }, render: column(360) };

/** Filed and not started: a band says what its session waits for, over a talk that has not begun. */
export const WaitingToStart: Story = {
  args: { run: QUEUED },
  play: async ({ canvasElement, canvas }) => {
    const band = canvasElement.querySelector('[data-band="queued"]');
    await expect(band).toHaveAttribute('role', 'status');
    await expect(band).toHaveTextContent('kept for a person’s turn');
    await expect(canvas.getByText('No session yet.')).toBeVisible();
    await fits(canvasElement);
  },
};

/** The conversation still read: the shape of its turns. */
export const ReadingTheConversation: Story = {
  args: { run: AT_WORK },
  render: () => (
    <div style={{ width: 720, height: 480, display: 'flex', flexDirection: 'column' }}>
      <SessionBody who="design" stand="started" following={unread(true)} turns={[]} />
    </div>
  ),
  play: saysReading('Reading the conversation…'),
};
