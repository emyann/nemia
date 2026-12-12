/**
 * The words and decisions of a factory's Automation tab (`AutomationTab`, `AddTrigger`, `AddSchedule`). Pure. What a trigger is doing now
 * and what each short form refuses before it sends are proved by their contract (`contracts/automation.contract.ts`).
 */
import type {
  ScheduleAddRefusal,
  ScheduleRefusal,
  TriggerAddRefusal,
  TriggerNow,
  TriggerNowOf,
  TriggerRefusal,
} from '../../contracts/automation.contract.ts';

export type {
  CardTriggerHeld,
  ScheduleAsk,
  ScheduleRefusal,
  TriggerAsk,
  TriggerNow,
  TriggerRefusal,
} from '../../contracts/automation.contract.ts';

/** Whether a field holds nothing once its white space is taken off. */
const blank = (text: string) => text.trim() === '';

/**
 * What a card trigger is doing now: clashing where a card it selects waits on a clash, else queuing where it queues a card, else idle.
 * @param status The trigger's status as the api answered it.
 */
export const triggerNow: TriggerNowOf = (status) => {
  const queued = (status.queued ?? []).length;
  const clashes = (status.clashes ?? []).length;
  return { state: clashes > 0 ? 'clashing' : queued > 0 ? 'queuing' : 'idle', queued, clashes } satisfies TriggerNow;
};

/**
 * Why the trigger form sends nothing, or null where it sends: no labels, no workflow picked, or a card trigger that already does the same.
 * @param ask The labels typed and the workflow picked.
 * @param held The factory's card triggers.
 */
export const triggerAddRefusal: TriggerAddRefusal = (ask, held) => {
  if (blank(ask.labels)) return 'no-labels';
  if (ask.workflow === null) return 'no-workflow';
  const workflow = ask.workflow;
  if (held.some((one) => one.workflow === workflow && one.labels.trim() === ask.labels.trim())) return 'same';
  return null;
};

/**
 * Why the schedule form sends nothing, or null where it sends: no workflow, one already scheduled, no cron, or no brief.
 * @param ask The workflow picked, the cron and the brief typed.
 * @param scheduled The workflows the factory schedules.
 */
export const scheduleAddRefusal: ScheduleAddRefusal = (ask, scheduled) => {
  if (ask.workflow === null) return 'no-workflow';
  const workflow = ask.workflow;
  if (scheduled.some((one) => one === workflow)) return 'scheduled';
  if (blank(ask.cron)) return 'no-cron';
  if (blank(ask.brief)) return 'no-brief';
  return null;
};

/** The line under a form for each refusal, in plain words. */
export const REFUSAL_WORDS = {
  'no-labels': 'Add the labels a card is given.',
  'no-workflow': 'Pick the workflow it starts.',
  same: 'This factory already starts that workflow on those labels.',
  scheduled: 'That workflow already has a schedule: remove it first to set another.',
  'no-cron': 'Add when it starts, as a cron.',
  'no-brief': 'Add what each run is asked.',
} satisfies Record<TriggerRefusal | ScheduleRefusal, string>;

/**
 * The name the board gives a new card trigger: `<workflow>-cards`, or `<workflow>-cards-2` and up, the first no trigger of the factory
 * holds (a schedule is a trigger named by its workflow, so it counts).
 * @param workflow The workflow it starts.
 * @param taken The names of every trigger the factory has.
 */
export const triggerNameFor = (workflow: string, taken: readonly string[]) => {
  const base = `${workflow}-cards`;
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
};

/**
 * The terms of a label selector, one chip each: split at the commas outside parentheses (`area in (cli,api)` stays one), trimmed, with
 * the empty ones dropped.
 * @param selector The selector as written.
 */
export const selectorTerms = (selector: string) => {
  const terms: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const c = selector[i];
    if (c === '(') depth += 1;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) {
      terms.push(selector.slice(from, i));
      from = i + 1;
    }
  }
  terms.push(selector.slice(from));
  return terms.map((t) => t.trim()).filter((t) => t !== '');
};
