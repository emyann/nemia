/**
 * What a command asked in a run's folder is told next, each time its task is read (agent-orchestrator, src/exec/exec.ts, `execNext`; no
 * code yet): `nemia exec` follows it to its end, and a caller that cannot wait for the machine's room for ever gives it a bound to start
 * in (`--start-timeout`), past which it is taken back and the caller is told it was never admitted.
 *
 * Taking it back is asked of the engine and takes a pass, in which the engine may still admit it: so what the caller is told is read off
 * the settled task alone, and never while the task could yet write the folder, which the caller may change once it is told.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A command's task as one read finds it, and what its follower did already. */
export type ExecSeen = {
  /** Whether the task is settled: nothing of it runs, and nothing will. */
  readonly settled: boolean;
  /** Whether it was ever started: it has an attempt, whatever came of it. */
  readonly started: boolean;
  /** Whether the follower asked the engine to stop it, for not having started in its bound. */
  readonly givenUp: boolean;
  /** How long since it was filed, in ms. */
  readonly waitedMs: number;
  /** The most it may wait to start, in ms, or null where its caller gave no bound. */
  readonly startWithinMs: number | null;
};

/**
 * What the follower does: reads it again later (`follow`), asks the engine to stop it (`giveUp`), tells its caller it was never admitted
 * (`notAdmitted`), or tells how it ended (`ended`).
 */
export type ExecNext = 'follow' | 'giveUp' | 'notAdmitted' | 'ended';

/** Whether it has waited its whole bound and was never started. */
const outOfTime = (s: ExecSeen) => !s.started && s.startWithinMs !== null && s.waitedMs >= s.startWithinMs;

const execNextSpec = spec<(seen: ExecSeen) => ExecNext>({
  requires: ({ input: [s] }) => s.waitedMs >= 0 && (s.startWithinMs === null || s.startWithinMs > 0),
  ensures: {
    toldOnlyOnceNothingCanRun: {
      description: 'The caller is told the command is over exactly once its task is settled, so nothing of it writes the folder after',
      condition: ({ input: [s], output }) => (output === 'ended' || output === 'notAdmitted') === s.settled,
    },
    notAdmittedMeansItNeverRan: {
      description: 'A settled command is told as never admitted exactly where it was given up on and never started',
      condition: ({ input: [s], output }) => !s.settled || (output === 'notAdmitted') === (s.givenUp && !s.started),
    },
    givenUpOnceItsBoundIsOut: {
      description:
        'A command at the engine is given up on exactly where it never started, its whole bound is out, and it was not given up on before',
      condition: ({ input: [s], output }) => (output === 'giveUp') === (!s.settled && !s.givenUp && outOfTime(s)),
    },
  },
});

/** The function's type, which the code takes. */
export type ExecNextOf = Implementation<typeof execNextSpec>;
