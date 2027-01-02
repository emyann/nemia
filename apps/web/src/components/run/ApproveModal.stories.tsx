import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Run } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { pressOutside } from '../../../.storybook/dialog';
import { mayAll, SEVERAL } from '../../../.storybook/fixtures/remedies';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { onceDrawn, settled } from 'ui/stories/play';
import { waitSeeds } from '../../../.storybook/waitSeeds';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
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
const pressed = (run: Run, action: Action, tries: Record<string, readonly StepTry[]> = {}) => (
  <QueryClientProvider client={seeded(waitSeeds(run, action.step, tries))}>
    <div style={{ height: 'calc(100dvh - 3rem)' }}>
      <WaitAction run={{ id: run.metadata.name }} action={action} />
    </div>
  </QueryClientProvider>
);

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

/** The words of every button in the deck of `dialog`, in order. */
const inDeck = (dialog: HTMLElement) =>
  within(dialog.querySelector<HTMLElement>('[data-dialog-deck]')!)
    .getAllByRole('button')
    .map((one) => one.textContent);

/**
 * A press opens the gate over the page, in the board's dialog titled for the step: its head says which try alone, and its answers stand in
 * the deck. Send back opens its form in sight, in the gate, with the keyboard in it. Where the panel grows from is read by
 * `test/e2e/motion.test.ts`.
 */
export const Open: StoryObj<{ step: string }> = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: `Approve ${args.step}` }));
    const dialog = await waitFor(() => within(document.body).getByRole('dialog', { name: `Approve ${args.step}` }));
    await waitFor(() => expect(dialog.querySelector('[data-gate-place="sheet"]')).not.toBeNull());
    await expect(dialog.querySelector('[data-gate-eyebrow]')).toHaveTextContent(/^Try \d+$/);
    await expect(inDeck(dialog)).toEqual(['For someone else', 'Cancel', 'Send back', 'Approve']);
  },
};

/** Send back pressed in the deck: its form opens in the gate, in sight, with the keyboard in what to change. */
export const SendBackOpen: StoryObj<{ step: string }> = {
  play: async (context) => {
    await Open.play!(context);
    const dialog = within(document.body).getByRole('dialog', { name: `Approve ${context.args.step}` });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send back' }));
    const form = await within(dialog).findByRole('form', { name: `Send ${context.args.step} back` });
    await waitFor(() => expect(within(form).getByRole('textbox', { name: 'What to change' })).toHaveFocus());
    await settled(document.body);
    const screen = dialog.querySelector('[data-slot="dialog-body"]')!.getBoundingClientRect();
    await expect(form.getBoundingClientRect().bottom).toBeLessThanOrEqual(screen.bottom + 1);
  },
};

/** What to change written, then folded away by Send back: a press outside leaves the dialog and the words, and Escape closes it. */
export const SendBackFolded: StoryObj<{ step: string }> = {
  play: async (context) => {
    await SendBackOpen.play!(context);
    const named = { name: `Approve ${context.args.step}` };
    const dialog = within(document.body).getByRole('dialog', named);
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'What to change' }), 'Keep the flag');
    const fold = within(dialog).getByRole('button', { name: 'Send back' });
    await userEvent.click(fold);
    await waitFor(() => expect(within(dialog).queryByRole('textbox', { name: 'What to change' })).toBeNull());
    await pressOutside();
    await expect(dialog).toBeVisible();
    await userEvent.click(fold);
    await waitFor(() => expect(within(dialog).getByRole('textbox', { name: 'What to change' })).toHaveValue('Keep the flag'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog', named)).toBeNull());
  },
};

/**
 * Answer, at a step that signed off blocked: a press opens the modal named for the step, holding its part at M with the question its
 * closeout asks, its options to choose from, and, in the deck, the button that sends the answer.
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
    await expect(inDeck(dialog)).toEqual(['For someone else', 'Cancel', 'Answer and continue']);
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
    await expect(inDeck(dialog)).toEqual(['Close']);
  },
};
