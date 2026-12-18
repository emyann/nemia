import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import type { RunDetail, StepView } from '@/lib/runView';
import { StepSide } from './StepSide';
import { CODES, PLAN, measured, runOf, stepOf, tryOf } from '../../../../.storybook/fixtures/steps';
import { Unread } from '../../../../.storybook/unread';

/** A step's side panel, as the step bar draws it: the head line, what it said, takes, signs off, caps, tries and links. */
const meta: Meta = { title: 'Run/StepSide' };
export default meta;

/** The frozen spec of a step: its agent, model, effort, and what it consumes and produces. */
const specOf = (agent: string, consumes: string[], produces: string | null, model: string | null, effort: string | null) =>
  ({
    after: [],
    consumes,
    produces,
    loop: null,
    rounds: null,
    harness: null,
    model,
    effort,
    context: null,
    place: null,
    resume: null,
    fence: null,
    sandbox: null,
    tools: null,
    deadlineSeconds: null,
    agent,
  }) satisfies NonNullable<StepView['spec']>;

/** A try's time on the clock, with what its session cost, or sharing the session of an earlier try. */
const clock = (n: number, cost: number | null, sessionOf: number | null = null, said: string | null = null) =>
  ({
    try: n,
    round: 1,
    session: null,
    sessionOf,
    said,
    check: null,
    used: {
      usage: null,
      used: '',
      cost: cost === null ? '' : `$${cost}`,
      costUsd: cost,
      apiMs: null,
      toolMs: null,
      read: null,
      peak: null,
      rebuilt: 0,
    },
    skills: null,
  }) satisfies StepView['timeline'][number];

/** The run's steps `taken` ← `design`: the step `taker` is picked, `maker` done before it. */
function twoSteps(maker: StepView, taker: StepView, loop = false) {
  const run = runOf(taker);
  return {
    ...run,
    steps: [maker, taker],
    graph: {
      roots: [maker.name],
      edges: loop ? [{ from: maker.name, to: taker.name, kind: 'loop', thing: 'findings', rounds: 3 }] : [],
      handoffs: [{ from: maker.name, to: taker.name, thing: 'spec' }],
      nodes: [
        { name: maker.name, kind: 'step' },
        { name: taker.name, kind: 'step' },
      ],
    },
  } as unknown as RunDetail;
}

/** The side panel of `step` of `run`, as wide as the sheet is docked, or as narrow as `width`. */
function Panel({ run, step, width = 420 }: { run: RunDetail; step: string; width?: number }) {
  const own = run.steps.find((s) => s.name === step);
  return (
    <Unread>
      <div className="bg-background p-4" style={{ width }}>
        {own && <StepSide run={run} step={own} onTold={() => undefined} onTalk={() => undefined} />}
      </div>
    </Unread>
  );
}

/** The caps a gate proposes or set for the steps after it. */
const caps = (from: 'proposed' | 'approved') => ({
  from,
  steps: [
    { step: 'implement', usd: 14, said: '$14', why: 'A contract and four parts with their stories.', workflow: 10, above: true },
    { step: 'review', usd: 6, said: '$6', why: null, workflow: null, above: false },
  ],
  said: 'Most it may cost: $20',
});

const intake = {
  ...measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)])),
  name: 'intake',
  spec: specOf('iris', [], 'idea', null, null),
};

/** A design step, done, its caps set and a person's answer to its first try, which asked. */
const design = (() => {
  const asked = {
    ...tryOf(1, CODES.done, true, { ...PLAN, outcome: 'blocked', summary: 'Which shape?', needs: 'A choice.', questions: [] }, false),
  };
  const second = {
    ...tryOf(2, CODES.done, true, PLAN),
    answer: 'The first one.',
    answeredBy: { kind: 'user', user: 'operator', token: 'ops' },
  } as const;
  return {
    ...measured(stepOf(CODES.done, [asked, second])),
    spec: specOf('seldon', ['idea'], 'spec', 'opus', 'high'),
    gate: {
      awaiting: false,
      approval: { try: 2, at: '2026-10-12T17:09:00.000Z', message: null },
      budgets: caps('approved'),
    },
    timeline: [clock(1, 1.1), clock(2, 0.4)],
  } satisfies StepView;
})();

/** The design step done: the head line without a default, its caps set, two tries with the answer under the first. */
export const DesignDone: StoryObj = {
  parameters: { a11y: { test: 'todo' } },
  render: () => <Panel run={twoSteps(intake, design)} step="design" />,
  play: async ({ canvasElement }) => {
    const side = canvasElement.querySelector('[data-step-side="design"]');
    await expect(side).not.toBeNull();
    const line = canvasElement.querySelector('[data-side-line]');
    await expect(line?.textContent).toBe('seldon · opus · high · 2 tries');
    await expect(canvasElement.textContent).not.toMatch(/default|Makes/);
    const headings = [...canvasElement.querySelectorAll('h3')].map((h) => h.textContent);
    await expect(headings.indexOf('Said')).toBeLessThan(headings.indexOf('Takes'));
    await expect(headings.indexOf('Takes')).toBeLessThan(headings.indexOf('Signs off'));
    await expect(headings.indexOf('Signs off')).toBeLessThan(headings.indexOf('Caps it set'));
    await expect(headings.indexOf('Caps it set')).toBeLessThan(headings.findIndex((h) => h?.startsWith('Tries')));
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('link', { name: 'Open the step' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'What it was told' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Its session' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-take="spec"], [data-take="idea"]')).not.toBeNull();
    const first = canvasElement.querySelector('[data-try="1"]');
    await expect(first?.querySelector('[data-try-answer]')?.textContent).toContain('The first one.');
    await expect(canvasElement.querySelector('[data-try="2"] [data-try-answer]')).toBeNull();
  },
};

/** The same panel at 360 px: it stacks, nothing clips and nothing scrolls sideways. */
export const DesignDoneNarrow: StoryObj = {
  parameters: { a11y: { test: 'todo' } },
  render: () => <Panel run={twoSteps(intake, design)} step="design" width={360} />,
  play: async ({ canvasElement }) => {
    const side = canvasElement.querySelector<HTMLElement>('[data-step-side]');
    await expect(side!.scrollWidth).toBeLessThanOrEqual(side!.clientWidth);
  },
};

/** An implement step that took a loop's findings and ran four tries, one on another try's session: no cost of its own on it. */
const implement = (() => {
  const tries = [1, 2, 3, 4].map((n) =>
    tryOf(
      n,
      CODES.done,
      true,
      { ...PLAN, summary: `Try ${n} said this.`, output: { ...PLAN.output, commit: `abc${n}def` }, shapes: { commit: 'commit' } },
      n === 4,
    ),
  );
  return {
    ...measured(stepOf(CODES.done, tries)),
    name: 'implement',
    spec: specOf('grace', ['spec'], 'change', null, null),
    note: 'round 2 of 3',
    timeline: [clock(1, 3.1), clock(2, 2.2), clock(3, null, 2, 'It answered try 2’s session.'), clock(4, 1.5)],
  } satisfies StepView;
})();

/** A step taking a declared hand-off and a thing the loop hands: the second drawn dashed, and the shared try shows no cost. */
export const ImplementLooped: StoryObj = {
  parameters: { a11y: { test: 'todo' } },
  render: () => (
    <Panel
      run={twoSteps({ ...design, name: 'design', spec: specOf('seldon', [], 'spec', null, null) }, implement, true)}
      step="implement"
    />
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-edge="dashed"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-try="3"] [data-try-cost]')).toBeNull();
    await expect(canvasElement.querySelector('[data-try="4"] [data-try-cost]')).not.toBeNull();
    await expect(canvasElement.textContent).not.toContain('abc4def');
    await userEvent.click(canvasElement.querySelector('[data-try="4"] button')!);
    await expect(canvasElement.textContent).toContain('abc4def');
  },
};

/** A review step done: it takes the change, and signs off. */
export const ReviewDone: StoryObj = {
  parameters: { a11y: { test: 'todo' } },
  render: () => (
    <Panel
      run={twoSteps(implement, {
        ...measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)])),
        name: 'review',
        spec: specOf('agora', ['change'], 'findings', 'sonnet', null),
      })}
      step="review"
    />
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-step-side="review"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-side-signs-off]')).not.toBeNull();
  },
};

/** A design step waiting on you, its caps proposed and its one try asking. */
export const WaitsOnYou: StoryObj = {
  parameters: { a11y: { test: 'todo' } },
  render: () => {
    const asked = tryOf(1, CODES.gate, true, { ...PLAN, outcome: 'blocked', summary: 'Which shape?', needs: 'A choice.' });
    const step = {
      ...measured(stepOf(CODES.gate, [asked], true)),
      spec: specOf('seldon', ['idea'], 'spec', 'opus', 'high'),
      gate: { awaiting: true, approval: null, budgets: caps('proposed') },
    } satisfies StepView;
    return <Panel run={twoSteps(intake, step)} step="design" />;
  },
  play: async ({ canvasElement }) => {
    const headings = [...canvasElement.querySelectorAll('h3')].map((h) => h.textContent);
    await expect(headings).toContain('Caps it proposes');
  },
};

/** A first step that takes the brief alone, dotted, with three tries. */
export const IntakeBrief: StoryObj = {
  render: () => {
    const tries = [
      tryOf(1, CODES.done, true, { ...PLAN, outcome: 'blocked', summary: 'Is it a fix?' }, false),
      {
        ...tryOf(2, CODES.done, true, { ...PLAN, summary: 'Then it is a fix.' }, false),
        answer: 'Yes, a fix.',
        answeredBy: { kind: 'user', user: 'owner' },
      } as const,
      tryOf(3, CODES.done, true, PLAN),
    ];
    const step = { ...stepOf(CODES.done, tries), name: 'intake', spec: specOf('iris', [], null, null, null) } satisfies StepView;
    return <Panel run={{ ...runOf(step), from: { inbox: 'c-1' } }} step="intake" />;
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-cut-edge="dotted"]'), 'dotted').not.toBeNull();
    await expect(canvasElement.querySelector('[data-try="1"]'), 'try 1').not.toBeNull();
    await expect(canvasElement.querySelector('[data-try="1"] [data-try-answer]')?.textContent).toContain('Yes, a fix.');
    await expect(canvasElement.querySelector('[data-try="2"] [data-try-answer]')).toBeNull();
  },
};
