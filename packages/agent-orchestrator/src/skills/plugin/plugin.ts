/**
 * A plugin of a marketplace catalog, judged by what is pure (`contracts/plugin-install.contract.ts` proves each): where an entry's
 * source is fetched from, what of a fetched plugin installs and what is left out, and what an update does to one installed part.
 * The fetch is `snapshot.store.ts`'s, the files of the fetched plugin are read in `plugin-read.store.ts`.
 */
import type { PluginLeft } from 'objects';
import type {
  PluginContentsOf,
  PluginPartUpdateOf,
  PluginServerRead,
  PluginSourceFound,
  PluginSourceOf,
} from '../../../contracts/plugin-install.contract.ts';

/** Where GitHub's repositories are. */
const GITHUB = 'https://github.com/';

/** Whether a relative path is written as a marketplace takes one: `.` or `./…`. */
const dotted = (at: string) => at === '.' || at.startsWith('./');

/** The refusal of a source Nemia does not fetch, naming the fix. */
const refusedSource = (message: string) => ({ kind: 'refused', message }) satisfies PluginSourceFound;

/** The plugin's folder in its repository for a relative path: `''` for the root. */
const folderOf = (at: string) => {
  const inside = at === '.' ? '' : at.slice(2);
  return inside.endsWith('/') ? inside.slice(0, -1) : inside;
};

/** The URL a git-subdir source's `url` names: GitHub's `owner/repo` shorthand made a URL, any other as it is. */
const subdirUrl = (url: string) =>
  url.includes(':') || url.startsWith('/') || url.startsWith('.') || !url.includes('/') ? url : GITHUB + url;

/**
 * Where a marketplace entry's plugin is fetched from.
 * @param read The entry's source as read.
 * @param catalog The catalog's repository and the commit its record holds.
 */
export const pluginSourceOf: PluginSourceOf = (read, catalog) => {
  if (read.kind === 'other')
    return refusedSource(
      `this plugin's source is ${read.type}, and Nemia fetches git repositories alone: install it with the tool that made the marketplace, or ask its marketplace for a git source.`,
    );
  if (read.kind === 'path') {
    if (read.path.includes('..'))
      return refusedSource(`the plugin's path ${read.path} climbs out of its repository with ..: fix its source in the marketplace file.`);
    if (!dotted(read.path))
      return refusedSource(`the plugin's path ${read.path} does not start with ./: write it as ./${read.path} in the marketplace file.`);
    return { kind: 'git', url: catalog.url, ref: null, commit: catalog.commit, path: folderOf(read.path) };
  }
  if (read.kind === 'github') {
    if (read.repo === null || read.repo.length === 0)
      return refusedSource("the plugin's github source names no repo: give it as owner/repo in the marketplace file.");
    return { kind: 'git', url: GITHUB + read.repo, ref: read.ref, commit: read.sha, path: '' };
  }
  if (read.url === null || read.url.length === 0)
    return refusedSource(`the plugin's ${read.kind} source names no url: give its repository's url in the marketplace file.`);
  if (read.kind === 'url') return { kind: 'git', url: read.url, ref: read.ref, commit: read.sha, path: '' };
  if (read.path === null || read.path.length === 0 || read.path.includes('..') || read.path.startsWith('/'))
    return refusedSource(
      "the plugin's git-subdir source names no folder inside its repository: give a path without .. in the marketplace file.",
    );
  return { kind: 'git', url: subdirUrl(read.url), ref: read.ref, commit: read.sha, path: read.path };
};

/** Whether the library takes a plugin's server as it is. */
const installable = (server: PluginServerRead) => server.program === null && !server.variables && server.refusal === null;

/** The part of a server the library does not take, left out for the first reason that holds. */
const leftServer = (server: PluginServerRead) => {
  const reason = server.program !== null ? 'local' : server.variables ? 'variables' : 'refused';
  return {
    kind: 'mcp-server',
    name: server.name,
    reason,
    message: server.program ?? (reason === 'refused' ? server.refusal : null),
  } satisfies PluginLeft;
};

/**
 * What installs of a fetched plugin, and what is left out.
 * @param read What the plugin holds.
 */
export const pluginContentsOf: PluginContentsOf = (read) => {
  const taken = read.servers.filter(installable);
  const left = [
    ...read.servers.filter((server) => !installable(server)).map(leftServer),
    ...read.others.map((part) => ({ kind: part.kind, name: part.name, reason: 'not-installed', message: null }) satisfies PluginLeft),
  ];
  if (read.skills.length === 0 && taken.length === 0)
    return {
      kind: 'refused',
      message: `${read.plugin} holds no skill and no MCP server the library takes, so there is nothing to install${left.length === 0 ? '' : ': each part it holds is named as left out'}. Nemia installs a plugin's skills, its remote servers and its servers that are npm packages, and no other part.`,
      left,
    };
  return {
    kind: 'installs',
    skills: read.skills.map((skill) => ({ name: skill.name, path: skill.path })),
    servers: taken.map((server) => server.name),
    left,
  };
};

/**
 * What an update does to one installed part.
 * @param seen The part by digest: at the last install, in the library now, in the plugin fetched now, and whether to discard an edit.
 */
export const pluginPartUpdateOf: PluginPartUpdateOf = (seen) => {
  if (seen.pinned === null) return seen.local === null ? 'added' : 'held';
  if (seen.local === null) return 'dropped';
  const edited = seen.local !== seen.pinned;
  const moved = seen.fetched !== seen.pinned;
  if (edited && !seen.discard) return moved ? 'edited' : 'same';
  if (seen.fetched === null) return 'removed';
  return edited || moved ? 'changed' : 'same';
};
