/**
 * The words of the verbs the client alone runs, each off the MCP port and saying why: `config` and `pair`, about its own config; `edit`,
 * an object opened in the person's editor; `channel`, the feed served to a session over stdio; and `server upgrade`, which upgrades the
 * server a context names. `edit` is parsed by its spec here, as every verb on one object is; each other reads its own words in the client.
 * The long usage of `edit` and `config` is here, and the client's of the others. Pure.
 */
import type { CommandWords, Spec } from './command.ts';
import { generalUnknown, namespaceFlags, oneObjectRefusal, RESOURCE_WORD } from './commands-general-flags.ts';

/** A verb of the client's: its words, with a spec where they are parsed by one, and why the port has no tool of it. */
type ClientWords = Omit<CommandWords, 'spec' | 'port'> & { readonly spec?: Spec; readonly port: { readonly off: string } };

/** Why a verb about the client's own setup is off the port. */
const SETS_UP = { off: "it sets up this machine's client, which a session on the port does not use" } as const;

/** Why a verb that opens something on the person's machine is off the port. */
export const OPENS_HERE = { off: "it opens a session or an editor on the person's machine" } as const;

/** `nemia edit --help`. */
const EDIT_MANUAL = `nemia edit <resource>/<name> [-n <namespace>]

Open one object, as \`nemia get <resource>/<name> -o yaml\` prints it, in your editor ($VISUAL, else $EDITOR, else vi), and apply what you
leave in it at the version you read, as \`nemia apply -f\` does: a change another made in the meantime is refused, and a file left as it was
writes nothing. \`nemia explain <resource>\` says what a resource takes.

  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name`;

/** `nemia edit`'s spec: the resource and the object's name, and `-n`. */
const EDIT_SPEC: Spec = {
  positionals: [RESOURCE_WORD, { key: 'name', takes: 'optional', kind: 'name' }],
  flags: namespaceFlags('edit'),
  ...generalUnknown('edit'),
};

/** `nemia edit`: one object opened in the person's editor, and what they leave in it applied. */
export const EDIT_WORDS = {
  name: 'edit',
  usage: '<resource>[/<name>] [<name>] [-n <namespace>]',
  help: ['open one object in your editor, and apply what you leave in it (nemia edit --help)'],
  manual: EDIT_MANUAL,
  spec: EDIT_SPEC,
  check: (args) => oneObjectRefusal('edit', EDIT_SPEC, args),
  writes: true,
  class: 'ask',
  port: OPENS_HERE,
} as const satisfies ClientWords;

/** `nemia config --help`. */
const CONFIG_MANUAL = `nemia config use-context <name>          use the context <name> (local: this machine’s store)
nemia config set-context <name> --server <url> --token-file <file>
                                         add or change a context: a remote daemon and a token of yours for it
nemia config set-context local --token-file <file>
                                         keep a token of yours for this machine’s own daemon, over the store’s credential
nemia config get-contexts                list the contexts, the one in use marked *
nemia config current-context             say the context a command uses now
nemia config headers [--context <name>]  print the Authorization header a harness sends (Claude Code’s headersHelper)`;

/** `nemia config`: the client's contexts, listed, added, changed and chosen. */
export const CONFIG_WORDS = {
  name: 'config',
  usage: '<use-context|set-context|get-contexts|current-context|headers>',
  help: ['the servers this client knows, each a context, and the one in use (nemia config --help)'],
  manual: CONFIG_MANUAL,
  writes: true,
  class: 'none',
  port: SETS_UP,
} as const satisfies ClientWords;

/** The words of the client's own verbs, in the order the help lists them. */
const WORDS = [
  EDIT_WORDS,
  {
    name: 'channel',
    usage: '[-l <selector>]... [-n <namespace>] [--cursor-file <path>]',
    help: ["push the feed's events into an open session as they happen (nemia channel --help)"],
    writes: false,
    class: 'read',
    port: OPENS_HERE,
  },
  CONFIG_WORDS,
  {
    name: 'pair',
    usage: '<url> [--context <name>] [--name <client>]',
    help: ['pair this machine with the server at <url>, as a context of its config'],
    writes: true,
    class: 'none',
    port: SETS_UP,
  },
  {
    name: 'server upgrade',
    usage: '[<tag> | --back]',
    help: ['upgrade the server the context in use names, through its api, or take it back a release'],
    writes: true,
    class: 'ask',
    port: { off: "it upgrades the server a context names; the port's `upgrade` tool upgrades the server it is on" },
  },
] as const satisfies readonly ClientWords[];

/** The name of a verb the client alone runs. */
export type ClientCommand = (typeof WORDS)[number]['name'];

/** The words of every verb the client alone runs, in the order the help lists them. */
export const CLIENT_WORDS: readonly ClientWords[] = WORDS;
