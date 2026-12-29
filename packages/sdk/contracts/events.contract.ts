/**
 * Which public events a program written with `@nemia/sdk` is handed, in what order, how often a hook is tried, and the place kept across
 * a restart (packages/sdk, `src/events.ts`). An event is known by its cursor, which the api serves as its name. Events of different runs
 * are handed over side by side, so the ones behind a slow hook may be settled before it: the place is what every event before it is
 * settled up to, kept with the cursors settled past it, so only an event whose hook a crash cut short is handed over again.
 *
 * Settled: every hook of the event ended or was dropped, or none listens to it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How many times a hook is called for one event before the event is dropped. */
const TRIES = 4;

/** A label a run carries, or one an entry is narrowed to. */
export type Label = { readonly key: string; readonly value: string };

/** What a hook listens to: an event, and what it is narrowed to; null where it is not. */
export type Entry = {
  readonly event: string;
  readonly workflow: string | null;
  readonly step: string | null;
  readonly labels: readonly Label[];
};

/** An event as it is matched: null for a step where it names none. */
export type Heard = {
  readonly event: string;
  readonly workflow: string | null;
  readonly step: string | null;
  readonly labels: readonly Label[];
};

/** The run of the event carries the label. */
const carries = (heard: Heard, label: Label) => heard.labels.some((one) => one.key === label.key && one.value === label.value);

const listensToSpec = spec<(entry: Entry, heard: Heard) => boolean>({
  ensures: {
    anotherEventIsNotHeard: {
      description: 'A hook is not handed an event other than the one it names',
      condition: ({ input: [entry, heard], output }) => entry.event === heard.event || !output,
    },
    anotherWorkflowOrStepIsNotHeard: {
      description: 'A hook narrowed to a workflow or a step is not handed an event of another, nor one that names none',
      condition: ({ input: [entry, heard], output }) =>
        ((entry.workflow === null || entry.workflow === heard.workflow) && (entry.step === null || entry.step === heard.step)) || !output,
    },
    everyLabelIsCarried: {
      description: 'A hook narrowed by labels is not handed an event whose run lacks one of them',
      condition: ({ input: [entry, heard], output }) => entry.labels.every((label) => carries(heard, label)) || !output,
    },
    whatItNamesIsHeard: {
      description: 'A hook is handed each event it names whose workflow, step and labels are those it is narrowed to',
      condition: ({ input: [entry, heard], output }) =>
        !(
          entry.event === heard.event &&
          (entry.workflow === null || entry.workflow === heard.workflow) &&
          (entry.step === null || entry.step === heard.step) &&
          entry.labels.every((label) => carries(heard, label))
        ) || output,
    },
  },
});
export type ListensTo = Implementation<typeof listensToSpec>;

const handsOverSpec = spec<(cursor: string, settled: readonly string[], held: readonly string[]) => boolean>({
  ensures: {
    aRepeatIsSkipped: {
      description:
        'An event is handed over exactly where it is not settled already, by this process or the one before it, nor held by this one',
      condition: ({ input: [cursor, settled, held], output }) => output === (!settled.includes(cursor) && !held.includes(cursor)),
    },
  },
});
export type HandsOver = Implementation<typeof handsOverSpec>;

/** Where an event of a run stands: not called yet or its pause over, with its hook now, or in the pause before its next try. */
export type Standing = 'ready' | 'calling' | 'pausing';

/** No event of the run is handed over now, as `nextOf` answers it. */
const NONE = -1;

const nextOfSpec = spec<(run: readonly Standing[]) => number>({
  ensures: {
    oneAtATimeForARun: {
      description: 'No event of a run is handed over while a hook is at work on another event of the same run',
      condition: ({ input: [run], output }) => !run.some((one) => one === 'calling') || output === NONE,
    },
    theOldestThatIsReady: {
      description:
        'What is handed over next is ready, and every event of the run written before it is in a pause: a failing one holds none',
      condition: ({ input: [run], output }) =>
        output === NONE || (output >= 0 && run.at(output) === 'ready' && run.slice(0, output).every((one) => one === 'pausing')),
    },
    aReadyOneIsNotLeft: {
      description: 'Where no hook is at work on the run and an event of it is ready, one is handed over',
      condition: ({ input: [run], output }) =>
        run.some((one) => one === 'calling') || !run.some((one) => one === 'ready') || output !== NONE,
    },
  },
});
export type NextOf = Implementation<typeof nextOfSpec>;

const triedAgainAfterSpec = spec<(tries: number) => number | null>({
  requires: ({ input: [tries] }) => Number.isInteger(tries) && tries >= 1,
  ensures: {
    droppedAfterItsLastTry: {
      description: 'An event whose hook threw is dropped exactly once it was tried as often as an event is',
      condition: ({ input: [tries], output }) => (output === null) === tries >= TRIES,
    },
    eachPauseIsAMinuteAtMost: {
      description: 'The pause before the next try is a second after the first throw, and never over a minute',
      condition: ({ input: [tries], output }) =>
        output === null || (output >= 1_000 && output <= 60_000 && (tries !== 1 || output === 1_000)),
    },
  },
});
export type TriedAgainAfter = Implementation<typeof triedAgainAfterSpec>;

const passedSpec = spec<(settled: readonly boolean[]) => number>({
  ensures: {
    nothingUnsettledIsPassed: {
      description: 'Of the events that arrived after the place, in their order, the place moves past settled ones alone',
      condition: ({ input: [settled], output }) =>
        Number.isInteger(output) && output >= 0 && output <= settled.length && settled.slice(0, output).every((one) => one),
    },
    asFarAsItCan: {
      description: 'The place stops at the first event that is not settled, or past the last one',
      condition: ({ input: [settled], output }) => output === settled.length || settled.at(output) === false,
    },
  },
});
export type Passed = Implementation<typeof passedSpec>;

/**
 * The place found as the program starts, or as the api refused it: none ever kept, one that does not read, or one that does. `since`: when
 * it was last written.
 */
export type KeptPlace = { readonly kind: 'none' } | { readonly kind: 'unread' | 'kept'; readonly since: string };

/** Where the program follows the events from: its place, or now, with the time from which events were skipped; null where none was. */
export type Start = { readonly from: 'place' } | { readonly from: 'now'; readonly skippedSince: string | null };

const startOfSpec = spec<(kept: KeptPlace, expired: boolean) => Start>({
  ensures: {
    resumesFromAPlaceTheFeedHolds: {
      description: 'The program resumes from its place exactly where one reads and the feed still holds it',
      condition: ({ input: [kept, expired], output }) => (output.from === 'place') === (kept.kind === 'kept' && !expired),
    },
    aNewProgramSkippedNothing: {
      description: 'A program that never kept a place starts from now, and says nothing was skipped',
      condition: ({ input: [kept], output }) => kept.kind !== 'none' || (output.from === 'now' && output.skippedSince === null),
    },
    aLostPlaceSaysSinceWhen: {
      description: 'A place that does not read, or that the feed no longer holds, starts from now and says since when events were skipped',
      condition: ({ input: [kept, expired], output }) =>
        kept.kind === 'none' || (kept.kind === 'kept' && !expired) || (output.from === 'now' && output.skippedSince === kept.since),
    },
  },
});
export type StartOf = Implementation<typeof startOfSpec>;
