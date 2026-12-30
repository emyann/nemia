/** The questions a run asks of a program as it stands: a condition a try of a step waits on, or a duty the run owes. Pure. */
import type { Run as ServedRun, SetupDuty } from 'objects';
import { type Question, reached } from './asks.ts';
import type { ConditionHook, DutyHook } from './program.ts';
import type { Code, Step, Was } from './types.ts';

/** One question of a run, as the api serves it. */
export type Asked = Pick<Question, 'kind' | 'asked' | 'status' | 'revisit'> & {
  /** What tells it from every other of its run: a new try is a new question. */
  readonly key: string;
  /** The condition that answers it. */
  readonly name: string;
  readonly try: number;
  readonly was: Was;
  /** The fixes served with it. */
  readonly remedies: readonly unknown[];
  /** The step that waits; undefined for a duty. */
  readonly step: Step | undefined;
};

/** Why a step whose try was checked is not over: its checks are being made, or one of them refused the try and what follows is not settled. */
const CHECKED: readonly (string | null | undefined)[] = ['Checking', 'CheckFailed'];

/** Nothing written. */
const NOTHING: Was = { status: null, reason: null, message: null, subject: null, link: null };

/** What a duty's state says was answered, but for one still pending. */
const ANSWERED = { pending: null, done: 'True', failed: 'False' } as const satisfies Record<SetupDuty['state'], Was['status']>;

/**
 * The questions a run asks about a condition, one for each step that has it among its checks. One answered is asked again only where its
 * hook revisits, while the step's try stands checked.
 * @param run The run as the api serves it.
 */
export const conditionAsked = (run: ServedRun, { name, revisit }: ConditionHook) =>
  run.status.steps.flatMap((step) => {
    const checks = step.checks ?? (step.check === null ? [] : [step.check]);
    const at = checks.findIndex((check) => check.condition?.name === name);
    const condition = checks[at]?.condition;
    if (condition === undefined) return [];
    const { status, message, subject, link, try: tried } = condition;
    return [
      {
        kind: 'condition',
        key: JSON.stringify(['condition', step.name, name, tried]),
        name,
        try: tried,
        asked: reached(
          step.reason === 'Checking',
          checks.slice(0, at).map((check) => check.verdict?.result === 'passed'),
        ),
        revisit: revisit && CHECKED.includes(step.reason),
        status,
        was: { status, reason: condition.reason as Code | null, message, subject, link },
        remedies: condition.remedies ?? [],
        step,
      } satisfies Asked,
    ];
  });

/**
 * The question a run asks about a duty; none where it was not asked.
 * @param run The run as the api serves it.
 */
export const dutyAsked = (run: ServedRun, { name, phase }: DutyHook) => {
  const duties = phase === 'setup' ? run.status.setup : run.status.teardown?.duties;
  const duty = duties?.find((one) => one.name === name);
  if (duty?.asked === undefined) return [];
  const message = duty.asked.message ?? null;
  const status = ANSWERED[duty.state] ?? (message === null ? null : 'Unknown');
  return [
    {
      kind: 'duty',
      key: JSON.stringify(['duty', name, duty.asked.try]),
      name,
      try: duty.asked.try,
      asked: true,
      revisit: false,
      status,
      was: { ...NOTHING, status, message },
      remedies: [],
      step: undefined,
    } satisfies Asked,
  ];
};
