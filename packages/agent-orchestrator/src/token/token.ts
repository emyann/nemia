/**
 * Who calls the api (`callerOf`), from the token a request presents and what its route needs of one (`TokenNeed`): none, where the route
 * needs none (an in-process program, which presents none), is the user `owner` under no token's name, and refused `token-required` where
 * it needs one; a standing token that has not expired is the user it signs in, under the token's name, whatever the route needs (what
 * that user may do is the bindings' that name it); one the store never minted is refused `unknown-token`; one that has expired,
 * `token-expired`; a session's, to a route that needs a standing one, `user-token-required`; one whose session's try is no longer the
 * live one `session-ended`; and a live one its agent in its factory, run and step. Pure: the store's reads of the records and the judge
 * of liveness are `caller.verb.ts`'s, afresh on each request.
 */
import { OWNER_USER } from 'objects';
import type { CallerOfToken, TokenExpired } from '../../contracts/session-caller.contract.ts';
import type { TokenLife, TokenLifeOf, TokenRun, TokenTask } from '../../contracts/token-life.contract.ts';
import { checkTasksOf, type Run } from '../record/record.ts';

export type { TokenNeed } from '../../contracts/session-caller.contract.ts';

export type { TokenLife, TokenLifeOf, TokenRun, TokenTask };

export type { CallerOf, StandingRecord, TokenRecord, TokenSubject } from '../../contracts/session-caller.contract.ts';

/**
 * Whether a standing token whose expiry is `expiresAt` (milliseconds since 1970; null: it never expires) has expired at `now`: the one
 * judge of the 401 and of the list's `expired`. Fails closed: an expiry that does not read (NaN) has expired.
 * @param expiresAt When the token expires, in milliseconds; null where it never does.
 * @param now The time of the request, in milliseconds.
 */
export const tokenExpired: TokenExpired = (expiresAt, now) => !(expiresAt === null || expiresAt > now);

/**
 * The caller a request is, from whether it presented a token, what its route needs of one, the standing record the store keeps of it
 * (null: none), the record the store keeps of it as a session's (null: none) and whether that session's try is live.
 * @param presented Whether the request presented a token.
 * @param need What the request's route needs of a token.
 * @param standing The standing record the store keeps of the token; null: none.
 * @param record The record the store keeps of the token as a session's; null: none.
 * @param live Whether that session's try is live.
 * @param now The time of the request, in milliseconds.
 */
export const callerOf: CallerOfToken = (presented, need, standing, record, live, now) => {
  if (!presented) return need === 'none' ? { kind: 'user', name: OWNER_USER, token: null } : { kind: 'refused', reason: 'token-required' };
  if (standing !== null) {
    if (tokenExpired(standing.expiresAt, now)) return { kind: 'refused', reason: 'token-expired' };
    return { kind: 'user', name: standing.user, token: standing.name };
  }
  if (record === null) return { kind: 'refused', reason: 'unknown-token' };
  if (need === 'standing') return { kind: 'refused', reason: 'user-token-required' };
  if (!live) return { kind: 'refused', reason: 'session-ended' };
  return {
    kind: 'agent',
    agent: record.agent,
    holds: record.holds,
    factory: record.factory,
    run: record.run,
    workflow: record.workflow,
    step: record.step,
    asks: record.asks,
  };
};

/**
 * Where a session token stands (`live`, `pending`, `ended`), from what its run's record and the engine say of its session: the one
 * judgement a request (`liveSession`) and the token sweep share, proved by `contracts/token-life.contract.ts`.
 * @param run What the token's run's record says of the session.
 * @param task What the engine says of the session's task.
 */
export const tokenLife: TokenLifeOf = (run, task) => {
  if (task.settled || run.kind === 'gone' || run.kind === 'cancelled') return 'ended';
  if (task.filed && (run.kind === 'none' || (run.kind === 'open' && run.current))) return 'live';
  return 'pending';
};

/**
 * What a run's record says of the session a token was minted for: no run, a run the store holds no record of (`undefined`), a run called
 * off, or an open run, and whether the token's task is its step's current task or one of the step's current check tasks.
 * @param record The token's record: its run, its step and its task.
 * @param run The run's record, undefined where the store holds none.
 */
export const tokenRunOf = (
  record: { readonly run: string | null; readonly step: string | null; readonly task: string },
  run: Run | undefined,
) => {
  if (record.run === null) return { kind: 'none' } satisfies TokenRun as TokenRun;
  if (run === undefined) return { kind: 'gone' } satisfies TokenRun as TokenRun;
  if (run.cancelledAt !== undefined) return { kind: 'cancelled' } satisfies TokenRun as TokenRun;
  const step = record.step === null ? undefined : run.steps[record.step];
  const checks = step?.check ? checkTasksOf(step.check).map(([, id]) => id) : [];
  return {
    kind: 'open',
    current: step !== undefined && (step.taskId === record.task || checks.includes(record.task)),
  } satisfies TokenRun as TokenRun;
};

/**
 * What the engine's state of a task says of it, as the token judgement reads it: filed once its journal holds a filing, settled once it
 * ran to an outcome.
 * @param state The task's state as the engine's view answers it.
 */
export const tokenTaskOf = (state: { readonly filedAt?: string | undefined; readonly settled?: string | null | undefined }) => {
  const settled = Boolean(state.settled);
  return { filed: Boolean(state.filedAt) || settled, settled } satisfies TokenTask as TokenTask;
};
