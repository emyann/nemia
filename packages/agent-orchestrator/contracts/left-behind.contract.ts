/**
 * What the daemon's sweep does with one process of this user, read against one run (agent-orchestrator,
 * src/forget/prune/prune.ts, `leftBehindOf`): a backstop behind the runtime, which ends a session's scope with the session. A
 * process that descends from one of the run's sessions — its environment names the run's own files, as every session's does — is the
 * run's, and once the run is finished nothing of it may run on: it is ended. A process of no session of the run's (a person's shell, an
 * editor, another run's) is never ended, nor is the daemon's own. What works in a run's worktree is another question (`worksIn`).
 * A run not finished is none of the sweep's: its sessions may be at work.
 * The laws speak of the verdict, never of how the process is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One process as the sweep read it: whether it is the daemon's own, and the run its environment names if any. */
export type LeftProcess = { readonly own: boolean; readonly runOf: string | undefined };

/** One run as the sweep reads it: its id, and whether it is finished and at rest. */
export type SweptRun = { readonly id: string; readonly finished: boolean };

/** What the sweep does with a process: ends it, or nothing. */
export type LeftVerdict = 'end' | 'none';

const leftBehindSpec = spec<(p: LeftProcess, run: SweptRun) => LeftVerdict>({
  requires: ({ input: [, run] }) => run.id !== '',
  ensures: {
    theDaemonIsNone: {
      description: "The daemon's own process is never ended",
      condition: ({ input: [p], output }) => (p.own ? output === 'none' : true),
    },
    anUnfinishedRunIsNone: {
      description: 'A run not finished and at rest is none of the sweep: its sessions may be at work',
      condition: ({ input: [, run], output }) => (!run.finished ? output === 'none' : true),
    },
    onlyTheRunsOwnEnd: {
      description: "Only a process the run's sessions started is ever ended: a person's shell or another run's process never is",
      condition: ({ input: [p, run], output }) => (output === 'end' ? p.runOf === run.id : true),
    },
    theRunsOwnEnd: {
      description: "A process a finished run's session started is ended, wherever it runs: nothing a session started outlives its run",
      condition: ({ input: [p, run], output }) => (!p.own && run.finished && p.runOf === run.id ? output === 'end' : true),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type LeftBehindOf = Implementation<typeof leftBehindSpec>;
