/**
 * A session's end, heard at once (agent-runtime): what the engine reads of a wake, the one line a detached worker sends on the engine's
 * socket once it has written its run's end (`taskOfWake`, src/harness/detached/wake.ts), and whether the look at the live sessions
 * finds one of them ended (`sessionEnded`, src/core/engine/look.ts). Neither decides anything of a task: a wake and a look only say
 * which task the next pass has an end to take, and the run file stays the record. The laws speak of the wire's words and of a session's
 * state as its harness says it, never of how the functions are written.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { SessionState } from '../src/core/session.ts';

/** What every session name begins with: the engine's join key (`nameFor`, src/core/name.ts), `ae/<task id>/<attempt>`. */
const PREFIX = 'ae/';

/**
 * What follows the task id's `/` in a name: an attempt's number, taken as a non-empty text with no `/`. The verifier reads no digit
 * test, and a wake that names a task wakes nothing worse.
 */
const isAttemptNumber = (text: string) => text.length > 0 && !text.includes('/');

/** What follows the prefix: the task's id, a `/`, and the attempt. */
const restOf = (line: string) => line.slice(PREFIX.length);

/** The task's id `line` names, after the prefix and before its first `/`. */
const taskPart = (line: string) => restOf(line).slice(0, restOf(line).indexOf('/'));

/** The attempt `line` names, after the first `/` that follows the prefix. */
const attemptPart = (line: string) => restOf(line).slice(restOf(line).indexOf('/')).slice(1);

/**
 * Whether `line` is a session name, as the engine names one: the prefix, a task id that is not empty and holds no `/` (no task id
 * can, `taskIdRefusal`), a `/`, and an attempt's number.
 */
const isSessionName = (line: string) => line.startsWith(PREFIX) && restOf(line).indexOf('/') > 0 && isAttemptNumber(attemptPart(line));

const taskOfWakeSpec = spec<(line: string) => string | undefined>({
  ensures: {
    aSessionNameNamesItsTask: {
      description: 'A line that is a session name, ae/<task id>/<attempt>, names the task whose session it is',
      condition: ({ input: [line], output }) => (isSessionName(line) ? output === taskPart(line) : true),
    },
    anythingElseNamesNoTask: {
      description: 'A line that is no session name names no task: a stray write on the socket wakes nobody, and is never taken for a task',
      condition: ({ input: [line], output }) => (isSessionName(line) ? true : output === undefined),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type TaskOfWake = Implementation<typeof taskOfWakeSpec>;

/** A session its harness still holds: at work, or waiting on a person (A2A's `submitted`, `working`, `input-required`, `auth-required`). */
const isLive = (state: SessionState) =>
  state === 'submitted' || state === 'working' || state === 'input-required' || state === 'auth-required';

const sessionEndedSpec = spec<(state: SessionState | undefined, unread: boolean) => boolean>({
  ensures: {
    anUnreadSessionHasNotEnded: {
      description: 'A session the look could not read this time has not ended: a look that failed is no absence',
      condition: ({ input: [, unread], output }) => (unread ? output === false : true),
    },
    aSessionGoneHasEnded: {
      description: 'A session the look read and did not find has ended, for the pass to judge as it judges one gone',
      condition: ({ input: [state, unread], output }) => (!unread && state === undefined ? output === true : true),
    },
    aLiveSessionHasNotEnded: {
      description: 'A session at work or waiting on a person has not ended, whatever else the look found',
      condition: ({ input: [state], output }) => (state !== undefined && isLive(state) ? output === false : true),
    },
    aFinalStateIsAnEnd: {
      description: 'A session read as completed, failed, canceled or rejected has ended',
      condition: ({ input: [state, unread], output }) => (!unread && state !== undefined && !isLive(state) ? output === true : true),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type SessionEnded = Implementation<typeof sessionEndedSpec>;
