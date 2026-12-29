/**
 * The package of a local MCP server, installed once on the machine for every step that names it (agent-orchestrator,
 * src/factory/servers/local/install.ts): what the daemon's keeper does about one package at one version on a pass (`serverInstallMove`),
 * what a person is told of it (`serverInstallPhase`), and which of its programs a server starts (`packageProgram`).
 *
 * An install is written beside its place (`staged`) by a walled task of the engine and moved into place whole once that task succeeded,
 * so a package in place is a whole one, whatever was killed. The keeper reads the records, the disk and the engine afresh on every pass.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the disk holds of a package: nothing, a folder an install writes or wrote, or the package in its place. */
export type ServerPackageDisk = 'none' | 'staged' | 'installed';

/** Where the last install of a package stands, off the engine. */
export type ServerInstallTask = 'none' | 'atWork' | 'succeeded' | 'failed';

/** What the keeper read of one package at one version. */
export type ServerPackageSeen = {
  /** Whether a factory's record, or a library server a factory added, names it. */
  readonly named: boolean;
  /** Whether a session that has not ended was handed it. */
  readonly inUse: boolean;
  /** Whether no record has named it for longer than a pass takes to file what it read. */
  readonly unnamedLong: boolean;
  readonly disk: ServerPackageDisk;
  readonly task: ServerInstallTask;
  /** Whether the wait after the last failed install is over. */
  readonly retryDue: boolean;
};

/** What the keeper does: nothing, waits for an install at work, files one, puts a finished one in place, or removes the package. */
export type ServerInstallMove = 'rest' | 'wait' | 'install' | 'place' | 'remove';

/** Whether a finished install stands beside its place. */
const finished = (s: ServerPackageSeen) => s.disk === 'staged' && s.task === 'succeeded';

const serverInstallMoveSpec = spec<(seen: ServerPackageSeen) => ServerInstallMove>({
  ensures: {
    anInstallAtWorkIsLeftAlone: {
      description: 'While an install is at work the keeper only waits, and it waits for nothing else',
      condition: ({ input: [seen], output }) => (output === 'wait') === (seen.task === 'atWork'),
    },
    placedOnlyWhole: {
      description: 'A package is put in place exactly where a record names it and its install succeeded',
      condition: ({ input: [seen], output }) => (output === 'place') === (seen.named && finished(seen)),
    },
    installedWhereMissing: {
      description:
        'An install is filed exactly where a record names a package that is neither in place, nor finished, nor at work, once the wait after a failure is over',
      condition: ({ input: [seen], output }) =>
        (output === 'install') ===
        (seen.named &&
          seen.disk !== 'installed' &&
          !finished(seen) &&
          seen.task !== 'atWork' &&
          (seen.task !== 'failed' || seen.retryDue)),
    },
    removedOnceNobodyNeedsIt: {
      description: 'What the disk holds is removed exactly where no record has named it for long, no open session was handed it and no install is at work',
      condition: ({ input: [seen], output }) =>
        (output === 'remove') ===
        (!seen.named && seen.unnamedLong && !seen.inUse && seen.disk !== 'none' && seen.task !== 'atWork'),
    },
  },
});

/** `serverInstallMove`'s type, which the code takes. */
export type ServerInstallMoveOf = Implementation<typeof serverInstallMoveSpec>;

/** Where a local server stands before it can be started: `objects` holds the same words for the served status. */
export type ServerInstallPhase = 'installing' | 'installed' | 'failed';

/** What is read of a recorded server's package: the disk, its last install, and whether the package in place has its program. */
export type ServerInstallRead = {
  readonly disk: ServerPackageDisk;
  readonly task: ServerInstallTask;
  readonly program: boolean;
};

const serverInstallPhaseSpec = spec<(read: ServerInstallRead) => ServerInstallPhase>({
  ensures: {
    installedOnlyWhenItCanStart: {
      description: 'A server is installed exactly where its package is in place and has the program it starts',
      condition: ({ input: [read], output }) => (output === 'installed') === (read.disk === 'installed' && read.program),
    },
    failedWhenAPersonMustLook: {
      description: 'A server failed exactly where its package in place has no such program, or is not in place and its last install failed',
      condition: ({ input: [read], output }) =>
        (output === 'failed') === (read.disk === 'installed' ? !read.program : read.task === 'failed'),
    },
  },
});

/** `serverInstallPhase`'s type, which the code takes. */
export type ServerInstallPhaseOf = Implementation<typeof serverInstallPhaseSpec>;

/** A package's programs as its manifest names them, and what the record asks. */
export type PackagePrograms = {
  /** The names of its programs, in the manifest's order. */
  readonly programs: readonly string[];
  /** Whether every name starts the same file. */
  readonly aliases: boolean;
  /** The package's name without its scope. */
  readonly unscoped: string;
  /** The program the record names, or null where it leaves it to the package. */
  readonly asked: string | null;
};

/** The program a server starts, or why there is none: the package has none, not the one asked, or several and none by its name. */
export type PackageProgram = { readonly program: string } | { readonly refused: 'NoProgram' | 'NotThere' | 'Several' };

/** Whether the package leaves no choice: one program, or several names of one. */
const onlyOne = (p: PackagePrograms) => p.programs.length === 1 || (p.programs.length > 1 && p.aliases);

const packageProgramSpec = spec<(given: PackagePrograms) => PackageProgram>({
  ensures: {
    onlyItsOwn: {
      description: 'A server starts a program of its package and no other',
      condition: ({ input: [given], output }) => 'refused' in output || given.programs.includes(output.program),
    },
    noneIsSaid: {
      description: 'A package with no program is refused for that',
      condition: ({ input: [given], output }) => ('refused' in output && output.refused === 'NoProgram') === (given.programs.length === 0),
    },
    theOneAsked: {
      description: 'The program the record names is the one started, and a package that lacks it is refused for that',
      condition: ({ input: [given], output }) =>
        given.asked === null || given.programs.length === 0
          ? !('refused' in output && output.refused === 'NotThere')
          : given.programs.includes(given.asked)
            ? 'program' in output && output.program === given.asked
            : 'refused' in output && output.refused === 'NotThere',
    },
    theOnlyOne: {
      description: 'With none named, a package that leaves no choice starts its first program',
      condition: ({ input: [given], output }) =>
        given.asked !== null || !onlyOne(given) || ('program' in output && output.program === given.programs.at(0)),
    },
    elseTheOneOfItsName: {
      description: 'With none named and several to choose from, the one named as the package is started, and without one it is refused',
      condition: ({ input: [given], output }) =>
        given.asked !== null ||
        given.programs.length === 0 ||
        onlyOne(given) ||
        (given.programs.includes(given.unscoped)
          ? 'program' in output && output.program === given.unscoped
          : 'refused' in output && output.refused === 'Several'),
    },
  },
});

/** `packageProgram`'s type, which the code takes. */
export type PackageProgramOf = Implementation<typeof packageProgramSpec>;
