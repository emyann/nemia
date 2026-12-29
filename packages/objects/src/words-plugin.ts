/**
 * The closed words of a plugin installed in the library (`plugin.ts`), cut from `words.ts` as it is kept: what a part of one is, why a part
 * is left out, and what an update does to a part and to the whole. Pure.
 */

/** What a part of a Claude Code plugin is, in the words of its components. The library holds the first two kinds. */
export const PLUGIN_PART_KINDS = [
  'skill',
  'mcp-server',
  'hook',
  'command',
  'agent',
  'lsp-server',
  'output-style',
  'monitor',
  'theme',
  'workflow',
  'executable',
] as const;

/** One of `PLUGIN_PART_KINDS`. */
export type PluginPartKind = (typeof PLUGIN_PART_KINDS)[number];

/**
 * Why a part of a plugin is left out: a kind the library does not hold (`not-installed`), a server that starts a program which is no npm
 * package Nemia takes (`local`), a server whose text holds a `${…}` only Claude Code substitutes (`variables`), or a server the library's
 * own rule refuses (`refused`).
 */
export const PLUGIN_LEFT_REASONS = ['not-installed', 'local', 'variables', 'refused'] as const;

/** One of `PLUGIN_LEFT_REASONS`. */
export type PluginLeftReason = (typeof PLUGIN_LEFT_REASONS)[number];

/** Why a part is left out, and what to do where there is something to do, for a part that comes with no words of its own. */
export const PLUGIN_LEFT_SAID = {
  'not-installed': 'the library holds no such part',
  local: 'it starts a program that is no npm package',
  variables: 'it needs a ${…} value nothing fills in here: record the server in the factory with the value written out',
  refused: 'the library refuses it',
} as const satisfies Record<PluginLeftReason, string>;

/**
 * What an update does to one installed part of a plugin: kept as is (`same`), added, written over (`changed`), removed, or not done: the
 * part was edited in the library (`edited`), a name the plugin now brings is held by the library (`held`), or the person removed it from
 * the library, so it stays removed (`dropped`).
 */
export const PLUGIN_PART_CHANGES = ['same', 'added', 'changed', 'removed', 'edited', 'held', 'dropped'] as const;

/** One of `PLUGIN_PART_CHANGES`. */
export type PluginPartChange = (typeof PLUGIN_PART_CHANGES)[number];

/** What an update of an installed plugin did or would do: nothing, it is current (`current`), or its parts moved (`updated`). */
export const PLUGIN_UPDATE_KINDS = ['current', 'updated'] as const;

/** One of `PLUGIN_UPDATE_KINDS`. */
export type PluginUpdateKind = (typeof PLUGIN_UPDATE_KINDS)[number];
