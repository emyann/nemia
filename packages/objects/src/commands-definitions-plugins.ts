/**
 * The words of the plugins' verbs the client holds: a plugin of a marketplace catalog installed into the person's library
 * (`nemia plugins add`), and an installed plugin updated on the person's word (`nemia plugins update`). The id is Claude Code's,
 * `<plugin>@<catalog>`. Listed by `commands-definitions.ts`. Pure.
 */
import { CLI, type Args, type CommandWords, type WordPort } from './command.ts';
import { writerSpec } from './commands-writers.ts';

/** `<plugin>@<catalog>` on the port: the catalog by its `name`, and the `plugin` of it. */
const ID_PORT = { keys: ['name', 'plugin'] } as const satisfies WordPort;

/** The refusal of an id that is not `<plugin>@<catalog>`, or null where it is one or none was given. */
const idWrong = (args: Args, command: string) => {
  const id = args.plugin;
  if (typeof id !== 'string') return null;
  const at = id.indexOf('@');
  return at > 0 && at === id.lastIndexOf('@') && at < id.length - 1
    ? null
    : `${CLI} ${command} takes the plugin as <plugin>@<catalog>, as Claude Code does: ${CLI} ${command} <plugin>@<catalog>`;
};

/** `nemia plugins add <plugin>@<catalog>`: a plugin's skills and servers installed into your library, pinned. */
export const PLUGINS_ADD_WORDS = {
  name: 'plugins add',
  served: [{ endpoint: 'catalogs.install' }],
  usage: '<plugin>@<catalog>',
  help: [
    'a plugin of a marketplace catalog installed into your library: its skills and',
    'the MCP servers the library takes, each pinned at one commit with its origin.',
    'A server that is an npm package is recorded at one exact version, the current',
    'one where the plugin names none, and its environment as written, for whoever',
    'reads your library. Its hooks, commands, agents, language servers and the rest',
    'are not installed, and each is named with its reason. Add the catalog first',
    'with nemia catalogs add <source>',
  ],
  spec: writerSpec('plugins add', '<plugin>@<catalog>', [{ key: 'plugin', takes: 'required', kind: 'text', port: ID_PORT }], []),
  check: (args) => idWrong(args, 'plugins add'),
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Catalog's `install` verb of `objects`' Api (`POST /api/catalogs/:name/install`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;

/** `nemia plugins update [<plugin>@<catalog>]`: an installed plugin updated part by part; with no id, what each would change. */
export const PLUGINS_UPDATE_WORDS = {
  name: 'plugins update',
  served: [{ endpoint: 'catalogs.updatePlugin' }],
  usage: '[<plugin>@<catalog>] [--dry-run] [--discard-edits]',
  help: [
    'an installed plugin updated to what its catalog holds now (move the catalog',
    'with nemia catalogs update), part by part. A part you edited is kept, and the',
    'update refused, unless you add --discard-edits. --dry-run says what each part',
    'would do and writes nothing, as does an update with no id, for every plugin',
  ],
  spec: writerSpec(
    'plugins update',
    '[<plugin>@<catalog>] [--dry-run] [--discard-edits]',
    [{ key: 'plugin', takes: 'optional', kind: 'text', port: ID_PORT }],
    [
      { flag: '--dry-run', kind: 'switch', key: 'dryRun' },
      { flag: '--discard-edits', kind: 'switch', key: 'discardEdits' },
    ],
  ),
  check: (args) =>
    idWrong(args, 'plugins update') ??
    (args.plugin === undefined && args.discardEdits === true
      ? `${CLI} plugins update --discard-edits writes over an edit, and so names the plugin: nemia plugins update <plugin>@<catalog> --discard-edits`
      : null),
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Catalog's `updatePlugin` verb of `objects`' Api (`POST /api/catalogs/:name/plugins/:plugin/update`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;
