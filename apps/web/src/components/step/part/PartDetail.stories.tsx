import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import type { RunDetail, StepView } from '@/lib/runView';
import { stepPartOf } from '@/lib/stepPart';
import { PartDetail } from './PartDetail';
import { AT, ENDED, CODES, NOW, PLAN, runOf, stepOf, toldInLayers, tryOf } from '../../../../.storybook/fixtures/steps';
import { ranAt, usedAt } from '../../../../.storybook/fixtures/side';
import { skippedHeadings } from 'ui/stories/play';
import { Scaled } from '../../../../.storybook/scales';
import { Unread } from '../../../../.storybook/unread';

type Denied = NonNullable<StepView['denied']>;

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

/** The detail of the step `design` of `run`, in a column of the page's. */
function Detail({ run }: { run: RunDetail }) {
  const { detail } = stepPartOf(run, 'design', NOW);
  return (
    <Unread>
      <Scaled>
        <div style={{ maxWidth: 880 }}>{detail !== 'none' && <PartDetail run={run} step={run.steps[0]} detail={detail} />}</div>
      </Scaled>
    </Unread>
  );
}

/** The detail of a step that is done, its harness having refused its try what `denied` says, in a column `width` px wide. */
function Refused({ denied, width = 720 }: { denied: Denied; width?: number }) {
  const run = runOf({ ...stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]), denied });
  const { detail } = stepPartOf(run, 'design', NOW);
  return (
    <Unread>
      <div data-column style={{ width, maxWidth: '100%' }}>
        {detail !== 'none' && <PartDetail run={run} step={run.steps[0]} detail={detail} />}
      </div>
    </Unread>
  );
}

/** The step's facts, its detail opened as a person opens it: the words of the row `label`, null where there is no such row. */
async function factsOf(canvasElement: HTMLElement) {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Detail' }));
  return (label: string) => canvasElement.querySelector(`[data-fact="${label}"] dd`)?.textContent ?? null;
}

/**
 * A step's detail: by what its harness refused it, the calls a rule or a check denied and those nobody judged, a row each; and opened on
 * its checks, on what it was told and on the skills its tries loaded.
 */
const meta = { title: 'Run/PartDetail', component: Refused } satisfies Meta<typeof Refused>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Whether each fold's chevron is turned, by the fold's title, where a detail is open. */
const chevrons = (canvas: HTMLElement) =>
  Object.fromEntries(
    [...canvas.querySelectorAll('[data-slot="disclosure-trigger"]')].map((trigger) => [
      trigger.textContent.trim(),
      getComputedStyle(trigger.querySelector('[data-slot="disclosure-indicator"]')!).rotate !== 'none',
    ]),
  );

const JUDGED = ['Bash(npm run build -- --mode production)', 'WebFetch'];
const UNJUDGED: Denied['unchecked'] = [
  { call: 'Bash(npm test -- packages/checkout/test/totals.test.ts)', reason: 'NoVerdict' },
  { call: 'Edit(src/flag.ts)', reason: 'NobodyToAsk' },
];

/** Every refused call was judged: one row, with no word of a check. */
export const Denied: Story = {
  args: { denied: { words: '', calls: JUDGED, unchecked: [] } },
  play: async ({ canvasElement }) => {
    const fact = await factsOf(canvasElement);
    await expect(fact('denied')).toBe(JUDGED.join(', '));
    await expect(fact('not checked')).toBeNull();
  },
};

/** Nobody judged any refused call: no row says denied, and each call says why. */
export const NotChecked: Story = {
  args: { denied: { words: '', calls: [], unchecked: UNJUDGED } },
  play: async ({ canvasElement }) => {
    const fact = await factsOf(canvasElement);
    await expect(fact('denied')).toBeNull();
    await expect(fact('not checked')).toContain('Edit(src/flag.ts) · nobody to ask');
    await expect(within(canvasElement).queryByText('Design the flag.'), 'a closed fold shows nothing of its own').toBeNull();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Its spec' }));
    const spec = canvasElement.querySelector('[data-fold="spec"]');
    await expect(spec).toHaveTextContent('Design the flag.');
    await expect(spec, 'and it does not say there is none').not.toHaveTextContent('No spec');
  },
};

/** Some of each: two rows, the judged calls first. */
export const Both: Story = {
  args: { denied: { words: '', calls: JUDGED, unchecked: UNJUDGED } },
  play: async ({ canvasElement }) => {
    const fact = await factsOf(canvasElement);
    await expect(fact('denied')).toBe(JUDGED.join(', '));
    await expect(fact('not checked')).toContain('the check gave no answer');
  },
};

/** Both in a narrow column: the calls wrap, and nothing scrolls sideways. */
export const BothNarrow: Story = {
  args: { ...Both.args, width: 360 },
  play: async (context) => {
    await Both.play?.(context);
    const column = context.canvasElement.querySelector('[data-column]')!;
    await expect(column.scrollWidth).toBeLessThanOrEqual(column.clientWidth);
  },
};

/**
 * A step judged by three named checks, its detail open: each check under its own name with its result, its exit and how long it ran,
 * the one that refused beside the one that passed and the one never filed.
 */
export const Checked: StoryObj<typeof Detail> = {
  args: { run: runOf(checkedBy(stepOf(CODES.refused, [tryOf(1, CODES.refused, true, PLAN)]))) },
  render: (args) => <Detail {...args} />,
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
 * A step's detail opened on what it was told: each layer an h4 under the page's h3s, the words of each at the level under it whatever
 * depth they write their headings at, and the run it waited on a block under the task's, so axe's `heading-order` holds the part.
 */
export const Told: StoryObj<typeof Detail> = {
  args: { run: runOf(toldInLayers(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)]))) },
  render: (args) => <Detail {...args} />,
  play: async ({ canvasElement }) => {
    const user = userEvent.setup();
    await user.click(within(canvasElement).getByRole('button', { name: 'Detail' }));
    await user.click(await within(canvasElement).findByRole('button', { name: 'Told' }));
    await expect(chevrons(canvasElement), 'a closed fold is drawn closed inside an open one').toEqual({
      Detail: true,
      'Its spec': false,
      Told: true,
      'Its time': false,
      Debug: false,
    });
    const fold = canvasElement.querySelector('[data-told]')!;
    await expect(fold.querySelector('[data-layer="policy"] h4')?.textContent, 'each layer an h4').toBe('5. Policy');
    await expect(fold.querySelector('[data-layer="policy"] [data-markdown] h5')?.textContent, 'its `###` one under').toBe('On GitHub');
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

/** The run of a done step whose tries loaded two skills, none, and did not say, the third and fourth in the first's session. */
const triedWith = () => {
  const base = stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]);
  const tried = (n: number, skills: NonNullable<RunDetail['steps'][number]['timeline'][number]['skills']> | null, cost: number | null) => ({
    try: n,
    round: 1,
    session: cost === null ? null : SPAN,
    sessionOf: cost === null ? 1 : null,
    said: null,
    check: null,
    used: cost === null ? null : usedAt(cost),
    ran: null,
    skills,
  });
  return runOf({
    ...base,
    timeline: [
      {
        ...tried(
          1,
          [
            { skill: 'look', by: 'tool', origin: 'repository', file: null },
            { skill: 'grill-me', by: 'path', origin: null, file: '/h/grill-me/SKILL.md' },
          ],
          2.1,
        ),
        session: { ...SPAN, ran: '5m30s' },
        ran: ranAt('2026-10-12T17:00:00.000Z', '2026-10-12T17:01:00.000Z', '1m'),
      },
      tried(2, [], 0.4),
      tried(3, null, null),
      { ...tried(4, null, 0.3), session: null, sessionOf: 1, ran: ranAt(AT, ENDED, '4m30s') },
    ],
  });
};

/**
 * A step's tries on the clock, each saying the skills its session loaded: one by the Skill tool, one by a read of its SKILL.md, none
 * loaded, and a try whose session did not say. Each says how long it ran and its own cost too, one that answered an earlier try's
 * session among them, or whose session it is in where it ran nothing.
 */
export const Skills: StoryObj<typeof Detail> = {
  args: { run: triedWith() },
  render: (args) => <Detail {...args} />,
  play: async ({ canvasElement }) => {
    const user = userEvent.setup();
    await user.click(within(canvasElement).getByRole('button', { name: /Detail/ }));
    await user.click(await within(canvasElement).findByText('Its time'));
    const of = (n: number) => canvasElement.querySelector(`[data-timeline-try="${n}"] [data-try-skills]`);
    await expect(of(1)?.textContent).toContain('look · repository');
    await expect(of(1)?.textContent).toContain('grill-me · origin not known · read by path');
    await expect(of(2)?.textContent).toContain('none loaded');
    await expect(of(3)).toBeNull();
    const cost = (n: number) => canvasElement.querySelector(`[data-timeline-try="${n}"] [data-try-cost]`);
    await expect(cost(1)?.textContent).toBe('cost: $2.10');
    await expect(cost(2)?.textContent).toBe('cost: $0.40');
    await expect(cost(3)?.textContent).toBe("cost: in try 1's session");
    const ran = (n: number) => canvasElement.querySelector(`[data-timeline-try="${n}"] [data-try-ran]`);
    await expect(canvasElement.querySelector('[data-timeline-try="1"]'), "its own, not its session's 5m30s").toHaveTextContent(
      'session: queued 1s, ran 1m',
    );
    await expect(ran(3)).toBeNull();
    await expect(ran(4)?.textContent).toMatch(/^ran 4m30s · /);
  },
};
