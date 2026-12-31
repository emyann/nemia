/**
 * What a record of a local MCP server refuses (agent-orchestrator, src/factory/local-servers/local.ts, `localServerRefusal`): a server
 * Nemia starts inside a step's wall from a package of a registry, named at an exact version, with its arguments and its environment.
 * Judged on what was read of the server as written (`LocalServerSeen`): the reading of a name, a version or a `${…}` is the code's and
 * its rows', the choice of what is refused first is here.
 *
 * The one line a proposal says of a local server (`localServerRule`) is here too: it is what `accessChange` compares, so a part it left
 * out would change with no word at the gate.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What was read of a local server as it was written. */
export type LocalServerSeen = {
  /** Whether it names a package at all; one that gives a `command` alone does not. */
  readonly package: boolean;
  /** Whether it carries a part of a remote server beside it: a `url`, `headers`, `oauth`, or a transport that is not `stdio`. */
  readonly remote: boolean;
  /** Whether the package's registry is one Nemia installs from. */
  readonly registry: boolean;
  /** Whether the package's name is one its registry takes, with no version, tag, path or address in it. */
  readonly identifier: boolean;
  /** Whether the version is one exact version: no range, no tag, not left out. */
  readonly exact: boolean;
  /** Whether the program it names is the name of one alone, or it names none. */
  readonly command: boolean;
  /** Whether its arguments are strings, and its environment, by name, strings or references to a key of a Secret (`valueFrom`). */
  readonly values: boolean;
  /** Whether each `${…}` of its arguments and environment names a folder every step has. */
  readonly placeholders: boolean;
};

/** Why a local server is not recorded: the first part of it that is wrong. */
export type LocalServerRefusal =
  | 'NoPackage'
  | 'RemotePart'
  | 'UnknownRegistry'
  | 'BadIdentifier'
  | 'NotExact'
  | 'BadCommand'
  | 'BadValues'
  | 'UnknownPlaceholder';

/** Whether every part of a server that names a package is one a record holds. */
const sound = (s: LocalServerSeen) =>
  s.package && !s.remote && s.registry && s.identifier && s.exact && s.command && s.values && s.placeholders;

const localServerRefusalSpec = spec<(seen: LocalServerSeen) => LocalServerRefusal | null>({
  ensures: {
    recordedExactlyWhenSound: {
      description:
        'A local server is recorded exactly where it names a package of a known registry at an exact version, and all it holds reads',
      condition: ({ input: [seen], output }) => (output === null) === sound(seen),
    },
    aBareCommandIsSaidFirst: {
      description: 'A server that names no package is refused for that, whatever else is wrong with it',
      condition: ({ input: [seen], output }) => (output === 'NoPackage') === !seen.package,
    },
    aMixIsSaidNext: {
      description: 'A server that is local and remote at once is refused for that before any of its parts',
      condition: ({ input: [seen], output }) => (output === 'RemotePart') === (seen.package && seen.remote),
    },
    eachRefusalIsTrue: {
      description: 'A refusal names a part that is wrong',
      condition: ({ input: [seen], output }) =>
        (output !== 'UnknownRegistry' || !seen.registry) &&
        (output !== 'BadIdentifier' || !seen.identifier) &&
        (output !== 'NotExact' || !seen.exact) &&
        (output !== 'BadCommand' || !seen.command) &&
        (output !== 'BadValues' || !seen.values) &&
        (output !== 'UnknownPlaceholder' || !seen.placeholders),
    },
    thePackageComesBeforeItsUse: {
      description: 'What is wrong with the package is said before what is wrong with how it is started',
      condition: ({ input: [seen], output }) =>
        (seen.registry && seen.identifier && seen.exact) ||
        (output !== 'BadCommand' && output !== 'BadValues' && output !== 'UnknownPlaceholder'),
    },
    inTheOrderWritten: {
      description: 'Of two wrong parts of the package, or of its use, the one written first is said',
      condition: ({ input: [seen], output }) =>
        (seen.registry || (output !== 'BadIdentifier' && output !== 'NotExact')) &&
        (seen.identifier || output !== 'NotExact') &&
        (seen.command || (output !== 'BadValues' && output !== 'UnknownPlaceholder')) &&
        (seen.values || output !== 'UnknownPlaceholder'),
    },
  },
});

/** `localServerRefusal`'s type, which the code takes. */
export type LocalServerRefusalOf = Implementation<typeof localServerRefusalSpec>;

/** A local server's parts as texts, each whole and exact: two servers that differ in a part differ in its text. */
export type LocalServerTexts = {
  readonly name: string;
  /** The package at its version, then the program it names where it names one. */
  readonly program: string;
  /** Its arguments, as JSON. */
  readonly args: string;
  /** Its environment, as JSON, its names sorted: a plain value as it is, a reference to a key of a Secret as its object, never a value. */
  readonly env: string;
};

const localServerRuleSpec = spec<(server: LocalServerTexts) => string>({
  ensures: {
    saysItRunsAProgram: {
      description: 'The line opens with the server and says that it runs a program, named whole',
      condition: ({ input: [server], output }) => output.startsWith('server ' + server.name + ' runs ' + server.program + ' '),
    },
    endsWithAllItIsGiven: {
      description: 'The line ends with every argument and every environment value, none cut or left out',
      condition: ({ input: [server], output }) => output.endsWith(' ' + server.args + ' ' + server.env),
    },
  },
});

/** `localServerRule`'s type, which the code takes. */
export type LocalServerRuleOf = Implementation<typeof localServerRuleSpec>;
