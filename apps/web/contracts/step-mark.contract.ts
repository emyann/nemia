/**
 * How the board draws a step on a run's graph (apps/web, src/lib/stepMark.ts): its mark (`stepMark`), from its state and whether it waits
 * on something now — a run, a run slot, a hold — rather than only its turn (`waitsNow`, the rail's rule before it), and, for a node that
 * acts on a list, whether it did nothing (`sentNothing`), and, for a join, whether a part it waits for needs a person.
 *
 * The meanings are the rail's, as its bars drew them, moved onto a node: a session, or a command of its check, that runs on this machine
 * is alive, and nothing else is; a step whose check waits on a condition another writes is half filled, its own half done; a state that
 * waits on a person is yours, and so is a join while one of its parts needs a person; a failure is failure; a step done, by its check or
 * its own word, or a workflow node that filed its card, is done; a step not started is drawn by its four corners where it waits on
 * something now and hollow where it only waits its turn — a held step among them, drawn as not started (the person's rule of 1 Nov); a
 * node its route passed by is off, and so is a step the run went on without, and a node that ran over an empty list or did nothing to its
 * cards; and the rest (paused, queued for room on the machine, called off, unknown) is at rest.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepState } from '../src/lib/status.ts';

/** What a node of the graph is drawn as: one of the look's meanings, or how a step not started waits, or a route not taken. */
export type StepMark = 'done' | 'alive' | 'half' | 'yours' | 'failure' | 'waits' | 'todo' | 'off' | 'rest';

/** Something of the step's runs on this machine: its session, or a command of its check. */
const moving = (s: StepState) => s === 'working' || s === 'checking';

/** Nothing of the step's runs or has yet to start: its check waits on a condition that another writes. */
const onACondition = (s: StepState) => s === 'waiting-on-condition';

/**
 * The step waits on a person: a session asking, a gate, a budget or rounds spent, a sign-off missing or refused, a call denied, or a
 * check that failed, which holds its run until a person tries it again (the package lists it among the steps waiting on you).
 */
const onAPerson = (s: StepState) =>
  s === 'asks-in-session' ||
  s === 'blocked' ||
  s === 'awaiting-approval' ||
  s === 'exhausted' ||
  s === 'over-budget' ||
  s === 'budget-exhausted' ||
  s === 'unsigned' ||
  s === 'denied' ||
  s === 'failed-check';

/** The step failed, or the board could not read it as anything but a failure: no person's word makes it go on. */
const failedState = (s: StepState) => s === 'failed' || s === 'unreadable';

/** A node ran and did nothing: its list was empty, or, a card node, it skipped, or was refused or declined, every card of it. */
const sentNone = (s: StepState, nothing: boolean) => s === 'sent' && nothing;

/** The run went past the step: its route passed it by, or it stopped and the run went on without it. */
const passedBy = (s: StepState) => s === 'skipped' || s === 'omitted';

/** The step is done: verified by its check, done on its own word, or a node that sent something. */
const doneState = (s: StepState, nothing: boolean) => s === 'verified' || s === 'unverified' || (s === 'sent' && !nothing);

/** The step has not started: waiting its turn or a run slot, or held by a person. */
const notStarted = (s: StepState) => s === 'waiting' || s === 'waiting-for-slot' || s === 'held';

/**
 * The rest, at rest: paused between two calls, filed and waiting for room to start, its answer sent, called off, or a state the engine
 * does not know.
 */
const atRest = (s: StepState) => s === 'paused' || s === 'queued' || s === 'answer-sent' || s === 'cancelled' || s === 'unknown';

/** A join not passed, a part of which needs a person. */
const partNeeds = (s: StepState, asks: boolean) => s === 'waiting' && asks;

const stepMarkSpec = spec<(state: StepState, waits: boolean, nothing: boolean, asks: boolean) => StepMark>({
  ensures: {
    aliveExactlyWhileWorkMoves: {
      description: 'A step is drawn alive exactly while its session or a command of its check runs on this machine',
      condition: ({ input: [state], output }) => (output === 'alive') === moving(state),
    },
    halfExactlyWhileItWaitsOnACondition: {
      description: 'A step is drawn half filled exactly while its check waits on a condition another writes',
      condition: ({ input: [state], output }) => (output === 'half') === onACondition(state),
    },
    yoursExactlyWhenItWaitsOnAPerson: {
      description: 'A step is drawn yours exactly when it waits on a person, or is a join a part of which needs one',
      condition: ({ input: [state, , , asks], output }) => (output === 'yours') === (onAPerson(state) || partNeeds(state, asks)),
    },
    failureExactlyWhenItFailed: {
      description: 'A step is drawn as a failure exactly when it failed, and nothing else is',
      condition: ({ input: [state], output }) => (output === 'failure') === failedState(state),
    },
    doneExactlyWhenDone: {
      description: 'A step is drawn done exactly when its check verified it, its own word says so, or its node sent something',
      condition: ({ input: [state, , nothing], output }) => (output === 'done') === doneState(state, nothing),
    },
    cornersExactlyWhereNotStartedAndWaitingNow: {
      description:
        'A step is drawn by its four corners exactly where it has not started, waits on something now and no part needs a person',
      condition: ({ input: [state, waits, , asks], output }) =>
        (output === 'waits') === (notStarted(state) && waits && !partNeeds(state, asks)),
    },
    hollowExactlyWhereNotStartedAndOnlyItsTurn: {
      description: 'A step is drawn hollow exactly where it has not started, only waits its turn and no part needs a person',
      condition: ({ input: [state, waits, , asks], output }) =>
        (output === 'todo') === (notStarted(state) && !waits && !partNeeds(state, asks)),
    },
    offExactlyWhenNothingHappened: {
      description: 'A node is drawn off exactly when its route passed it by, it was omitted, or it ran and did nothing, its list empty',
      condition: ({ input: [state, , nothing], output }) => (output === 'off') === (passedBy(state) || sentNone(state, nothing)),
    },
    restExactlyForTheRest: {
      description: 'A step paused, queued for room, whose answer is sent, called off or unknown is drawn at rest, and no other is',
      condition: ({ input: [state], output }) => (output === 'rest') === atRest(state),
    },
  },
});
export type StepMarkOf = Implementation<typeof stepMarkSpec>;
