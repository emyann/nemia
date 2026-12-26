import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { WaitingRun } from '@/lib/api/runs';
import { WaitingCard } from './WaitingCard';
import { ANSWER, AS_OF, RUN } from './approve.fixture';

/** The waiting card once its approval or its answer is sent, until the run picks it up. */
const meta: Meta = { title: 'Run/WaitingCardSent' };
export default meta;

/** A card story given its run. */
type Given = StoryObj<{ run: WaitingRun }>;

/** The card of the run a story is given, in a box `width` pixels wide. */
const boxed =
  (width: number) =>
  ({ run }: { run: WaitingRun }) => (
    <div data-card-box style={{ width }}>
      <WaitingCard run={run} asOf={AS_OF} />
    </div>
  );

/** `run` with `act` sent to the step it waits on, and not picked up yet. */
const sentTo = (run: WaitingRun, act: 'approve' | 'retry') =>
  ({
    ...run,
    clock: { wallMs: 7_740_000, sessionsMs: 5_880_000, checksMs: 0, personMs: 1_860_000, slotMs: 0, restMs: 0 },
    steps: run.steps.map((step) =>
      run.waitingOnYou.includes(step.name) ? { ...step, pendingAsk: { act, at: '2026-11-11T09:00:00.000Z' } } : step,
    ),
  }) satisfies WaitingRun;

/** The card's one action greyed, with the look's wait, taking no press; Open run beside it; and its step says sent. */
const saysSent = (verb: string) =>
  (async ({ canvasElement }) => {
    await document.fonts.ready;
    const card = within(canvasElement);
    const button = card.getByRole('button', { name: new RegExp(`^${verb} .*, sent$`) });
    await expect(button).toBeDisabled();
    await expect(button.querySelector('[data-pending]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-approve], [data-answer]'), 'nothing left to press twice').toBeNull();
    await expect(canvasElement.querySelector('[data-now-words]')?.textContent).toContain('sent');
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  }) satisfies NonNullable<Given['play']>;

/** An approval is sent and the run has not picked it up: the card is calm, and its Approve greyed, in a narrow column. */
export const Sent: Given = { args: { run: sentTo(RUN, 'approve') }, render: boxed(360), play: saysSent('Approve') };

/** The same where the page is wide. */
export const SentWide: Given = {
  args: { run: sentTo(RUN, 'approve') },
  render: boxed(760),
  play: saysSent('Approve'),
};

/** An answer is sent: the same card, its button still saying Answer. */
export const AnswerSent: Given = { args: { run: sentTo(ANSWER, 'retry') }, render: boxed(360), play: saysSent('Answer') };
