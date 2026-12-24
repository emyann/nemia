/**
 * The words of an upgrade's `args`, read as the verb takes them: a flag's text, the words of one that takes many, the add-ons and blocks
 * attached, the renames, the `--set` words, and the words its line says again.
 */
import type { Args } from '../../command/command.ts';
import { catalogNamed, sourceGiven } from '../../template/door/templates.ts';
import { shellArg } from '../../command/shell-arg.ts';
import type { Rename } from '../../../contracts/workflow-renames.contract.ts';

/**
 * The words under `key`, or none.
 * @param args The upgrade's words.
 * @param key The flag's name.
 */
export const textOf = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/**
 * The words `args` give under `key`, a flag that takes many, in order.
 * @param args The upgrade's words.
 * @param key The flag's name.
 */
export const wordsGiven = (args: Args, key: string) => {
  const given = args[key];
  return Array.isArray(given) ? given.map(String) : [];
};

/**
 * The add-ons and blocks `args` attach or move, in order: each `--add-on`, then each `--block`.
 * @param args The upgrade's words.
 */
export const attachGiven = (args: Args) => [...wordsGiven(args, 'addOns'), ...wordsGiven(args, 'blocks')];

/**
 * The renames `args` give, in order: each `--rename <block>=<name>`, split at its first `=`; a word with none names no name.
 * @param args The upgrade's words.
 */
export const renamesGiven = (args: Args) =>
  wordsGiven(args, 'renames').map((word) => {
    const at = word.indexOf('=');
    return { block: at < 0 ? word : word.slice(0, at), name: at < 0 ? '' : word.slice(at + 1) } satisfies Rename;
  });

/**
 * The `--set` words `args` give, in order.
 * @param args The upgrade's words.
 */
export const setsGiven = (args: Args) => wordsGiven(args, 'sets');

/**
 * The words of `args` an upgrade's line says again: the template where one was given, each add-on, and each `--set`.
 * @param args The upgrade's words.
 * @param source The template's source as the line says it.
 */
export const askedWords = (args: Args, source: string) => [
  ...(textOf(args, 'template') === undefined ? [] : ['--template', source]),
  ...attachGiven(args).flatMap((given) => [catalogNamed(given)?.block === undefined ? '--add-on' : '--block', sourceGiven(given)]),
  ...wordsGiven(args, 'detach').flatMap((name) => ['--detach', name]),
  ...wordsGiven(args, 'renames').flatMap((word) => ['--rename', word]),
  ...wordsGiven(args, 'accept').flatMap((name) => ['--accept', name]),
  ...wordsGiven(args, 'decline').flatMap((name) => ['--decline', name]),
  ...setsGiven(args).flatMap((set) => ['--set', set]),
];

/**
 * The one line that previews an upgrade: the factory, the version where one is named, the words asked, and each add-on to move besides.
 * @param factory The factory's name.
 * @param asked The version, left out where none is named, the words the upgrade is asked with (`askedWords`), and the add-ons to move.
 */
export const previewWords = (
  factory: string,
  asked: { to: string | undefined; words: readonly string[]; moves: readonly { readonly source: string }[] },
) =>
  `nemia factory upgrade ${[
    factory,
    ...(asked.to === undefined ? [] : ['--to', asked.to]),
    ...asked.words,
    ...asked.moves.flatMap((one) => ['--add-on', one.source]),
    '--dry-run',
  ]
    .map(shellArg)
    .join(' ')}`;
