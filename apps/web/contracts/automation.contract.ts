/**
 * A factory's Automation tab (apps/web, src/lib/automation.ts): what a card trigger is doing now, and what the two short forms refuse
 * before they send anything. The owner's canvas of 11 Dec ("Nemia Factory Settings", 3b): Triggers are a table of labels, Starts, Kept by
 * and Now, Now reading Idle where nothing waits; "Add a trigger" and "Add a schedule" each open a short form that writes through the api.
 *
 * Now (`triggerNow`): a card that two triggers would send to two workflows waits on the person, who changes a selector or the card's
 * labels, so a clash is said before the cards queued; with neither, the trigger is idle.
 *
 * The forms (`triggerAddRefusal`, `scheduleAddRefusal`) refuse in the order the fields are drawn, the first field left wrong named, so
 * the line under the form points at one field. A trigger is named by the board, never by the person (the table shows no name), so the
 * trigger form refuses only a trigger the factory already has: the same labels starting the same workflow. A schedule is named by its
 * workflow, and the api's PUT replaces the schedule of that name, so the schedule form refuses a workflow already scheduled: nothing on
 * this tab edits one in place. The api still judges the selector, the cron and the zone, and its refusal is shown in its words.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Trigger } from 'objects';

/** What a card trigger is doing now: a clash waiting on the person, cards queued, or nothing; with how many of each. */
export type TriggerNowState = 'clashing' | 'queuing' | 'idle';

/** What the Now cell draws: the state, the cards queued now and the cards waiting on a clash. */
export type TriggerNow = { state: TriggerNowState; queued: number; clashes: number };

/** A blank field: nothing in it once its white space is taken off. */
const blank = (text: string) => text.trim() === '';

/** The cards a trigger queues now, and those that wait on a clash, as the api answers them (absent: none). */
const queuedOf = (status: Pick<Trigger['status'], 'queued' | 'clashes'>) => (status.queued ?? []).length;
const clashesOf = (status: Pick<Trigger['status'], 'queued' | 'clashes'>) => (status.clashes ?? []).length;

const triggerNowSpec = spec<(status: Pick<Trigger['status'], 'queued' | 'clashes'>) => TriggerNow>({
  ensures: {
    countsAsServed: {
      description: 'The counts are the cards the trigger queues now and the cards waiting on its clashes, as the api answered them',
      condition: ({ input: [status], output }) => output.queued === queuedOf(status) && output.clashes === clashesOf(status),
    },
    clashingWhenACardWaits: {
      description: 'A trigger is clashing exactly where a card it selects waits on a clash',
      condition: ({ input: [status], output }) => (output.state === 'clashing') === clashesOf(status) > 0,
    },
    queuingWhenCardsQueueAndNoneWaits: {
      description: 'A trigger is queuing exactly where it queues a card and no card waits on a clash',
      condition: ({ input: [status], output }) => (output.state === 'queuing') === (queuedOf(status) > 0 && clashesOf(status) === 0),
    },
    idleWhenNothing: {
      description: 'A trigger is idle exactly where it queues no card and no card waits on a clash',
      condition: ({ input: [status], output }) => (output.state === 'idle') === (queuedOf(status) === 0 && clashesOf(status) === 0),
    },
  },
});
export type TriggerNowOf = Implementation<typeof triggerNowSpec>;

/** What the trigger form holds: the labels typed (a selector, `key=value, key=value`) and the workflow picked, if any. */
export type TriggerAsk = { labels: string; workflow: string | null };

/** A card trigger the factory has, as the form compares it: its labels (its selector) and the workflow it starts. */
export type CardTriggerHeld = { labels: string; workflow: string };

/** Why the trigger form sends nothing: no labels, no workflow picked, or a card trigger of the factory that already does the same. */
export type TriggerRefusal = 'no-labels' | 'no-workflow' | 'same';

/** Whether a card trigger of `held` starts `workflow` on the labels `labels`, as typed. */
const sameIn = (held: readonly CardTriggerHeld[], labels: string, workflow: string) =>
  held.some((one) => one.workflow === workflow && one.labels.trim() === labels.trim());

const triggerAddRefusalSpec = spec<(ask: TriggerAsk, held: readonly CardTriggerHeld[]) => TriggerRefusal | null>({
  open: ['output'],
  ensures: {
    noLabelsFirst: {
      description: 'Blank labels are refused as no labels, whatever else is missing',
      condition: ({ input: [ask], output }) => (blank(ask.labels) ? output === 'no-labels' : true),
    },
    noWorkflowNext: {
      description: 'With labels given, a form with no workflow picked is refused as no workflow',
      condition: ({ input: [ask], output }) => (!blank(ask.labels) && ask.workflow === null ? output === 'no-workflow' : true),
    },
  },
});

/**
 * The laws of `triggerAddRefusal` held by a test (apps/web/test/automation.test.ts) and not by the verifier: tsverify 0.10.3 runs out of
 * work on both (73 s and 64 s), the labels compared trimmed on each side against every trigger held. No function takes an
 * `Implementation` of it; the test runs each law on the real function.
 */
export const triggerAddRefusalTestedSpec = spec<(ask: TriggerAsk, held: readonly CardTriggerHeld[]) => TriggerRefusal | null>({
  ensures: {
    sentWhenWhole: {
      description: 'The form sends exactly where labels and a workflow are given and no card trigger already starts it on those labels',
      condition: ({ input: [ask, held], output }) =>
        (output === null) === (!blank(ask.labels) && ask.workflow !== null && !sameIn(held, ask.labels, ask.workflow)),
    },
    sameLast: {
      description: 'Labels and a workflow some card trigger of the factory already starts on are refused as the same',
      condition: ({ input: [ask, held], output }) =>
        !blank(ask.labels) && ask.workflow !== null && sameIn(held, ask.labels, ask.workflow) ? output === 'same' : true,
    },
  },
});
export type TriggerAddRefusal = Implementation<typeof triggerAddRefusalSpec>;

/** What the schedule form holds: the workflow picked, if any, its cron and the brief each run is asked. */
export type ScheduleAsk = { workflow: string | null; cron: string; brief: string };

/** Why the schedule form sends nothing: no workflow picked, one the factory already schedules, no cron, or no brief. */
export type ScheduleRefusal = 'no-workflow' | 'scheduled' | 'no-cron' | 'no-brief';

const scheduleAddRefusalSpec = spec<(ask: ScheduleAsk, scheduled: readonly string[]) => ScheduleRefusal | null>({
  ensures: {
    sentWhenWhole: {
      description: 'The form sends exactly where a workflow not yet scheduled, a cron and a brief are given',
      condition: ({ input: [ask, scheduled], output }) =>
        (output === null) ===
        (ask.workflow !== null && !scheduled.some((one) => one === ask.workflow) && !blank(ask.cron) && !blank(ask.brief)),
    },
    noWorkflowFirst: {
      description: 'A form with no workflow picked is refused as no workflow, whatever else is missing',
      condition: ({ input: [ask], output }) => (ask.workflow === null ? output === 'no-workflow' : true),
    },
    scheduledBeforeTheRest: {
      description: 'A workflow the factory already schedules is refused as scheduled, before the cron and the brief',
      condition: ({ input: [ask, scheduled], output }) =>
        ask.workflow !== null && scheduled.some((one) => one === ask.workflow) ? output === 'scheduled' : true,
    },
    noCronBeforeTheBrief: {
      description: 'With a workflow free to schedule and a blank cron, the form refuses the cron before the brief',
      condition: ({ input: [ask, scheduled], output }) =>
        ask.workflow !== null && !scheduled.some((one) => one === ask.workflow) && blank(ask.cron) ? output === 'no-cron' : true,
    },
    noBriefLast: {
      description: 'With a workflow free to schedule and a cron given, a blank brief is refused as no brief',
      condition: ({ input: [ask, scheduled], output }) =>
        ask.workflow !== null && !scheduled.some((one) => one === ask.workflow) && !blank(ask.cron) && blank(ask.brief)
          ? output === 'no-brief'
          : true,
    },
  },
});
export type ScheduleAddRefusal = Implementation<typeof scheduleAddRefusalSpec>;
