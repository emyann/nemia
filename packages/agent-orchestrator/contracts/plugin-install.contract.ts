/**
 * A plugin of a marketplace catalog installed into the store's library, and its update, judged by what is pure
 * (agent-orchestrator, src/skills/plugin/plugin.ts): where a marketplace entry's source is fetched from (`pluginSourceOf`), what
 * of a fetched plugin installs and what is left out (`pluginContentsOf`), and what an update does to one installed part
 * (`pluginPartUpdateOf`).
 *
 * A Claude Code plugin bundles skills, MCP servers, hooks, commands, agents, language servers, output styles, monitors, themes,
 * workflows and executables. The library holds skills and MCP servers: a plugin's skills install, and a server installs where the
 * library would record it by hand (a remote one with no credential header, or a local one that is an npm package at an exact version)
 * and needs no value Claude Code alone substitutes (`${…}`).
 * Everything else is left out, and named. An installed part is never written over an edit made in the library, unless the person
 * says so.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { PluginLeft, PluginLeftReason, PluginPartChange, PluginPartKind } from 'objects';

/** Where GitHub's repositories are. */
const GITHUB = 'https://github.com/';

/**
 * A marketplace entry's `source` as the store read it: a relative path as written (a bare name under `metadata.pluginRoot` already
 * joined to it), one of the three git sources with each field null where absent, or any other type by its name.
 */
export type PluginSourceRead =
  | { readonly kind: 'path'; readonly path: string }
  | { readonly kind: 'github'; readonly repo: string | null; readonly ref: string | null; readonly sha: string | null }
  | { readonly kind: 'url'; readonly url: string | null; readonly ref: string | null; readonly sha: string | null }
  | {
      readonly kind: 'git-subdir';
      readonly url: string | null;
      readonly path: string | null;
      readonly ref: string | null;
      readonly sha: string | null;
    }
  | { readonly kind: 'other'; readonly type: string };

/** The catalog an entry was read from: its repository and the commit its record holds. */
export type CatalogAt = { readonly url: string; readonly commit: string };

/**
 * Where a plugin is fetched from: a repository, the commit to fetch where one is pinned (else the ref, else the default branch), and the
 * plugin's folder in it (`''` for the root); or the refusal, naming the fix.
 */
export type PluginSourceFound =
  | { readonly kind: 'git'; readonly url: string; readonly ref: string | null; readonly commit: string | null; readonly path: string }
  | { readonly kind: 'refused'; readonly message: string };

/** Whether a relative path is written as Claude Code takes one: `.` or `./…`. */
const dotted = (at: string) => at === '.' || at.startsWith('./');

/** Whether a path climbs out with a `..` anywhere. */
const climbs = (at: string) => at.includes('..');

/** Whether a source names a remote repository with all it needs. */
const wholeRemote = (read: PluginSourceRead) =>
  (read.kind === 'github' && read.repo !== null && read.repo.length > 0) ||
  (read.kind === 'url' && read.url !== null && read.url.length > 0) ||
  (read.kind === 'git-subdir' &&
    read.url !== null &&
    read.url.length > 0 &&
    read.path !== null &&
    read.path.length > 0 &&
    !climbs(read.path) &&
    !read.path.startsWith('/'));

/** The commit a remote source pins, or null. */
const shaOf = (read: PluginSourceRead) => (read.kind === 'github' || read.kind === 'url' || read.kind === 'git-subdir' ? read.sha : null);

const pluginSourceSpec = spec<(read: PluginSourceRead, catalog: CatalogAt) => PluginSourceFound>({
  requires: ({ input: [, catalog] }) => catalog.url.length > 0 && catalog.commit.length > 0,
  ensures: {
    otherRefused: {
      description: 'A source that is no git repository (npm, archive, command, or a type Claude Code adds later) is refused',
      condition: ({ input: [read], output }) => read.kind !== 'other' || output.kind === 'refused',
    },
    climbingPathRefused: {
      description: 'A relative path that climbs out with .. is refused, as Claude Code refuses it',
      condition: ({ input: [read], output }) => read.kind !== 'path' || !climbs(read.path) || output.kind === 'refused',
    },
    undottedPathRefused: {
      description: 'A relative path that does not start with ./ is refused',
      condition: ({ input: [read], output }) => read.kind !== 'path' || dotted(read.path) || output.kind === 'refused',
    },
    pathFetchedFromTheCatalog: {
      description: "A plugin at a relative path is fetched from the catalog's own repository, at the commit the catalog was read at",
      condition: ({ input: [read, catalog], output }) =>
        read.kind !== 'path' ||
        !dotted(read.path) ||
        climbs(read.path) ||
        (output.kind === 'git' && output.url === catalog.url && output.commit === catalog.commit),
    },
    remoteNotWholeRefused: {
      description:
        'A github source with no repo, a url source with no url, or a git-subdir with no url or a path outside the repository is refused',
      condition: ({ input: [read], output }) =>
        (read.kind !== 'github' && read.kind !== 'url' && read.kind !== 'git-subdir') || wholeRemote(read) || output.kind === 'refused',
    },
    remoteWholeFetched: {
      description: 'A whole github, url or git-subdir source is fetched',
      condition: ({ input: [read], output }) => !wholeRemote(read) || output.kind === 'git',
    },
    shaPinsTheCommit: {
      description: "A remote source's sha is the commit fetched, whatever its ref says",
      condition: ({ input: [read], output }) =>
        !wholeRemote(read) || shaOf(read) === null || (output.kind === 'git' && output.commit === shaOf(read)),
    },
    githubOnGithub: {
      description: 'A github source is fetched from its repository on GitHub, at its root',
      condition: ({ input: [read], output }) =>
        read.kind !== 'github' ||
        !wholeRemote(read) ||
        (output.kind === 'git' && output.url === GITHUB + (read.repo ?? '') && output.path === ''),
    },
    subdirAtItsPath: {
      description: 'A git-subdir source is the folder its path names',
      condition: ({ input: [read], output }) =>
        read.kind !== 'git-subdir' || !wholeRemote(read) || (output.kind === 'git' && output.path === read.path),
    },
  },
});

/** `pluginSourceOf`'s type, which `src/skills/plugin/plugin.ts` takes. */
export type PluginSourceOf = Implementation<typeof pluginSourceSpec>;

/** A skill of a fetched plugin: its name, and its folder from the plugin's root. */
export type PluginSkill = { readonly name: string; readonly path: string };

/**
 * An MCP server a fetched plugin declares, as the store read it: its name, why the program it starts is no npm package Nemia takes
 * (`program`, `npmCommandOf`'s refusal in words), null for a package and for a remote server, whether a text it is reached or started by
 * (its address, a header, its command, an argument, its environment) holds a `${…}`, and what the library's rule for a server written by
 * hand refuses of it (`factoryServerRefusal`), null where nothing.
 */
export type PluginServerRead = {
  readonly name: string;
  readonly program: string | null;
  readonly variables: boolean;
  readonly refusal: string | null;
};

/** A part of a fetched plugin that is neither a skill nor an MCP server: its kind and its name. */
export type PluginOtherPart = { readonly kind: PluginPartKind; readonly name: string };

/** What a fetched plugin holds, as the store read its manifest, its default folders and its marketplace entry. */
export type PluginRead = {
  readonly plugin: string;
  readonly skills: readonly PluginSkill[];
  readonly servers: readonly PluginServerRead[];
  readonly others: readonly PluginOtherPart[];
};

/** What installs of a plugin and what is left out; or the refusal of a plugin with nothing to install, still naming what is left out. */
export type PluginContents =
  | {
      readonly kind: 'installs';
      readonly skills: readonly PluginSkill[];
      readonly servers: readonly string[];
      readonly left: readonly PluginLeft[];
    }
  | { readonly kind: 'refused'; readonly message: string; readonly left: readonly PluginLeft[] };

/** Whether the library takes a plugin's server as it is. */
const installable = (server: PluginServerRead) => server.program === null && !server.variables && server.refusal === null;

/** Why a server the library does not take is left out. */
const reasonOf = (server: PluginServerRead) => {
  const reason: PluginLeftReason = server.program !== null ? 'local' : server.variables ? 'variables' : 'refused';
  return reason;
};

/** Whether `left` names the part `kind` `name` for `reason`. */
const names = (left: readonly PluginLeft[], kind: PluginPartKind, name: string, reason: PluginLeftReason) =>
  left.some((l) => l.kind === kind && l.name === name && l.reason === reason);

const pluginContentsSpec = spec<(read: PluginRead) => PluginContents>({
  requires: ({ input: [read] }) => read.plugin.length > 0,
  ensures: {
    refusedExactlyWhenNothingInstalls: {
      description: 'A plugin is refused exactly when it holds no skill and no server the library takes',
      condition: ({ input: [read], output }) =>
        (output.kind === 'refused') === (read.skills.length === 0 && !read.servers.some(installable)),
    },
    everySkillInstalls: {
      description: "Every skill of a plugin installs, in the plugin's order, at its folder",
      condition: ({ input: [read], output }) =>
        output.kind !== 'installs' ||
        (output.skills.length === read.skills.length &&
          output.skills.every((s, i) => s.name === read.skills.at(i)?.name && s.path === read.skills.at(i)?.path)),
    },
    serversTakenInstall: {
      description: 'Each server the library takes installs, and no other: the servers installed are exactly those the library takes',
      condition: ({ input: [read], output }) =>
        output.kind !== 'installs' ||
        (output.servers.every((n) => read.servers.some((s) => s.name === n && installable(s))) &&
          read.servers.every((s) => !installable(s) || output.servers.includes(s.name))),
    },
    serversNotTakenNamed: {
      description:
        'Each server the library does not take is left out and named, for the first reason that holds: local, then variables, then refused',
      condition: ({ input: [read], output }) =>
        read.servers.every((s) => installable(s) || names(output.left, 'mcp-server', s.name, reasonOf(s))),
    },
    refusalCarried: {
      description: "A server the library's rule refuses is left out with that rule's message",
      condition: ({ input: [read], output }) =>
        read.servers.every(
          (s) =>
            installable(s) ||
            s.program !== null ||
            s.variables ||
            output.left.some((l) => l.kind === 'mcp-server' && l.name === s.name && l.message === s.refusal),
        ),
    },
    programSaid: {
      description: 'A server whose program is no npm package Nemia takes is left out with the words that say why',
      condition: ({ input: [read], output }) =>
        read.servers.every(
          (s) =>
            s.program === null || output.left.some((l) => l.kind === 'mcp-server' && l.name === s.name && l.message === s.program),
        ),
    },
    otherPartsNamed: {
      description: 'Every hook, command, agent, language server and other part is left out and named, as not installed',
      condition: ({ input: [read], output }) => read.others.every((p) => names(output.left, p.kind, p.name, 'not-installed')),
    },
    leftIsWhatIsNotTaken: {
      description: 'What is left out is the servers not taken and the other parts, nothing more',
      condition: ({ input: [read], output }) =>
        output.left.every(
          (l) =>
            (l.kind === 'mcp-server' && read.servers.some((s) => s.name === l.name && !installable(s))) ||
            read.others.some((p) => p.kind === l.kind && p.name === l.name),
        ),
    },
  },
});

/** `pluginContentsOf`'s type, which `src/skills/plugin/plugin.ts` takes. */
export type PluginContentsOf = Implementation<typeof pluginContentsSpec>;

/**
 * One installed part as an update sees it, by digest: at the last install (null where the pin does not hold it, a part the plugin now
 * brings), in the library now (null where the library no longer holds it), in the plugin fetched now (null where the plugin no longer
 * holds it), and whether the person said to write over an edit.
 */
export type PartSeen = {
  readonly pinned: string | null;
  readonly local: string | null;
  readonly fetched: string | null;
  readonly discard: boolean;
};

/** Whether the library's copy differs from what was installed. */
const edited = (seen: PartSeen) => seen.pinned !== null && seen.local !== null && seen.local !== seen.pinned;

/** Whether the plugin's copy differs from what was installed, a part it removed among them. */
const moved = (seen: PartSeen) => seen.fetched !== seen.pinned;

const pluginPartUpdateSpec = spec<(seen: PartSeen) => PluginPartChange>({
  requires: ({ input: [seen] }) => seen.pinned !== null || seen.fetched !== null,
  ensures: {
    newPartAdded: {
      description: 'A part the plugin now brings, whose name the library does not hold, is added',
      condition: ({ input: [seen], output }) => seen.pinned !== null || seen.local !== null || output === 'added',
    },
    newPartHeld: {
      description: 'A part the plugin now brings, whose name the library already holds, is never written over',
      condition: ({ input: [seen], output }) => seen.pinned !== null || seen.local === null || output === 'held',
    },
    removedFromLibraryDropped: {
      description: 'An installed part the person removed from the library stays removed',
      condition: ({ input: [seen], output }) => seen.pinned === null || seen.local !== null || output === 'dropped',
    },
    editNeverWrittenOver: {
      description:
        'A part edited in the library, which the plugin changed or removed, is not touched unless the person says to discard the edit',
      condition: ({ input: [seen], output }) => !edited(seen) || seen.discard || !moved(seen) || output === 'edited',
    },
    editKeptWhenNothingNew: {
      description: 'A part edited in the library, which the plugin did not change, is kept as edited',
      condition: ({ input: [seen], output }) => !edited(seen) || seen.discard || moved(seen) || output === 'same',
    },
    discardRestores: {
      description: 'A part edited in the library, with the edit to be discarded, is written again from the plugin',
      condition: ({ input: [seen], output }) => !edited(seen) || !seen.discard || seen.fetched === null || output === 'changed',
    },
    goneFromPluginRemoved: {
      description:
        'An installed part the plugin no longer holds is removed from the library, where it is not edited or the edit is discarded',
      condition: ({ input: [seen], output }) =>
        seen.pinned === null || seen.local === null || seen.fetched !== null || (edited(seen) && !seen.discard) || output === 'removed',
    },
    changedWritten: {
      description: 'An installed part the plugin changed is written over, where it is not edited',
      condition: ({ input: [seen], output }) =>
        seen.pinned === null || seen.local === null || seen.fetched === null || !moved(seen) || edited(seen) || output === 'changed',
    },
    untouchedSame: {
      description: 'An installed part neither the plugin nor the person changed is kept',
      condition: ({ input: [seen], output }) =>
        seen.pinned === null || seen.local !== seen.pinned || seen.fetched !== seen.pinned || output === 'same',
    },
  },
});

/** `pluginPartUpdateOf`'s type, which `src/skills/plugin/plugin.ts` takes. */
export type PluginPartUpdateOf = Implementation<typeof pluginPartUpdateSpec>;
