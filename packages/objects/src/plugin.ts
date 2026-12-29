/**
 * A plugin of a marketplace catalog installed into the store's library (`POST /api/catalogs/:name/install`), and updated on the person's
 * word (`POST /api/catalogs/:name/plugins/:plugin/update`). The library holds a plugin's skills and the MCP servers it takes; every other
 * part is left out, and each is named with its reason. Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { PLUGIN_LEFT_REASONS, PLUGIN_PART_CHANGES, PLUGIN_PART_KINDS, PLUGIN_UPDATE_KINDS } from './words-plugin.ts';

export type { PluginLeftReason, PluginPartChange, PluginPartKind } from './words-plugin.ts';

/** An install (`POST /api/catalogs/:name/install`): the plugin's name in the catalog. */
export const PluginInstall = Schema.Struct({
  plugin: Schema.String.annotate({ description: "The plugin's name, as the catalog's marketplace lists it." }),
}).annotate({ description: 'A plugin of a marketplace catalog to install into the library.' });
export type PluginInstall = typeof PluginInstall.Type;

/** A part of a plugin the install left out, and why. */
export const PluginLeft = Schema.Struct({
  kind: Schema.Literals(PLUGIN_PART_KINDS).annotate({ description: 'What the part is: a hook, a command, an agent, a server and so on.' }),
  name: Schema.String.annotate({ description: "The part's name." }),
  reason: Schema.Literals(PLUGIN_LEFT_REASONS).annotate({
    description:
      'Why it is left out: the library holds no such kind (not-installed), a server starts a program that is no npm package Nemia takes (local), a server needs a value only Claude Code substitutes (variables), or the library refuses the server (refused).',
  }),
  message: Schema.NullOr(Schema.String).annotate({
    description: 'Why a server is left out and what to do, where its reason is local or refused; null otherwise.',
  }),
}).annotate({ description: 'One part of a plugin left out of the library, with its reason.' });
export type PluginLeft = typeof PluginLeft.Type;

/** An MCP server an install recorded, and what it runs. */
export const PluginServer = Schema.Struct({
  name: Schema.String.annotate({ description: "The server's name in the library." }),
  runs: Schema.String.annotate({ description: "What it runs: a remote server's url, or a local one's npm package at its exact version." }),
  env: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        "The names of a local server's environment values, recorded as written and served to whoever reads the library; absent where it has none.",
    }),
  ),
}).annotate({ description: 'An MCP server a plugin brought, and what it runs.' });
export type PluginServer = typeof PluginServer.Type;

/** What an install answers. */
export const PluginInstalled = Schema.Struct({
  plugin: Schema.String.annotate({ description: 'The plugin as Claude Code names it: <plugin>@<catalog>.' }),
  catalog: Schema.String.annotate({ description: 'The catalog it was installed from.' }),
  commit: Schema.String.annotate({ description: "The commit of the plugin's repository the install read." }),
  skills: Schema.Array(Schema.String).annotate({ description: 'The names of the skills installed into the library.' }),
  servers: Schema.Array(PluginServer).annotate({ description: 'The MCP servers recorded in the library, each with what it runs.' }),
  left: Schema.Array(PluginLeft).annotate({ description: 'Every part of the plugin that was not installed, each with its reason.' }),
}).annotate({ description: 'What installing a plugin wrote into the library, and what it left out.' });
export type PluginInstalled = typeof PluginInstalled.Type;

/** An update of an installed plugin. */
export const PluginUpdate = Schema.Struct({
  dryRun: Schema.optionalKey(Schema.Boolean.annotate({ description: 'Whether to say what an update would do, and write nothing.' })),
  discardEdits: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether an edit made in the library may be written over; an edited part is refused otherwise.',
    }),
  ),
}).annotate({ description: 'How to update an installed plugin: whether to only look, and whether to write over an edit.' });
export type PluginUpdate = typeof PluginUpdate.Type;

/** What an update does to one part. */
export const PluginPartUpdated = Schema.Struct({
  kind: Schema.Literals(['skill', 'mcp-server'] as const).annotate({ description: 'Whether the part is a skill or an MCP server.' }),
  name: Schema.String.annotate({ description: "The part's name." }),
  change: Schema.Literals(PLUGIN_PART_CHANGES).annotate({ description: 'What the update does, or on a dry run would do, to the part.' }),
  was: Schema.optionalKey(
    Schema.String.annotate({ description: 'What an MCP server ran in the library before; absent on a skill and where it held none.' }),
  ),
  runs: Schema.optionalKey(
    Schema.String.annotate({
      description: 'What an MCP server runs as the plugin brings it now; absent on a skill and where it brings none.',
    }),
  ),
}).annotate({ description: 'One installed part of a plugin and what an update does to it.' });
export type PluginPartUpdated = typeof PluginPartUpdated.Type;

/** What an update answers. */
export const PluginUpdated = Schema.Struct({
  plugin: Schema.String.annotate({ description: 'The plugin as Claude Code names it: <plugin>@<catalog>.' }),
  kind: Schema.Literals(PLUGIN_UPDATE_KINDS).annotate({ description: 'Whether the plugin is current, or its parts moved.' }),
  from: Schema.String.annotate({ description: 'The commit the plugin was installed at.' }),
  to: Schema.String.annotate({ description: 'The commit the catalog holds now.' }),
  parts: Schema.Array(PluginPartUpdated).annotate({
    description: 'Each part the plugin installed or now brings, and what the update does to it.',
  }),
  left: Schema.Array(PluginLeft).annotate({ description: 'Every part of the plugin that is not installed, each with its reason.' }),
}).annotate({ description: 'What updating an installed plugin did, or on a dry run would do, part by part.' });
export type PluginUpdated = typeof PluginUpdated.Type;
