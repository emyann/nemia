/**
 * The store's library as a factory reads it, from the files: what a factory has added (its record, else what its workflows resolve today),
 * what each add is, who uses a library item, and an add written or taken back, judged by `libraryAddRefusal`. Everything is read from disk
 * on each call, and a read writes nothing: a factory with no record keeps its adds derived until its first add or removal writes the record
 * whole.
 */
import fs from 'node:fs';
import path from 'node:path';
import { API_VERSION, type DefinitionOrigin, type LibraryAdd, type LibraryAddList } from 'objects';
import { AGENTS_FOLDER, SKILLS_FOLDER } from '../step/step.ts';
import { DEFAULT_NAMESPACE, type Factory, type FactoryListing, workedOn } from '../factory/factory.ts';
import { FactoryDoor, listedAt } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { serverUnnamed } from '../workflows/named-steps.verb.ts';
import { fromThrow } from '../door/door.store.ts';
import { agentFilesIn, agentSkillsGiven, ownAgentFiles, stepsFilled, stepsNaming, stepSkillsNamed } from '../roster/fills.store.ts';
import { givenSkillOf } from '../keys/index.ts';
import { REPOSITORY_HOLDER, volumeSkillsOf } from '../skills/read.store.ts';
import { libraryVolumesOf } from '../factory/volume/index.ts';
import { librarySkillOrigin, readSkillList, writeSkillList } from '../skills/skill-list.store.ts';
import { builtinServers, BUILTIN_SERVERS } from '../factory/servers/servers.store.ts';
import { Effect } from 'effect';
import { NotFound, type Refusal } from '../refusal/refusal.ts';
import { atRevisions, objectsListed, type AtRevisions, type ObjectQuery } from '../object/listed.verb.ts';
import { tried } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { BuiltinServer, FactoryServer } from '../factory/servers/index.ts';
import { addName, libraryAddRefusal, libraryAddState, libraryAddsOf, sameAdd, type LibraryRef } from './library.ts';
import { libraryAddsFile, libraryDir, libraryServers, readLibraryAdds, writeLibraryAdds } from './library.store.ts';

/**
 * When the factory `name`'s adds were last recorded, or the epoch where they never were.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export const recordedAt = (home: string, name: string) =>
  (fs.statSync(libraryAddsFile(home, name), { throwIfNoEntry: false })?.mtime ?? new Date(0)).toISOString();

/** A factory's adds, and whether they are its record's (`recorded`) or derived from what its workflows resolve today. */
export type FactoryAdds = { readonly recorded: boolean; readonly adds: readonly LibraryRef[] };

/** The factory `name` as its record reads in `listing`, or undefined for `default`, which has no record, and for one that does not read. */
const factoryNamed = (listing: readonly FactoryListing[], name: string) => {
  const found = listing.find((f) => f.name === name);
  return found === undefined || 'error' in found ? undefined : found;
};

/** Whether `file` is directly in the folder `dir`, by resolved path. */
const inFolder = (file: string, dir: string) => path.dirname(path.resolve(file)) === path.resolve(dir);

/** Every skill the agents of a factory's tree give (`<tree>/workflows/agents/*.md`); none where it has no such folder. */
const treeAgentSkills = (tree: string) => agentFilesIn(path.join(tree, 'workflows')).flatMap(agentSkillsGiven);

/** Whether a factory's tree holds the skill `skill` itself (`<tree>/workflows/skills/<skill>/SKILL.md`). */
const treeHoldsSkill = (tree: string, skill: string) => fs.existsSync(path.join(tree, 'workflows', SKILLS_FOLDER, skill, 'SKILL.md'));

/** The repositories the factory `name` is read on, or one undefined for the store's workflows alone; none for a factory with no file. */
function filledPlaces(listing: readonly FactoryListing[], name: string) {
  const factory = name === DEFAULT_NAMESPACE ? undefined : factoryNamed(listing, name);
  if (name !== DEFAULT_NAMESPACE && factory === undefined) return undefined;
  const repos = factory === undefined || workedOn(factory).length === 0 ? [undefined] : workedOn(factory);
  return { factory, repos };
}

/** Each of `read` over the places of the factory `name`, a place that cannot be listed skipped. */
function overPlaces<T>(
  listing: readonly FactoryListing[],
  name: string,
  read: (repo: string | undefined, factory: Factory | undefined) => T[],
) {
  const places = filledPlaces(listing, name);
  if (places === undefined) return [];
  return places.repos.flatMap((repo) => {
    try {
      return read(repo, places.factory);
    } catch {
      return [];
    }
  });
}

/** The files of the agents the steps of the factory `name` are credited to (`stepsFilled`), on each of its repositories. */
const filledFiles = (listing: readonly FactoryListing[], home: string, name: string) =>
  new Set(overPlaces(listing, name, (repo, factory) => stepsFilled(repo, home, factory).map((filled) => path.resolve(filled.file))));

/**
 * The library agents the factory `name` resolves today, from the steps it fills: each library agent a step is credited to
 * (`stepsFilled`, the file a start would run).
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
function derivedAddsIn(listing: readonly FactoryListing[], home: string, name: string) {
  const files = filledFiles(listing, home, name);
  const agentsDir = path.join(libraryDir(home), AGENTS_FOLDER);
  const adds: LibraryRef[] = [];
  for (const file of [...files].sort()) {
    const ref = { kind: 'Agent', name: path.basename(file, '.md') } satisfies LibraryRef;
    if (inFolder(file, agentsDir) && !adds.some((a) => sameAdd(a, ref))) adds.push(ref);
  }
  return adds;
}

/**
 * The library skills the factory `name` resolves today: each skill an agent that fills a step gives, and each a step names on its own
 * `skills:` line, that the library holds, in the order they are found.
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export function derivedSkillsIn(listing: readonly FactoryListing[], home: string, name: string) {
  const skills: string[] = [];
  const add = (skill: string) => {
    if (!skill.includes(':') && librarySkillOrigin(home, skill) !== undefined && !skills.includes(skill)) skills.push(skill);
  };
  for (const file of [...filledFiles(listing, home, name)].sort()) for (const skill of agentSkillsGiven(file)) add(skill);
  for (const skill of overPlaces(listing, name, (repo, factory) => stepSkillsNamed(repo, home, factory))) add(skill);
  return skills;
}

/**
 * The agents and the steps of the factory `name` that name skills, each with the skills it names, as the factory's list has them: an
 * agent that fills a step of it (its `skills:` line), and a step (its own `skills:` line, as `<workflow>/<step>`). A `<skill>@<volume>` is
 * the skill, a skill named with its folder (`folder:name`) is itself, and any other name with a `:` is left out. An agent the factory holds
 * that fills no step is there for the skills it names with their folder alone, which nothing else lists. `builtin` says every step
 * it stands for is of a built-in workflow, whose own skills they find.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export const skillNamers = (home: string, name: string) =>
  Effect.flatMap(listedAt(home), (listing) =>
    fromThrow(() => {
      const withFolder = (skill: string) => givenSkillOf(skill)?.folder !== undefined;
      const rowsNamed = (skills: readonly string[]) =>
        skills.filter((skill) => !skill.includes(':') || withFolder(skill)).map((skill) => skill.split('@')[0] ?? skill);
      const filled = overPlaces(listing, name, (repo, factory) => stepsFilled(repo, home, factory)).map(({ from, file }) => ({
        from,
        file: path.resolve(file),
      }));
      const agents = [...new Set(filled.map(({ file }) => file))].sort().map((file) => ({
        by: 'agent' as const,
        builtin: filled.every((one) => one.file !== file || one.from === 'builtin'),
        name: path.basename(file, '.md'),
        skills: rowsNamed(agentSkillsGiven(file)),
      }));
      const factory = factoryNamed(listing, name);
      const idle = (factory === undefined ? [] : ownAgentFiles(factory))
        .filter((file) => filled.every((one) => one.file !== file))
        .map((file) => ({
          by: 'agent' as const,
          builtin: false,
          name: path.basename(file, '.md'),
          skills: agentSkillsGiven(file).filter(withFolder),
        }));
      const steps = overPlaces(listing, name, (repo, factory) => stepsNaming(repo, home, factory)).map(({ from, step, skills }) => ({
        by: 'step' as const,
        builtin: from === 'builtin',
        name: step,
        skills: rowsNamed(skills),
      }));
      return [...agents, ...idle, ...steps].filter(({ skills }) => skills.length > 0);
    }),
  );

/**
 * The factory `name`'s adds as `listing` reads: its record's where it has one, else those derived from its workflows (`libraryAddsOf`).
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
function addsIn(listing: readonly FactoryListing[], home: string, name: string) {
  const recorded = readLibraryAdds(home, name);
  return {
    recorded: recorded !== undefined,
    adds: libraryAddsOf(recorded, recorded === undefined ? derivedAddsIn(listing, home, name) : []),
  };
}

/**
 * The factory `name`'s adds: its record's where it has one, else those derived from its workflows (`libraryAddsOf`), the factories read
 * through the Factory door.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export const factoryAdds = (home: string, name: string) =>
  Effect.flatMap(listedAt(home), (listing) => fromThrow(() => addsIn(listing, home, name)));

/**
 * Where the library holds the item `ref`: the person's (`user`), a builtin, or undefined where it holds none.
 * @param home The store's root.
 * @param ref The item, by its kind and its name.
 */
function libraryOrigin(home: string, ref: LibraryRef) {
  if (ref.kind === 'Agent')
    return (fs.statSync(path.join(libraryDir(home), AGENTS_FOLDER, `${ref.name}.md`), { throwIfNoEntry: false })?.isFile()
      ? 'user'
      : undefined) satisfies DefinitionOrigin | undefined as DefinitionOrigin | undefined;
  if (libraryServers(home)[ref.name] !== undefined) return 'user' satisfies DefinitionOrigin | undefined as DefinitionOrigin | undefined;
  return (builtinServers(BUILTIN_SERVERS).some((s) => s.name === ref.name) ? 'builtin' : undefined) satisfies
    | DefinitionOrigin
    | undefined as DefinitionOrigin | undefined;
}

/**
 * The origins of the factory `name`'s own that hold the item `ref` first: its tree's (`factory`), or its repository's (`repo`).
 * @param home The store's root.
 * @param name The factory's name.
 * @param ref The item.
 */
function ownOrigins(listing: readonly FactoryListing[], name: string, ref: LibraryRef) {
  const factory = name === DEFAULT_NAMESPACE ? undefined : factoryNamed(listing, name);
  if (factory === undefined || ref.kind === 'McpServer') return [] satisfies DefinitionOrigin[] as DefinitionOrigin[];
  const at = (root: string) => fs.existsSync(path.join(root, AGENTS_FOLDER, `${ref.name}.md`));
  const out: DefinitionOrigin[] = [];
  if (factory.tree !== undefined && at(path.join(factory.tree, 'workflows'))) out.push('factory');
  if (workedOn(factory).some((repo) => at(path.join(path.resolve(repo), REPOSITORY_HOLDER)))) out.push('repo');
  return out satisfies DefinitionOrigin[];
}

/** What to do about an add the library no longer holds. */
const missingFix = (factory: string, ref: LibraryRef) =>
  `${ref.kind} ${ref.name} is no longer in the library: make it again there, or take the add off with nemia library rm ${ref.kind} ${ref.name} --factory ${factory}.`;

/**
 * What the add `ref` of the factory `name` is there, the factories as `listing` reads them: its spec and its status.
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root.
 * @param name The factory's name.
 * @param ref The add.
 * @param recorded Whether the factory's adds are its record's.
 */
function addStateIn(listing: readonly FactoryListing[], home: string, name: string, ref: LibraryRef, recorded: boolean) {
  const held = libraryOrigin(home, ref);
  const own = ownOrigins(listing, name, ref);
  const state = libraryAddState([...own, ...(held === undefined ? [] : [held])]);
  const shadowedBy = state === 'shadowed' ? own[0] : undefined;
  return {
    spec: { kind: ref.kind, name: ref.name },
    status: {
      state,
      recorded,
      ...(shadowedBy !== undefined && { shadowedBy }),
      ...(held !== undefined && { origin: held }),
      ...(state === 'missing' && { message: missingFix(name, ref) }),
    },
  } satisfies Pick<LibraryAdd, 'spec' | 'status'>;
}

/**
 * The add `ref` of the factory `name` as an object, with what it is there, the factories as `listing` reads them.
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root.
 * @param name The factory's name.
 * @param ref The add.
 * @param recorded Whether the factory's adds are its record's.
 * @param at The revisions of the LibraryAdd kind.
 */
function addObjectIn(listing: readonly FactoryListing[], home: string, name: string, ref: LibraryRef, recorded: boolean, at: AtRevisions) {
  return {
    apiVersion: API_VERSION,
    kind: 'LibraryAdd',
    metadata: {
      name: addName(ref),
      namespace: name,
      creationTimestamp: recordedAt(home, name),
      resourceVersion: at.stamp(name, addName(ref)),
    },
    ...addStateIn(listing, home, name, ref, recorded),
  } satisfies LibraryAdd as LibraryAdd;
}

/**
 * The add `ref` of the factory `name` as an object, with what it is there, the factories read through the Factory door.
 * @param home The store's root.
 * @param name The factory's name.
 * @param ref The add.
 * @param recorded Whether the factory's adds are its record's.
 */
export const libraryAddObject = Effect.fn('libraryAddObject')(function* (home: string, name: string, ref: LibraryRef, recorded: boolean) {
  const at = yield* atRevisions('LibraryAdd', home);
  const listing = yield* listedAt(home);
  return yield* fromThrow(() => addObjectIn(listing, home, name, ref, recorded, at));
});

/**
 * The add named `addname`, `<kind>.<name>`, read as a reference; undefined where it names no kind of the library.
 * @param addname The add's object name.
 */
export function refOf(addname: string) {
  const dot = addname.indexOf('.');
  const kind = addname.slice(0, dot);
  const name = addname.slice(dot + 1);
  if (dot < 1 || !name || (kind !== 'Agent' && kind !== 'McpServer')) return undefined;
  return { kind, name } satisfies LibraryRef | undefined;
}

/**
 * Adds the item `ref` to the factory `name`, or takes the add off, writing its record whole from what it holds now (derived, where it has
 * no record yet). Refused (`NotFound`) as `libraryAddRefusal` refuses: an add of what the library does not hold, a removal of what was
 * never added.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 * @param does Whether the item is added or its add taken off.
 * @param ref The item.
 * @param dryRun Whether to judge only: every refusal is made and no record is written.
 */
export const writeLibraryAdd = Effect.fn('writeLibraryAdd')(function* (
  home: string,
  name: string,
  does: 'add' | 'remove',
  ref: LibraryRef,
  dryRun = false,
) {
  const listing = yield* listedAt(home);
  const { adds } = yield* tried(() => addsIn(listing, home, name));
  const added = adds.some((a) => sameAdd(a, ref));
  const refused = libraryAddRefusal(does, libraryOrigin(home, ref) !== undefined, added);
  if (refused !== null)
    return yield* Effect.fail(new NotFound({ message: refused.message, details: { kind: 'LibraryAdd', name: `${ref.kind}.${ref.name}` } }));
  const now = does === 'add' ? (added ? adds : [...adds, ref]) : adds.filter((a) => !sameAdd(a, ref));
  if (!dryRun) yield* tried(() => writeLibraryAdds(home, name, now));
  const at = yield* atRevisions('LibraryAdd', home);
  return yield* tried(() => addObjectIn(listing, home, name, ref, true, at) satisfies LibraryAdd);
});

/**
 * The factories that use the library item `ref`: each whose adds hold it (its record, else derived from the steps it fills), `default`
 * among them; and for a workflow (`kind` Workflow), each factory that attaches it. Sorted.
 * @param home The store's root.
 * @param ref The item, or a workflow by its name.
 */
export const libraryUsers = (home: string, ref: LibraryRef | { readonly kind: 'Workflow'; readonly name: string }) =>
  Effect.map(listedAt(home), (listing) => {
    const factories = listing.filter((f): f is Factory & { file: string } => !('error' in f));
    if (ref.kind === 'Workflow')
      return factories
        .filter((f) => f.workflows.includes(ref.name))
        .map((f) => f.name)
        .sort();
    const target = ref;
    const used = (name: string) => {
      const added: LibraryRef = { kind: target.kind, name: target.name };
      return addsIn(listing, home, name).adds.some((a) => sameAdd(a, added));
    };
    return [DEFAULT_NAMESPACE, ...factories.map((f) => f.name)]
      .filter((name) => {
        try {
          return used(name);
        } catch {
          return false;
        }
      })
      .sort();
  });

/** `read`'s names, none where it cannot be read. */
const namesOr = (read: () => readonly string[]) => {
  try {
    return read();
  } catch {
    return [];
  }
};

/**
 * The library skills the agents and steps of the factory `name` name on their own `skills:` lines, each agent of its tree among them
 * whether or not it fills a step, but those its own folders hold (its tree, its home, its volumes), which a session is given instead.
 */
function skillsNamedFrom(listing: readonly FactoryListing[], home: string, name: string) {
  const factory = listing.find((f): f is Factory & { file: string } => !('error' in f) && f.name === name);
  const tree = factory?.tree;
  const held = new Set(
    volumeSkillsOf(tree === undefined ? undefined : path.join(tree, 'home'), factory === undefined ? [] : libraryVolumesOf(factory)).map(
      (skill) => skill.name,
    ),
  );
  const given = tree === undefined ? [] : treeAgentSkills(tree).filter((skill) => librarySkillOrigin(home, skill) !== undefined);
  return [...derivedSkillsIn(listing, home, name), ...given].filter(
    (skill) => !held.has(skill) && (tree === undefined || !treeHoldsSkill(tree, skill)),
  );
}

/**
 * The factories that use each skill of the library, by the skill's name: each whose list holds a row of it, and each whose agents or steps
 * name it, since a skill named is given with no row (`skillsNamedFrom`). The names sorted; a skill nobody uses is left out.
 * @param home The store's root.
 */
export const librarySkillUsers = (home: string) =>
  Effect.map(listedAt(home), (listing) => {
    const users = new Map<string, string[]>();
    const factories = listing.flatMap((f) => ('error' in f ? [] : [f.name]));
    for (const name of [...new Set([DEFAULT_NAMESPACE, ...factories])].sort()) {
      const used = [...namesOr(() => Object.keys(readSkillList(home, name))), ...namesOr(() => skillsNamedFrom(listing, home, name))];
      for (const skill of new Set(used)) users.set(skill, [...(users.get(skill) ?? []), name]);
    }
    return users;
  });

/**
 * Each factory's library adds as the tick's pass reads them, for the feed (`addsLines`): for `default` and every factory that records its
 * adds, whether one is `missing`, and each missing add's fix, joined. A record that does not read is said missing too, its refusal's
 * words the fix, since it gates every name. A factory with no record is left out: its adds are what it runs.
 * @param home The store's root.
 */
export const addsMissingNow = (home: string) =>
  Effect.map(listedAt(home), (listing) => {
    const listed = listing.flatMap((f) => ('error' in f ? [] : [f.name]));
    return [...new Set([DEFAULT_NAMESPACE, ...listed])].flatMap((factory) => {
      let adds: readonly LibraryRef[] | undefined;
      try {
        adds = readLibraryAdds(home, factory);
      } catch (e) {
        return [{ factory, missing: true, message: e instanceof Error ? e.message : String(e) }];
      }
      if (adds === undefined) return [];
      const fixes = adds.flatMap((ref) => addStateIn(listing, home, factory, ref, true).status.message ?? []);
      return [{ factory, missing: fixes.length > 0, ...(fixes.length > 0 && { message: fixes.join(' ') }) }];
    });
  });

/**
 * The library's MCP servers the factory `name` has added, by name: the person's record of each, else Nemia's builtin of that name. None
 * for a factory with no record of its adds, since the library held no server before adds were recorded.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export function addedServers(home: string, name: string) {
  return Object.fromEntries(addedServerList(home, name).map((a) => [a.name, a.server]));
}

/** One library server a factory added, with where the library keeps it: the person's record (`user`) or Nemia's builtin. */
export type AddedServer = {
  readonly name: string;
  readonly server: FactoryServer;
  readonly origin: 'user' | 'builtin';
};

/**
 * The library's MCP servers the factory `name` has added, each with where the library keeps it: the person's record of it, else Nemia's
 * builtin of that name. None for a factory with no record of its adds.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export function addedServerList(home: string, name: string) {
  const adds = readLibraryAdds(home, name) ?? [];
  const mine = libraryServers(home);
  const builtin = builtinServers(BUILTIN_SERVERS);
  const out: AddedServer[] = [];
  for (const ref of adds) {
    if (ref.kind !== 'McpServer') continue;
    const own = mine[ref.name];
    if (own !== undefined) {
      out.push({ name: ref.name, server: own, origin: 'user' });
      continue;
    }
    const given = builtin.find((s) => s.name === ref.name);
    if (given !== undefined) out.push({ name: ref.name, server: withoutName(given), origin: 'builtin' });
  }
  return out;
}

/**
 * `addedServerList`, or none where the adds cannot be read, as a factory's sessions are handed none (`recordedServers`).
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export function addedServersReadable(home: string, name: string) {
  try {
    return addedServerList(home, name);
  } catch {
    return [];
  }
}

/** A builtin server as a record holds it: its fields but its name. */
const withoutName = ({ name: _name, ...server }: BuiltinServer) => server;

/**
 * Adds to the factory `name`'s list of skills each builtin skill an agent of its tree gives that neither its tree nor the list holds, as a
 * row only named, so a template's apply and upgrade bring the builtins its agents name.
 * @param home The store's root.
 * @param name The factory's name.
 * @param tree The factory's tree, whose `workflows/agents/` and `workflows/skills/` are read.
 */
export function addTemplateBuiltins(home: string, name: string, tree: string) {
  const list = readSkillList(home, name);
  const wanted = treeAgentSkills(tree).filter(
    (skill, i, all) =>
      !skill.includes(':') &&
      !treeHoldsSkill(tree, skill) &&
      librarySkillOrigin(home, skill) === 'builtin' &&
      list[skill] === undefined &&
      all.indexOf(skill) === i,
  );
  if (wanted.length)
    writeSkillList(home, name, { ...list, ...Object.fromEntries(wanted.map((skill) => [skill, { gets: 'named' as const }])) });
}

/**
 * The add `addname` (`<kind>.<name>`) of the factory `factory` written or taken off, as a program over the store's root: what the api's
 * LibraryAdd put and delete run. Refused (`NotFound`) for a name that is no add, (`Conflict`)
 * for a server's add taken off while a step names it and the factory records none of its own, and as `writeLibraryAdd` refuses.
 * @param factory The factory's name, `default` among them.
 * @param does Whether the item is added or its add taken off.
 * @param addname The add's object name, `<kind>.<name>`.
 * @param dryRun Whether to judge only: nothing is written.
 */
export const libraryAddWritten = (factory: string, does: 'add' | 'remove', addname: string, dryRun = false) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    const ref = refOf(addname);
    if (ref === undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `${addname} is no add: name it <kind>.<name>, its kind Agent or McpServer.`,
          details: { kind: 'LibraryAdd', name: addname },
        }),
      );
    if (does === 'remove' && ref.kind === 'McpServer') {
      const own = yield* (yield* FactoryDoor).servers.read(FactoryName.read(factory));
      if (!Object.hasOwn(own, ref.name)) yield* serverUnnamed(factory, ref.name);
    }
    return yield* writeLibraryAdd(home, factory, does, ref, dryRun);
  }) satisfies Effect.Effect<LibraryAdd, Refusal, StoreRoot>;

/**
 * A page of the factory `name`'s adds (`LibraryAddList`), each with its state, cut by the list's query as every list is.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 * @param query The list's query: its selector, limit and token.
 */
export const libraryAddList = Effect.fn('libraryAddList')(function* (home: string, name: string, query: ObjectQuery) {
  const at = yield* atRevisions('LibraryAdd', home);
  const listing = yield* listedAt(home);
  const { recorded, adds } = addsIn(listing, home, name);
  const listed: LibraryAddList = yield* objectsListed(
    'LibraryAdd',
    adds.map((ref) => addObjectIn(listing, home, name, ref, recorded, at)),
    query,
    'library add',
    at.head,
  );
  return listed;
});

/**
 * The factory `name`'s add `addname` (`<kind>.<name>`), with its state; `NotFound` for a name that is no add of it.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 * @param addname The add's object name, `<kind>.<name>`.
 */
export const libraryAddNamed = Effect.fn('libraryAddNamed')(function* (home: string, name: string, addname: string) {
  const ref = refOf(addname);
  const at = yield* atRevisions('LibraryAdd', home);
  const listing = yield* listedAt(home);
  const { recorded, adds } = addsIn(listing, home, name);
  if (ref === undefined || !adds.some((a) => sameAdd(a, ref)))
    return yield* Effect.fail(
      new NotFound({
        message: `${name} has no add ${addname}: list them with GET /api/namespaces/${name}/libraryadds, or add it with nemia library add.`,
        details: { kind: 'LibraryAdd', name: addname },
      }),
    );
  return addObjectIn(listing, home, name, ref, recorded, at) satisfies LibraryAdd;
});
