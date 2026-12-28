/**
 * What the runners of a read paged by a token share: the query as typed (`queryOf`), the command that reads the next page (`again`,
 * `pageAfter`), and the two outputs (`printed`): standard output the lines asked for alone, so they can be piped, standard error the rest.
 */
import type { Args } from 'objects';
import { switchArg, textArg } from './requests.ts';

/**
 * The keys of `keys` typed, as the api's query spells them, each present only where given.
 * @param args The words typed after the command's name, parsed against its words.
 * @param keys The keys read.
 */
export const queryOf = <K extends string>(args: Args, keys: readonly K[]) =>
  Object.fromEntries(
    keys.flatMap((key) => {
      const value = textArg(args, key);
      return value === undefined ? [] : [[key, value]];
    }),
  ) as { [key in K]?: string };

/** A word as a shell reads it back whole. */
const typed = (word: string) => (/^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`);

/**
 * The command that reads on: `verb` with the positionals and the flags typed, and `next` after them.
 * @param verb The command's name.
 * @param args The words typed after it, parsed against its words.
 * @param positionals The keys of its positionals, in order.
 * @param flags Each flag kept, by its key.
 * @param next The words that say where to read on.
 */
export const again = (
  verb: string,
  args: Args,
  positionals: readonly string[],
  flags: Readonly<Record<string, string>>,
  next: readonly string[],
) => {
  const given = positionals.map((key) => textArg(args, key)).filter((word) => word !== undefined);
  const kept = Object.entries(flags).flatMap(([key, flag]) => {
    const value = textArg(args, key);
    return value === undefined ? (switchArg(args, key) ? [flag] : []) : [flag, value];
  });
  return ['nemia', ...verb.split(' '), ...[...given, ...kept, ...next].map(typed)].join(' ');
};

/**
 * The line that names the next page's command, none on the last page.
 * @param token The token of the next page, where there is one.
 * @param command The command that reads on, given the words that say where.
 */
export const pageAfter = (token: string | undefined, command: (next: readonly string[]) => string) =>
  token === undefined ? [] : [`more: ${command(['--continue', token])}`];

/**
 * Prints `stdout` and `stderr`, a line each, and answers 0.
 * @param stdout The lines asked for.
 * @param stderr What is said beside them.
 */
export const printed = (stdout: readonly string[], stderr: readonly string[]) => {
  for (const line of stdout) process.stdout.write(`${line}\n`);
  for (const line of stderr) process.stderr.write(`${line}\n`);
  return 0;
};
