/**
 * The skill reads from disk: where a workflow's agents and skills are looked for beside its own folder (`lookupRoots`), each skill an
 * agent may give (`skillsFor`), its rules, its version, its card's entries and whether it is told whole. And the one rule for a link in a
 * skill's folder, which every reader asks (`skillFiles`): a skill of a checkout's own skills (`REPOSITORY_HOLDER`) is read through a
 * link that stays inside the checkout's folder, by real path, and any other link, there or in any other folder of skills, is refused by
 * name (`skillLinkRefusal`), never opened; a skill is copied as its files, never a link (`copySkillFiles`). A store file at the bottom
 * of the tree beneath the verbs: it imports no other (`test/boundary.test.ts`), so the agents read (`agents/read.store.ts`), the
 * workflow folder read (`folder/folder.store.ts`) and the place (`place/place.store.ts`) all read through it.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Result, Schema } from 'effect';
import { refusedIn } from 'objects';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { AGENTS_FOLDER, SKILLS_FOLDER, splitFrontmatter, WorkflowError, WORKFLOWS_FOLDER, type FileCause } from '../step/step.ts';
import { frontmatterKey } from '../former/former.ts';
import { agentsDir } from '../folder/folder.ts';
import { ownSkill, type Agent, type SkillsFound } from '../agents/agents.ts';
import { givenSkillOf } from '../keys/index.ts';
import { lookedUp, nameMatches, skillEntryOf } from './skills.ts';
import { LOOKUP, type DefinitionOrigin } from '../definition/served.ts';
import type { SkillHeldIn } from 'objects';

/**
 * Where else a workflow's agents and skills are looked for, beside its own folder: the repository it runs on, whose `.claude/agents/` and
 * `.claude/skills/` are read, and the store (`WF_ROOT`), whose `workflows/agents/` and `workflows/skills/` are. With neither, a workflow
 * finds only what is beside it.
 */
export type Places = { repo?: string; home?: string; added?: LibraryAdded; volumes?: readonly PlacedVolume[] };

/**
 * A volume of the factory as a lookup reads it: its name, its folder, and the paths from it under which its dependencies ship skills
 * (`dependencySkills`), none where it declares none.
 */
export type PlacedVolume = { readonly name: string; readonly path: string; readonly dependencySkills?: readonly string[] };

/**
 * The names a factory has added from the store's library, by kind, which its lookup reads the library for (`lookedUp`'s `added`): its
 * skills are the rows of its skill list and its agents those of its record of adds, each absent where it has none, so the lookup reads
 * the library for every name of a kind it has none for. Absent from `Places`, the lookup reads the library for every name: a read outside
 * any factory.
 */
export type LibraryAdded = { readonly agents?: ReadonlySet<string>; readonly skills?: ReadonlySet<string> };

/**
 * Whether the lookup in `places` may read the library for `name`, an agent's or a skill's.
 * @param places The places looked in, with the factory's adds where it has a record of them.
 * @param kind Whether the name is an agent's or a skill's.
 * @param name The name looked up.
 */
export const addedIn = (places: Places, kind: 'agents' | 'skills', name: string) =>
  places.added === undefined || (places.added[kind]?.has(name) ?? true);

/**
 * The store's library root of `places`, `<home>/workflows`, or undefined where no store is looked in.
 * @param places The places looked in.
 */
export const libraryRootOf = (places: Places) => (places.home ? path.join(path.resolve(places.home), 'workflows') : undefined);

/** The folder of a repository that holds its own `agents/` and `skills/`, which a session there reads too. */
export const REPOSITORY_HOLDER = '.claude';

/**
 * The folders a workflow's agents and skills are looked for in, each holding an `agents/` and a `skills/`, in the one order a name is
 * looked up (`LOOKUP`, which the served definitions read too): the workflow's own root (the folder beside it, `agentsDir`'s parent), as a
 * factory's tree is, then the repository's `.claude/`, then the person's library, the store's `workflows/`. The builtin skills hold no
 * root: they are found past every root (`skillsFor`). So the repository wins over the store, and a workflow of the store finds its own
 * first. One folder is listed once.
 * @param workflowDir The workflow's folder, whose root is looked in first.
 * @param places The repository and the store's root, each looked in where given.
 */
export function lookupRoots(workflowDir: string, places: Places = {}) {
  const rootOf: Readonly<Record<DefinitionOrigin, string | undefined>> = {
    factory: path.dirname(agentsDir(workflowDir)),
    repo: places.repo ? path.join(path.resolve(places.repo), REPOSITORY_HOLDER) : undefined,
    user: libraryRootOf(places),
    builtin: undefined,
  };
  return [...new Set(LOOKUP.flatMap((origin) => rootOf[origin] ?? []))];
}

/**
 * The repository whose two places — its `workflows/` and its `.claude/` — the root `root` is one of, or none: what `lookedUp` reads, which
 * refuses a name one repository has in both rather than choose, since a person reading either folder would take the one before them for
 * the one that runs.
 * @param root A folder looked in (`lookupRoots`).
 */
const repositoryOf = (root: string) =>
  path.basename(root) === 'workflows' || path.basename(root) === REPOSITORY_HOLDER ? path.dirname(root) : undefined;

/**
 * The roots as the precedence reads them (`lookedUp`): which repository each is a place of, whether it holds the name, and whether it is
 * the store's library — the library root, where it is not the workflow's own (the first, which a library workflow's own root is).
 * @param roots The folders looked in, in their order (`lookupRoots`).
 * @param holds Whether the root at that index holds the name.
 * @param library The store's library root (`libraryRootOf`), or undefined where no store is looked in.
 */
export const lookupOf = (roots: readonly string[], holds: (root: number) => boolean, library?: string) =>
  roots.map((root, at) => ({
    repo: repositoryOf(root),
    has: holds(at),
    library: at > 0 && library !== undefined && root === library,
    volume: false,
    dependency: false,
  }));

/**
 * The names in the folder `dir`, unsorted; none for a folder that is not there or cannot be read.
 * @param dir The folder read.
 */
export function entriesOf(dir: string) {
  try {
    return fileReads.readdirSync(dir);
  } catch {
    return [];
  }
}

/**
 * The folder of Nemia's builtin skills, built into the package (`skills/`): each found by name, last, by a step whose agent gives it
 * and no root has its name (`skillsFor`), and offered on the board to copy into a person's library to change it.
 */
export const BUILTIN_SKILLS = path.join(import.meta.dirname, '..', '..', SKILLS_FOLDER);

/**
 * The folder of the skills of Nemia's builtin workflows (`workflows/skills/`), beside their agents in the same root: found by those
 * workflows' own steps first, as any root's skills are, and listed as Nemia's builtin skills beside `BUILTIN_SKILLS`, so a page that
 * names one of them finds it.
 */
export const BUILTIN_WORKFLOW_SKILLS = path.join(import.meta.dirname, '..', '..', WORKFLOWS_FOLDER, SKILLS_FOLDER);

/**
 * Whether the skill folder `dir` is one of Nemia's builtin skills (`BUILTIN_SKILLS`).
 * @param dir A skill's folder.
 */
export const isBuiltinSkill = (dir: string) => path.dirname(path.resolve(dir)) === path.resolve(BUILTIN_SKILLS);

/** Whether `dir` holds a skill: a `SKILL.md` that is a file. */
const holdsSkill = (dir: string) => fileReads.statSync(path.join(dir, 'SKILL.md'), { throwIfNoEntry: false })?.isFile() === true;

/** The names of the skills of the package's folder `dir`: each folder of it that holds a skill. */
const packageSkills = (dir: string) => entriesOf(dir).filter((name) => holdsSkill(path.join(dir, name)));

/**
 * Whether the folders `a` and `b` are one folder by real path; false where either cannot be reached.
 * @param a A folder.
 * @param b The folder it is compared with.
 */
export function oneFolder(a: string, b: string) {
  try {
    return fileReads.realpathSync(a) === fileReads.realpathSync(b);
  } catch {
    return false;
  }
}

/**
 * A folder a skill is looked for in: `root`, whose `skills/` holds them, or, for `paths`, a volume's folder under which its dependencies
 * ship skills; the repository it is a place of, whether it is a volume's, its name where it has one, and whether it is the store's library.
 */
export type SkillRoot = {
  readonly root: string;
  readonly repo: string | undefined;
  readonly volume: boolean;
  readonly name?: string;
  readonly library: boolean;
  readonly paths?: readonly string[];
};

/**
 * The folders a skill is looked for in, in the one order a name is looked up: the workflow's own root, then each volume of the factory
 * (`places.volumes`), the run's repository first, then the others by name, each by its own folder (`REPOSITORY_HOLDER`) and then, where it
 * declares paths, the skills its dependencies ship (`dependencySkillsOf`), then the store's library. The run's repository is read as
 * `places.repo` names it, a volume of that folder being the same repository.
 * @param workflowDir The workflow's folder, whose root is looked in first.
 * @param places The repository, the volumes and the store's root.
 */
export function skillRootsOf(workflowDir: string, places: Places = {}) {
  const base = lookupRoots(workflowDir, { ...places, repo: undefined });
  const library = libraryRootOf(places);
  const plain = (root: string, at: number) =>
    ({
      root,
      repo: repositoryOf(root),
      volume: false,
      library: at > 0 && library !== undefined && root === library,
    }) satisfies SkillRoot as SkillRoot;
  const worked = places.repo ? path.resolve(places.repo) : undefined;
  const volumes = (places.volumes ?? []).map((v) => ({ ...v, path: path.resolve(v.path) }));
  const ofVolume = (at: string, name: string | undefined, paths: readonly string[] | undefined) =>
    [
      { root: path.join(at, REPOSITORY_HOLDER), repo: at, volume: true, library: false, ...(name === undefined ? {} : { name }) },
      ...(paths?.length ? [{ root: at, repo: at, volume: true, library: false, paths, ...(name === undefined ? {} : { name }) }] : []),
    ] satisfies SkillRoot[] as SkillRoot[];
  const own = volumes.find((v) => v.path === worked);
  const volumeRoots = [
    ...(worked === undefined ? [] : ofVolume(worked, own?.name, own?.dependencySkills)),
    ...volumes
      .filter((v) => v.path !== worked)
      .sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))
      .flatMap((v) => ofVolume(v.path, v.name, v.dependencySkills)),
  ];
  return [...base.slice(0, 1).map(plain), ...volumeRoots, ...base.slice(1).map((root, i) => plain(root, i + 1))] satisfies SkillRoot[];
}

/**
 * The folders of a volume's dependency skills the lookup gave, each with the volume whose folder its links stay inside (`checkoutOf`).
 * Every reader is handed a folder by the lookup, which walks the volume's declared paths afresh each time and sets the folders it finds
 * here, dropping the volume's earlier ones, so a folder read is judged against the volume that holds it now.
 */
const DEPENDENCY_BOUNDS = new Map<string, string>();

/** Drops the folders of the volume at `volume` that were given before, so a new walk sets those it finds. */
const forgetBounds = (volume: string) => {
  for (const [folder, bounded] of DEPENDENCY_BOUNDS) if (bounded === volume) DEPENDENCY_BOUNDS.delete(folder);
};

/** The folders of `dir` the part `part` of a declared path names: those `*` matches, a hidden one never, or the one folder it spells. */
const stepInto = (dir: string, part: string) =>
  part.includes('*')
    ? entriesOf(dir)
        .sort()
        .filter((entry) => !entry.startsWith('.') && nameMatches(part, entry))
        .map((entry) => path.join(dir, entry))
    : [path.join(dir, part)];

/**
 * The skills the dependencies of the volume at `volume`, named `name`, ship under `paths` (`dependencySkills`): each path read from the
 * volume's folder one name at a time (`stepInto`), `*` standing for any run of characters of a name (`nameMatches`), and the folders at
 * its end that hold a SKILL.md, by their own names. One folder reached twice is one skill; two folders of one name are the refusal of
 * that name, saying to narrow the paths. A folder's links may stay inside the volume (`checkoutOf`).
 * @param volume The volume's folder.
 * @param name The volume's name, said in a refusal.
 * @param paths The declared paths.
 */
export function dependencySkillsOf(volume: string, name: string | undefined, paths: readonly string[]) {
  const found = new Map<string, Array<{ at: string; real: string }>>();
  forgetBounds(volume);
  for (const declared of paths) {
    const folders = declared.split('/').reduce((level, part) => level.flatMap((dir) => stepInto(dir, part)), [volume]);
    for (const at of folders) {
      const real = realOf(at);
      if (real === undefined || !holdsSkill(at)) continue;
      const held = found.get(path.basename(at)) ?? [];
      if (!held.some((one) => one.real === real)) held.push({ at, real });
      found.set(path.basename(at), held);
    }
  }
  const skills = new Map<string, string | WorkflowError>();
  for (const [skill, [first, second]] of [...found].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) {
    if (first === undefined) continue;
    if (second !== undefined) {
      skills.set(
        skill,
        new WorkflowError([
          {
            reason: 'FieldValueDuplicate',
            message: `${skill} is a skill of two dependencies of the volume ${name ?? volume}, ${first.at} and ${second.at}, and nothing says which a session is given. Narrow the volume's dependencySkills so one holds it (nemia apply -f volume.yaml).`,
          },
        ]),
      );
    } else {
      DEPENDENCY_BOUNDS.set(path.resolve(first.at), volume);
      skills.set(skill, skillLinkRefusal(first.at) ?? rulesRefusal(first.at) ?? first.at);
    }
  }
  return skills;
}

/** The skills a root holds by bare name, each its folder or its refusal. */
function heldBy(root: SkillRoot) {
  if (root.paths !== undefined) return dependencySkillsOf(root.root, root.name, root.paths);
  const held = new Map<string, string | WorkflowError>();
  for (const skill of entriesOf(path.join(root.root, SKILLS_FOLDER)).sort())
    if (holdsSkill(path.join(root.root, SKILLS_FOLDER, skill))) held.set(skill, path.join(root.root, SKILLS_FOLDER, skill));
  return held;
}

/**
 * A skill of a factory's home or one of its volumes: its name and folder, where it is held, the volume that holds it, and that volume's
 * skills switch.
 */
export type HeldSkill = {
  readonly name: string;
  readonly dir: string;
  readonly heldIn: Extract<SkillHeldIn, 'home' | 'repository' | 'dependency' | 'shared'>;
  readonly volume: string | null;
  readonly switchedOn: boolean;
};

/**
 * A volume of the factory as its library is read: where it is, whether it is shared read-only, its skills switch and its dependency
 * paths.
 */
export type LibraryVolume = {
  readonly name: string;
  readonly path: string;
  readonly readOnly: boolean;
  readonly switchedOn: boolean;
  readonly dependencySkills?: readonly string[];
};

/**
 * The names the home's own settings file turns off (`skillOverrides`, `off`): none where the factory has no home or its
 * settings do not read.
 * @param home The factory's home folder, or undefined where it has none.
 */
export function homeSkillsOff(home: string | undefined) {
  if (home === undefined) return new Set<string>();
  try {
    const settings: unknown = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown))(
      fileReads.readFileSync(path.join(home, REPOSITORY_HOLDER, 'settings.json'), 'utf8'),
    );
    const overrides: unknown = typeof settings === 'object' && settings !== null ? Reflect.get(settings, 'skillOverrides') : undefined;
    if (typeof overrides !== 'object' || overrides === null) return new Set<string>();
    return new Set(Object.entries(overrides).flatMap(([name, word]) => (word === 'off' ? [name] : [])));
  } catch {
    return new Set<string>();
  }
}

/**
 * The folder of skills a factory's home holds.
 * @param home The factory's home folder.
 */
export const homeSkillsOf = (home: string) => path.join(path.resolve(home), REPOSITORY_HOLDER, SKILLS_FOLDER);

/**
 * The skills the factory's home and each of its volumes hold, as a factory's library lists them: the home's own (its skills folder),
 * then each volume's own skills (`REPOSITORY_HOLDER`) — a repository's where it is writable, a shared folder's where it is read-only —
 * and the skills its dependencies ship (`dependencySkillsOf`), the volumes by name. A dependency skill a refusal stands for (two folders
 * of one name) is left out, the refusal being the lookup's to say.
 * @param home The factory's home folder, or undefined where it has none.
 * @param volumes The factory's volumes.
 */
export function volumeSkillsOf(home: string | undefined, volumes: readonly LibraryVolume[]) {
  const inFolder = (root: string) =>
    entriesOf(path.join(root, SKILLS_FOLDER))
      .sort()
      .filter((skill) => holdsSkill(path.join(root, SKILLS_FOLDER, skill)))
      .map((skill) => [skill, path.join(root, SKILLS_FOLDER, skill)] as const);
  const homeHeld = home === undefined ? [] : inFolder(path.dirname(homeSkillsOf(home)));
  const homed = homeHeld.map(([name, dir]) => ({ name, dir, heldIn: 'home' as const, volume: null, switchedOn: true }));
  const ofVolumes = [...volumes]
    .sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))
    .flatMap((v) => {
      const at = path.resolve(v.path);
      const own = inFolder(path.join(at, REPOSITORY_HOLDER)).map(([name, dir]) => ({
        name,
        dir,
        heldIn: v.readOnly ? ('shared' as const) : ('repository' as const),
        volume: v.name,
        switchedOn: v.switchedOn,
      }));
      const fromDependencies = v.dependencySkills?.length
        ? [...dependencySkillsOf(at, v.name, v.dependencySkills)].flatMap(([name, dir]) =>
            typeof dir === 'string' ? [{ name, dir, heldIn: 'dependency' as const, volume: v.name, switchedOn: v.switchedOn }] : [],
          )
        : [];
      return [...own, ...fromDependencies];
    });
  return [...homed, ...ofVolumes] satisfies HeldSkill[];
}

/** What a root is called in a refusal. */
const rootNamed = (root: SkillRoot) =>
  root.paths === undefined ? path.join(root.root, SKILLS_FOLDER) : `the dependencies of ${root.name ?? root.root} (${root.root})`;

/**
 * The refusal of a name two volumes hold (`looked`'s two roots), saying to write `<name>@<volume>` on the skills line.
 * @param name The skill's name.
 * @param roots The roots looked in.
 * @param held What each root holds, by name.
 * @param looked The two roots that hold the name, the first and the second.
 */
function volumesRefusal(
  name: string,
  roots: readonly SkillRoot[],
  held: ReadonlyArray<ReadonlyMap<string, string | WorkflowError>>,
  looked: { at: number; again: number },
) {
  const [first, second] = [roots[looked.at], roots[looked.again]];
  const where = (root: SkillRoot | undefined, at: number) => {
    const one = held[at]?.get(name);
    return typeof one === 'string' ? one : (root?.name ?? root?.root);
  };
  return new WorkflowError([
    {
      reason: 'FieldValueDuplicate',
      message: `${name} is a skill of the volume ${first?.name} (${where(first, looked.at)}) and of the volume ${second?.name} (${where(second, looked.again)}), and nothing says which a session is given. Write ${name}@${first?.name} or ${name}@${second?.name} on the skills line (nemia get volumes lists the volumes).`,
    },
  ]);
}

/**
 * The skill `name` as the roots decide it (`lookedUp`): the folder it is or its refusal, nothing where no root holds it. A name one
 * repository holds in two places as two folders, or two volumes hold, is refused.
 */
function skillOf(
  name: string,
  roots: readonly SkillRoot[],
  held: ReadonlyArray<ReadonlyMap<string, string | WorkflowError>>,
  places: Places,
) {
  const looked = lookedUp(
    roots.map((root, at) => ({
      repo: root.repo,
      has: held[at]?.has(name) === true,
      library: root.library,
      volume: root.volume,
      dependency: root.paths !== undefined,
    })),
    addedIn(places, 'skills', name),
  );
  if (looked.kind === 'none') return undefined;
  if (looked.kind === 'volumes') return volumesRefusal(name, roots, held, looked);
  const at = held[looked.at]?.get(name) ?? '';
  if (at instanceof WorkflowError) return at;
  const again = looked.kind === 'both' ? held[looked.again]?.get(name) : undefined;
  if (typeof again === 'string' && !oneFolder(at, again))
    return new WorkflowError([
      {
        reason: 'FieldValueDuplicate',
        message: `${name} is a skill in both ${at} and ${again}, one repository's two places for skills, and nothing says which a session is given. Keep one of them.`,
      },
    ]);
  return skillLinkRefusal(at) ?? rulesRefusal(at) ?? at;
}

/**
 * The skills of the roots `roots`, by bare name, each the folder it is or its refusal (`skillOf`), the package's skills found last
 * (`packageSkillFolders`), a library skill and a builtin one only where the factory of `places` has added it. One folder under both of a
 * repository's places, the one a link to the other, is one skill, given from the first.
 */
function rootSkills(roots: readonly SkillRoot[], held: ReadonlyArray<ReadonlyMap<string, string | WorkflowError>>, places: Places) {
  const found = new Map<string, string | WorkflowError>();
  for (const name of new Set(held.flatMap((one) => [...one.keys()]))) {
    const skill = skillOf(name, roots, held, places);
    if (skill !== undefined) found.set(name, skill);
  }
  for (const [name, at] of packageSkillFolders())
    if (!found.has(name) && (typeof at !== 'string' || !isBuiltinSkill(at) || addedIn(places, 'skills', name))) found.set(name, at);
  return found;
}

/** The skills of the package's folder `dir`, by name in order, each its folder or the refusal of a link in it. */
function skillFoldersOf(dir: string) {
  return packageSkills(dir)
    .sort()
    .map((name) => {
      const at = path.join(dir, name);
      return [name, skillLinkRefusal(at) ?? at];
    }) satisfies Array<[string, string | WorkflowError]>;
}

/**
 * The skills Nemia holds itself, found last where no root has the name: its builtin skills (`BUILTIN_SKILLS`), each its folder or the
 * refusal of a link in it: on the files and in the Skill door's memory stand-in alike.
 */
export function packageSkillFolders() {
  return skillFoldersOf(BUILTIN_SKILLS) satisfies Array<[string, string | WorkflowError]>;
}

/** The real path of `at`, or nothing where it cannot be reached. */
function realOf(at: string) {
  try {
    return fileReads.realpathSync(at);
  } catch {
    return undefined;
  }
}

/** Whether `folder`, a folder of the repository `root`, is reached through a link whose target is outside it, by real path. */
function leavesRepository(root: string, folder: string) {
  const [inside, real] = [realOf(root), realOf(folder)];
  return inside !== undefined && real !== undefined && !insideOf(inside, real);
}

/**
 * The folder of skills a skill named with its folder (`folder:name`) is read from, by its path in the repository (`folder`'s own skills,
 * `REPOSITORY_HOLDER`); nothing for a name of another form.
 * @param written The name, as a `skills:` line writes it.
 */
export function skillsFolderNamed(written: string) {
  const folder = givenSkillOf(written)?.folder;
  return folder === undefined ? undefined : path.join(folder, REPOSITORY_HOLDER, SKILLS_FOLDER);
}

/**
 * The folder a skill named with its folder (`folder:name`) is read from in the repository `repo`, there or not; nothing for a name of
 * another form.
 * @param repo The repository's folder.
 * @param written The name, as a `skills:` line writes it.
 */
export function folderSkillDir(repo: string, written: string) {
  const [folder, name] = [skillsFolderNamed(written), givenSkillOf(written)?.name];
  return folder === undefined || name === undefined ? undefined : path.join(path.resolve(repo), folder, name);
}

/**
 * The skills among `names` that are named with their folder and a repository of `volumes` holds there, each from the first that does: a
 * folder reached through a link that leaves the repository holds none. No folder is walked; each name says where it is read.
 * @param names The names the agents and the steps give, as their `skills:` lines write them.
 * @param volumes The factory's volumes, in the order they are looked in; a read-only one is no repository a run works on.
 */
export const folderSkillsOf = (names: readonly string[], volumes: readonly LibraryVolume[]) =>
  [...new Set(names)].flatMap((name) => {
    for (const volume of volumes) {
      const dir = volume.readOnly ? undefined : folderSkillDir(volume.path, name);
      if (dir === undefined || leavesRepository(path.resolve(volume.path), path.dirname(path.dirname(path.dirname(dir))))) continue;
      if (holdsSkill(dir)) return [{ name, dir, heldIn: 'repository' as const, volume: volume.name, switchedOn: volume.switchedOn }];
    }
    return [];
  }) satisfies HeldSkill[];

/**
 * The skill `written` (`folder:name`, read as `given`) of the repository `repo`: the folder it is, the skill `name` of the own skills
 * (`REPOSITORY_HOLDER`) of the repository's folder `folder`, holding a `SKILL.md`, or why it cannot be used, each naming the skill as
 * written. Refused: with no repository, since none is read; a folder reached through a link that leaves the repository, by real path,
 * which is never opened; a folder that holds no such skill, naming where it was looked for; and as a skill of the roots is, a link in it
 * that is not followed (`skillLinkRefusal`) — one that leaves said with the folder that bounds it, the one the line names — and rules that
 * do not read.
 */
function folderSkill(written: string, given: { name: string; folder: string }, repo: string | undefined) {
  const named = `\`${written}\` is the skill \`${given.name}\` of the repository's folder \`${given.folder}\``;
  if (!repo)
    return new WorkflowError([
      {
        reason: 'FieldValueInvalid',
        field: 'skills',
        message: `${named}, and this is read with no repository: a skill named with its folder is read from the repository a run is started on. Start the run on that repository, or take \`${written}\` off the \`skills:\` line.`,
      },
    ]);
  const root = path.resolve(repo);
  const folder = path.join(root, given.folder);
  if (leavesRepository(root, folder))
    return new WorkflowError([
      {
        reason: 'LinkLeaves',
        field: 'skills',
        message: `${named}, and ${folder} is reached through a link whose target is outside the repository ${root}: make it a folder of the repository's own, or take \`${written}\` off the \`skills:\` line.`,
      },
    ]);
  const dir = path.join(folder, REPOSITORY_HOLDER, SKILLS_FOLDER, given.name);
  if (!holdsSkill(dir))
    return new WorkflowError([
      {
        reason: 'FieldValueNotFound',
        field: 'skills',
        message: `${named}, and ${dir} holds no SKILL.md. A skill is a folder holding a SKILL.md: write ${path.join(dir, 'SKILL.md')}, or take \`${written}\` off the \`skills:\` line.`,
      },
    ]);
  const link = skillLinkRefusal(dir);
  const cause = link?.causes[0];
  if (cause?.reason === 'LinkLeaves')
    return new WorkflowError([
      { ...cause, message: `${link?.message} The links of \`${written}\` stay inside ${folder}, the folder its line names.` },
    ]);
  return link ?? rulesRefusal(dir) ?? dir;
}

/**
 * Every skill a workflow's agents may give. `all` is each name of the folders looked in (`lookupRoots`): the folder it is —
 * `<root>/skills/<name>`, holding a `SKILL.md` — or its refusal: a link in it that is not followed (`skillLinkRefusal`), rules that do
 * not read, or a name one repository has in both `workflows/skills/` and `.claude/skills/` as two folders. One folder under both, the
 * one a link to the other, is one skill, given from the first. The first root that has a name wins, and Nemia's own skills are found
 * last, where no root has the name: the builtin skills (`BUILTIN_SKILLS`). `at` answers a bare
 * name from `all`, and a skill named with its folder (`givenSkillOf`) from that folder of the repository `places.repo` alone
 * (`folderSkill`), read when it is first asked and never by a walk: a bare name is never a nested folder's. The roots and the package's
 * folder are named for the refusal of a name none has (`skillAt`).
 * @param workflowDir The workflow's folder, whose root is looked in first.
 * @param places The repository and the store's root, each looked in where given; a skill named with its folder is read from the repository.
 */
export function skillsFor(workflowDir: string, places: Places = {}) {
  const roots = skillRootsOf(workflowDir, places);
  const looked = [...roots.map(rootNamed), BUILTIN_SKILLS];
  const held = roots.map(heldBy);
  const all = rootSkills(roots, held, places);
  const nested = new Map<string, string | WorkflowError>();
  const inVolume = (written: string, name: string, volume: string) => {
    const known = (places.volumes ?? []).map((v) => v.name);
    if (!known.includes(volume))
      return new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          field: 'skills',
          message: `\`${written}\` names the volume ${volume}, and the factory's volumes are ${known.length ? known.join(', ') : 'none'}: write one of them after the @ (nemia get volumes -n <factory> lists them), or take \`${written}\` off the \`skills:\` line.`,
        },
      ]);
    for (const [at, root] of roots.entries()) {
      const one = root.volume && root.name === volume ? held[at]?.get(name) : undefined;
      if (one !== undefined) return one instanceof WorkflowError ? one : (skillLinkRefusal(one) ?? rulesRefusal(one) ?? one);
    }
    return new WorkflowError([
      {
        reason: 'FieldValueNotFound',
        field: 'skills',
        message: `\`${written}\` is the skill ${name} of the volume ${volume}, and neither its own skills nor its dependencies' hold one: write skills/${name}/SKILL.md in its own skills folder, or take \`${written}\` off the \`skills:\` line.`,
      },
    ]);
  };
  const get = (name: string) => {
    const given = givenSkillOf(name);
    if (given?.volume !== undefined) {
      if (!nested.has(name)) nested.set(name, inVolume(name, given.name, given.volume));
      return nested.get(name);
    }
    if (given?.folder === undefined) return name.includes(':') ? undefined : all.get(name);
    if (!nested.has(name)) nested.set(name, folderSkill(name, { name: given.name, folder: given.folder }, places.repo));
    return nested.get(name);
  };
  return { at: { get }, all, looked };
}

/** A file of a skill's folder, by its path in the skill: the real file it is read from, or the cause that refuses the link there. */
export type SkillFile = { path: string; real: string } | { path: string; refused: FileCause };

/** A link refused: the cause that says why, whose `reason` a caller decides on. */
type Refused = { refused: FileCause };

/**
 * The cause of a link that leaves: `LinkLeaves`, its words naming the link and what to do. A link in a skill's folder has the file it is
 * in as its `field`; the skill's own folder, a link itself, has none.
 */
const leaves = (named: string, file?: string) =>
  ({
    refused: {
      reason: 'LinkLeaves',
      ...(file !== undefined && { field: `files[${file}]` }),
      message: `${named} is a link, and what it points at is outside the folder of skills: make it a folder of its own.`,
    },
  }) satisfies Refused;

/** The skill a walk reads: its folder's name, and the checkout its links may stay inside, none where every link is refused. */
type Walked = { name: string; checkout: string | undefined };

/**
 * The checkout whose own skills (`REPOSITORY_HOLDER`) the skill folder `dir` is in, by real path: the folder a link there may stay
 * inside. None for a folder of skills anywhere else, the store's library and a team's own among them, nor for a checkout that cannot be
 * reached.
 */
function checkoutOf(dir: string) {
  const bound = DEPENDENCY_BOUNDS.get(path.resolve(dir));
  if (bound !== undefined) return realOf(bound);
  const skills = path.dirname(path.resolve(dir));
  const holder = path.dirname(skills);
  if (path.basename(skills) !== SKILLS_FOLDER || path.basename(holder) !== REPOSITORY_HOLDER) return undefined;
  try {
    return fileReads.realpathSync(path.dirname(holder));
  } catch {
    return undefined;
  }
}

/** Whether the real path `real` is the folder `checkout` or beneath it: a sibling whose name starts with the checkout's is not. */
function insideOf(checkout: string, real: string) {
  const rel = path.relative(checkout, real);
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** What a link is read as: the real file or folder it points at, or why it is refused. */
type Followed = { real: string; folder: boolean } | Refused;

/**
 * What the link `at`, named `named`, is read as: the real file or folder it points at, or why it is refused — any link of a skill no
 * checkout holds, one whose target is outside the checkout or cannot be reached, and one that points back at a folder of `held`, the
 * folders the walk is in. A refused link's target is never opened.
 */
function followed(walk: Walked, at: string, named: string, held: readonly string[], file?: string) {
  const field = file === undefined ? {} : { field: `files[${file}]` };
  if (walk.checkout === undefined) return leaves(named, file) satisfies Followed as Followed;
  let real: string;
  try {
    real = fileReads.realpathSync(at);
  } catch {
    return {
      refused: {
        reason: 'FieldValueInvalid',
        ...field,
        message: `${named} is a link, and what it points at cannot be reached: point it at a file or a folder inside the repository, or remove it.`,
      },
    } satisfies Refused as Followed;
  }
  if (!insideOf(walk.checkout, real)) return leaves(named, file) satisfies Followed as Followed;
  const folder = fileReads.statSync(real).isDirectory();
  if (folder && held.includes(real))
    return {
      refused: {
        reason: 'FieldValueInvalid',
        ...field,
        message: `${named} is a link that points back at a folder it is in, and the skill's files would never end: remove it.`,
      },
    } satisfies Refused as Followed;
  return { real, folder } satisfies Followed as Followed;
}

/** The files of the real folder `dir`, each by its path in the skill from `under`, a followed linked folder walked as the folder it is. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function filesUnder(walk: Walked, dir: string, under: string, held: readonly string[]): SkillFile[] {
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  return fileReads.readdirSync(dir, { withFileTypes: true }).flatMap((entry): SkillFile[] => {
    const file = path.join(under, entry.name);
    const at = path.join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(walk, at, file, [...held, at]);
    if (!entry.isSymbolicLink()) return [{ path: file, real: at }];
    const to = followed(walk, at, path.join(walk.name, file), held, file);
    if ('refused' in to) return [{ path: file, refused: to.refused }];
    return to.folder ? filesUnder(walk, to.real, file, [...held, to.real]) : [{ path: file, real: to.real }];
  });
}

/** The skill folder a walk starts in: the real folder, or why it is refused. */
type Folder = { real: string } | Refused;

/**
 * The skill folder `dir` itself as a walk starts in it: the real folder, or why it is refused — as a link beneath it is (`followed`),
 * and, for a folder that is no link, where the folder of skills it is in is reached through a link that leaves the checkout.
 */
function folderOf(walk: Walked, dir: string) {
  if (fileReads.lstatSync(dir).isSymbolicLink()) return followed(walk, dir, walk.name, []) satisfies Folder as Folder;
  if (walk.checkout === undefined) return { real: dir } satisfies Folder as Folder;
  const real = fileReads.realpathSync(dir);
  if (insideOf(walk.checkout, real)) return { real } satisfies Folder as Folder;
  const skills = path.dirname(path.resolve(dir));
  return {
    refused: {
      reason: 'LinkLeaves',
      message: `${walk.name} is in a folder of skills reached through a link, ${skills} or the folder it is in, and what it points at is outside the repository: make it a folder of the repository's own.`,
    },
  } satisfies Refused as Folder;
}

/**
 * Every file of the skill folder `dir`, sorted by its path in the skill, each with the real file it is read from or the refusal of the
 * link there: the one rule every reader of a skill asks. A skill of a checkout's own skills — a folder `skills/<name>` of its
 * `REPOSITORY_HOLDER` — has its links followed while their real path stays inside the checkout's folder, the skill's own folder, its
 * SKILL.md and every file beneath, a followed folder's included; an ignored folder of the checkout is inside. Any other
 * skill folder has every link refused. A refused link is named from the folder of skills (`x`, `x/SKILL.md`), with what to do, and what
 * it points at is never opened; the folder itself refused is the one entry, under the path ''. Throws where a folder cannot be read.
 * @param dir The skill's folder.
 */
export function skillFiles(dir: string) {
  const walk: Walked = { name: path.basename(dir), checkout: checkoutOf(dir) };
  const folder = folderOf(walk, dir);
  if ('refused' in folder) return [{ path: '', refused: folder.refused }] satisfies SkillFile[] as SkillFile[];
  return filesUnder(walk, folder.real, '', [folder.real]).sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  ) satisfies SkillFile[];
}

/**
 * The refusal of the skill folder `dir` for a link in it that is not followed (`skillFiles`), the first by path, or nothing for a skill
 * whose every file reads — and for a folder that cannot be read, which its reader says in its own words.
 * @param dir The skill's folder.
 */
export function skillLinkRefusal(dir: string) {
  let files: SkillFile[];
  try {
    files = skillFiles(dir);
  } catch {
    return undefined;
  }
  const first = files.find((file) => 'refused' in file);
  return first && 'refused' in first ? new WorkflowError([first.refused]) : undefined;
}

/**
 * The skill folder `dir` copied to the folder `to` as its files (`skillFiles`), each a regular file with its mode, a followed link as
 * what it points at: no link is written. Refused with the skill's link refusal before a byte is written.
 * @param dir The skill's folder.
 * @param to The folder it is copied to, made where it is not there.
 */
export function copySkillFiles(dir: string, to: string) {
  const files = skillFiles(dir).map((file) => {
    if ('refused' in file) throw new WorkflowError([file.refused]);
    return file;
  });
  fs.mkdirSync(to, { recursive: true });
  for (const file of files) {
    const at = path.join(to, file.path);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.copyFileSync(file.real, at);
    fs.chmodSync(at, fs.statSync(file.real).mode & 0o7777);
  }
}

/** The file beside a skill's SKILL.md that names its traceable rules (`readSkillRules`). */
export const RULES_FILE = 'rules.json';

const SkillRulesSchema = Schema.Struct({
  rules: Schema.Array(
    Schema.Struct({
      id: Schema.String.check(Schema.isMinLength(1)),
      says: Schema.String.check(Schema.isMinLength(1)),
      breaks: Schema.Array(Schema.String.check(Schema.isMinLength(1))).check(Schema.isMinLength(1)),
    }),
  ).check(Schema.isMinLength(1)),
});

const RULES_SHAPE =
  'Write it as { "rules": [{ "id", "says", "breaks" }] }: an id once each, what the rule says, and the calls that break it, each a ' +
  '`disallowedTools:` rule such as `Bash(cat:*)` — or delete the file.';

/** Why `value` does not read as a skill's rules: the first field the schema refuses, by its path, read by its `_tag` (`refusedIn`). */
function rulesFieldRefusal(value: unknown) {
  const decoded = Schema.decodeUnknownResult(SkillRulesSchema)(value, { reportInput: true });
  const place = Result.isFailure(decoded) ? refusedIn(decoded.failure.issue)[0] : undefined;
  const at = (place?.path ?? []).map(String);
  const field = at.length ? `\`${at.join('.')}\`` : 'shape';
  if (place === undefined) return `its ${field} is wrong (not a skill's rules)`;
  return place._tag === 'MissingKey' ? `its ${field} is missing` : `its ${field} is wrong (${place.message ?? place.expected})`;
}

/**
 * The rules a skill declares in its `rules.json` (`RULES_FILE`) beside its SKILL.md, in the file's order; `[]` with no file. Refused with a
 * `WorkflowError` naming the file, its first wrong field and the shape to write: a file that is not JSON, a field missing or empty — a rule
 * with no `breaks` among them — and two rules under one `id`.
 * @param skillDir The skill's folder, which holds its SKILL.md.
 */
export function readSkillRules(skillDir: string) {
  const file = path.join(skillDir, RULES_FILE);
  let text: string;
  try {
    text = fileReads.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new WorkflowError([
      { reason: 'FieldValueInvalid', message: `${file} cannot be read (${(err as Error).message}). ${RULES_SHAPE}` },
    ]);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new WorkflowError([{ reason: 'FieldValueInvalid', message: `${file} is not JSON (${(err as Error).message}). ${RULES_SHAPE}` }]);
  }
  const decoded = Schema.decodeUnknownResult(SkillRulesSchema)(raw);
  if (Result.isFailure(decoded))
    throw new WorkflowError([
      { reason: 'FieldValueInvalid', message: `${file} does not read as a skill's rules: ${rulesFieldRefusal(raw)}. ${RULES_SHAPE}` },
    ]);
  const rules = decoded.success.rules.map((r) => ({ id: r.id, says: r.says, breaks: [...r.breaks] }));
  rules.forEach((r, i) => {
    const before = rules.findIndex((other) => other.id === r.id);
    if (before !== i)
      throw new WorkflowError([
        {
          reason: 'FieldValueDuplicate',
          field: 'rules',
          message: `${file} names the rule \`${r.id}\` twice, at \`rules.${before}\` and \`rules.${i}\`. ${RULES_SHAPE}`,
        },
      ]);
  });
  return rules;
}

/** The refusal of a skill whose `rules.json` does not read (`readSkillRules`), or nothing for one whose does. */
function rulesRefusal(skillDir: string) {
  try {
    readSkillRules(skillDir);
    return undefined;
  } catch (err) {
    if (err instanceof WorkflowError) return err;
    throw err;
  }
}

/**
 * The version of the skill whose folder is `dir`: a digest of every file in it, as `agentVersion` counts the folder of each skill an agent
 * gives — so a write that moves this moves the version of every agent that gives the skill. Null for a folder with no SKILL.md. A write of
 * the skill carries it, and is refused when the skill's folder holds another (`writeSkill`).
 * @param dir The skill's folder.
 */
export function skillVersion(dir: string) {
  if (!fileReads.lstatSync(path.join(dir, 'SKILL.md'), { throwIfNoEntry: false })) return null;
  return createHash('sha256')
    .update(JSON.stringify(folderForVersion(dir)))
    .digest('hex')
    .slice(0, 16);
}

/**
 * A file as a version counts it: a link as where it points, never what it points at, which is outside the folder and no write goes through.
 * @param file The file's path.
 */
export function readForVersion(file: string) {
  if (fileReads.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) return { link: fs.readlinkSync(file) };
  return textForVersion(file);
}

/** A file read as a version counts what it holds: its text, or why it cannot be read. */
function textForVersion(file: string) {
  try {
    return fileReads.readFileSync(file, 'utf8');
  } catch (err) {
    return { unreadable: (err as Error).message };
  }
}

/**
 * Every file of a skill's folder (`skillFiles`), by its path in the skill, sorted, each as a version counts it: a followed link as the
 * content it points at, so the version moves when that does and equals that of the skill's copy (`copySkillFiles`); a refused link as
 * where it points (`readForVersion`), never opened.
 * @param dir The skill's folder.
 */
export function folderForVersion(dir: string) {
  let files: SkillFile[];
  try {
    files = skillFiles(dir);
  } catch (err) {
    return [['', { unreadable: (err as Error).message }]] satisfies Array<[string, unknown]>;
  }
  return files.map((file) => [
    file.path,
    'refused' in file ? readForVersion(path.join(dir, file.path)) : textForVersion(file.real),
  ]) satisfies Array<[string, unknown]>;
}

/**
 * What an agent's card says it can do (`agentCard`): an entry for each skill its `skills:` gives, in that order, read off the skill's
 * SKILL.md (`skillEntryOf`) where `found` finds it — or, for an agent given none, one entry made from its own description (`ownSkill`).
 * Never a list written by hand, so the card cannot say what the skills do not.
 *
 * Refused, naming the fix: a skill found nowhere or that cannot be used, in `skillAt`'s words for the agent, and a SKILL.md whose
 * frontmatter the card cannot read. The card only describes — no run reads it — so nothing refuses a load or a run for it: it is refused
 * where a card is asked for (`nemia agents card`, the api's card route) and said on the board's agent page. `found` is where a start finds
 * skills (`skillsFor`, with the places), or a card could name a skill the run would not be given.
 * @param agent The agent: its name, its description and the skills its `skills:` gives.
 * @param found Where a start finds skills (`skillsFor`).
 */
export function cardSkills(agent: Pick<Agent, 'name' | 'description' | 'skills'>, found: SkillsFound) {
  if (!agent.skills?.length) return [ownSkill(agent)];
  const named = `${AGENTS_FOLDER}/${agent.name}.md`;
  return agent.skills.map((skill) => {
    const at = found.at.get(skill);
    if (at instanceof WorkflowError)
      throw new WorkflowError([
        {
          reason: at.causes[0].reason,
          field: 'skills',
          message: `${named} gives the skill \`${skill}\`, which cannot be used — ${at.message}`,
        },
      ]);
    if (at === undefined) {
      throw new WorkflowError([
        {
          reason: 'FieldValueNotFound',
          field: 'skills',
          message: `${named} gives the skill \`${skill}\`, and no skills folder has it — looked in ${found.looked.join(', ')}. A skill is a folder holding a SKILL.md: write skills/${skill}/SKILL.md beside ${AGENTS_FOLDER}/, or take \`${skill}\` off the agent's \`skills:\`.`,
        },
      ]);
    }
    const file = path.join(at, 'SKILL.md');
    let text: string;
    try {
      text = fileReads.readFileSync(file, 'utf8');
    } catch (err) {
      throw new WorkflowError([
        {
          reason: 'FieldValueInvalid',
          message: `${file} cannot be read (${(err as Error).message}), and ${named}'s card is read from it.`,
        },
      ]);
    }
    return skillEntryOf(file, skill, text);
  });
}

/**
 * Whether a skill asks to be told whole, in Claude Code's own prompt after the agent's instructions, rather than named for the session to
 * load: its SKILL.md's frontmatter says `preload: true`. Claude Code reads no such key (its own `preload` is inert on a plugin's skill), so
 * the run does it when it renders the agent (`agentFilesOf`). False for a SKILL.md that cannot be read.
 * @param skillDir The skill's folder, which holds its SKILL.md.
 */
export function preloads(skillDir: string) {
  try {
    const { block } = splitFrontmatter('SKILL.md', fileReads.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8'));
    return frontmatterKey(`---\n${block ?? ''}---\n`, 'preload') === 'true';
  } catch {
    return false;
  }
}
