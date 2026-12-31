/**
 * What a step's session is mounted of the paths its workspace needs besides itself (agent-orchestrator, src/filed/beside/beside.ts): the
 * place that made the workspace says which (its `beside` verb), and the filing gives each to the system that runs the session and not to
 * the harness (`backendOnly`), since the programs the session starts need it and no rule of the harness's is about it.
 *
 * What it is given (`BesideGiven`): the paths the place answered, each absolute and once; the paths the session is mounted already, whose
 * own mode stands; and whether the step's fence writes anything (not `writesNothing`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One path a workspace needs besides itself, a folder or a file, and what its own programs do there. `from` is where this machine has it,
 * where that is not `path`: the session then finds at `path` what lies at `from`. Absent: the two are one path.
 */
export type Beside = { readonly path: string; readonly access: 'read' | 'write'; readonly from?: string | undefined };

/** A mount the backend alone is given, as the runtime's task takes it. */
export type BesideMount = {
  readonly path: string;
  readonly readOnly: boolean;
  readonly backendOnly: true;
  readonly from?: string | undefined;
};

/** What the filing knows when it mounts what a workspace needs besides itself. */
export type BesideGiven = {
  readonly beside: readonly Beside[];
  /** The paths the session is filed with already, each with a mode of its own. */
  readonly mounted: readonly string[];
  /** Whether the step's fence writes anything. */
  readonly writes: boolean;
};

/** Whether the session writes `b`: its workspace's programs do, and the step's fence writes. */
const written = (g: BesideGiven, b: Beside) => b.access === 'write' && g.writes;

/** Whether `mounts` gives `path` at the mode `readOnly`. */
const gives = (mounts: readonly BesideMount[], path: string, readOnly: boolean) =>
  mounts.some((m) => m.path === path && m.readOnly === readOnly);

const besideMountsSpec = spec<(given: BesideGiven) => readonly BesideMount[]>({
  /** The place answers each path absolute, and once. */
  requires: ({ input: [g] }) =>
    g.beside.every((b) => b.path.startsWith('/')) && g.beside.every((b, i) => g.beside.findIndex((c) => c.path === b.path) === i),
  ensures: {
    writtenByAStepThatWrites: {
      description: "What the workspace's programs write is writable to a step whose fence writes",
      condition: ({ input: [g], output }) =>
        g.beside.every((b) => g.mounted.includes(b.path) || !written(g, b) || gives(output, b.path, false)),
    },
    readOtherwise: {
      description: 'What they only read is read-only to every step, and all of it is read-only to a step whose fence writes nothing',
      condition: ({ input: [g], output }) =>
        g.beside.every((b) => g.mounted.includes(b.path) || written(g, b) || gives(output, b.path, true)),
    },
    nothingElse: {
      description: 'Nothing is mounted that the place did not name, and a path mounted already keeps its own mode',
      condition: ({ input: [g], output }) => output.every((m) => g.beside.some((b) => b.path === m.path) && !g.mounted.includes(m.path)),
    },
    fromWhereThePlaceSaid: {
      description: 'What the session finds at a path is what the place said lies there, and never another folder of the machine',
      condition: ({ input: [g], output }) => output.every((m) => g.beside.some((b) => b.path === m.path && b.from === m.from)),
    },
    eachOnce: {
      description: 'A path is mounted once, since the runtime refuses a task that names one twice',
      condition: ({ output }) => output.every((m, i) => output.findIndex((n) => n.path === m.path) === i),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type BesideMounts = Implementation<typeof besideMountsSpec>;
