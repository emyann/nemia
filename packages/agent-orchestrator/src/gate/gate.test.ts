/**
 * A gate's pure facts, as tables: which steps a run is gated at (`gatesOf`, `hasGate`), the approval of the try a step is on
 * (`approvalOf`) and those it is past (`spentApprovals`), whether a step's task stays held open for a person's word (`holdsOpen`,
 * `holdsOpenOn`), what `--gate` and a card's `gate:` refuse (`gateRefusal`), what `nemia approve` refuses (`approvalRefusal`,
 * `approvalWordsRefusal`), what `nemia decide` prints under a gated step (`gateLines`) and what a step's brief says of the gates after it
 * (`gatesAfterSection`). The functions of `status/`, `ending/` and
 * `brief/` that a gate turns on are held here, beside the verb that reads them; a gate on disk is `test/gate.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  approvalOf,
  approvalRefusal,
  approvalWordsRefusal,
  gateLines,
  gateRefusal,
  gatesOf,
  hasGate,
  holdsOpen,
  holdsOpenOn,
  spentApprovals,
  type RepositoryRun,
  type Run,
  type TaskPhase,
} from '../run.ts';
import type { Closeout } from '../closeout/closeout.ts';
import { gatesAfterSection } from '../brief/brief-sections.ts';
import type { RetryAsk } from '../retry/retry-ask.ts';
import type { StepSpec } from '../workflow.ts';
import { names, phases, run, step } from '../../test/assessed.ts';

/** `plan → implement → review`, as dev-planned is. */
const PLANNED: StepSpec[] = [step('plan'), step('implement', ['plan']), step('review', ['implement'])];
/** Plan signed off done, implement and review not filed; gated at plan by `--gate plan` unless told otherwise. */
const atPlan = (extra: Partial<RepositoryRun> = {}) => run({ plan: 't1', implement: null, review: null }, { gates: ['plan'], ...extra });
const PLAN_DONE = phases({ t1: 'succeeded' });
const approval = (name: string, n: number, message?: string) => ({
  step: name,
  try: n,
  at: '2026-09-16T23:10:00.000Z',
  ...(message ? { message } : {}),
});
const signedDone = () => ({ outcome: 'done' as const, summary: 's', artifacts: [], needs: undefined });
/** Every task here was filed asking for a closeout — which is what the runner does. */
const asked = () => true;
/** Plan on its second try, sent back from its first. */
const onTry2 = (approvals: ReturnType<typeof approval>[]) =>
  atPlan({
    steps: {
      plan: { taskId: 't1-try2', tries: [{ taskId: 't1', cause: 'continue' }] },
      implement: { taskId: null },
      review: { taskId: null },
    },
    approvals,
  });

describe('gatesOf, hasGate', () => {
  const steps: StepSpec[] = [step('plan'), step('implement', ['plan']), { ...step('review', ['implement']), gate: true }];
  test("a step is gated by its own `gate: true` or by the run's --gate", () => {
    assert.deepEqual(gatesOf(steps, { gates: ['plan'] }), ['plan', 'review']);
  });
  test("the folder's own, on a run given none", () => {
    assert.deepEqual(gatesOf(steps, {}), ['review']);
  });
  test('a step neither gates is not gated', () => {
    assert.equal(hasGate(steps[1], { gates: ['plan'] }), false);
  });
});

/** `implement → review → land`, as quick is: land gated by the run alone. */
const QUICK: StepSpec[] = [step('implement'), step('review', ['implement']), step('land', ['review'])];

describe("gatesAfterSection: a step is told the gates after it, the run's own and its workflow's", () => {
  const named = (section: string) => [...section.matchAll(/`([a-z]+)`/g)].map((m) => m[1] ?? '').filter((n) => n !== 'nemia');
  test('a run started with `--gate land` tells each step before land of it', () => {
    for (const s of QUICK.slice(0, 2)) assert.deepEqual(named(gatesAfterSection(s, { gates: ['land'] }, QUICK)), ['land'], s.name);
  });
  test('a run gated nowhere after the step tells it nothing', () => {
    assert.equal(gatesAfterSection(QUICK[1], {}, QUICK), '');
    assert.equal(gatesAfterSection(QUICK[1], { gates: [] }, QUICK), '');
  });
  test('nor of a gate at the step itself, or before it', () => {
    assert.equal(gatesAfterSection(QUICK[1], { gates: ['implement', 'review'] }, QUICK), '');
  });
  test("the workflow's own `gate: true` after the step, in the order the steps run", () => {
    const gated: StepSpec[] = [step('plan'), { ...step('implement', ['plan']), gate: true }, step('review', ['implement'])];
    assert.deepEqual(named(gatesAfterSection(gated[0], { gates: ['review'] }, gated)), ['implement', 'review']);
  });
});

describe('approvalOf, spentApprovals', () => {
  test('the approval of the try a step is on, never another step’s', () => {
    const r = atPlan({ approvals: [approval('plan', 1, 'ship the second reading'), approval('implement', 1)] });
    assert.deepEqual(approvalOf(r, 'plan'), approval('plan', 1, 'ship the second reading'));
  });
  test("try 2 is not approved by try 1's approval", () => {
    assert.equal(approvalOf(onTry2([approval('plan', 1)]), 'plan'), undefined);
  });
  test('nor try 1 by an approval of try 2', () => {
    assert.equal(approvalOf(atPlan({ approvals: [approval('plan', 2)] }), 'plan'), undefined);
  });
  test('spent: the approvals of a try the step is past, of no other step', () => {
    assert.deepEqual(spentApprovals(onTry2([approval('plan', 1), approval('plan', 2), approval('implement', 1)])), [approval('plan', 1)]);
  });
});

const PLAN = step('plan');
const CHECKED_PLAN = { ...PLAN, check: 'npm test' };
const at = (extra: Partial<RepositoryRun> = {}) => run({ plan: 't1', implement: null }, extra);
const CHECKING = at({ gates: ['plan'], steps: { plan: { taskId: 't1', check: { taskId: 'c1' } }, implement: { taskId: null } } });
const said = (outcome: Closeout['outcome']) => ({
  outcome,
  summary: 'rewrote the parser',
  artifacts: [],
  needs: outcome === 'blocked' ? 'which flag name ships' : undefined,
});

/** Each standing `holdsOpen` reads: the step, its run, its phase, its closeout, its check's phase, and whether it holds. */
const HOLDS: Array<[string, StepSpec, Run, TaskPhase, Closeout | undefined, TaskPhase | undefined, boolean]> = [
  ['signed off blocked', PLAN, at(), 'succeeded', said('blocked'), undefined, true],
  ['at its gate', PLAN, at({ gates: ['plan'] }), 'succeeded', signedDone(), undefined, true],
  [
    'at its gate on a held run: open, the word reaches its session once the hold lifts',
    PLAN,
    at({ gates: ['plan'], hold: { at: '2026-09-17T01:00:00.000Z', until: ['r-0'] } }),
    'succeeded',
    signedDone(),
    undefined,
    true,
  ],
  ['gated, its check running: the gate is where it goes next', CHECKED_PLAN, CHECKING, 'succeeded', signedDone(), 'running', true],
  ['REFUSED ungated, signed off done', PLAN, at(), 'succeeded', signedDone(), undefined, false],
  ['REFUSED approved', PLAN, at({ gates: ['plan'], approvals: [approval('plan', 1)] }), 'succeeded', signedDone(), undefined, false],
  ['REFUSED ungated, its check running', CHECKED_PLAN, { ...CHECKING, gates: undefined }, 'succeeded', signedDone(), 'running', false],
  ['REFUSED gated, its check refused: a try of it is its own task', CHECKED_PLAN, CHECKING, 'succeeded', signedDone(), 'failed', false],
  ['REFUSED unsigned', PLAN, at({ gates: ['plan'] }), 'succeeded', undefined, undefined, false],
];

describe('holdsOpen', () => {
  for (const [row, w, r, phase, closeout, checkPhase, expected] of HOLDS) {
    test(row, () => {
      const p = phases({ t1: phase, ...(checkPhase ? { c1: checkPhase } : {}) });
      assert.equal(
        holdsOpen(
          w,
          r,
          p,
          () => closeout,
          asked,
          [w, step('implement', [w.name])],
          () => undefined,
        ),
        expected,
      );
    });
  }
});

describe('holdsOpenOn', () => {
  for (const [row, given, expected] of [
    ['the default harness, claude', {}, true],
    ['claude', { harness: 'claude' }, true],
    ['REFUSED a codex step', { harness: 'codex' }, false],
  ] as Array<[string, Parameters<typeof holdsOpenOn>[0], boolean]>) {
    test(row, () => assert.equal(holdsOpenOn(given), expected));
  }
});

describe('gateRefusal', () => {
  test('steps the workflow has, each once, are no refusal', () => {
    assert.equal(gateRefusal(['plan', 'review'], PLANNED), null);
  });
  test('REFUSED a step the workflow does not have, naming the steps it has', () => {
    names(gateRefusal(['desing'], PLANNED), '--gate desing', 'no step "desing"', 'plan, implement, review');
  });
  test('REFUSED a step given twice', () => {
    names(gateRefusal(['plan', 'plan'], PLANNED), '--gate plan', 'twice', 'one --gate');
  });
  test('REFUSED a join, which signs nothing off', () => {
    names(gateRefusal(['gather'], [...PLANNED, { ...step('gather', ['plan']), kind: 'join' }]), '--gate gather', 'the step after it');
  });
  test('REFUSED in the words of what gave it: a card', () => {
    const refusal = gateRefusal(['desing'], PLANNED, (s) => `idea.md: \`gate: ${s}\``);
    names(refusal, 'no step "desing"');
    assert.ok(refusal?.startsWith('idea.md: `gate: desing`'), refusal ?? '');
  });
});

describe('gateLines', () => {
  for (const [row, r, p, expected] of [
    [
      'awaiting approval, with the two commands',
      atPlan(),
      PLAN_DONE,
      {
        plan: 'awaiting approval:  nemia approve r-1 plan [--message "<words>"]  — or send it back:  nemia retry r-1 plan --message "<objection>"',
      },
    ],
    [
      'approved, with its words',
      atPlan({ approvals: [approval('plan', 1, 'ship the second reading')] }),
      PLAN_DONE,
      { plan: 'approved 23:10Z — "ship the second reading"' },
    ],
    ['approved, with none', atPlan({ approvals: [approval('plan', 1)] }), PLAN_DONE, { plan: 'approved 23:10Z' }],
    ['nothing for a step not signed off', atPlan(), phases({ t1: 'running' }), {}],
    ['nothing for a step with no gate', atPlan({ gates: undefined }), PLAN_DONE, {}],
    [
      'at its gate on a held run: no command, its approval asked once the hold lifts',
      atPlan({ hold: { at: '2026-09-17T01:00:00.000Z', until: ['r-0'] } }),
      PLAN_DONE,
      { plan: 'awaiting approval:  held until r-0 succeeds; its approval is asked once the hold lifts' },
    ],
    [
      'at its gate on a run whose files are gone: no command offered',
      atPlan({ pruned: { at: '2026-09-17T01:00:00.000Z', worktrees: [], artifacts: { at: '2026-09-17T01:00:00.000Z', bytes: 1 } } }),
      PLAN_DONE,
      {
        plan: 'nothing more of it can run: it was pruned at 2026-09-17T01:00:00.000Z — its files were removed at 2026-09-17T01:00:00.000Z (nemia prune --artifacts)',
      },
    ],
  ] as Array<[string, Run, (id: string) => TaskPhase, Record<string, string>]>) {
    test(row, () => assert.deepEqual(gateLines(PLANNED, r, p, signedDone, asked), expected));
  }
});

/** The cause of a refusal, or null where there is none: what these tests read of an approval's refusal. */
const causeOf = (refusal: { readonly cause: string } | null | undefined) => refusal?.cause ?? null;

/** `nemia approve <run> <name>` of `PLANNED` on `r`, as the verb asks it. */
const refused = (
  r: Run,
  name: string,
  p: (id: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined = signedDone,
  message?: string,
  asks: RetryAsk[] = [],
) => causeOf(approvalRefusal(PLANNED, r, name, message, p, closeoutOf, asked, () => undefined, asks));

const WORDLESS: RetryAsk = { step: 'plan', try: 2, mode: 'continue', at: '2026-09-16T23:00:00.000Z' };

describe('approvalRefusal: what may be approved', () => {
  test('a step at its gate may be approved', () => assert.equal(refused(atPlan(), 'plan', PLAN_DONE), null));
  test('with words too', () => assert.equal(refused(atPlan(), 'plan', PLAN_DONE, signedDone, 'ship the second reading'), null));
  test('a step at its gate on a run whose worktree alone was removed may be approved', () =>
    assert.equal(refused(atPlan({ pruned: { at: '2026-09-17T01:00:00.000Z', worktrees: [] } }), 'plan', PLAN_DONE), null));
  test('a held run is said held, at its gate or not', () => {
    const held = { hold: { at: '2026-09-17T01:00:00.000Z', until: ['r-0'] } };
    assert.deepEqual([refused(atPlan(held), 'plan', PLAN_DONE), refused(atPlan(held), 'implement', PLAN_DONE)], ['RunHeld', 'RunHeld']);
  });
  test('a known step that is not at its gate is said not waiting', () =>
    assert.equal(refused(atPlan(), 'implement', PLAN_DONE), 'NotWaiting'));
  test('the CLI refuses empty words in the same words (approvalWordsRefusal)', () => {
    assert.equal(approvalWordsRefusal(''), approvalWordsRefusal(' ', 'nemia approve <runId> <step>'));
  });
});

describe('approvalRefusal: a step whose check passed may be approved', () => {
  const checked: StepSpec[] = [{ ...step('plan'), check: 'test -f PLAN.md' }, ...PLANNED.slice(1)];
  const withPlanCheck = (phase: TaskPhase) =>
    causeOf(
      approvalRefusal(
        checked,
        atPlan({ steps: { plan: { taskId: 't1', check: { taskId: 'c1' } }, implement: { taskId: null }, review: { taskId: null } } }),
        'plan',
        undefined,
        phases({ t1: 'succeeded', c1: phase }),
        signedDone,
        asked,
        () => 1,
      ),
    );
  test('its check passed, it may be approved', () => assert.equal(withPlanCheck('succeeded'), null));
});

describe('approvalRefusal: a send-back asked', () => {
  test("an ask of another step's try is not this step's: it may be approved", () => {
    assert.equal(refused(atPlan(), 'plan', PLAN_DONE, signedDone, undefined, [{ ...WORDLESS, step: 'review', try: 1 }]), null);
  });
});

/** `plan → triage ─ web → build-web | backend → build-backend`: triage a table condition over plan's `surface`, never filed. */
const ROUTED: StepSpec[] = [
  step('plan'),
  {
    ...step('triage', ['plan']),
    kind: 'condition' as const,
    routes: { web: ['build-web'], backend: ['build-backend'] },
    route: { kind: 'table', from: 'plan.surface', table: { web: 'web', backend: 'backend' } },
  },
  step('build-web', ['triage']),
  step('build-backend', ['triage']),
];
const atTriage = (extra: Partial<RepositoryRun> = {}) =>
  run({ plan: 't1', triage: null, 'build-web': null, 'build-backend': null }, { gates: ['triage'], ...extra });
const planSaid = (surface: string) => (name: string) => (name === 'plan' ? { ...signedDone(), output: { surface } } : undefined);
const triaged = (r: Run, p: (id: string) => TaskPhase, closeoutOf: (step: string) => Closeout | undefined) =>
  causeOf(approvalRefusal(ROUTED, r, 'triage', undefined, p, closeoutOf, asked));

describe('approvalRefusal: a gated table condition, never filed, at the gate the run reads', () => {
  test('its table answered and nobody approved it: it may be approved', () => {
    assert.equal(triaged(atTriage(), PLAN_DONE, planSaid('web')), null);
  });
});
