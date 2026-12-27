/**
 * The skills as the board reads them — the Skill objects of a namespace (`objects.ts`), by place, each seen as a `SkillRow`, and one on its
 * page as a `SkillDetail` — a builtin skill copied into your library, and one of yours written on the board, through the Skill object.
 */
import { queryOptions } from '@tanstack/react-query';
import {
  DEFAULT_NAMESPACE,
  type DefinitionOrigin,
  type Skill,
  type SkillHeldIn,
  type SkillInstalled,
  type SkillList,
  type SkillGets,
  type SkillUseList,
} from 'objects';
import { library, skills as served, skillUses, type Refuse } from './objects.ts';
import { namespaceOf } from './namespace.ts';
import { cardEntryOf, originWord, type AgentSkill, type SkillCost, type SkillSource } from './library.ts';
import type { PagePlace } from './workflows.ts';

/** One skill as the picker lists it, off its Skill object: its card entry or why no agent can be given it. */
export type SkillRow = {
  name: string;
  from: SkillSource;
  dir: string;
  entry: AgentSkill | null;
  error: string | null;
  preload: boolean;
  cost: SkillCost | null;
  /** The agents of yours that give it. */
  usedBy: string[];
  /** A builtin skill's name, where an agent of yours already finds a skill of it; null elsewhere. */
  found: Extract<DefinitionOrigin, 'user' | 'repo'> | null;
};

/** One place, in the order an agent of yours finds a name, the builtin last; its folder, null where it holds no skill to say it. */
export type SkillPlace = { from: SkillSource; dir: string | null; skills: SkillRow[] };

/** The folder a skill's folder is in: its place's. */
const parentOf = (dir: string) => dir.replace(/[\\/]+$/, '').replace(/[\\/][^\\/]*$/, '');

/** A Skill, as the picker lists it (`SkillRow`). */
const skillRowOf = (skill: SkillList['items'][number]) => ({
  name: skill.metadata.name,
  from: skill.status.origin,
  dir: skill.status.dir,
  entry: skill.status.entry ? cardEntryOf(skill.status.entry) : null,
  error: skill.status.error,
  preload: skill.status.preload,
  cost: skill.status.cost ? { ...skill.status.cost } : null,
  usedBy: skill.status.usedBy.filter((u) => u.from === 'user').map((u) => u.name),
  found: skill.status.found,
});

/**
 * The places a namespace's skills are listed by, in the order an agent of yours finds a name: in a factory, its own tree, your library,
 * its repository's and Nemia's; in the default namespace, which works on no repository, your library and Nemia's.
 */
const skillOrigins = (namespace: string) =>
  (namespace === DEFAULT_NAMESPACE ? ['user', 'builtin'] : ['factory', 'user', 'repo', 'builtin']) satisfies DefinitionOrigin[];

/**
 * Every skill of `namespace`'s places, a list each read by its origin (`?origin=`), shadowed or not, read from disk on each request; keyed
 * `['skills']` in the default namespace, the key every write of a skill reads again by.
 */
const skillsInQuery = (namespace: string) =>
  queryOptions({
    queryKey: namespace === DEFAULT_NAMESPACE ? ['skills'] : ['skills', namespace],
    queryFn: () =>
      Promise.all(
        skillOrigins(namespace).map(async (from) => {
          const skills = (await served.list(namespace, { origin: from })).map(skillRowOf);
          return { from, dir: skills[0] ? parentOf(skills[0].dir) : null, skills };
        }),
      ) satisfies Promise<SkillPlace[]>,
  });

/**
 * One row of a factory's Skills page: the skill's name and what it is for, where it is stored (and by which volume), who gets it, whether
 * someone chose that, whether the home's settings turn it off, the agents and steps that name it, and whether it is missing.
 */
export type FactorySkillRow = {
  name: string;
  /** The name as a `skills:` line spells it: with its volume (`<skill>@<volume>`) where two volumes hold the name. */
  written: string;
  description: string | null;
  origin: DefinitionOrigin | null;
  storedIn: SkillHeldIn | null;
  volume: string | null;
  /** The repository's folder of skills it is read from, for one named with its folder (`<folder>:<name>`); null for any other. */
  folder: string | null;
  gets: SkillGets;
  repository: string | null;
  chosen: boolean;
  /** Whether only the steps of Nemia's built-in workflows find it: no row, and no other agent's line, reaches it. */
  workflowOnly: boolean;
  homeOff: boolean;
  namedBy: string[];
  missing: boolean;
  /** Where it was installed from and what it is pinned to, where it was installed from a source; null where it was not. */
  installed: SkillInstalled | null;
};

/** The place a skill's page is read from, by where the skill is stored; null for a skill found nowhere. */
const originOfStored = (storedIn: SkillHeldIn | null) =>
  storedIn === null
    ? null
    : (
        {
          home: 'factory',
          factory: 'factory',
          repository: 'repo',
          dependency: 'repo',
          shared: 'repo',
          library: 'user',
          builtin: 'builtin',
        } as const satisfies Record<SkillHeldIn, DefinitionOrigin>
      )[storedIn];

/** The name of a SkillUse's skill as a `skills:` line spells it: the bare one, but where the api lists it for each volume that holds it. */
const writtenOf = (use: SkillUseList['items'][number], served: ReadonlyMap<string, unknown>) => {
  const inVolume = `${use.metadata.name}@${use.status.volume}`;
  return !served.has(use.metadata.name) && served.has(inVolume) ? inVolume : use.metadata.name;
};

/**
 * A SkillUse, with the Skill of its name where one is read, as the factory's Skills page lists it (`FactorySkillRow`).
 * @param use The row of the factory's list.
 * @param served The skills the factory is served, by name.
 */
export const factorySkillRowOf = (use: SkillUseList['items'][number], served: ReadonlyMap<string, SkillList['items'][number]>) => {
  const written = writtenOf(use, served);
  const skill = served.get(written);
  return {
    name: use.metadata.name,
    written,
    description: skill?.spec.description ?? skill?.status.entry?.description ?? null,
    origin: originOfStored(use.status.storedIn),
    storedIn: use.status.storedIn,
    volume: use.status.volume,
    folder: use.status.folder,
    gets: use.status.gets,
    repository: use.spec.repository ?? null,
    chosen: use.status.chosen,
    workflowOnly: use.status.workflowOnly,
    homeOff: use.status.homeOff,
    namedBy: [...new Set(use.status.namedBy.map((who) => who.name))],
    missing: use.status.state === 'missing',
    installed: skill?.status.installed ?? null,
  } satisfies FactorySkillRow;
};

/**
 * Every skill a factory uses, once each, with where it is stored and who gets it: the table of its Skills page.
 * @param factory The factory's name.
 */
export const factorySkillTableQuery = (factory: string) =>
  queryOptions({
    queryKey: ['skills', 'table', factory],
    queryFn: async () => {
      const [uses, skills] = await Promise.all([skillUses.list(namespaceOf(factory)), served.list(namespaceOf(factory))]);
      const byName = new Map(skills.map((skill) => [skill.metadata.name, skill]));
      return uses.map((use) => factorySkillRowOf(use, byName)) satisfies FactorySkillRow[];
    },
  });

/**
 * Says who gets the skill `skill` in the factory `factory`: its row as it then reads. Rejects with a `WriteRefusal` in the package's words.
 * @param factory The factory's name.
 * @param skill The skill's name.
 * @param gets Who gets it.
 * @param repository The volume of the repository whose runs get it, where it is given to one and no repository stores it.
 */
export const setSkillGets = (factory: string, skill: string, gets: SkillGets, repository?: string) =>
  skillUses.put(namespaceOf(factory), skill, { gets, ...(repository === undefined ? {} : { repository }) });

/** One skill of the store's library as the Add box reads it (`LibrarySkill`), with what it is for. */
export type LibrarySkillChoice = {
  name: string;
  description: string | null;
  origin: 'user' | 'builtin';
  error: string | null;
  found: Extract<DefinitionOrigin, 'user' | 'repo'> | null;
};

/**
 * The skills of the store's library, your own and Nemia's, for the Add box: each with whose it is, why its SKILL.md does not read, and,
 * for one of Nemia's own, where its name is found first. Keyed under `['skills']`, so a write of the Skills page reads it again.
 */
export const librarySkillChoicesQuery = () =>
  queryOptions({
    queryKey: ['skills', 'library-choices'],
    queryFn: async () =>
      (await library.skills()).map((skill) => ({
        name: skill.metadata.name,
        description: skill.spec.description ?? skill.status.entry?.description ?? null,
        origin: skill.status.origin === 'builtin' ? 'builtin' : 'user',
        error: skill.status.error ?? (skill.status.entry === null ? 'Its SKILL.md does not read.' : null),
        found: skill.status.found,
      })) satisfies LibrarySkillChoice[],
  });

/** A skill of the store's library as its page says who uses it: whose it is, its folder, its version, and the factories that use it. */
export type LibrarySkill = { origin: 'user' | 'builtin'; dir: string; version: string; factories: string[] };

/**
 * One skill of the store's library with the factories that use it, read from disk now. Keyed under `['skills']`, so a write of a skill or
 * of a factory's list reads it again.
 * @param origin Whose it is: yours, or Nemia's own.
 * @param name The skill's name, its folder's.
 */
export const librarySkillQuery = (origin: 'user' | 'builtin', name: string) =>
  queryOptions({
    queryKey: ['skills', 'library', origin, name],
    queryFn: async () => {
      const skill = await library.skill(name, origin);
      return {
        origin,
        dir: skill.status.dir,
        version: skill.metadata.resourceVersion,
        factories: [...(skill.status.factories ?? [])],
      } satisfies LibrarySkill;
    },
  });

/**
 * Removes a skill of your library, its folder with it. Rejects with a `WriteRefusal` in the package's words: one changed since it was
 * read, or one a factory uses.
 * @param name The skill's name, its folder's.
 * @param version The version it was read at (`LibrarySkill.version`).
 */
export const removeLibrarySkill = (name: string, version: string) => library.removeSkill(name, version);

/** What the Library's Add asks of a source: the text typed, the skill's name where it holds several, and the commit shown. */
export type InstallSource = { source: string; skill?: string; commit?: string };

/** The install a source typed in the box asks for: trimmed, with the skill's name only where one is given. */
const sourceInstall = (from: InstallSource) => ({
  source: from.source.trim(),
  ...(from.skill !== undefined && from.skill.trim() !== '' && { skill: from.skill.trim() }),
  ...(from.commit !== undefined && { commit: from.commit }),
});

/**
 * What installing a skill from a catalog or a URL would pin: its name, description and where it is from, the commit, the license and the
 * catalog's trust label. A dry run of the install itself, so what is shown is what is pinned; it writes nothing. Not read until a
 * source is typed.
 * @param from The source and, where it holds several, the skill's name.
 */
export const skillInstallPlanQuery = (from: InstallSource | null) =>
  queryOptions({
    retry: false,
    queryKey: ['install-plan', from?.source ?? '', from?.skill ?? ''],
    enabled: from !== null && from.source.trim() !== '',
    queryFn: () => served.plan(sourceInstall(from ?? { source: '' }), refused),
  });

/**
 * Installs a skill from its source into your library at the commit the person was shown; a ref that moved since is refused. Rejects with a
 * `SkillRefusal` in the api's words.
 * @param from The source, the skill's name where it holds several, and the commit shown.
 */
export const installSkill = (from: InstallSource) => served.install(sourceInstall(from), refused);

/**
 * Takes the skill `skill` off the factory's list. Rejects with a `WriteRefusal` in the package's words.
 * @param factory The factory's name.
 * @param skill The skill's name.
 */
export const removeSkill = (factory: string, skill: string) => skillUses.remove(namespaceOf(factory), skill);

/**
 * Every skill of a factory's places, each with what it is for.
 * @param factory The factory's name.
 */
export const factorySkillsQuery = (factory: string) => skillsInQuery(namespaceOf(factory));

/** Every skill the picker lists, by place, in the default namespace. */
export const skillsQuery = skillsInQuery(DEFAULT_NAMESPACE);

/** A copy the api refused: its words, and its status — 404 for a skill Nemia does not ship, 409 for a name your library has already. */
export class SkillRefusal extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.status = status;
  }
}

/** How a skill's write is refused: a `SkillRefusal` in the api's words, with its status. */
const refused: Refuse = (words, status) => new SkillRefusal(words, status);

/**
 * Copy the builtin skill `name` into your library, a write of its own: an agent of yours can then be given it.
 * @param name The skill's name, its folder's.
 */
export const copySkill = async (name: string) => ({
  skill: skillRowOf(await served.copy(name, refused)),
});

/**
 * A skill as it is written — its name (its folder), a human title, what it does, its card's tags and examples, whether it is loaded every
 * turn, and its instructions. Left out, `preload` keeps the line the file has.
 */
export type SkillDraft = {
  name: string;
  title?: string | null;
  description?: string | null;
  tags?: string[] | null;
  examples?: string[] | null;
  preload?: boolean;
  body: string;
};

/** An agent that gives a skill, by its place and its name. */
export type SkillUser = { from: Extract<DefinitionOrigin, 'factory' | 'user' | 'repo' | 'builtin'>; name: string };

/**
 * One skill on its page — its row, the version a write carries back, its draft (null where its SKILL.md does not read, `body` its
 * instructions all the same), the agents of either place that give this very folder, and the `cp -r` that moves it to the other place.
 */
export type SkillDetail = {
  skill: SkillRow;
  version: string;
  draft: SkillDraft | null;
  body: string;
  /** Its SKILL.md as written, frontmatter and all; null where it could not be read. */
  source: string | null;
  users: SkillUser[];
  copyHint: string | null;
  /** Where it was installed from and what it is pinned to, where it was installed from a source; null where it was not. */
  installed: SkillInstalled | null;
};

/** A skill written, as its page now reads it. */
export type SkillSaved = SkillDetail;

/** The draft keys a Skill's spec may say besides its body: one of them there, it reads as a draft. */
const DRAFT_KEYS = ['title', 'description', 'tags', 'examples', 'preload'] as const;

/** A skill's draft, off its spec: null where its SKILL.md does not read as one (`spec` its body alone, `status.error` saying why). */
const draftOf = (skill: Skill) => {
  const { spec } = skill;
  if (skill.status.error !== null && !DRAFT_KEYS.some((key) => Object.hasOwn(spec, key))) return null;
  return {
    name: skill.metadata.name,
    ...(spec.title === undefined ? {} : { title: spec.title }),
    ...(spec.description === undefined ? {} : { description: spec.description }),
    ...(spec.tags === undefined ? {} : { tags: spec.tags && [...spec.tags] }),
    ...(spec.examples === undefined ? {} : { examples: spec.examples && [...spec.examples] }),
    ...(spec.preload === undefined ? {} : { preload: spec.preload }),
    body: spec.body,
  };
};

/** A Skill, as its page reads it (`SkillDetail`). */
const skillDetailOf = (skill: Skill) =>
  ({
    skill: skillRowOf(skill),
    version: skill.metadata.resourceVersion,
    draft: draftOf(skill),
    body: skill.spec.body,
    source: skill.status.source,
    users: skill.status.usedBy.map((u) => ({ ...u })),
    copyHint: skill.status.copyHint,
    installed: skill.status.installed ?? null,
  }) satisfies SkillDetail as SkillDetail;

/**
 * One skill, read from disk now, in `place`'s factory on its repository (none: the default namespace): its page's read. Under
 * `skillsQuery`'s key, so a write that reads the list again reads it again too.
 * @param from The origin it is read from (`yours`, `repo`, `factory`, `builtin`); a word no origin has reads with none.
 * @param name The skill's name, its folder's.
 * @param place The factory and repository it is read in; empty for the default namespace on no repository.
 */
export const skillQuery = (from: string, name: string, place: PagePlace = {}) =>
  queryOptions({
    queryKey: place.factory ? ['skills', from, name, place.factory, place.repo ?? null] : ['skills', from, name],
    queryFn: async () =>
      skillDetailOf(
        await served.get(namespaceOf(place.factory), name, { origin: originWord(from), ...(place.repo ? { repo: place.repo } : {}) }),
      ),
  });

/** A draft as the Skill object's spec says it: every key it sets; one it leaves out stays out. */
const specOfDraft = ({ name: _, ...spec }: SkillDraft) => spec;

/**
 * A new skill of yours, written in your library: refused, in the package's words, for a name it has already or a draft the card reader
 * refuses.
 * @param draft The skill to write: its name, its card's lines and its instructions.
 */
export const createSkill = async (draft: SkillDraft) =>
  skillDetailOf(await served.replace(draft.name, { metadata: { name: draft.name }, spec: specOfDraft(draft) }, refused));

/**
 * A skill of yours written again, whole, at the version it was read at: refused 409 when it has changed since.
 * @param name The skill's name, its folder's.
 * @param version The version it was read at (`SkillDetail.version`).
 * @param draft What it now holds, whole.
 */
export const saveSkill = async (name: string, version: string, draft: SkillDraft) =>
  skillDetailOf(await served.replace(name, { metadata: { resourceVersion: version }, spec: specOfDraft(draft) }, refused));

/**
 * A skill of yours loaded every turn, or named for a session to load: its `preload:` line alone, at the version it was read at.
 * @param name The skill's name, its folder's.
 * @param version The version it was read at (`SkillDetail.version`).
 * @param preload Whether it is loaded every turn; false names it for a session to load.
 */
export const switchPreload = async (name: string, version: string, preload: boolean) =>
  skillDetailOf(await served.replace(name, { metadata: { resourceVersion: version }, preload }, refused));
