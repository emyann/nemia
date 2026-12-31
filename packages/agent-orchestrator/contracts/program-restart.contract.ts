/**
 * What starting a factory's program again does to its task (agent-orchestrator, src/program/program.ts, `programRestart`), as `kubectl
 * rollout restart` does of a Deployment that keeps one Pod (`strategy: Recreate`): the live task is asked to stop, and the programs'
 * controller files it again once it has ended (`programs-kept.contract.ts`), so no two processes of it write one state folder; a task that
 * is over and that nobody asked to stop is forgotten, which lets the controller file it. Nothing is written beside the engine's own record
 * of the task, so a daemon that restarts in between goes on from it.
 *
 * A program that runs and names a key of a Secret with no value now would stop and not start: it is refused, and goes on running.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The task that serves the program: whether the engine holds one, whether it settled, whether a stop was asked of it, and whether a key the
 * program names has no value now.
 */
export type RestartAsked = {
  readonly filed: boolean;
  readonly settled: boolean;
  readonly stopRequested: boolean;
  readonly awaits: boolean;
};

/**
 * What is done: the task is asked to stop (`Stop`), or forgotten (`Forget`); nothing, where the program is to start already or waits for
 * what its status says (`Nothing`); or it is refused, for a key with no value (`SecretAwaited`).
 */
export type ProgramRestart = 'Stop' | 'Forget' | 'Nothing' | 'SecretAwaited';

/** Whether a process of the program runs, or will, and nobody asked it to stop. */
const live = (a: RestartAsked) => a.filed && !a.settled && !a.stopRequested;

/** Whether the task is over and the controller leaves it so. */
const down = (a: RestartAsked) => a.filed && a.settled && !a.stopRequested;

const programRestartSpec = spec<(asked: RestartAsked) => ProgramRestart>({
  ensures: {
    stopsWhatRuns: {
      description: 'The task is asked to stop exactly where it is live and can start again, so it is never asked twice',
      condition: ({ input: [a], output }) => (output === 'Stop') === (live(a) && !a.awaits),
    },
    neverStopsWhatCouldNotStart: {
      description: 'A live program is refused exactly where a key it names has no value, so asking never takes down one that runs',
      condition: ({ input: [a], output }) => (output === 'SecretAwaited') === (live(a) && a.awaits),
    },
    forgetsOnlyWhatIsDown: {
      description: 'The task is forgotten exactly where it is over, nobody asked it to stop and its values are set, never while it runs',
      condition: ({ input: [a], output }) => (output === 'Forget') === (down(a) && !a.awaits),
    },
  },
});

/** `programRestart`'s type, which `src/program/program.ts` takes. */
export type ProgramRestartOf = Implementation<typeof programRestartSpec>;
