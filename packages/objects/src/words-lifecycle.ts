/** The words of the lifecycle events: the versions of their promise, and the events each version promises. */
import type { EventReason } from './words.ts';

/**
 * The versions of the promise the lifecycle events are served under, each public Event's `lifecycle`: an event added keeps the version, and
 * one renamed or removed makes a new one.
 */
export const LIFECYCLE_VERSIONS = ['v1'] as const;

/** One of `LIFECYCLE_VERSIONS`. */
export type LifecycleVersion = (typeof LIFECYCLE_VERSIONS)[number];

/**
 * The lifecycle events each version promises, by the reason each is served under: what happened to a run or to one of its steps, each
 * written once per occurrence. The rest of `EVENT_REASONS` are written for a person, and promise nothing.
 */
export const LIFECYCLE_EVENTS = {
  v1: [
    'RunStarted',
    'RunWaiting',
    'RunSucceeded',
    'RunFailed',
    'RunCancelled',
    'StepStarted',
    'StepSignedOff',
    'StepCheckPassed',
    'StepCheckFailed',
    'StepSentBack',
  ],
} as const satisfies Readonly<Record<LifecycleVersion, readonly EventReason[]>>;

/** One of the lifecycle events, of any version. */
export type LifecycleEvent = (typeof LIFECYCLE_EVENTS)[LifecycleVersion][number];

/** Every lifecycle event, of whatever version, each once: what a program may listen to. */
export const LIFECYCLE_EVENT_NAMES: readonly LifecycleEvent[] = [
  ...new Set(LIFECYCLE_VERSIONS.flatMap((version) => LIFECYCLE_EVENTS[version])),
];

/** The lifecycle events that name the step they are of, so the ones a step narrows. */
export const STEP_EVENTS = [
  'RunWaiting',
  'StepStarted',
  'StepSignedOff',
  'StepCheckPassed',
  'StepCheckFailed',
  'StepSentBack',
] as const satisfies readonly LifecycleEvent[];
