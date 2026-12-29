/**
 * How the command of a server a plugin brings is read as an npm package: the words of a call of `npx` (`npxCallOf`), what that call
 * runs or why it is refused (`npmCommandOf`), and which version is current where it pins none (`currentVersionOf`). A form not known is
 * refused, never guessed. The laws are `contracts/npm-command.contract.ts`'s; what is installed of it is `plugin.ts`'s. Pure.
 */
import type { CurrentVersionOf, NpmCommandOf, NpmNamed, NpxCall, NpxRefusal } from '../../../contracts/npm-command.contract.ts';
import { isPackageName } from '../../factory/local-servers/index.ts';

/** The options of npx that change nothing of what runs. */
const QUIET: readonly string[] = ['-y', '--yes', '-q', '--quiet'];

/** The options that name a package, in the word after them or after their `=`. */
const NAMES_PACKAGE: readonly string[] = ['-p', '--package'];

/** An archive's file, which npx reads as a file and not as a package's name. */
const ARCHIVE = /\.(?:tgz|tar|tar\.gz)$/i;

/** A package as `text` names it, split at its last `@` past the first character, which a scope takes. */
const npmNamed = (text: string) => {
  const at = text.lastIndexOf('@');
  const name = at > 0 ? text.slice(0, at) : text;
  const wanted = at > 0 ? text.slice(at + 1) : '';
  return { name, wanted, registry: isPackageName(name) && !ARCHIVE.test(text) && !/[:/]/.test(wanted) } satisfies NpmNamed;
};

/** The package the option at `at` of `args` names, and how many words it takes; undefined where that word is no such option. */
const packageAt = (args: readonly string[], at: number) => {
  const word = args[at] ?? '';
  const equals = word.indexOf('=');
  if (equals > 0 && NAMES_PACKAGE.includes(word.slice(0, equals))) return { text: word.slice(equals + 1), words: 1 };
  const next = args[at + 1];
  return NAMES_PACKAGE.includes(word) && next !== undefined ? { text: next, words: 2 } : undefined;
};

/**
 * The call of `command` with `args` read as one of `npx`: its options end at the first word that is none, or after a lone `--`, and
 * everything after that word is the program's.
 * @param command The program called, as written.
 * @param args Its arguments, as written.
 */
export const npxCallOf = (command: string, args: readonly string[]) => {
  const packages: NpmNamed[] = [];
  let at = 0;
  let options = true;
  while (options && args[at]?.startsWith('-') === true && args[at] !== '--') {
    const named = packageAt(args, at);
    if (named !== undefined) packages.push(npmNamed(named.text));
    options = named !== undefined || QUIET.includes(args[at] ?? '');
    at += named?.words ?? 1;
  }
  if (args[at] === '--') at += 1;
  const word = args[at];
  return {
    npx: command === 'npx',
    options,
    packages,
    word: word === undefined ? null : { text: word, named: npmNamed(word) },
    rest: args.slice(at + 1),
  } satisfies NpxCall;
};

/**
 * What a call runs: one package of the registry, or the first reason it is not read as one.
 * @param call The call, as its words were read (`npxCallOf`).
 */
export const npmCommandOf: NpmCommandOf = (call) => {
  if (!call.npx) return { kind: 'refused', reason: 'NotNpx' };
  if (!call.options) return { kind: 'refused', reason: 'UnknownOption' };
  if (call.packages.length > 1) return { kind: 'refused', reason: 'SeveralPackages' };
  if (call.word === null) return { kind: 'refused', reason: 'NothingToRun' };
  const option = call.packages.at(0);
  const named = option ?? call.word.named;
  if (!named.registry) return { kind: 'refused', reason: 'NotOnRegistry' };
  return {
    kind: 'package',
    identifier: named.name,
    wanted: named.wanted,
    command: option === undefined ? null : call.word.text,
    args: call.rest,
  };
};

/**
 * The version a call that pins none runs now: the registry's `latest` where it matches, else the highest that does, or null for none.
 * @param found What the registry answered: the versions that match, lowest first, and its `latest`.
 */
export const currentVersionOf: CurrentVersionOf = (found) => {
  if (found.matching.length === 0) return null;
  return found.latest !== null && found.matching.includes(found.latest) ? found.latest : (found.matching.at(-1) ?? null);
};

/** What to do about a server Nemia cannot start as the plugin writes it. */
const RECORD_ONE = 'Record a server that is an npm package instead, by its name and exact version.';

/** Why a call is no npm package Nemia takes, and what to do. */
export const NPX_REFUSED: Readonly<Record<NpxRefusal, string>> = {
  NotNpx: `It starts a program that is no npm package. ${RECORD_ONE}`,
  UnknownOption: `It gives npx an option Nemia does not know. ${RECORD_ONE}`,
  SeveralPackages: `It runs several npm packages together, and a server is one. ${RECORD_ONE}`,
  NothingToRun: `It calls npx with no package to run. ${RECORD_ONE}`,
  NotOnRegistry: `It runs a folder, a file or a repository, not a package of the npm registry. ${RECORD_ONE}`,
};

/** Why a server is left out for something beside its command, and what to do. */
export const PROGRAM_REFUSED = {
  bundle: `It is an MCP bundle, not an npm package. ${RECORD_ONE}`,
  folder: `It starts in a folder of its own, which Nemia does not give a server. ${RECORD_ONE}`,
  headers: 'It runs a program for its headers. Record the server by its url instead, and sign it in.',
} as const;
