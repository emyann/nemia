import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Run } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { agentsQuery } from '@/lib/api/agents';
import { runLinesQuery, runObjectQuery, runTimelineQuery, stepToldQuery, stepTriesQuery } from '@/lib/api/run';
import { stepsStamp, stepStamp } from '@/lib/lifecyclePath';
import { mayAll, SEVERAL } from '../../../.storybook/fixtures/remedies';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { onceDrawn } from '../../../.storybook/play';
import { scales } from '../../../.storybook/scales';
import { linesOf, NO_TIME, TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { CODES, PLAN, tryOf } from '../../../.storybook/fixtures/steps';
import type { StepTry } from '@/lib/api/tries';
import type { WaitAction as Action } from '../../../contracts/wait-action.contract.ts';
import { WaitAction } from './ApproveModal';

/** A run of the targets whose first step waits at its approval's gate. */
const AT_ITS_GATE: Run = {
  ...TARGET_RUNS['1sw7'],
  status: {
    ...TARGET_RUNS['1sw7'].status,
    waitingOnYou: [TARGET_RUNS['1sw7'].status.steps[0].name],
    steps: TARGET_RUNS['1sw7'].status.steps.map((step, i) =>
      i === 0
        ? { ...step, phase: 'waiting', reason: 'AwaitingApproval', message: 'awaiting approval', approve: `approve ${step.name}` }
        : step,
    ),
  },
};

/** The step that waits. */
const GATED = AT_ITS_GATE.status.steps[0];

/** A run of the targets whose design signed off blocked, asking a question of its closeout. */
const ASKING = TARGET_RUNS['72wy'];

/** The question design's closeout asks. */
const QUESTION = 'Where do the stories live?';

/** Design's one try, signed off blocked on `QUESTION`. */
const BLOCKED_TRY: StepTry = {
  ...tryOf(1, CODES.done, true, {
    ...PLAN,
    outcome: 'blocked',
    summary: 'Where the stories live is not mine to choose.',
    needs: 'Say where the stories live.',
    questions: [
      {
        field: 'questions',
        questions: [
          {
            title: QUESTION,
            body: 'Either keeps the board building.',
            options: [
              { label: 'Beside each part', meaning: 'A story file next to the part it draws.' },
              { label: 'In one folder', meaning: 'Every story under one folder of the board.' },
            ],
            recommended: 'Beside each part',
            multiple: false,
          },
        ],
      },
    ],
  }),
  phase: 'waiting',
  reason: 'AwaitingAnswer',
  via: 'closeout',
  message: 'succeeded · BLOCKED',
  check: null,
};

/** `ASKING` with its design stopped by a check the api offers fixes of. */
const CHECK_FAILED = {
  name: 'turn',
  command: 'condition: turn',
  started: null,
  ended: null,
  taskId: null,
  verdict: { result: 'failed', exit: 1 },
  unblock: null,
  oomKilled: null,
  refused: null,
  blocker: SEVERAL,
} as const;
const STOPPED: Run = {
  ...ASKING,
  status: {
    ...ASKING.status,
    steps: ASKING.status.steps.map((step) =>
      step.name === 'design'
        ? {
            ...step,
            phase: 'failed',
            reason: 'CheckFailed',
            via: null,
            message: 'failed ✗ check (exit 1)',
            needs: null,
            check: CHECK_FAILED,
          }
        : step,
    ),
  },
};

/**
 * The button of `action` on a card of `run`, and the modal it opens, read from the run's answers, seeded: each step's tries none, but
 * `tries`, by step, where given.
 */
const pressed = (run: Run, action: Action, tries: Record<string, readonly StepTry[]> = {}) => {
  const opened = [action.step, ...(run.spec.steps.find((s) => s.name === action.step)?.after ?? [])];
  return (
    <QueryClientProvider
      client={seeded([
        [runObjectQuery(run.metadata.name).queryKey, run],
        [runLinesQuery(run.metadata.name).queryKey, linesOf(run.metadata.name)],
        [runTimelineQuery(run.metadata.name, stepsStamp(run.status.steps)).queryKey, NO_TIME],
        ...run.status.steps
          .filter((s) => opened.includes(s.name))
          .flatMap((s) => [
            [stepTriesQuery(run.metadata.name, s.name, stepStamp(s)).queryKey, tries[s.name] ?? []] as const,
            [stepToldQuery(run.metadata.name, s.name, stepStamp(s)).queryKey, null] as const,
          ]),
        [agentsQuery.queryKey, []],
        ...scales,
      ])}
    >
      <div style={{ height: 720 }}>
        <WaitAction run={{ id: run.metadata.name }} action={action} />
      </div>
    </QueryClientProvider>
  );
};

/**
 * A waiting card's Approve, Answer or Fix it and the modal it opens, read from the run's answers, seeded: the gate, or the step's part at
 * M where it waits on an answer or a check stopped it. The modal grows out of its press; the gate's own states are `Run/Gate`.
 */
const meta: Meta<{ step: string }> = {
  title: 'Run/ApproveModal',
  tags: ['network', 'overlay'],
  parameters: { msw: [mayAll()] },
  args: { step: GATED.name },
  render: ({ step }) => pressed(AT_ITS_GATE, { verb: 'approve', step }),
};
export default meta;

/** The button alone, Approve on its face and named for the step that waits. */
export const Button: StoryObj<{ step: string }> = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: `Approve ${args.step}` });
    await expect(button).toBeVisible();
    await expect(button.textContent).toBe('Approve');
  },
};

/**
 * A press opens the gate over the page, named for the step: one cut frame, its head and its Close inside it, and no surface of the
 * kit's dialog drawn around it. Where its panel grows from is read by `test/e2e/motion.test.ts`.
 */
export const Open: StoryObj<{ step: string }> = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: `Approve ${args.step}` }));
    const dialog = await waitFor(() => within(document.body).getByRole('dialog', { name: `Approve ${args.step}` }));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Close' })).toBeVisible());
    await waitFor(() => expect(dialog.querySelector('[data-gate-place="sheet"]')).not.toBeNull());
    const frames = dialog.querySelectorAll('[data-cut-frame]');
    await expect(frames).toHaveLength(1);
    const frame = frames[0];
    await expect(frame.getAttribute('data-cut-frame')).toBe('yours');
    await expect(frame.querySelector('[data-gate-eyebrow]')).toHaveTextContent(`Approve ${args.step}`);
    await expect(frame.contains(within(dialog).getByRole('button', { name: 'Close' }))).toBe(true);
    const surface = getComputedStyle(dialog.querySelector('[data-slot="dialog-content"]') as Element);
    const seen = (colour: string) => !colour.endsWith(', 0)');
    await expect(seen(surface.backgroundColor)).toBe(false);
    await expect((surface.boxShadow.match(/rgba?\([^)]*\)/g) ?? []).filter(seen)).toEqual([]);
    await expect(surface.padding).toBe('0px');
    await expect(surface.borderRadius).toBe('0px');
  },
};

/**
 * Answer, at a step that signed off blocked: a press opens the modal named for the step, holding its part at M with the question its
 * closeout asks, its options to choose from, and the button that sends the answer.
 */
export const AnswerOpen: StoryObj<{ step: string }> = {
  args: { step: 'design' },
  render: ({ step }) => pressed(ASKING, { verb: 'answer', step }, { [step]: [BLOCKED_TRY] }),
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: `Answer ${args.step}` });
    await expect(button.textContent).toBe('Answer');
    await userEvent.click(button);
    const dialog = await waitFor(() => within(document.body).getByRole('dialog', { name: `Answer ${args.step}` }));
    await waitFor(() => expect(dialog.querySelector('[data-step-part="M"]')).not.toBeNull());
    const asks = await waitFor(() => within(dialog).getByRole('region', { name: `What ${args.step} asks of you` }));
    await waitFor(() => expect(within(asks).getByText(QUESTION)).toBeVisible());
    await expect(within(asks).getByRole('radio', { name: /Beside each part/ })).toBeInTheDocument();
    await expect(dialog.querySelector('[data-gate]'), 'and no gate: the step waits on an answer, not an approval').toBeNull();
  },
};

/**
 * Fix it, at a step a check stopped: a press opens the modal on what stopped it and its fixes, the first to press. The fixes load once
 * they are drawn (`LazyBlocked`), so each part is waited for by what the page draws, never by a clock.
 */
export const FixOpen: StoryObj<{ step: string }> = {
  args: { step: 'design' },
  render: ({ step }) => pressed(STOPPED, { verb: 'fix', step }),
  play: async ({ canvasElement, args }) => {
    const name = `Fix it ${args.step}`;
    await userEvent.click(within(canvasElement).getByRole('button', { name }));
    const dialog = await onceDrawn(canvasElement, () => document.querySelector<HTMLElement>('[role="dialog"]'));
    await expect(dialog).toHaveAccessibleName(name);
    await expect(await onceDrawn(canvasElement, () => within(dialog).queryByText(SEVERAL.message))).toBeVisible();
    const again = await onceDrawn(canvasElement, () => within(dialog).queryByRole('button', { name: 'Check again' }));
    await onceDrawn(canvasElement, () => (again.matches(':enabled') ? again : null));
  },
};
