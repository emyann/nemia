/**
 * Which bubblewrap walls this machine's sessions (agent-runtime, src/harness/wall-backend.ts, `bwrapOf`): the machine's own, found on
 * PATH, or the copy the release carries. The machine's runs first: its distribution mends it, and Ubuntu's AppArmor profile names it by
 * its path. It is chosen by being there, never by whether it works: the machine's own that fails is said to the person, with what mends
 * it, and not passed over in silence. The probe runs the program this names, and each session runs the program the probe ran. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whose bubblewrap it is: the machine's own package, or the copy inside the release. */
export type BwrapFrom = 'machine' | 'release';

/** The bubblewrap to run: whose it is, and its absolute path. */
export type Bwrap = { readonly from: BwrapFrom; readonly path: string };

/** Whether `p` names one file wherever it is read from: a relative `PATH` entry names another in each folder. */
const isAbsolute = (p: string | undefined) => p !== undefined && p.startsWith('/');

const bwrapOfSpec = spec<(onPath: string | undefined, carried: string | undefined) => Bwrap | undefined>({
  requires: ({ input: [, carried] }) => carried === undefined || carried.startsWith('/'),
  ensures: {
    theMachinesOwnRunsFirst: {
      description: "A bubblewrap the machine's PATH finds by an absolute path is the one that runs, whatever the release carries",
      condition: ({ input: [onPath], output }) => !isAbsolute(onPath) || (output?.from === 'machine' && output.path === onPath),
    },
    theReleasesWhereTheMachineHasNone: {
      description: 'Where the machine has none, or one only a relative PATH entry finds, the copy the release carries runs',
      condition: ({ input: [onPath, carried], output }) =>
        isAbsolute(onPath) || carried === undefined || (output?.from === 'release' && output.path === carried),
    },
    noneWhereNeitherIs: {
      description: 'Where the machine has none and the release carries none, as in a checkout, there is none to run',
      condition: ({ input: [onPath, carried], output }) => isAbsolute(onPath) || carried !== undefined || output === undefined,
    },
  },
});

/** `bwrapOf`'s type, which src/harness/wall-backend.ts takes: it then imports nothing of tsverify. */
export type BwrapOf = Implementation<typeof bwrapOfSpec>;
