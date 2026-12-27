/**
 * Where the daemon's log is kept (agent-orchestrator, src/daemon/log.ts, `daemonLogPlace`), from what the daemon sees of its own output:
 * systemd's journal, under the unit it runs as; a file, the one launchd or a start on demand writes, or any the output was sent to; or
 * nowhere, for a daemon that prints to a terminal or a pipe. How it was started is never asked, since a unit installed on the machine says
 * nothing of a daemon started beside it: the output itself is compared, each file by its identity (`<device>:<inode>`). The journal is
 * named by `JOURNAL_STREAM`, which a process started from a service's session inherits while its own output goes elsewhere, so the variable
 * counts only where it is the identity of one of the process's two streams, as systemd says to read it. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A unit of systemd: its name with its suffix, and whether the user's own manager runs it rather than the machine's. */
export type LogUnit = { readonly name: string; readonly user: boolean };

/** A file the output may be, and its identity. */
export type LogFile = { readonly path: string; readonly id: string };

/**
 * What the daemon sees of its output: the identity of each of its streams, the one `JOURNAL_STREAM` gives (null where unset), the unit it
 * runs in (null where it runs in none), and the files that may be its log, each with its identity.
 */
export type DaemonOutput = {
  readonly stdout: string;
  readonly stderr: string;
  readonly journal: string | null;
  readonly unit: LogUnit | null;
  readonly files: readonly LogFile[];
};

/** Where the log is kept. */
export type DaemonLogPlace =
  | { readonly kind: 'journal'; readonly unit: LogUnit }
  | { readonly kind: 'file'; readonly file: LogFile }
  | { readonly kind: 'nowhere' };

/** Whether one of the streams goes to the journal. */
const toJournal = (seen: DaemonOutput) => seen.journal !== null && (seen.journal === seen.stdout || seen.journal === seen.stderr);

/** Whether the journal holds the log under a unit it can be read by. */
const inJournal = (seen: DaemonOutput) => toJournal(seen) && seen.unit !== null;

/** Whether one of the files is what stdout is written to. */
const inFile = (seen: DaemonOutput) => seen.files.some((file) => file.id === seen.stdout);

const daemonLogPlaceSpec = spec<(seen: DaemonOutput) => DaemonLogPlace>({
  ensures: {
    theJournalExactlyWhereAStreamGoesToIt: {
      description: 'The log is in the journal exactly where one of the daemon’s streams goes to it and the daemon runs in a unit',
      condition: ({ input: [seen], output }) => (output.kind === 'journal') === inJournal(seen),
    },
    theJournalIsReadByTheDaemonsOwnUnit: {
      description: 'A log in the journal is read by the unit the daemon runs in, of the manager that runs it',
      condition: ({ input: [seen], output }) =>
        output.kind !== 'journal' || (seen.unit !== null && output.unit.name === seen.unit.name && output.unit.user === seen.unit.user),
    },
    aFileExactlyWhereStdoutIsOne: {
      description: 'The log is in a file exactly where it is not in the journal and the daemon’s stdout is written to one of the files',
      condition: ({ input: [seen], output }) => (output.kind === 'file') === (!inJournal(seen) && inFile(seen)),
    },
    onlyTheFileStdoutIsWrittenTo: {
      description: 'No file is taken for the log but one the daemon’s stdout is written to, whatever other logs the machine keeps',
      condition: ({ input: [seen], output }) => output.kind !== 'file' || output.file.id === seen.stdout,
    },
    onlyAFileSeen: {
      description: 'The file answered is one of those that may be the log',
      condition: ({ input: [seen], output }) =>
        output.kind !== 'file' || seen.files.some((file) => file.path === output.file.path && file.id === output.file.id),
    },
  },
});

/** `daemonLogPlace`'s type, which `src/daemon/log.ts` takes. */
export type DaemonLogPlaceOf = Implementation<typeof daemonLogPlaceSpec>;
