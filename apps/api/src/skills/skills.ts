/**
 * The skills an agent of yours can be given, as the Skill objects list them (`handlers.ts`), and a builtin skill copied into your library.
 *
 * An agent of yours finds a skill as a start finds it (`lookupRoots`): the store's `workflows/skills/` — your library — then the
 * `.claude/skills/` of the repository the board serves. The first that has a name wins, so a name in both is listed once, in your library.
 * Nemia's builtin skills, the orchestrator package's `skills/`, are found last, by name, where neither has the name: an agent of yours
 * gives one as it is, and a builtin skill is copied into your library (`copySkill`, a write of its own, before and apart from any save
 * of the agent) only to be changed there.
 *
 * Each skill is listed with its card entry or the package's refusal of it (a SKILL.md with no description can be given to no agent),
 * whether it is loaded every turn (`preload: true`), what it costs a turn (`skillTurnCost`: about, at four characters a token), and the
 * agents of yours that give it.
 *
 * And a SKILL.md as the Skill's spec (`skillSpecOf`), and one of yours written (`written`): made, changed at the version it was read at,
 * or its `preload:` alone switched. Every write is to your library; the api writes nothing into a checkout, so a skill of the
 * repository's is read there, and its object says the `cp -r` that moves a skill between the two.
 */
import path from 'node:path';
import { Effect, Schema } from 'effect';
import {
  AgentDoor,
  agentSkillsFound,
  BUILTIN_SKILLS,
  BUILTIN_WORKFLOW_SKILLS,
  givenSkills as givenRead,
  listAgents,
  oneFolder,
  SkillDoor,
  skillDirIn,
  type AgentPlace,
  SKILLS_LIST,
  SKILLS_READ,
  SKILLS_WRITE,
  type SkillChange,
  type SkillRead,
  type SkillWritten,
} from 'agent-orchestrator';
import {
  SKILLS_FOLDER,
  skillDraftOf,
  splitFrontmatter,
  WorkflowError,
  type Agents,
  type AgentSkill,
  type SkillCost,
  type SkillDraft,
  type SkillsFound,
} from 'agent-orchestrator/workflow';
import type { Refusal } from '../objects/refused.ts';
import type { Served } from '../layer.ts';
import { placesOf } from '../workflows/workflows.ts';
import type { DefinitionOrigin } from 'objects';

/**
 * Where a skill is: your library (the store's), the repository the board serves (its `.claude/skills/`, or `workflows/skills/` beside its
 * agents), or what is built into Nemia.
 */
export type SkillSource = Extract<DefinitionOrigin, 'user' | 'repo' | 'builtin'>;

/** One skill as the picker lists it. `entry` is its card entry, or null with `error` saying why no agent can be given it. */
export type SkillRow = {
  name: string;
  from: SkillSource;
  dir: string;
  entry: AgentSkill | null;
  error: string | null;
  /** Whether it is loaded every turn, whole (`preload: true`), rather than named for the session to load. */
  preload: boolean;
  /** What it costs a turn, about; null when its SKILL.md cannot be read. */
  cost: SkillCost | null;
  /** The agents of yours that give it. */
  usedBy: string[];
  /** A builtin skill's name, where an agent of yours already finds a skill of it: in your library, or in the repository. Null elsewhere. */
  found: Extract<SkillSource, 'user' | 'repo'> | null;
};

/** One place the picker lists, in the order an agent of yours finds a name, the builtin last: its skills by name. */
export type SkillPlace = { from: SkillSource; dir: string; skills: SkillRow[] };

/**
 * The repository's own skills folder, the one its sessions are given, which the skills page lists first of the repository's.
 * @param repo The repository's folder.
 */
export const repoSkillsDir = (repo: string) => path.join(path.resolve(repo), '.claude', SKILLS_FOLDER);

/** Nemia's builtin skills: the orchestrator package's `skills/`, none while the package has no such folder. */
export { BUILTIN_SKILLS, BUILTIN_WORKFLOW_SKILLS };

/**
 * Your library: the store's `workflows/skills/`, where the board copies a skill.
 * @param home The store's root folder.
 */
export const librarySkills = (home: string) => path.join(home, 'workflows', SKILLS_FOLDER);

/** A folder of yours: where an agent of yours finds what a workflow of yours finds, its places named or none. */
const yoursFolder = (home: string) => path.join(home, 'workflows', '_');

/** Yours' agents, each found as a workflow of yours finds it with no other place, a refusal kept: read through the Agent door. */
const yourAgentsFound = (home: string) => Effect.flatMap(AgentDoor, (door) => door.agents.found({ dir: yoursFolder(home) }));

/**
 * What the picker reads through the doors: the skills an agent of yours finds on `repo` (`found`, the same read a start makes for it, and
 * `agentSkillsFound` in the package), yours' agents (`agents`), and the skills of the builtin place `builtin.dir` (`builtin.names`).
 */
export type YourSkills = {
  readonly found: SkillsFound;
  readonly agents: Agents;
  readonly builtin: { readonly dir: string; readonly names: readonly string[]; readonly dirs: Readonly<Record<string, string>> };
};

/**
 * What `listSkills` lists, read through the Agent and Skill doors on the program's services: `YourSkills`.
 * @param repo The repository whose places are read, or undefined where the request reads none.
 * @param home The store's root folder, whose library is read.
 * @param builtin The folders of Nemia's builtin skills, the place's own first: BUILTIN_SKILLS, then the skills of Nemia's
 * builtin workflows (BUILTIN_WORKFLOW_SKILLS), by default. A name the first holds is its.
 */
export const yourSkillsRead = (
  repo: string | undefined,
  home: string,
  builtin: readonly [string, ...string[]] = [BUILTIN_SKILLS, BUILTIN_WORKFLOW_SKILLS],
) =>
  Effect.gen(function* () {
    const door = yield* SkillDoor;
    const dirs: Record<string, string> = {};
    for (const folder of builtin) for (const name of yield* door.skills.list(folder)) dirs[name] ??= path.join(folder, name);
    return {
      found: yield* door.skills.found({ dir: yoursFolder(home), places: placesOf(repo, home) }),
      agents: yield* yourAgentsFound(home),
      builtin: { dir: builtin[0], names: Object.keys(dirs).sort(), dirs },
    } satisfies YourSkills;
  });

/**
 * A factory's tree's folder of workflows (`<tree>/workflows`), whose `agents/` and `skills/` are the factory's own.
 * @param tree The factory's tree folder.
 */
const treeWorkflows = (tree: string) => path.join(path.resolve(tree), 'workflows');

/** Whether the skill folder `dir` is one of the factory's own, in the `skills/` of its tree `tree`; never where there is no tree. */
const inTree = (dir: string, tree: string | undefined) =>
  tree !== undefined && path.dirname(path.resolve(dir)) === path.join(treeWorkflows(tree), SKILLS_FOLDER);

/**
 * Which place a skill's folder is in, by the folder of skills it sits in; `null` for none of them, and for the repository's where there
 * is no repository. Nemia's builtin skills are `builtin`.
 * @param dir The skill's folder.
 * @param repo The repository's folder, or undefined where there is none.
 * @param home The store's root folder, whose library is one of the places.
 */
export function sourceOf(dir: string, repo: string | undefined, home: string) {
  const parent = path.dirname(path.resolve(dir));
  if (parent === librarySkills(home)) return 'user';
  if (parent === BUILTIN_SKILLS || parent === BUILTIN_WORKFLOW_SKILLS) return 'builtin';
  if (repo === undefined) return null;
  if (parent === repoSkillsDir(repo) || parent === path.join(path.resolve(repo), 'workflows', SKILLS_FOLDER)) return 'repo';
  return null;
}

/**
 * Where the repository has a skill, as its folder's path from the repository's root, `/` between its parts: one of its own places
 * for skills, a skill named with its folder, read from that folder's own skills, or any other found beneath `repo`.
 * Null for a skill of your library or of Nemia's (`sourceOf`), for the repository's own folder, for a folder outside it, and where there
 * is no repository.
 * @param dir The skill's folder.
 * @param repo The repository's folder, or undefined where there is none.
 * @param home The store's root folder.
 */
export function foundInOf(dir: string, repo: string | undefined, home: string) {
  const source = sourceOf(dir, repo, home);
  if (repo === undefined || source === 'user' || source === 'builtin') return null;
  const parts = path.relative(path.resolve(repo), path.resolve(dir)).split(path.sep);
  return parts[0] === '' || parts[0] === '..' || path.isAbsolute(parts.join(path.sep)) ? null : parts.join('/');
}

/**
 * Each skill folder of `dirs` read now, through the table's `skills` (`SKILLS_LIST`) at the request's store, by folder.
 * @param s The request's services, its caller and the place it is answered in.
 * @param dirs The skill folders to read.
 */
export const readsOf = (s: Served, dirs: readonly string[]) => s.inRequest(SKILLS_LIST.handler({ skills: dirs }));

/**
 * The revision of the skill in the folder `dir`, null where none reads, and the other text files of its folder, by path, as the package
 * reads them through its Skill door (`SKILLS_READ`).
 * @param s The request's services, its caller and the place it is answered in.
 * @param dir The skill's folder.
 * @param revision The skill's revision, which a listing numbers once for all its skills; read for this skill alone where none is given.
 * @param namespace The namespace the revision is read in; none for the library's.
 */
export const skillShownAt = async (s: Served, dir: string, revision?: number, namespace?: string) => {
  const { version, files } = await s.inRequest(
    SKILLS_READ.handler({
      name: path.basename(dir),
      dir,
      ...(namespace !== undefined && { namespace }),
      ...(revision !== undefined && { version: String(revision) }),
    }),
  );
  return { version, files };
};

/**
 * The reading of the folder `dir` among `reads`, which the table's `skills` gives for each folder it was asked: thrown, naming the
 * folder, where it gave none.
 * @param reads The readings the table gave, by folder.
 * @param dir The folder whose reading is asked.
 */
export function readAt(reads: Record<string, SkillRead>, dir: string) {
  const read = reads[dir];
  if (read === undefined) throw new Error(`The table's \`skills\` gave no reading of '${dir}', which it was asked to read.`);
  return read;
}

/**
 * One skill as the picker lists it: the package's reading of its folder (`read`), where it is, and who gives it.
 * @param name The skill's name.
 * @param dir The skill's folder.
 * @param from The place it is in.
 * @param usedBy The agents of yours that give it; none by default.
 * @param found Where it was found when no page of the board's lists it, its folder from the repository's root; null by default.
 */
function skillRow(
  name: string,
  dir: string,
  from: SkillSource,
  { entry, error, preload, cost }: SkillRead,
  usedBy: string[] = [],
  found: SkillRow['found'] = null,
) {
  return { name, from, dir, entry, error, preload, cost, usedBy, found };
}

/**
 * The agents of yours (`agents`, `yourAgentsFound`), by name, each with the skills its `skills:` gives: the ones that read.
 * @param agents The agents of yours, by name, each read or the error it did not read with.
 */
function yourAgentsSkills(agents: Agents) {
  return [...agents].flatMap(([name, agent]) => (agent instanceof Error ? [] : [[name, agent.skills ?? []] as [string, string[]]]));
}

/**
 * Every skill the picker lists, by place: yours, then the repository's — each name where an agent of yours finds it, so a name in both is
 * in yours alone — then Nemia's builtin skills, each marked where an agent of yours already finds a skill of its name, and listing the
 * agents of yours that give it where none does. The package's builtin skills, which an
 * agent finds where no place has the name, are in neither of the first two. With no repository (the default factory with no `?repo=`),
 * no place of the repository's is listed. A name both
 * of one repository's places for skills have, which happens only when the store is in that repository and nothing says which is given, is
 * listed in yours with the package's refusal as its `error`. Any other skill the package refuses — a link in it that is not followed, rules
 * that do not read — is listed in the place its folder is in (`skillDirIn`, `sourceOf`), unread where a link is refused, with that refusal.
 * Each folder is read by `readSkills` (`readsOf`, on a request).
 * @param readSkills What reads the skill folders it is given, by folder.
 * @param repo The repository's folder, or undefined where the request reads none.
 * @param home The store's root folder, whose library is yours.
 * @param yoursRead What yourSkillsRead read: the skills an agent of yours finds, your agents and the builtin skills.
 */
export async function listSkills(
  readSkills: (dirs: readonly string[]) => Promise<Record<string, SkillRead>>,
  repo: string | undefined,
  home: string,
  yoursRead: YourSkills,
) {
  const { found } = yoursRead;
  const { dir: builtin, names: builtinNames, dirs: builtinDirs } = yoursRead.builtin;
  const builtinAt = (name: string) => builtinDirs[name] ?? path.join(builtin, name);
  const agents = yourAgentsSkills(yoursRead.agents);
  const usedBy = (name: string) => agents.filter(([, skills]) => skills.includes(name)).map(([agent]) => agent);
  const yours: SkillPlace = { from: 'user', dir: librarySkills(home), skills: [] };
  const inRepo: SkillPlace | undefined = repo === undefined ? undefined : { from: 'repo', dir: repoSkillsDir(repo), skills: [] };
  const places: SkillPlace[] = inRepo === undefined ? [yours] : [yours, inRepo];
  const placed = (from: 'user' | 'repo') => (from === 'repo' && inRepo !== undefined ? inRepo : yours);
  const sorted = [...found.all]
    .filter(([, at]) => typeof at !== 'string' || sourceOf(at, repo, home) !== 'builtin')
    .sort(([a], [b]) => a.localeCompare(b));
  const dirOf = ([name, at]: (typeof sorted)[number]) =>
    at instanceof WorkflowError
      ? (skillDirIn(inRepo === undefined ? [yours.dir] : [yours.dir, inRepo.dir], name) ?? path.join(yours.dir, name))
      : at;
  const reads = await readSkills([...sorted.map(dirOf), ...builtinNames.map(builtinAt)]);
  const where = new Map<string, Extract<SkillSource, 'user' | 'repo'>>();
  for (const [name, at] of sorted) {
    const dir = dirOf([name, at]);
    if (at instanceof WorkflowError) {
      const from = sourceOf(dir, repo, home) === 'repo' ? 'repo' : 'user';
      placed(from).skills.push({
        ...skillRow(name, dir, from, readAt(reads, dir), usedBy(name)),
        entry: null,
        error: at.message,
      });
      where.set(name, from);
      continue;
    }
    const from = sourceOf(at, repo, home) === 'user' ? 'user' : 'repo';
    placed(from).skills.push(skillRow(name, at, from, readAt(reads, dir), usedBy(name)));
    where.set(name, from);
  }
  places.push({
    from: 'builtin',
    dir: builtin,
    skills: builtinNames.map((name) => {
      const dir = builtinAt(name);
      const shadowed = where.get(name) ?? null;
      return skillRow(name, dir, 'builtin', readAt(reads, dir), shadowed === null ? usedBy(name) : [], shadowed);
    }),
  });
  return places;
}

/**
 * A skill an agent gives, as its page lists it, named as its line writes it: where it is found, and what it costs a turn — or why none
 * is found. `from` is the place whose page it has, or null; `foundIn` is the folder the repository has it in (`foundInOf`), or null for a
 * skill found nowhere, outside the repository, in your library or Nemia's, or in the factory's tree.
 */
export type GivenSkill = {
  name: string;
  from: SkillSource | 'factory' | null;
  foundIn: string | null;
  entry: AgentSkill | null;
  error: string | null;
  preload: boolean;
  cost: SkillCost | null;
};

/**
 * The skills an agent gives, one row each in its order, each found where a start finds it (`found`, as the package's `agentSkillsFound`
 * finds them). A skill no place has is a row with the refusal the card says; one found in the repository says its folder in `foundIn`,
 * one named with its folder read from the repository as any of its own, and where the board pages nothing there, as a dependency's skill
 * is, reads `from: null`. One found in the `skills/` of the
 * factory's tree `tree`, where an agent of that tree finds it first, is the factory's.
 * @param skills The skills the agent gives, in its order.
 * @param found Where a start finds each.
 * @param repo The repository's folder, or undefined where there is none.
 * @param home The store's root folder.
 * @param tree The factory's tree folder, or undefined where it has none.
 */
export function givenSkills(skills: readonly string[], found: SkillsFound, repo: string | undefined, home: string, tree?: string) {
  return givenRead(skills, found).map(({ name, dir, entry, error, preload, cost }) => ({
    name,
    from: dir === null ? null : inTree(dir, tree) ? 'factory' : name.includes(':') ? 'repo' : sourceOf(dir, repo, home),
    foundIn: dir === null || inTree(dir, tree) ? null : foundInOf(dir, repo, home),
    entry,
    error,
    preload,
    cost,
  })) satisfies GivenSkill[];
}

/**
 * A skill's keys, in the order they are refused; each value is then judged by the package, which says what is wrong with it in its words.
 */
const SKILL_KEYS = {
  name: Schema.String,
  title: Schema.optionalKey(Schema.NullOr(Schema.String)),
  description: Schema.optionalKey(Schema.NullOr(Schema.String)),
  tags: Schema.optionalKey(Schema.NullOr(Schema.Array(Schema.String))),
  examples: Schema.optionalKey(Schema.NullOr(Schema.Array(Schema.String))),
  preload: Schema.optionalKey(Schema.Boolean),
  body: Schema.String,
};

/** A skill as a request sends it, a key no skill has kept, so it is refused once every key a skill has is read (`skillDraftFrom`). */
const SKILL_DRAFT = Schema.StructWithRest(Schema.Struct(SKILL_KEYS), [Schema.Record(Schema.String, Schema.Unknown)]);

/** An agent that gives a skill: its place — the factory's own, in its tree, besides the two — and its name. */
type SkillUser = { from: AgentPlace | 'factory'; name: string };

/**
 * The agents of both places, yours in the store `home`, that give the skill whose folder is `dir`, read through the Agent and Skill doors,
 * each as its own start finds the skill it names: at that path, or at another that is the same folder (`oneFolder`), as where one of the
 * repository's two places for skills is a link to the other. With a factory's tree `tree`, its own agents first, as `factory`, each
 * finding the skill as a start in that factory finds it: in the tree, then the repository, then yours.
 */
export const skillUsers = Effect.fnUntraced(function* (dir: string, name: string, repo: string | undefined, home: string, tree?: string) {
  const found = new Map<string, SkillsFound>();
  const at = path.resolve(dir);
  const users: SkillUser[] = [];
  const gives = (given: string | Error | undefined) => typeof given === 'string' && (path.resolve(given) === at || oneFolder(given, at));
  if (tree !== undefined) {
    const folder = path.join(treeWorkflows(tree), '_');
    const agents = yield* Effect.flatMap(AgentDoor, (door) => door.agents.found({ dir: folder }));
    const skills = yield* Effect.flatMap(SkillDoor, (door) => door.skills.found({ dir: folder, places: placesOf(repo, home) }));
    for (const [agent, read] of [...agents].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      if (!(read instanceof Error) && read.skills?.includes(name) && gives(skills.at.get(name)))
        users.push({ from: 'factory', name: agent });
  }
  for (const { from, dir: agents, name: agent, agent: read } of yield* listAgents(repo, home)) {
    if (read instanceof Error || !read.skills?.includes(name)) continue;
    let skills = found.get(agents);
    if (skills === undefined) {
      skills = yield* agentSkillsFound(agents, repo, home);
      found.set(agents, skills);
    }
    if (gives(skills.at.get(name))) users.push({ from, name: agent });
  }
  return users;
});

/**
 * A draft from a skill as sent, refused (400) when it has a key no skill has: each value is then judged by the package, in its words.
 * @param skill The skill as sent.
 * @param route The route, as a refusal names it.
 * @param shape The shape a skill is sent in, as a refusal says it.
 */
export function skillDraftFrom(skill: typeof SKILL_DRAFT.Type, route: string, shape: string) {
  const unknown = Object.keys(skill).filter((key) => !Object.hasOwn(SKILL_KEYS, key));
  if (unknown.length) {
    const keys = unknown.map((key) => `\`${key}\``).join(' and ');
    return {
      reason: 'BadRequest',
      details: { causes: unknown.map((key) => ({ reason: 'FieldValueNotSupported', field: `payload.spec.${key}` }) as const) },
      message: `${route}: ${keys} ${unknown.length > 1 ? 'are' : 'is'} no key of a skill's. Send ${shape}.`,
    } satisfies SkillDraft | Refusal as SkillDraft | Refusal;
  }
  const { name, title, description, tags, examples, preload, body } = skill;
  return {
    name,
    title,
    description,
    tags: tags && [...tags],
    examples: examples && [...examples],
    ...(preload !== undefined && { preload }),
    body,
  } satisfies SkillDraft | Refusal as SkillDraft | Refusal;
}

/**
 * A SKILL.md, the file `file` of the skill `name` holding `text`, as the Skill's spec: its draft (`skillDraftOf`), or, where it does not
 * read as one, its body alone — the text after its frontmatter, or all of it where that does not read either — and why (`unread`, the
 * package's words), so a skill of yours can be mended from what it says. The one reading of a SKILL.md into a spec.
 * @param file The SKILL.md's path, as a refusal names it.
 * @param name The skill's name.
 * @param text The SKILL.md's text.
 */
export function skillSpecOf(file: string, name: string, text: string) {
  try {
    const { name: _name, ...spec } = skillDraftOf(file, name, text);
    return { spec, unread: null };
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    return { spec: { body: bodyOf(file, text) }, unread: err.message };
  }
}

/** The body of a SKILL.md that does not read as a draft: what follows its frontmatter, or all of it, trimmed, where that does not read. */
function bodyOf(file: string, text: string) {
  try {
    return splitFrontmatter(file, text).body;
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    return text.trim();
  }
}

/**
 * A skill of yours written into the library through the general `nemia apply` (`SKILLS_WRITE`): `change` at the `version` it was read at,
 * none for a skill made, `name` the skill's name on the path. Throws what the package refuses, which the one map answers by its kind. With
 * `dryRun` nothing is written; `base` is the folder of skills a change reads the skill from where the library holds none yet.
 * @param s The request's services, its caller and the place it is answered in.
 * @param change The skill's change, as the table's write takes it.
 */
export async function written(
  s: Served,
  change: SkillChange,
  { version, name, dryRun, base }: { version: string | null; name?: string; dryRun?: boolean; base?: string },
) {
  const input = {
    from: 'user',
    change,
    ...(version !== null && { version }),
    ...(name !== undefined && { name }),
    ...(dryRun === true && { dryRun }),
    ...(base !== undefined && { base }),
  };
  return (await s.inRequest(SKILLS_WRITE.handler(input))) as SkillWritten;
}
