/**
 * Whether a factory is at work and, when it is not, the one reason why (agent-orchestrator, src/stats/idle.ts): the state of one factory
 * at one instant (`activityOf`), that of all of them together (`overallActivityOf`), and what the pass does to the row that holds the
 * stretch of time a state has lasted (`spanMove`).
 *
 * Idle is by sessions and checks, never by runs: a factory whose runs all wait on CI is idle, since more work could have been done. A
 * stretch the daemon did not see (it was down, or killed) is measured as nothing, neither busy nor idle: the row is closed where it was
 * last seen, and the next one begins where the daemon looks again. Every instant is a whole number of milliseconds since the epoch.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A factory's state at an instant: at work, or idle for one reason. `held`: Nemia itself keeps the work back, by the store's pause or for
 * memory. `person`: a run asks something of a person. `outside`: what is open waits on something else, CI, a program or another run.
 * `empty`: nothing is open.
 */
export type Activity = 'busy' | 'held' | 'person' | 'outside' | 'empty';

/** What the pass saw of a factory at an instant. */
export type ActivityFacts = {
  /** Whether a session or a check of its runs is under way, or admitted and about to start. */
  readonly working: boolean;
  /** Whether one is queued and nothing but a slot is said to keep it. */
  readonly queued: boolean;
  /** Whether one is queued and refused for memory or by the pause, or parked by the pause. */
  readonly refused: boolean;
  /** Whether the store is paused. */
  readonly paused: boolean;
  /** Whether one of its open runs asks something of a person. */
  readonly asked: boolean;
  /** Whether a run of it is open, or a card of it waits to start one. */
  readonly open: boolean;
};

/** Whether the factory is at work: something runs, or waits only for a slot. */
const atWork = (f: ActivityFacts) => f.working || (f.queued && !f.paused);

/** Whether the factory has anything to do. */
const hasWork = (f: ActivityFacts) => f.open || f.queued || f.refused || f.asked;

/** Whether Nemia itself keeps the factory's work back. */
const keptBack = (f: ActivityFacts) => hasWork(f) && (f.paused || f.refused);

const activitySpec = spec<(facts: ActivityFacts) => Activity>({
  ensures: {
    busyExactlyWhenAtWork: {
      description: 'A factory is busy exactly when a session or a check of it runs, or waits for nothing but a slot',
      condition: ({ input: [facts], output }) => (output === 'busy') === atWork(facts),
    },
    emptyExactlyWhenNothingToDo: {
      description: 'An idle factory is empty exactly when it has no run open and nothing queued, paused or not',
      condition: ({ input: [facts], output }) => (output === 'empty') === (!atWork(facts) && !hasWork(facts)),
    },
    heldBeforeAnyOtherReason: {
      description:
        'An idle factory with work is held exactly when the store is paused or its queued work is refused, whoever else it waits on',
      condition: ({ input: [facts], output }) => (output === 'held') === (!atWork(facts) && keptBack(facts)),
    },
    aPersonBeforeOutside: {
      description:
        'An idle factory not held waits on a person exactly when one of its runs asks something of one, whatever the others wait on',
      condition: ({ input: [facts], output }) => (output === 'person') === (!atWork(facts) && !keptBack(facts) && facts.asked),
    },
  },
});

/** `activityOf`'s type: the state of a factory, from what the pass saw of it. */
export type ActivityOf = Implementation<typeof activitySpec>;

const overallSpec = spec<(factories: readonly Activity[]) => Activity>({
  ensures: {
    busyWhenAnyIs: {
      description: 'The factories together are busy exactly when one of them is',
      condition: ({ input: [factories], output }) => (output === 'busy') === factories.includes('busy'),
    },
    heldWhenAnyIs: {
      description: 'Idle together, they are held exactly when one of them is',
      condition: ({ input: [factories], output }) => (output === 'held') === (!factories.includes('busy') && factories.includes('held')),
    },
    aPersonBeforeOutside: {
      description: 'Idle together with none held, they wait on a person exactly when one of them does',
      condition: ({ input: [factories], output }) =>
        (output === 'person') === (!factories.includes('busy') && !factories.includes('held') && factories.includes('person')),
    },
    outsideBeforeEmpty: {
      description:
        'Idle together with none held and none on a person, they wait outside exactly when one of them does, and are empty otherwise',
      condition: ({ input: [factories], output }) =>
        (output === 'outside') ===
        (!factories.includes('busy') && !factories.includes('held') && !factories.includes('person') && factories.includes('outside')),
    },
  },
});

/** `overallActivityOf`'s type: the state of every factory together, from each one's; no factory at all is `empty`. */
export type OverallActivityOf = Implementation<typeof overallSpec>;

/**
 * The open row of a factory, as the table holds it: its state, when the daemon last saw it so, and since when the factory has been idle
 * without a break, whatever the reasons (null while busy).
 */
export type OpenSpan = { readonly state: Activity; readonly seenMs: number; readonly idleSinceMs: number | null };

/**
 * What the pass does to a factory's rows: where it closes the open one (null: it closes none), where it opens one in the state seen now
 * (null: it opens none), and since when the factory has been idle without a break (null while busy, or with no factory).
 */
export type SpanMove = { readonly closeAt: number | null; readonly openAt: number | null; readonly idleSinceMs: number | null };

/** Whether `n` is an instant or a length a clock gives: whole, not negative and exact in arithmetic. */
const instant = (n: number) => Number.isInteger(n) && n >= 0 && n <= 9_000_000_000_000;

/** Whether the daemon did not look for longer than `gapMs`, so what happened since the row was last seen is not known. */
const lapsed = (span: OpenSpan, at: number, gapMs: number) => at - span.seenMs > gapMs;

/** The instant of the look, never before the row was last seen: a clock set back makes no row that ends before it began. */
const lookedAt = (span: OpenSpan | null, at: number) => (span !== null && span.seenMs > at ? span.seenMs : at);

/** Whether the open row goes on: the same state, seen again in time. */
const goesOn = (span: OpenSpan | null, now: Activity | null, at: number, gapMs: number) =>
  span !== null && span.state === now && !lapsed(span, at, gapMs);

const spanMoveSpec = spec<(span: OpenSpan | null, now: Activity | null, at: number, gapMs: number) => SpanMove>({
  requires: ({ input: [span, , at, gapMs] }) =>
    instant(at) &&
    instant(gapMs) &&
    (span === null ||
      (instant(span.seenMs) &&
        (span.idleSinceMs === null) === (span.state === 'busy') &&
        (span.idleSinceMs === null || instant(span.idleSinceMs)))),
  ensures: {
    theSameStateWritesNoRow: {
      description: 'A state seen again in time closes no row and opens none',
      condition: ({ input: [span, now, at, gapMs], output }) =>
        !goesOn(span, now, at, gapMs) || (output.closeAt === null && output.openAt === null),
    },
    aChangeClosesWhereItIsSeen: {
      description: 'A state that changed, or a factory gone, closes the open row at the instant of the look',
      condition: ({ input: [span, now, at, gapMs], output }) =>
        span === null || span.state === now || lapsed(span, at, gapMs) || output.closeAt === lookedAt(span, at),
    },
    timeNotSeenIsNotCounted: {
      description: 'A row the daemon did not see for longer than the gap is closed where it was last seen, even in the same state',
      condition: ({ input: [span, , at, gapMs], output }) => span === null || !lapsed(span, at, gapMs) || output.closeAt === span.seenMs,
    },
    noRowNothingToClose: {
      description: 'With no open row, none is closed',
      condition: ({ input: [span], output }) => span !== null || output.closeAt === null,
    },
    aNewStateOpensWhereItIsSeen: {
      description: 'A state that does not go on from the open row opens one at the instant of the look',
      condition: ({ input: [span, now, at, gapMs], output }) =>
        now === null || goesOn(span, now, at, gapMs) || output.openAt === lookedAt(span, at),
    },
    aFactoryGoneOpensNothing: {
      description: 'A factory that is gone opens no row',
      condition: ({ input: [, now], output }) => now !== null || output.openAt === null,
    },
    notIdleHasNoSince: {
      description: 'A busy factory, or one that is gone, is idle since no instant',
      condition: ({ input: [, now], output }) => !(now === null || now === 'busy') || output.idleSinceMs === null,
    },
    idleSinceOutlastsItsReason: {
      description: 'A factory idle before and still idle keeps the instant it went idle, whatever the reason became',
      condition: ({ input: [span, now, at, gapMs], output }) =>
        now === null ||
        now === 'busy' ||
        span === null ||
        span.idleSinceMs === null ||
        lapsed(span, at, gapMs) ||
        output.idleSinceMs === span.idleSinceMs,
    },
    idleSinceBeginsWhereItIsSeen: {
      description: 'A factory that was busy, not held in a row, or not seen for longer than the gap is idle since the instant of the look',
      condition: ({ input: [span, now, at, gapMs], output }) =>
        now === null ||
        now === 'busy' ||
        !(span === null || span.idleSinceMs === null || lapsed(span, at, gapMs)) ||
        output.idleSinceMs === lookedAt(span, at),
    },
  },
});

/**
 * `spanMove`'s type: what the pass does to a factory's rows, from its open row (null: none), its state now (null: the factory is gone),
 * the instant of the look, and how long the daemon may go without looking before the time between counts as not seen.
 */
export type SpanMoveOf = Implementation<typeof spanMoveSpec>;
