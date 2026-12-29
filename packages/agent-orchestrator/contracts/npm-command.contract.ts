/**
 * How the command of a server a plugin brings is read as an npm package (agent-orchestrator, src/skills/plugin/npm-command.ts): what a call
 * of `npx` runs (`npmCommandOf`), and which version is current where the call pins none (`currentVersionOf`).
 *
 * `npmCommandOf` judges what was read of the call (`NpxCall`): the reading of the words (which are options, what a package's text says) is
 * the code's and its rows'. A form it does not know is refused, never guessed: a server started as something else than its catalog meant is
 * worse than one left out. `currentVersionOf` picks among what the registry answered; asking it is `plugin-registry.store.ts`'s.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One package as a call names it: the text split at the `@` after its name. */
export type NpmNamed = {
  /** The package's name, scoped or not. */
  readonly name: string;
  /** What the text asks of its version: an exact one, a range or a tag; empty where it asks nothing. */
  readonly wanted: string;
  /** Whether the text names a package of the registry, and no folder, address, repository or alias. */
  readonly registry: boolean;
};

/** A call of a program, read as one of `npx`. */
export type NpxCall = {
  /** Whether the program called is `npx`. */
  readonly npx: boolean;
  /** Whether every option before the first plain word is one that changes nothing of what runs, or names a package. */
  readonly options: boolean;
  /** The packages named by `--package`, in order. */
  readonly packages: readonly NpmNamed[];
  /** The first plain word, as a program's name and as a package's; null where the call has none. */
  readonly word: { readonly text: string; readonly named: NpmNamed } | null;
  /** Every word after the first plain one. */
  readonly rest: readonly string[];
};

/** Why a call is not read as an npm package: the first reason that holds. */
export type NpxRefusal = 'NotNpx' | 'UnknownOption' | 'SeveralPackages' | 'NothingToRun' | 'NotOnRegistry';

/** What a call runs: a package, what it asks of its version, the program of it where the call names one, and the program's arguments. */
export type NpmCommand =
  | {
      readonly kind: 'package';
      readonly identifier: string;
      readonly wanted: string;
      readonly command: string | null;
      readonly args: readonly string[];
    }
  | { readonly kind: 'refused'; readonly reason: NpxRefusal };

/** Whether the call is one of `npx` whose options are all known and that names one package at most by option. */
const readable = (call: NpxCall) => call.npx && call.options && call.packages.length <= 1;

/** The package the call runs: the one `--package` names, else the first word's. */
const packageOf = (call: NpxCall) => call.packages.at(0) ?? call.word?.named;

/** Whether the call runs one package of the registry. */
const sound = (call: NpxCall) => readable(call) && call.word !== null && packageOf(call)?.registry === true;

const npmCommandSpec = spec<(call: NpxCall) => NpmCommand>({
  ensures: {
    takenExactlyWhenSound: {
      description: 'A call is taken exactly where it is npx, with options that are known, running one package of the registry',
      condition: ({ input: [call], output }) => (output.kind === 'package') === sound(call),
    },
    onlyNpx: {
      description: 'A call of any other program is refused for that, whatever its words',
      condition: ({ input: [call], output }) => (output.kind === 'refused' && output.reason === 'NotNpx') === !call.npx,
    },
    anUnknownOptionIsSaidNext: {
      description: 'An option Nemia does not know refuses the call before anything read after it',
      condition: ({ input: [call], output }) =>
        (output.kind === 'refused' && output.reason === 'UnknownOption') === (call.npx && !call.options),
    },
    severalPackagesRefused: {
      description: 'A call that names several packages is refused, since a record holds one',
      condition: ({ input: [call], output }) =>
        (output.kind === 'refused' && output.reason === 'SeveralPackages') === (call.npx && call.options && call.packages.length > 1),
    },
    nothingToRunRefused: {
      description: 'A call with no plain word names no program to start, and is refused',
      condition: ({ input: [call], output }) =>
        (output.kind === 'refused' && output.reason === 'NothingToRun') === (readable(call) && call.word === null),
    },
    thePackageNamed: {
      description: 'What is recorded is the package the option names, else the one the first word names, and what it asks of its version',
      condition: ({ input: [call], output }) =>
        output.kind !== 'package' || (output.identifier === packageOf(call)?.name && output.wanted === packageOf(call)?.wanted),
    },
    theProgramOfANamedPackage: {
      description: 'The first word is the program to start exactly where an option names the package; else the package chooses its own',
      condition: ({ input: [call], output }) =>
        output.kind !== 'package' || output.command === (call.packages.length === 1 ? (call.word?.text ?? null) : null),
    },
    everyArgumentKept: {
      description: 'The program is given every word after the first, in order, and nothing else',
      condition: ({ input: [call], output }) =>
        output.kind !== 'package' || (output.args.length === call.rest.length && output.args.every((arg, i) => arg === call.rest.at(i))),
    },
  },
});

/** `npmCommandOf`'s type, which `src/skills/plugin/npm-command.ts` takes. */
export type NpmCommandOf = Implementation<typeof npmCommandSpec>;

/** What the registry answered of a package for what a call asks: the versions that match, lowest first, and its `latest`, null for none. */
export type VersionsFound = { readonly matching: readonly string[]; readonly latest: string | null };

const currentVersionSpec = spec<(found: VersionsFound) => string | null>({
  ensures: {
    noneExactlyWhenNoneMatches: {
      description: 'There is a current version exactly where one matches what the call asks',
      condition: ({ input: [found], output }) => (output === null) === (found.matching.length === 0),
    },
    latestWhereItMatches: {
      description: "The registry's latest is the current version wherever it matches, as npx chooses it over a higher one",
      condition: ({ input: [found], output }) =>
        found.latest === null || !found.matching.includes(found.latest) || output === found.latest,
    },
    elseTheHighest: {
      description: 'Where latest does not match, the current version is the highest that does',
      condition: ({ input: [found], output }) =>
        found.matching.length === 0 ||
        (found.latest !== null && found.matching.includes(found.latest)) ||
        output === found.matching.at(-1),
    },
  },
});

/** `currentVersionOf`'s type, which `src/skills/plugin/npm-command.ts` takes. */
export type CurrentVersionOf = Implementation<typeof currentVersionSpec>;
