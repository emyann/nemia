/**
 * The folders a command the run files beside a step is given beyond its workspace (agent-orchestrator,
 * src/check/check-mounts/check-mounts.ts): a step's check, a command node and a script condition, each a task of the runtime's command
 * harness, which a wall starts with its working directory and its mounts alone. What its environment names (`checkEnvOf`) must be there:
 * the artifacts folder it writes, and the files it only reads. Then what its step was given, at the same mode, so a check judges the work
 * where the work was done.
 *
 * The runtime refuses a task that mounts a path twice (`mountsRefusalOf`), and the working directory is written without a mount, which a
 * read-only mount of the same path would take back.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One folder or file a check is given, at its mode, as the runtime takes it; `from` is where this machine has it, if not at `path`. */
export type CheckMount = { path: string; readOnly: boolean; from?: string | undefined };

/** What a check is given, every path absolute and resolved. */
export type CheckMountsGiven = {
  /** The workspace the check judges, its working directory: written, and never a mount. */
  readonly workspace: string;
  /** The step's artifacts folder (`WF_ARTIFACTS`), where the check leaves its files. */
  readonly files: string;
  /** What the check only reads, by the variables that name them: the closeout's file and the frozen workflow and carried files. */
  readonly reads: readonly string[];
  /** What its step was given beyond the workspace: the run's mounts, the factory's volumes and the folder its place shares. */
  readonly granted: readonly CheckMount[];
};

/** Every path of a list of mounts, once: what `checkMounts` leans on to mount no path twice and lose none. */
const mountsOnceSpec = spec<(mounts: readonly CheckMount[]) => CheckMount[]>({
  open: ['output'],
  ensures: {
    everyPathKept: {
      description: 'Each path of the list is still mounted',
      condition: ({ input: [mounts], output }) => mounts.every((m) => output.some((o) => o.path === m.path)),
    },
    noneMadeUp: {
      description: 'Nothing is mounted that the list did not give at that mode',
      condition: ({ input: [mounts], output }) => output.every((o) => mounts.some((m) => m.path === o.path && m.readOnly === o.readOnly)),
    },
    onceEach: {
      description: 'No path is mounted twice',
      condition: ({ output }) => output.every((m, i) => output.every((o, j) => i === j || o.path !== m.path)),
    },
  },
});

/** The type of the list with each path once, which `checkMounts` leans on (`mountsOnce`). */
export type MountsOnce = Implementation<typeof mountsOnceSpec>;

/** Whether `p` is one of the check's own: its artifacts folder, or a file or folder it only reads. */
const own = (g: CheckMountsGiven, p: string) => p === g.files || g.reads.includes(p);

/** The workspace, the artifacts folder and what is only read are apart: the store keeps each in a folder of its own. */
const apart = (g: CheckMountsGiven) => g.files !== g.workspace && !g.reads.includes(g.files) && !g.reads.includes(g.workspace);

const checkMountsSpec = spec<(given: CheckMountsGiven) => CheckMount[]>({
  requires: ({ input: [g] }) => apart(g),
  open: ['output'],
  ensures: {
    itsArtifactsWritten: {
      description: "A check writes its step's artifacts folder",
      condition: ({ input: [g], output }) => output.some((m) => m.path === g.files && !m.readOnly),
    },
    whatItReadsIsThere: {
      description: 'The closeout and the frozen files a check is told of are mounted',
      condition: ({ input: [g], output }) => g.reads.every((p) => output.some((m) => m.path === p)),
    },
    whatItReadsIsNeverWritten: {
      description: 'No check may write the closeout or the frozen files, whatever its step was given',
      condition: ({ input: [g], output }) => output.every((m) => !g.reads.includes(m.path) || m.readOnly),
    },
    whatItsStepWasGiven: {
      description: 'Each folder its step was given is mounted too, but the workspace, which is its working directory',
      condition: ({ input: [g], output }) => g.granted.every((m) => m.path === g.workspace || output.some((o) => o.path === m.path)),
    },
    noWiderThanItsStep: {
      description:
        "A folder that is not the check's own is mounted only as its step was given it: never one it was not, nor at another mode",
      condition: ({ input: [g], output }) =>
        output.every((o) => own(g, o.path) || g.granted.some((m) => m.path === o.path && m.readOnly === o.readOnly)),
    },
    neverTheWorkspace: {
      description: 'The workspace is never a mount: a read-only one would take back the writes a check makes there',
      condition: ({ input: [g], output }) => output.every((m) => m.path !== g.workspace),
    },
    eachPathOnce: {
      description: 'No path is mounted twice, which the runtime refuses',
      condition: ({ output }) => output.every((m, i) => output.findIndex((o) => o.path === m.path) === i),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type CheckMounts = Implementation<typeof checkMountsSpec>;
