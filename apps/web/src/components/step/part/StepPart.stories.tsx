import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { PartSize } from '@/lib/stepPart';
import type { RunDetail } from '@/lib/runView';
import type { StepCloseout } from '@/lib/api/tries';
import { StepPart } from './StepPart';
import { CODES, NOW, PLAN, measured, runOf, spendingSoFar, stepOf, tryOf } from '../../../../.storybook/fixtures/steps';
import { Scaled } from '../../../../.storybook/scales';
import { Unread } from '../../../../.storybook/unread';

/**
 * A step's part at each of its two sizes — the graph's node (S) and the waiting card's modal (M) — in each of the five places a step
 * stands: to come, at work, waiting on you, done, and tried again after its check failed it.
 */
const meta: Meta = { title: 'Run/StepPart' };
export default meta;

const RUNS = {
  toCome: runOf(stepOf(CODES.come, [])),
  atWork: runOf(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)])),
  spendingSoFar: runOf(spendingSoFar(stepOf(CODES.work, [tryOf(1, CODES.refused, true, PLAN, false), tryOf(2, CODES.work, false, null)]))),
  waitsOnYou: runOf(measured(stepOf(CODES.gate, [tryOf(1, CODES.gate, true, PLAN)], true))),
  done: runOf(measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]))),
  tryAgain: runOf(
    stepOf(CODES.work, [tryOf(1, CODES.refused, true, { ...PLAN, summary: 'A first plan.' }, false), tryOf(2, CODES.work, false, null)]),
  ),
  queued: runOf({
    ...stepOf(CODES.work, [tryOf(1, CODES.work, false, null)]),
    queuedFor: { task: 'session', wait: { for: 'memory', needBytes: 2 * 2 ** 30, roomBytes: 1.5 * 2 ** 30, keptBytes: 2.5 * 2 ** 30 } },
  }),
} as const;

const ROW: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 32 };

/** The step's part at each size, side by side. */
function Sizes({ run }: { run: RunDetail }) {
  const at = (size: PartSize) => <StepPart view={run} step="design" size={size} now={NOW} />;
  return (
    <Unread>
      <Scaled>
        <div style={ROW}>
          {at('S')}
          {at('M')}
        </div>
      </Scaled>
    </Unread>
  );
}

/**
 * The step's card at M drawn in `canvas`, in its state: its card's kind, its frame in the step's hue, its five facts whole, a meter
 * only where a spend and its budget are measured, its label the card's small caps as its facts' labels, and no link to the step's page.
 */
async function cardAtM(canvas: HTMLElement, kind: string, hue: string) {
  const card = canvas.querySelector<HTMLElement>('[data-step-part="M"]')!;
  const frame = card.closest('[data-cut-frame]');
  await expect(frame?.getAttribute('data-cut-frame'), "its frame's hue").toBe(hue);
  await expect(card.querySelector('[data-step-card]')?.getAttribute('data-step-kind')).toBe(kind);
  await expect(card.querySelectorAll('[data-step-facts] dd').length, 'the five facts, whole').toBe(5);
  const meter = card.querySelector<HTMLElement>('[data-step-spend="meter"]');
  await expect(meter !== null, 'a meter where a spend and its budget are measured').toBe(kind === 'gate' || kind === 'done');
  if (meter) {
    const [spent, fact] = [within(meter).getByText('Spent', { exact: true }), card.querySelector('[data-step-facts] dt span')!].map(
      (label) => ({ case: getComputedStyle(label).textTransform, size: getComputedStyle(label).fontSize }),
    );
    await expect(spent, "the meter's label is the card's small caps, as its facts' labels").toEqual({ ...fact, case: 'uppercase' });
  }
  await expect(
    card.querySelector('[data-step-action]'),
    "no link to the step's page: the modal is the reading and the approving",
  ).toBeNull();
  return card;
}

/** A step to come: when it starts, nothing said and nothing given yet. */
export const ToCome: StoryObj = {
  render: () => <Sizes run={RUNS.toCome} />,
  play: async ({ canvasElement }) => void (await cardAtM(canvasElement, 'come', 'none')),
};

/** A step at work: its session running, nothing given yet, its spend not measured yet. */
export const AtWork: StoryObj = {
  render: () => <Sizes run={RUNS.atWork} />,
  play: async ({ canvasElement }) => {
    const card = await cardAtM(canvasElement, 'work', 'alive');
    await expect(card.textContent).toMatch(/not measured yet/);
  },
};

/**
 * A step at work whose session said what it has spent so far, with no budget: the earlier try's cost and the live one, so far, in
 * words where it used to say not measured yet. Drawn from its args, the run.
 */
export const AtWorkSpending: StoryObj<{ run: RunDetail }> = {
  args: { run: RUNS.spendingSoFar },
  render: ({ run }) => <Sizes run={run} />,
  play: async ({ canvasElement }) => {
    const card = await cardAtM(canvasElement, 'work', 'alive');
    await expect(card.querySelector('[data-step-spend="words"]')?.textContent).toMatch(/^Spent\s*\$32\.32 so far/);
    await expect(card.textContent).not.toMatch(/not measured yet/);
  },
};

/**
 * A step filed and waiting to start: its head reads queued, its frame at rest, never alive, and says why, here memory, with what is
 * kept for a person's turn. Drawn from its args, the run.
 */
export const WaitingToStart: StoryObj<{ run: RunDetail }> = {
  args: { run: RUNS.queued },
  render: ({ run }) => <Sizes run={run} />,
  play: async ({ canvasElement }) => {
    const card = await cardAtM(canvasElement, 'work', 'none');
    await expect(card.querySelector('[data-step-card]')?.textContent, 'nothing of it is at work').not.toMatch(/working|at work/i);
    await expect(card.querySelector('[data-step-time]')?.textContent).toContain('Queued');
    await expect(card.querySelector('[data-step-time] [class*="alive"]'), 'its time box holds no alive ink').toBeNull();
    await expect(card.querySelector('[data-meaning="alive"]'), 'its tag is at rest, never violet').toBeNull();
    await expect(card.querySelector('[data-step-tag]')?.getAttribute('data-color')).toBe('neutral');
    for (const fact of ['queued', 'waits for memory', '2Gi', '1.5Gi', '2.5Gi']) await expect(card.textContent).toContain(fact);
  },
};

/** A step at its gate: what it asks of you first, then what it said and gave. */
export const WaitsOnYou: StoryObj = {
  render: () => <Sizes run={RUNS.waitsOnYou} />,
  play: async ({ canvasElement }) => void (await cardAtM(canvasElement, 'gate', 'yours')),
};

/** A step done: what it said, then each field it gave by its widget, its picture a thumbnail. */
export const Done: StoryObj = {
  parameters: { a11y: { test: 'todo' } },
  render: () => <Sizes run={RUNS.done} />,
  play: async ({ canvasElement }) => void (await cardAtM(canvasElement, 'done', 'none')),
};

/**
 * The step `design` as a command node is served: no session, so nothing it was filed with, no check, a graph node of the command kind, and
 * a closeout of its summary alone, without a plan's fields or pictures.
 */
const commandRun = (codes: typeof CODES.succeeded | typeof CODES.failed, closeout: StepCloseout | null, lastLine: string | null) => {
  const run = runOf({ ...stepOf(codes, [tryOf(1, codes, true, closeout)]), filed: null, lastLine });
  return { ...run, graph: { ...run.graph, nodes: [{ name: 'design', kind: 'command' }] } } satisfies RunDetail;
};

const COMMAND_RUNS = {
  done: commandRun(
    CODES.succeeded,
    {
      ...PLAN,
      summary: 'exit 0: approve: committed the approval of 3 candidates at 1a2b3c4',
      body: null,
      artifacts: [],
      output: {},
      schema: {},
      raw: null,
    },
    null,
  ),
  failed: commandRun(CODES.failed, null, 'exit 1: approve: the approve command exited 2: no candidate to approve'),
} as const;

/** A command step done: no session, its closeout's summary its exit and the last line it printed. Drawn from its args, the run. */
export const CommandDone: StoryObj<{ run: RunDetail }> = {
  args: { run: COMMAND_RUNS.done },
  render: ({ run }) => <Sizes run={run} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('exit 0: approve: committed the approval of 3 candidates at 1a2b3c4');
  },
};

/** A command step that failed: no closeout, its exit and the last line it printed on stderr as the head's note. Drawn from its args. */
export const CommandFailed: StoryObj<{ run: RunDetail }> = {
  args: { run: COMMAND_RUNS.failed },
  render: ({ run }) => <Sizes run={run} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('exit 1: approve: the approve command exited 2');
  },
};

/** The run at work whose session reports another model than the one its step asked for. */
const ranElsewhere = () => {
  const working = RUNS.atWork.steps[0];
  const latest = working?.attempts.latest;
  return {
    ...RUNS.atWork,
    steps: working ? [{ ...working, attempts: { ...working.attempts, latest: latest && { ...latest, model: 'the-long-model-id' } } }] : [],
  } satisfies RunDetail;
};

/** A step at work on another model than the one it was asked for: its Model fact says both ids. Drawn from its args, the run. */
export const RanOnAnotherModel: StoryObj<{ run: RunDetail }> = {
  args: { run: ranElsewhere() },
  render: ({ run }) => <Sizes run={run} />,
  play: async ({ canvasElement }) => {
    const card = await cardAtM(canvasElement, 'work', 'alive');
    await expect(card.querySelector('[data-step-facts]')?.textContent).toContain('the-long-model-id · asked opus');
  },
};

/** A step tried again after its check failed the first try: the picker of its tries, the second at work. */
export const TryAgain: StoryObj = { render: () => <Sizes run={RUNS.tryAgain} /> };
