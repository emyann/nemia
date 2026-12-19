/**
 * The sample run of the home page: two agents work a card through a failed check and a review's round, then the run stops at its gate and
 * waits for the visitor, as a run does. Approved, it lands; sent back, it goes round again. The page is written with the run at its gate,
 * so where nothing moves the answers still work, each shown at once.
 */
import { createTimeline } from 'animejs';
import { stageOf, type Stage } from './stage.ts';

/** One thing that happens in the run: the milliseconds after the one before it, then each change it makes. */
type Beat = readonly [wait: number, ...acts: (() => void)[]];

/** The work checked and handed to the reviewer, who has spent the run up to `amount`. */
const reviewed = (run: Stage, amount: number) =>
  [
    [900, () => run.line('good', 'check', 'npm test: passed')],
    [500, () => run.step('implement', 'done'), () => run.hands('forward')],
    [620, () => run.step('review', 'alive'), () => run.spends(amount)],
  ] satisfies Beat[];

/** The review passed, and the run at its gate. */
const stopped = (run: Stage) =>
  [
    [1500, () => run.line('agent', 'review', 'no findings left')],
    [900, () => run.step('review', 'yours'), () => run.stands('gate', 'The review passed. Does this change land?')],
  ] satisfies Beat[];

/** The run from its card to its gate. */
const worked = (run: Stage) =>
  [
    [
      0,
      run.clear,
      run.empty,
      () => run.step('review', 'idle'),
      () => run.step('land', 'idle'),
      () => run.round('1/3'),
      () => run.stands('work', 'The agents are at work. You can look away.'),
      () => run.step('implement', 'alive'),
      () => run.spends(0.94),
    ],
    [700, () => run.line('agent', 'implement', 'reads the card and src/export.ts')],
    [1500, () => run.line('add', '+', ".option('--json', 'print the export as JSON')")],
    [1100, () => run.line('bad', 'check', 'npm test: 1 failed, back to the agent')],
    [900, () => run.line('agent', 'implement', 'reads the output and fixes it'), () => run.spends(1.62)],
    ...reviewed(run, 2.2),
    [1300, () => run.line('agent', 'review', 'an empty export prints nothing, send it back')],
    [1100, () => run.step('review', 'idle'), () => run.hands('back')],
    [620, () => run.round('2/3'), () => run.step('implement', 'alive'), () => run.spends(2.71)],
    [900, () => run.line('add', '+', "if (rows.length === 0) return '[]'")],
    ...reviewed(run, 3.18),
    ...stopped(run),
  ] satisfies Beat[];

/** The visitor's yes: the change lands, and `done` is called. */
const landed = (run: Stage, done: () => void) =>
  [
    [
      0,
      () => run.line('person', 'you', 'approve'),
      () => run.step('review', 'done'),
      () => run.stands('work', 'Landing it.'),
      () => run.hands('landing'),
    ],
    [620, () => run.step('land', 'alive')],
    [700, () => run.line('agent', 'land', 'merges the branch into main')],
    [
      1300,
      () => run.line('good', 'land', 'merged'),
      () => run.step('land', 'done'),
      () => run.stands('landed', 'It landed. The decision was yours.'),
      done,
    ],
  ] satisfies Beat[];

/** The visitor's no: one more round, back to the gate. */
const sentBack = (run: Stage) =>
  [
    [
      0,
      () => run.line('person', 'you', 'send it back: say it in the README too'),
      () => run.step('review', 'idle'),
      () => run.stands('work', 'Back to the agent, with your words.'),
      () => run.hands('back'),
    ],
    [620, () => run.round('3/3'), () => run.step('implement', 'alive'), () => run.spends(3.74)],
    [1200, () => run.line('add', '+', 'README.md: how to use --json')],
    ...reviewed(run, 4.05),
    ...stopped(run),
  ] satisfies Beat[];

/** Plays beats one after the other while `root` is on the screen, the ones before them dropped; with no motion, all at once. */
const playerOf = (root: HTMLElement, moves: boolean) => {
  let timeline: ReturnType<typeof createTimeline> | undefined;
  let seen = true;
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!timeline || timeline.completed) return;
    if (seen) timeline.resume();
    else timeline.pause();
  }).observe(root);
  return (beats: readonly Beat[]) => {
    timeline?.pause();
    if (!moves) {
      for (const [, ...acts] of beats) for (const act of acts) act();
      return;
    }
    const next = createTimeline();
    let at = 0;
    for (const [wait, ...acts] of beats) {
      at += wait;
      for (const act of acts) next.call(act, at);
    }
    timeline = next;
    if (!seen) next.pause();
  };
};

/**
 * Brings the sample run in `root` to life, and says `landed` on it once the visitor has approved it.
 * @param root The run's frame on the page.
 * @param moves Whether the visitor takes motion: without it the run stays at its gate until answered, and an answer shows its end at once.
 */
export const startRun = (root: HTMLElement, moves: boolean) => {
  const run = stageOf(root, moves);
  const play = playerOf(root, moves);
  const answers = {
    approve: () => landed(run, () => root.dispatchEvent(new CustomEvent('landed', { bubbles: true }))),
    back: () => sentBack(run),
    again: () => worked(run),
  };
  for (const [name, beats] of Object.entries(answers))
    run.part(name).addEventListener('click', () => {
      run.part('said').focus({ preventScroll: true });
      play(beats());
    });
  if (moves) play(worked(run));
};
