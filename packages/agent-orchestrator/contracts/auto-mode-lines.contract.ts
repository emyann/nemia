/**
 * One list of a factory's auto mode lines as a session is given it (agent-orchestrator, src/harness-settings/harness-settings.ts,
 * `autoModeLines`): the lines the factory wrote, with the harness's own rules kept. Claude Code replaces its built-in rules by a list
 * that leaves out the literal `$defaults`, so a list written without it is given it first; one that writes it is given as written, since
 * the place of the word is the place the built-in rules take.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The word that keeps the harness's own rules in a list. */
const DEFAULTS = '$defaults';

const autoModeLinesSpec = spec<(lines: readonly string[]) => readonly string[]>({
  ensures: {
    defaultsAreKept: {
      description: "Every list a session is given keeps the harness's own rules",
      condition: ({ output }) => output.includes(DEFAULTS),
    },
    aListThatKeepsThemIsAsWritten: {
      description: 'A list that writes $defaults is given line for line as written',
      condition: ({ input: [lines], output }) =>
        !lines.includes(DEFAULTS) || (output.length === lines.length && lines.every((line, i) => output.at(i) === line)),
    },
    elseTheyComeFirst: {
      description: 'A list that leaves $defaults out is given it first, then every line written, in order, and nothing else',
      condition: ({ input: [lines], output }) =>
        lines.includes(DEFAULTS) ||
        (output.length === lines.length + 1 && output.at(0) === DEFAULTS && lines.every((line, i) => output.at(i + 1) === line)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type AutoModeLines = Implementation<typeof autoModeLinesSpec>;
