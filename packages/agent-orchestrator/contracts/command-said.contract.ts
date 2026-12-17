/**
 * What a command node says it did, in one line (agent-orchestrator, src/command-node/command-node.ts, `commandSaid`): off its try's
 * exit code, the `summary` its answer gives (the answer the runtime kept at exit, decoded in a `*.store.ts` and cut to one line by
 * `summaryLine` before it reaches here), and the last line it printed on each stream (read through the engine's `output` in a
 * `*.verb.ts`, trimmed; undefined where it printed nothing, or nothing was read).
 *
 * The command's own words win wherever its answer gives them. Otherwise the line is its exit and what it printed last: on a clean exit
 * its stdout, which holds what it did; on a failure its stderr, which holds why; either the other stream where that one is silent.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The last line a command printed on each stream, trimmed: undefined (or empty) where it printed nothing there, or none was read. */
export type CommandPrinted = { readonly stdout: string | undefined; readonly stderr: string | undefined };

/** What a command node said: its answer's own words, or its exit and the line it printed last (null where it printed none). */
export type CommandLine =
  | { readonly by: 'answer'; readonly line: string }
  | { readonly by: 'exit'; readonly exit: number; readonly printed: string | null };

/** Whether a line says something: given, and not empty. */
const said = (line: string | undefined): line is string => line !== undefined && line !== '';

const commandSaidSpec = spec<(exit: number, own: string | undefined, printed: CommandPrinted) => CommandLine>({
  /** The exit is a whole number: NaN is no exit code, and equals nothing, itself included. */
  requires: ({ input: [exit] }) => Number.isInteger(exit),
  ensures: {
    ownWordsWin: {
      description: 'Where its answer gives its own words, they are the line, whatever it exited with or printed',
      condition: ({ input: [, own], output }) => !said(own) || (output.by === 'answer' && output.line === own),
    },
    noWordsSaysTheExit: {
      description: 'Where its answer gives no words, the line says the exit code it ended with',
      condition: ({ input: [exit, own], output }) => said(own) || (output.by === 'exit' && output.exit === exit),
    },
    aCleanExitSaysWhatItPrinted: {
      description: 'A command that exited 0 with no words of its own says the last line it printed on stdout',
      condition: ({ input: [exit, own, printed], output }) =>
        !(exit === 0 && !said(own) && said(printed.stdout)) || (output.by === 'exit' && output.printed === printed.stdout),
    },
    aFailureSaysWhy: {
      description: 'A command that exited non-zero with no words of its own says the last line it printed on stderr',
      condition: ({ input: [exit, own, printed], output }) =>
        !(exit !== 0 && !said(own) && said(printed.stderr)) || (output.by === 'exit' && output.printed === printed.stderr),
    },
    theOtherStreamWhenOneIsSilent: {
      description: 'Where the stream its exit reads first is silent, the line is the last one it printed on the other',
      condition: ({ input: [exit, own, printed], output }) =>
        said(own) ||
        (exit === 0 && !said(printed.stdout) && said(printed.stderr)
          ? output.by === 'exit' && output.printed === printed.stderr
          : exit !== 0 && !said(printed.stderr) && said(printed.stdout)
            ? output.by === 'exit' && output.printed === printed.stdout
            : true),
    },
    silentSaysTheExitAlone: {
      description: 'A command with no words of its own that printed nothing says its exit alone',
      condition: ({ input: [, own, printed], output }) =>
        said(own) || said(printed.stdout) || said(printed.stderr) || (output.by === 'exit' && output.printed === null),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type CommandSaid = Implementation<typeof commandSaidSpec>;
