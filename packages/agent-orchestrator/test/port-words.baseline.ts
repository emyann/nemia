/**
 * What the command line and the MCP port still lack of each other (`portBreaks`), each row with the part of the work that closes it: a row
 * leaves in the change that gives the verb its tool, the flag its key or the key its flag, or says its reason on the word. The list only
 * shrinks, and none joins it: a new verb, flag or key says its counterpart or its reason where it is declared.
 */

/** A row: the verb, the word or key the break names (`PortBreak.word`), null for the verb itself, and the part that closes it. */
export type PortDebt = {
  readonly entry: string;
  readonly word: string | null;
  readonly part: 'upload' | 'apply' | 'reads' | 'verbs';
};

/** The rows `part` closes in `entry`: each of `words`. */
const owed = (part: PortDebt['part'], entry: string, ...words: readonly (string | null)[]) =>
  words.map((word) => ({ entry, word, part }) satisfies PortDebt);

/** Every row. */
export const PORT_DEBT: readonly PortDebt[] = [
  ...['skills add', 'skills update', 'catalogs add', 'catalogs update', 'catalogs trust', 'plugins add', 'plugins update'].flatMap((verb) =>
    owed('verbs', verb, null),
  ),
  ...['auth whoami', 'audit', 'inbox files', 'factory move'].flatMap((verb) => owed('verbs', verb, null)),
  ...['skills use', 'skills drop', 'library add', 'library rm'].flatMap((verb) => owed('verbs', verb, null)),
  ...owed('apply', 'get', '--all', '--search', '--phase', '--sort'),
  ...owed('apply', 'apply', '--no-trust'),
  ...owed('apply', 'delete', '--delete-branches', '--force-unmerged'),
  ...owed('apply', 'copy', '--file', '--keep'),
  ...owed('apply', 'propose', 'propose.dryRun'),
  ...owed('apply', 'explain', '<resource>'),
  ...owed('reads', 'logs', 'logs.tail'),
  ...owed('reads', 'step', 'step.bodyFrom', 'step.bodyLimit'),
];
