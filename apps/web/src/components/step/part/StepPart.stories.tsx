import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import type { PartSize } from '@/lib/stepPart';
import type { RunDetail } from '@/lib/runView';
import type { StepCloseout } from '@/lib/api/tries';
import { StepPart } from './StepPart';
import { CODES, NOW, PLAN, measured, runOf, spendingSoFar, stepOf, toldInLayers, tryOf } from '../../../../.storybook/fixtures/steps';
import { skippedHeadings } from '../../../../.storybook/play';
import { Scaled } from '../../../../.storybook/scales';
import { Unread } from '../../../../.storybook/unread';

/**
 * A step's part at each of its three sizes — the graph's node (S), the waiting card's modal (M) and whole (L) — in each of the
 * five places a
 * step stands: to come, at work, waiting on you, done, and tried again after its check failed it.
 */
const meta: Meta = { title: 'Run/StepPart' };
export default meta;

/** A check of the step's first try by `name`, its task and its verdict: passed, refused with exit 1, or never filed, with neither. */
const named = (name: string, verdict: 'passed' | 'failed' | null) =>
  ({
    name,
    command: `npm run ${name}`,
    started: verdict === null ? null : '2026-10-12T17:02:00.000Z',
    ended: verdict === null ? null : '2026-10-12T17:04:00.000Z',
    taskId: verdict === null ? null : `t-design-1-check-${name}`,
    verdict: verdict === null ? null : { result: verdict, exit: verdict === 'passed' ? 0 : 1 },
    refused: null,
  }) as const;

/** The step `step` judged by three named checks: lint passed, types refused, and tests, which waited on types, never run. */
const checkedBy = <S extends { tries: readonly object[] }>(step: S) => {
  const checks = [named('lint', 'passed'), named('types', 'failed'), named('tests', null)];
  return { ...step, check: checks[1], checks, tries: step.tries.map((t) => ({ ...t, check: checks[1], checks })) };
};

const RUNS = {
  toCome: runOf(stepOf(CODES.come, [])),
  atWork: runOf(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)])),
  spendingSoFar: runOf(spendingSoFar(stepOf(CODES.work, [tryOf(1, CODES.refused, true, PLAN, false), tryOf(2, CODES.work, false, null)]))),
  waitsOnYou: runOf(measured(stepOf(CODES.gate, [tryOf(1, CODES.gate, true, PLAN)], true))),
  done: runOf(measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]))),
  told: runOf(toldInLayers(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)]))),
  tryAgain: runOf(
    stepOf(CODES.work, [tryOf(1, CODES.refused, true, { ...PLAN, summary: 'A first plan.' }, false), tryOf(2, CODES.work, false, null)]),
  ),
  checked: runOf(checkedBy(stepOf(CODES.refused, [tryOf(1, CODES.refused, true, PLAN)]))),
  queued: runOf({
    ...stepOf(CODES.work, [tryOf(1, CODES.work, false, null)]),
    queuedFor: { task: 'session', wait: { for: 'memory', needBytes: 2 * 2 ** 30, roomBytes: 1.5 * 2 ** 30, keptBytes: 2.5 * 2 ** 30 } },
  }),
} as const;

const ROW: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 32 };
const WHOLE: CSSProperties = { maxWidth: 880 };

/** The step's part at each size: S and M side by side, L under them, unless `whole` is false. */
function Sizes({ run, whole = true }: { run: RunDetail; whole?: boolean }) {
  const at = (size: PartSize) => <StepPart view={run} step="design" size={size} now={NOW} />;
  return (
    <Unread>
      <Scaled>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
          <div style={ROW}>
            {at('S')}
            {at('M')}
          </div>
          {whole && <div style={WHOLE}>{at('L')}</div>}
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

/**
 * A step at its gate: what it asks of you first, then what it said and gave. S and M alone: M and L each draw the gate's Approve, a
 * view's one filled action, which the gate's own stories draw whole.
 */
export const WaitsOnYou: StoryObj = {
  render: () => <Sizes run={RUNS.waitsOnYou} whole={false} />,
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
  render: ({ run }) => <Sizes run={run} whole={false} />,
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
  render: ({ run }) => <Sizes run={run} whole={false} />,
  play: async ({ canvasElement }) => {
    const card = await cardAtM(canvasElement, 'work', 'alive');
    await expect(card.querySelector('[data-step-facts]')?.textContent).toContain('the-long-model-id · asked opus');
  },
};

/** A step tried again after its check failed the first try: the picker of its tries, the second at work. */
export const TryAgain: StoryObj = { render: () => <Sizes run={RUNS.tryAgain} /> };

/**
 * A step judged by three named checks, its detail open: each check under its own name with its result, its exit and how long it ran,
 * the one that refused beside the one that passed and the one never filed.
 */
export const Checked: StoryObj<{ step: string }> = {
  args: { step: 'design' },
  render: ({ step }) => (
    <Unread>
      <Scaled>
        <div style={WHOLE}>
          <StepPart view={RUNS.checked} step={step} size="L" now={NOW} />
        </div>
      </Scaled>
    </Unread>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Detail/ }));
    for (const name of ['lint', 'types', 'tests'])
      await expect(within(canvasElement).getByRole('heading', { name: `Check ${name}` })).toBeTruthy();
    const tests = within(canvasElement).getByRole('region', { name: 'Check tests' });
    await expect(within(tests).getByText('not filed')).toBeTruthy();
    await expect(within(within(canvasElement).getByRole('region', { name: 'Check types' })).getByText('2m 00s')).toBeTruthy();
  },
};

/**
 * A step's detail opened on what it was told: each layer an h4 under the part's h3s, the words of each at the level under it whatever
 * depth they write their headings at, and the run it waited on a block under the task's, so axe's `heading-order` holds the part.
 */
export const Told: StoryObj<{ step: string }> = {
  args: { step: 'design' },
  render: ({ step }) => (
    <Unread>
      <Scaled>
        <div style={WHOLE}>
          <StepPart view={RUNS.told} step={step} size="L" now={NOW} />
        </div>
      </Scaled>
    </Unread>
  ),
  play: async ({ canvasElement }) => {
    const user = userEvent.setup();
    await user.click(within(canvasElement).getByRole('button', { name: 'Detail' }));
    await user.click(await within(canvasElement).findByText('Told'));
    const fold = canvasElement.querySelector('[data-told]')!;
    await expect(fold.querySelector('[data-layer="policy"] h4')?.textContent, 'each layer an h4').toBe('5. Policy');
    await expect(fold.querySelector('[data-layer="policy"] [data-markdown] h5')?.textContent, 'its `###` one under').toBe(
      'true — on GitHub',
    );
    await expect(skippedHeadings(canvasElement), 'no level skipped').toEqual([]);
  },
};

/** A try's session said what it loaded. */
const SPAN = {
  taskId: 't-1',
  at: 'ended',
  filedAt: null,
  spawnedAt: null,
  endedAt: null,
  attempts: 1,
  queuedMs: null,
  ranMs: null,
  queued: '1s',
  ran: '2m',
} as const;

/**
 * A step's tries on the clock, each saying the skills its session loaded: one by the Skill tool, one by a read of its SKILL.md, none
 * loaded, and a try whose session did not say.
 */
export const Skills: StoryObj<{ step: string }> = {
  args: { step: 'design' },
  render: ({ step }) => {
    const base = stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]);
    const tried = (n: number, skills: NonNullable<RunDetail['steps'][number]['timeline'][number]['skills']> | null) => ({
      try: n,
      round: 1,
      session: SPAN,
      sessionOf: null,
      said: null,
      check: null,
      used: null,
      skills,
    });
    const run = runOf({
      ...base,
      timeline: [
        tried(1, [
          { skill: 'look', by: 'tool', origin: 'repository', file: null },
          { skill: 'grill-me', by: 'path', origin: null, file: '/h/grill-me/SKILL.md' },
        ]),
        tried(2, []),
        tried(3, null),
      ],
    });
    return (
      <Unread>
        <Scaled>
          <div style={WHOLE}>
            <StepPart view={run} step={step} size="L" now={NOW} />
          </div>
        </Scaled>
      </Unread>
    );
  },
  play: async ({ canvasElement }) => {
    const user = userEvent.setup();
    await user.click(within(canvasElement).getByRole('button', { name: /Detail/ }));
    await user.click(await within(canvasElement).findByText('Its time'));
    const of = (n: number) => canvasElement.querySelector(`[data-timeline-try="${n}"] [data-try-skills]`);
    await expect(of(1)?.textContent).toContain('look · repository');
    await expect(of(1)?.textContent).toContain('grill-me · origin not known · read by path');
    await expect(of(2)?.textContent).toContain('none loaded');
    await expect(of(3)).toBeNull();
  },
};
