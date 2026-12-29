/**
 * `nemia plugins add` and `nemia plugins update`, asked of the api's Catalog group: a plugin of a marketplace catalog installed into the
 * person's library, and an installed plugin updated part by part on the person's word; and the lines each prints of what the api answers.
 */
import { PLUGINS_UPDATE_WORDS, PLUGINS_ADD_WORDS, type Args, type PluginInstalled, type PluginLeft, type PluginUpdated } from 'objects';
import { asked } from '../../objects.ts';
import { said, switchArg, textArg } from '../requests.ts';

/** A commit as a person reads it: its first seven characters. */
const short = (commit: string) => commit.slice(0, 7);

/** The plugin and the catalog of an id typed as `<plugin>@<catalog>`; the words check one is well formed before a runner runs. */
const split = (id: string) => ({ plugin: id.slice(0, id.indexOf('@')), catalog: id.slice(id.indexOf('@') + 1) });

/** Why a part is left out, where the api gives no words of its own. */
const LEFT_SAID = {
  'not-installed': 'the library holds no such part',
  local: 'it starts a program that is no npm package',
  variables: 'it needs a ${…} value only Claude Code fills in: record the server in the factory with the value written out',
  refused: 'the library refuses it',
} as const satisfies Record<PluginLeft['reason'], string>;

/** The line that names a part left out, with its reason and what to do. */
const leftLine = (left: PluginLeft) => `  left out  ${left.kind} ${left.name}  ${left.message ?? LEFT_SAID[left.reason]}`;

/** The lines of a server installed: what it runs, and that its environment is kept as the plugin wrote it. */
const serverLines = ({ name, runs, env }: PluginInstalled['servers'][number]) => [
  `  server    ${name}  ${runs}`,
  ...(env === undefined
    ? []
    : [`            its environment is kept as written, for whoever reads your library: ${env.join(', ')}. Check it holds no secret`]),
];

/**
 * `nemia plugins add <plugin>@<catalog>`'s runner: the plugin installed, each skill and server it brought, and each part left out.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function pluginsAdd(args: Args) {
  const id = textArg(args, 'plugin') ?? '';
  const { plugin, catalog } = split(id);
  const made = await asked(PLUGINS_ADD_WORDS.name, (c) => c.catalogs.install({ params: { name: catalog }, payload: { plugin } }));
  said([
    `${made.plugin}  installed at ${short(made.commit)}: ${made.skills.length} skills, ${made.servers.length} servers`,
    ...made.skills.map((name) => `  skill     ${name}`),
    ...made.servers.flatMap(serverLines),
    ...made.left.map(leftLine),
    'use a skill in a factory: nemia skills use <name> --gets named --factory <factory>; add a server: nemia library add McpServer <name> --factory <factory>',
  ]);
  return 0;
}

/** What an update does to one part: its change, and for a server what it ran and runs. */
const partLine = ({ kind, name, change, was, runs }: PluginUpdated['parts'][number]) => {
  const moved = was !== undefined && runs !== undefined ? `${was} -> ${runs}` : (runs ?? was ?? '');
  return `  ${change.padEnd(8)} ${kind} ${name}${moved === '' ? '' : `  ${moved}`}`;
};

/** What a person does next where an update changed local servers: each factory keeps its own version until the server is added again. */
const factoriesKeep = (update: PluginUpdated) => {
  const changed = update.parts.filter((part) => part.change === 'changed' && part.runs !== undefined && !part.runs.includes('://'));
  return changed.length === 0
    ? []
    : [
        'a factory keeps the version it added. Take the new one with:',
        ...changed.map(({ name }) => `  nemia library add McpServer ${name} --factory <factory>`),
      ];
};

/** The lines that say where one plugin stands: its commits and what an update does to each part. */
const standing = (update: PluginUpdated, wrote: boolean) => [
  `${update.plugin}  ${short(update.from)} -> ${short(update.to)}  ${update.kind === 'current' ? 'current' : wrote ? 'updated' : 'would change'}`,
  ...update.parts.filter((part) => part.change !== 'same').map(partLine),
  ...update.left.map(leftLine),
];

/**
 * `nemia plugins update [<plugin>@<catalog>]`'s runner: with an id, the plugin updated and each part's change (nothing written with
 * `--dry-run`); with none, each installed plugin and what an update would change, and nothing written.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function pluginsUpdate(args: Args) {
  const id = textArg(args, 'plugin');
  const dryRun = switchArg(args, 'dryRun');
  if (id !== undefined) {
    const { plugin, catalog } = split(id);
    const discardEdits = switchArg(args, 'discardEdits');
    const done = await asked(PLUGINS_UPDATE_WORDS.name, (c) =>
      c.catalogs.updatePlugin({
        params: { name: catalog, plugin },
        payload: { ...(dryRun && { dryRun }), ...(discardEdits && { discardEdits }) },
      }),
    );
    said([...standing(done, !dryRun), ...(dryRun ? ['nothing was written'] : factoriesKeep(done))]);
    return 0;
  }
  const catalogs = await asked(PLUGINS_UPDATE_WORDS.name, (c) => c.catalogs.listAll({ query: {} }));
  const installed = ('items' in catalogs ? catalogs.items : []).flatMap((catalog) =>
    catalog.status.items
      .filter((item) => item.kind === 'plugin' && item.installed)
      .map((item) => ({ catalog: catalog.metadata.name, plugin: item.name })),
  );
  if (!installed.length) {
    said(['no plugin was installed from a catalog: nemia plugins add <plugin>@<catalog>']);
    return 0;
  }
  const lines: string[] = [];
  for (const { catalog, plugin } of installed) {
    const update = await asked(PLUGINS_UPDATE_WORDS.name, (c) =>
      c.catalogs.updatePlugin({ params: { name: catalog, plugin }, payload: { dryRun: true } }),
    );
    lines.push(...standing(update, false));
  }
  said([
    ...lines,
    '',
    'nothing was written: move a catalog with nemia catalogs update <name>, update a plugin with nemia plugins update <plugin>@<catalog>',
  ]);
  return 0;
}
