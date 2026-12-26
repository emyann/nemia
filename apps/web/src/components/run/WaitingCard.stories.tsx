import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { atRest } from '../../../.storybook/play';
import type { WaitingRun } from '@/lib/api/runs';
import { WaitingCard } from './WaitingCard';
import {
  ANSWER,
  AS_OF,
  CI_RED,
  FAILED_LANDING,
  LOCAL_OOM,
  LONG_APPROVAL,
  LONG_STEP,
  RUN,
  TURN_UNFINISHED,
  WAITS_ON_RUNS,
} from './approve.fixture';

/** A run that waits on a person, as a card of the runs page: in a box as narrow as a card where the page is narrow, and wide. */
const meta: Meta = { title: 'Run/WaitingCard' };
export default meta;

/** A box as wide as a card of the runs page where the page is narrow. */
const NARROW: CSSProperties = { width: 360 };

/** A box as wide as a card where the page is wide. */
const WIDE: CSSProperties = { width: 760 };

/** A card story given its run. */
type Given = StoryObj<{ run: WaitingRun }>;

/** The card of the run a story is given, in a box as narrow as a card where the page is narrow. */
const narrowCard = ({ run }: { run: WaitingRun }) => (
  <div data-card-box style={NARROW}>
    <WaitingCard run={run} asOf={AS_OF} />
  </div>
);

/** Open the run, the card's quiet button, beside its Approve or Answer. */
const OPENS_BUTTON = '[data-cut-button]:not([data-approve]):not([data-answer])';

/** The card's Approve or Answer. */
const ACTION_BUTTON = '[data-approve], [data-answer]';

/** Where the button of the card drawn in `canvas` stands against its rail, and how far its right edge is from the foot's. */
const footOf = (canvas: HTMLElement) => {
  const foot = canvas.querySelector('[data-foot]')!;
  const [rail, button] = ['[data-run-steps]', OPENS_BUTTON].map((part) => foot.querySelector(part)!.getBoundingClientRect());
  return {
    beside: button.top < rail.bottom && button.bottom > rail.top,
    fromRight: Math.round(foot.getBoundingClientRect().right - button.right),
  };
};

/**
 * What the card drawn in `canvas` says on its now line and in its foot: whether its words are drawn, and its Approve's or Answer's height
 * against Open the run's.
 */
const saidOnce = (canvas: HTMLElement) => {
  const [approve, opens] = [ACTION_BUTTON, OPENS_BUTTON].map((part) =>
    Math.round(canvas.querySelector(`${part} [data-cut-shape]`)!.getBoundingClientRect().height),
  );
  return { words: canvas.querySelector('[data-now-words]') !== null, sameHeight: approve === opens };
};

/**
 * The card where the page is narrow: its graph, 188 pixels wide as on every surface, and its cost on one line, and its two buttons
 * under them, at the card's right.
 */
export const Narrow: StoryObj = {
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    await expect(footOf(canvasElement), 'the button under the graph, at the right').toEqual({ beside: false, fromRight: 0 });
    await expect(canvasElement.querySelectorAll('[data-cut-button]').length, 'Approve and Open the run').toBe(2);
    await expect(canvasElement.querySelector('[data-approve="land"]')?.textContent, 'Approve says its verb alone').toBe('Approve');
    await expect(
      within(canvasElement).getByRole('button', { name: 'Approve land' }),
      'and names its step to a screen reader',
    ).toBeVisible();
    await expect(canvasElement.querySelector('[title="Approve land"] [data-approve]'), 'and on hover').not.toBeNull();
    await expect(canvasElement.querySelectorAll('[data-step]').length, 'its four steps, laid out by their edges').toBe(4);
    await expect(canvasElement.querySelectorAll('[data-run-steps] [data-step]').length, 'every step drawn, none folded').toBe(4);
    await expect(saidOnce(canvasElement), 'Approve says the wait alone, and both buttons are one height').toEqual({
      words: false,
      sameHeight: true,
    });
  },
  render: () => (
    <div data-card-box style={NARROW}>
      <WaitingCard run={RUN} asOf={AS_OF} />
    </div>
  ),
};

/**
 * The card where the page is wide: its buttons on a row of their own under the graph, at the card's right, and the title under the meta
 * line, raised over the copy control's target, so its highest pixels under the control answer the title's link: a press there opens the
 * run, and copies nothing.
 */
export const Wide: StoryObj = {
  play: async ({ canvasElement, userEvent }) => {
    await document.fonts.ready;
    await expect(footOf(canvasElement), 'the buttons under the rail, at the right').toEqual({ beside: false, fromRight: 0 });
    await expect(saidOnce(canvasElement), 'Approve says the wait alone, and both buttons are one height').toEqual({
      words: false,
      sameHeight: true,
    });
    const article = canvasElement.querySelector('article[data-run]')!;
    const link = article.querySelector('h3 a')!;
    const button = article.querySelector('[data-copy-id] button')!.getBoundingClientRect();
    const x = button.left + button.width / 2;
    const row = [...link.getClientRects()][0];
    const at = document.elementFromPoint(x, row.top + 1);
    await expect(x > row.left && x < row.right, 'the title runs under the copy control').toBe(true);
    await expect(at?.closest('a'), `the point a pixel inside the title, under the copy control, answers ${at?.tagName ?? 'nothing'}`).toBe(
      link,
    );
    await userEvent.click(at!);
    const run = article.getAttribute('data-run');
    await waitFor(() => expect(canvasElement.querySelector('[data-story-ground]')?.getAttribute('data-at')).toBe(`/runs/${run}`));
    await expect(canvasElement.querySelectorAll('[data-copied]').length, 'and nothing was copied').toBe(0);
    atRest();
  },
  render: () => (
    <div data-card-box style={WIDE}>
      <WaitingCard run={RUN} asOf={AS_OF} />
    </div>
  ),
};

/**
 * The card at the gate of a step whose name runs long, where the page is narrow: its button says Approve alone, names the step to a
 * screen reader and on hover, and stands inside the card, as wide as at a step of four letters.
 */
export const LongStepName: Given = {
  args: { run: LONG_APPROVAL },
  render: narrowCard,
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const button = within(canvasElement).getByRole('button', { name: `Approve ${LONG_STEP}` });
    await expect(button.textContent, 'Approve says its verb alone').toBe('Approve');
    await expect(button.closest(`[title="Approve ${LONG_STEP}"]`), 'it names its step on hover').not.toBeNull();
    const card = canvasElement.querySelector('article[data-run]')!.getBoundingClientRect();
    await expect(button.getBoundingClientRect().right <= card.right, 'the button stands inside the card').toBe(true);
    await expect(saidOnce(canvasElement), 'Approve says the wait alone, and both buttons are one height').toEqual({
      words: false,
      sameHeight: true,
    });
  },
};

/**
 * The card of a run whose step signed off blocked on a person's answer, where the page is narrow: Answer beside Open the run, naming
 * the step to a screen reader and on hover, and no words of the wait on its now line.
 */
export const Answer: Given = {
  args: { run: ANSWER },
  render: narrowCard,
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const button = within(canvasElement).getByRole('button', { name: 'Answer land' });
    await expect(button.textContent, 'Answer says its verb alone').toBe('Answer');
    await expect(button).toHaveAttribute('data-answer', 'land');
    await expect(button.closest('[title="Answer land"]'), 'it names its step on hover').not.toBeNull();
    await expect(canvasElement.querySelector('[data-approve]'), 'and no Approve').toBeNull();
    await expect(saidOnce(canvasElement), 'Answer says the wait alone, and both buttons are one height').toEqual({
      words: false,
      sameHeight: true,
    });
  },
};

/**
 * The card of a run that waits on three runs, one of which failed its landing, where the page is narrow: its now line names that run by
 * its id's end, a link to its page, and how many more it waits on, on one line; no Approve or Answer.
 */
export const WaitsOnARun: Given = {
  args: { run: WAITS_ON_RUNS },
  render: narrowCard,
  play: async ({ canvasElement }) => {
    await document.fonts.ready;
    const words = canvasElement.querySelector('[data-now-words]')!;
    await expect(words.textContent?.replace(/\s+/g, ' ').trim(), 'the run it waits on, and how many more').toBe('waits on f0k9 +2');
    await expect(words.querySelector('a[data-run-mark]'), 'the run named opens its page').toHaveAttribute(
      'href',
      `/runs/${FAILED_LANDING}`,
    );
    const tops = [...words.children].map((part) => Math.round(part.getBoundingClientRect().top));
    await expect(new Set(tops).size, 'the words on one line').toBe(1);
    await expect(canvasElement.querySelector(ACTION_BUTTON), 'no Approve or Answer').toBeNull();
  },
};

/** A card box as wide as the story asks. */
const boxed =
  (width: number) =>
  ({ run }: { run: WaitingRun }) => (
    <div data-card-box style={{ width }}>
      <WaitingCard run={run} asOf={AS_OF} />
    </div>
  );

/** What a card of a failed check says: its line, its cause word and its move, and that the foot stands inside the card. */
const failedSays = async (canvasElement: HTMLElement, said: { line: string; word: string; move: string; face: string; name: string }) => {
  await document.fonts.ready;
  const canvas = within(canvasElement);
  await expect(canvasElement.querySelector('[data-now-words]')?.textContent?.replace(/\s+/g, ' ').trim(), 'the check and its cause').toBe(
    said.line,
  );
  await expect(canvasElement.querySelector('[data-cause]')?.getAttribute('data-cause'), 'whose failure it is, in one word').toBe(said.word);
  const button = canvas.getByRole('button', { name: said.name });
  await expect(button.textContent, 'the move the store says').toBe(said.face);
  await expect(button, 'marked by its move').toHaveAttribute(`data-${said.move}`, 'implement');
  const [card, foot] = ['article[data-run]', '[data-foot]'].map((part) => canvasElement.querySelector(part)!.getBoundingClientRect());
  await expect(button.getBoundingClientRect().right <= card.right && foot.right <= card.right, 'the button stands inside the card').toBe(
    true,
  );
  await expect(canvasElement.querySelector('[data-cut-button="link"]'), 'and Open the run stays').not.toBeNull();
  await expect(canvasElement.scrollWidth <= canvasElement.clientWidth, 'nothing scrolls sideways').toBe(true);
};

/** A failed `local` check the machine's memory ended, where the page is narrow: its line, Recheck and the machine's word. */
export const LocalFailedNarrow: Given = {
  args: { run: LOCAL_OOM },
  render: boxed(360),
  play: ({ canvasElement }) =>
    failedSays(canvasElement, {
      line: 'local: out of memory',
      word: 'machine',
      move: 'recheck',
      face: 'Recheck',
      name: 'Recheck implement',
    }),
};

/** The same card where the page is wide. */
export const LocalFailedWide: Given = { args: { run: LOCAL_OOM }, render: boxed(760), play: LocalFailedNarrow.play };

/** A failed `ci` the change failed, where the page is narrow: the writer's first sentence, Try again and the change's word. */
export const CiFailedNarrow: Given = {
  args: { run: CI_RED },
  render: boxed(360),
  play: ({ canvasElement }) =>
    failedSays(canvasElement, {
      line: 'ci: e2e shard 4 failed',
      word: 'change',
      move: 'retry',
      face: 'Try again',
      name: 'Try again implement',
    }),
};

/** The same card where the page is wide. */
export const CiFailedWide: Given = { args: { run: CI_RED }, render: boxed(760), play: CiFailedNarrow.play };

/** A failed `turn` only a person can mend, where the page is narrow: the writer's sentence cut short, Fix it and the person's word. */
export const TurnFailedNarrow: Given = {
  args: { run: TURN_UNFINISHED },
  render: boxed(360),
  play: ({ canvasElement }) =>
    failedSays(canvasElement, {
      line: 'turn: A merge is left unfinished in the worktree',
      word: 'person',
      move: 'fix',
      face: 'Fix it',
      name: 'Fix it implement',
    }),
};

/** The same card where the page is wide. */
export const TurnFailedWide: Given = { args: { run: TURN_UNFINISHED }, render: boxed(760), play: TurnFailedNarrow.play };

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
const saysSent =
  (verb: string): NonNullable<Given['play']> =>
  async ({ canvasElement }) => {
    await document.fonts.ready;
    const card = within(canvasElement);
    const button = card.getByRole('button', { name: new RegExp(`^${verb} .*, sent$`) });
    await expect(button).toBeDisabled();
    await expect(button.querySelector('[data-pending]')).not.toBeNull();
    await expect(canvasElement.querySelector(ACTION_BUTTON), 'nothing left to press twice').toBeNull();
    await expect(canvasElement.querySelector('[data-now-words]')?.textContent).toContain('sent');
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  };

/** An approval is sent and the run has not picked it up: the card is calm, and its Approve greyed, in a narrow column. */
export const Sent: Given = { args: { run: sentTo(RUN, 'approve') }, render: narrowCard, play: saysSent('Approve') };

/** The same where the page is wide. */
export const SentWide: Given = {
  args: { run: sentTo(RUN, 'approve') },
  render: ({ run }) => (
    <div data-card-box style={WIDE}>
      <WaitingCard run={run} asOf={AS_OF} />
    </div>
  ),
  play: saysSent('Approve'),
};

/** An answer is sent: the same card, its button still saying Answer. */
export const AnswerSent: Given = { args: { run: sentTo(ANSWER, 'retry') }, render: narrowCard, play: saysSent('Answer') };
