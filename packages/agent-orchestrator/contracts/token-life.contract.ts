/**
 * Where a session token stands in its life (agent-orchestrator, src/token/token.ts, `tokenLife`), from what its run's record and the
 * engine say of the session it was minted for. One judgement with two readers: a request (`liveSession`, src/token/caller.verb.ts), which
 * takes the token's agent only while it is `live`, and the token sweep (src/token/sweep.verb.ts), which deletes its record only once it
 * has `ended`, so no record is deleted that a session could still present. A token is minted before its task is filed, and its run's
 * record names that task as its step's current one only after the pass that filed it is written: a token neither live nor ended is
 * `pending`, refused by a request and kept by the sweep. What ends a token for good: its task has settled, which is final (a later try,
 * round or keeper session is filed under another task, with a token of its own); its run's record is gone (forgotten); or its run was
 * called off, which files nothing more. Pure: the reads are the callers'.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What the run's record says of the token's session: `none`, a token that names no run (Nemia's keeper session, a factory's program);
 * `gone`, a run the store no longer holds a record of; `cancelled`, a run called off; `open`, any other run, and whether the token's task
 * is its step's current task or one of the step's current check tasks (`current`: false where the record has no such step yet).
 */
export type TokenRun =
  | { readonly kind: 'none' }
  | { readonly kind: 'gone' }
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'open'; readonly current: boolean };

/**
 * What the engine says of the token's task: whether it was filed (its journal holds a filing), and whether it has settled (it ran to an
 * outcome, and will not run again).
 */
export type TokenTask = { readonly filed: boolean; readonly settled: boolean };

/**
 * Where a token stands: `live`, its session may present it now; `pending`, not now, but its session may yet (its task not filed yet, or
 * its run's record not yet naming it); `ended`, never again, so its record may be deleted.
 */
export type TokenLife = 'live' | 'pending' | 'ended';

/** Whether the run's record lets the token's session be the live one: no run, or an open run whose current task is the token's. */
const runLets = (run: TokenRun) => run.kind === 'none' || (run.kind === 'open' && run.current);

/** Whether the run's record says the token can never be live again: the run is gone, or called off. */
const runEnds = (run: TokenRun) => run.kind === 'gone' || run.kind === 'cancelled';

const tokenLifeSpec = spec<(run: TokenRun, task: TokenTask) => TokenLife>({
  requires: ({ input: [, task] }) => task.filed || !task.settled,
  ensures: {
    liveExactlyWhileItsTaskRunsAsCurrent: {
      description:
        "A token is live exactly while its task is filed and not settled and its run lets it be: no run, or an open run whose step's current task (or current check) is the token's",
      condition: ({ input: [run, task], output }) => (output === 'live') === (task.filed && !task.settled && runLets(run)),
    },
    aSettledTaskEndsItsToken: {
      description: 'A token whose task has settled has ended, whatever its run says: a settled task never runs again',
      condition: ({ input: [, task], output }) => !task.settled || output === 'ended',
    },
    aRunGoneOrCalledOffEndsItsToken: {
      description: 'A token whose run is gone from the store, or was called off, has ended, whether or not its task was filed',
      condition: ({ input: [run], output }) => !runEnds(run) || output === 'ended',
    },
    endedOnlyWhenItCanNeverBeLiveAgain: {
      description:
        'A token has ended only when its task has settled or its run is gone or called off: one whose task is not yet filed, or not yet named by its run, is kept',
      condition: ({ input: [run, task], output }) => output !== 'ended' || task.settled || runEnds(run),
    },
  },
});

/** `tokenLife`'s type, which `src/token/token.ts` takes: where a session token stands, for a request and for the sweep. */
export type TokenLifeOf = Implementation<typeof tokenLifeSpec>;
