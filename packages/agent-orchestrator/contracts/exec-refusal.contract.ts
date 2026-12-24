/**
 * Whether a command asked to run in a folder of a run is run (agent-orchestrator, src/exec/exec.ts; no code yet): `nemia exec`, `kubectl
 * exec`'s word, one shell line run as a task of the engine behind the wall a run's checks run behind, with no sign-in. A program of a
 * factory runs on the host with one, and hands over so what it must not run itself: a line that runs code of a run's branch.
 *
 * What it is given is wide for whoever is walled already (a folder of the run, written, and what the folder's repository keeps beside
 * it), so no session, check or command of a run may ask for one: a person may, and a program of the run's own factory.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where a command is asked to run, every path absolute and resolved, no slash at its end.
 */
export type ExecFolder = {
  /** The folder the command is asked to run in. */
  readonly dir: string;
  /** The checkout of the run's repository. */
  readonly repo: string;
  /** The root of the repository `dir` is in, as the run's place answers it; null for a folder in none. */
  readonly root: string | null;
  /** The folder the store keeps every run's worktrees under. */
  readonly worktrees: string;
  /** The folder this run's worktrees are under, inside `worktrees`. */
  readonly own: string;
};

/** Whether `p` lies inside the folder `folder`. */
const inside = (folder: string, p: string) => p.startsWith(folder + '/');

const execReachesSpec = spec<(at: ExecFolder) => boolean>({
  requires: ({ input: [at] }) => inside(at.worktrees, at.own) && at.repo !== at.worktrees && !inside(at.worktrees, at.repo),
  ensures: {
    neverAnotherRunsWorktree: {
      description: 'A folder the store keeps for another run is never reached, whatever its git folder says it is',
      condition: ({ input: [at], output }) => !output || !inside(at.worktrees, at.dir) || inside(at.own, at.dir),
    },
    neverAnotherRepository: {
      description: "A folder that is not in the run's repository is never reached",
      condition: ({ input: [at], output }) => !output || at.root === at.repo,
    },
    theRunsOwnAre: {
      description: "The repository's checkout, a worktree of the run's own and one a program cut elsewhere of the repository are reached",
      condition: ({ input: [at], output }) => output || at.root !== at.repo || (inside(at.worktrees, at.dir) && !inside(at.own, at.dir)),
    },
  },
});

/** The type of the folder's judgement, which the code takes. */
export type ExecReaches = Implementation<typeof execReachesSpec>;

/** Who asks: a person, a program a factory declares, or anything else that holds a token (a session, its check, a command node). */
export type ExecAsker = 'person' | 'program' | 'other';

/** What is known when a command is asked. */
export type ExecAsked = {
  readonly asker: ExecAsker;
  /** For a program, whether the run is of the factory that declares it. */
  readonly ownFactory: boolean;
  /** Whether the folder is one the run reaches (`execReaches`). */
  readonly reached: boolean;
  /** Whether a command asked before is still at work in the folder, queued or running. */
  readonly busy: boolean;
  /** Whether the store is paused, so nothing it files would start. */
  readonly paused: boolean;
};

/** Why a command is not run: the caller may not ask, the folder is not the run's, one is at work there, or the store is paused. */
export type ExecRefusal = 'NotAllowed' | 'OutsideRun' | 'Busy' | 'Paused';

/** Whether who asks may ask for a command in this run at all. */
const mayAsk = (a: ExecAsked) => a.asker === 'person' || (a.asker === 'program' && a.ownFactory);

const execRefusalSpec = spec<(asked: ExecAsked) => ExecRefusal | null>({
  ensures: {
    onlyAPersonOrTheFactorysProgram: {
      description: "A command is refused as not allowed exactly to whoever is neither a person nor a program of the run's own factory",
      condition: ({ input: [a], output }) => (output === 'NotAllowed') === !mayAsk(a),
    },
    onlyInTheRunsFolders: {
      description: 'Of those who may ask, one that names a folder the run does not reach is told so, before anything of the store',
      condition: ({ input: [a], output }) => (output === 'OutsideRun') === (mayAsk(a) && !a.reached),
    },
    oneAtATimeInAFolder: {
      description: 'A second command is refused in a folder where one is at work, so no two write one tree',
      condition: ({ input: [a], output }) => (output === 'Busy') === (mayAsk(a) && a.reached && a.busy),
    },
    nothingOnAPausedStore: {
      description: 'A command is refused while the store is paused, so its caller never waits on one that cannot start',
      condition: ({ input: [a], output }) => (output === 'Paused') === (mayAsk(a) && a.reached && !a.busy && a.paused),
    },
  },
});

/** The type of the refusal, which the code takes. */
export type ExecRefused = Implementation<typeof execRefusalSpec>;
