/**
 * Where the skills a run's sessions loaded were held: the places a run reads skills from (`originRootsOf`), and each loaded row given
 * its origin (`loadedSkillsOf`), found by the walk a session makes for a skill by name (`skillFolderOf`, `stats.verb.ts`, which the stats'
 * cost of a skill takes too). A verb: it reads the run's frozen copies and the checkout's folders on disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { OriginRoot } from '../../contracts/skills-loaded.contract.ts';
import { agentFilesAt } from '../agents/agents.store.ts';
import { frozenSkillAt, homeSkillAt } from '../store-files/frozen-files.store.ts';
import { runsDir, frozenDir, runHomeAt } from '../store-files/paths.store.ts';
import { skillFolderOf } from '../stats/stats.verb.ts';
import type { Run } from '../record/record.ts';
import { GIVEN_FOLDER, type StepSpec } from '../step/step.ts';
import { skillOriginOf } from './loaded.ts';
import type { SkillHeldIn } from 'objects';
import { BUILTIN_SKILLS, libraryRootOf, REPOSITORY_HOLDER } from './read.store.ts';

/** A place a run reads skills from, with where it has the SKILL.md of a skill in one of its folders, undefined where it does not. */
type SkillPlace = OriginRoot & { readonly at: (folder: string, skill: string) => string | undefined };

/**
 * Where a folder the run names by its path has a skill: a step's workspace, read from the run's record, which the store keeps, and the
 * folders it does not keep (the repository, a mount, a volume, the library, Nemia's own skills, the workflow's root).
 */
const skillIn = (dir: string) => (folder: string, skill: string) => {
  const file = path.join(dir, folder, skill, 'SKILL.md');
  return fs.existsSync(file) ? file : undefined;
};

/** Where the content kept under `hex` has a skill, in the folder `within` it. */
const keptSkillIn =
  (home: string, hex: string, within = '') =>
  (folder: string, skill: string) =>
    frozenSkillAt(home, [{ hex, folder: path.join(within, folder) }], skill);

/**
 * Where each skill the run's factory gave it is held, as its copy in the run's plugin of given skills says: a root of its own, deeper
 * than the plugin's folder.
 */
const givenRootsOf = (home: string, run: Run) =>
  run.dependencyFiles === undefined
    ? []
    : Object.entries(run.skillsGiven ?? {}).map(([skill, heldIn]) => ({
        path: path.join(frozenDir(home, run.dependencyFiles ?? ''), GIVEN_FOLDER, 'skills', skill),
        heldIn,
        at: keptSkillIn(home, run.dependencyFiles ?? '', path.join(GIVEN_FOLDER, 'skills', skill)),
      }));

/** The place of the run's dependencies, where it has any. */
const dependencyRootsOf = (home: string, run: Run) =>
  run.dependencyFiles === undefined
    ? []
    : [{ path: frozenDir(home, run.dependencyFiles), heldIn: 'dependency' as const, at: keptSkillIn(home, run.dependencyFiles) }];

/** The place of the run's frozen home, where it has one. */
const homeRootsOf = (home: string, run: Run) => {
  const at = runHomeAt(home, run);
  return at === undefined
    ? []
    : [{ path: at, heldIn: 'home' as const, at: (folder: string, skill: string) => homeSkillAt(home, run, [folder], skill) }];
};

/** The place of an ordinary folder. */
const folderRoot = (dir: string, heldIn: SkillHeldIn) => ({ path: dir, heldIn, at: skillIn(dir) }) satisfies SkillPlace;

/**
 * The places a run reads skills from, each ending in `/`: its frozen home (home), its dependencies' copy (dependency), each step's
 * workspace, its repository and each folder it mounted (repository), its volumes (shared), the store's library (library), Nemia's own
 * skills (builtin) and the workflow's own root (factory).
 * @param home The store's root.
 * @param run The run.
 */
function originRootsOf(home: string, run: Run) {
  const library = libraryRootOf({ home });
  const roots: SkillPlace[] = [
    ...homeRootsOf(home, run),
    ...givenRootsOf(home, run),
    ...dependencyRootsOf(home, run),
    ...Object.values(run.steps).flatMap((s) => (s.workspace ? [folderRoot(s.workspace, 'repository')] : [])),
    ...(run.repo === undefined ? [] : [folderRoot(run.repo, 'repository')]),
    ...(run.mounts ?? []).map((m) => folderRoot(m.path, 'repository')),
    ...(run.volumes ?? []).map((m) => folderRoot(m.path, 'shared')),
    ...(library === undefined ? [] : [folderRoot(library, 'library')]),
    folderRoot(BUILTIN_SKILLS, 'builtin'),
    folderRoot(path.dirname(path.resolve(run.workflowDir)), 'factory'),
  ];
  const ended = roots.map((r) => ({ ...r, path: r.path.endsWith('/') ? r.path : `${r.path}/` }));
  return ended.filter((r, i) => ended.findIndex((q) => q.path === r.path) === i);
}

/**
 * Where a start finds a skill it copies into a step's plugin, in its order: the factory's, the repository's, the volumes', the
 * library's, Nemia's own.
 */
const FOUND_FIRST: readonly SkillHeldIn[] = ['factory', 'repository', 'shared', 'library', 'builtin', 'home', 'dependency'];

/** A row a session loaded, before its origin: the skill, how, and the SKILL.md it read where it read it by path. */
type Loaded = { skill: string; by: 'tool' | 'path'; file: string | null };

/**
 * Each try's loaded skills of `step`, each given where it is held. A skill the Skill tool loaded is found where the step's session finds
 * it (`skillFolderOf`), a read by path at its file; a file in a copy of a step's plugin (the step's own, one of an earlier render
 * kept under `frozen/`, or a copy a run made before the frozen store) is classified by the place of the run that
 * holds a skill of that name. Null where no place holds it. Each skill is resolved once.
 * @param home The store's root.
 * @param run The run.
 * @param step The step whose tries these are.
 * @param tries Each try's loaded skills, null where its session did not say.
 */
export function loadedSkillsOf(home: string, run: Run, step: StepSpec, tries: ReadonlyArray<readonly Loaded[] | null>) {
  const roots = originRootsOf(home, run);
  const ownDir = step.agent === undefined ? undefined : agentFilesAt(home, run, step.name);
  const plugin = run.dependencyFiles === undefined ? '\0' : `${frozenDir(home, run.dependencyFiles)}/`;
  const copies = [...(ownDir === undefined ? [] : [`${ownDir}/`]), `${frozenDir(home)}/`, `${path.join(runsDir(home), run.id, 'agents')}/`];
  const sorted = [...roots].sort((a, b) => FOUND_FIRST.indexOf(a.heldIn) - FOUND_FIRST.indexOf(b.heldIn));
  const sourceOf = (skill: string) => {
    for (const root of sorted)
      for (const folder of root.heldIn === 'builtin' ? [''] : [path.join(REPOSITORY_HOLDER, 'skills'), 'skills']) {
        const file = root.at(folder, skill);
        if (file !== undefined) return file;
      }
    return undefined;
  };
  const memo = new Map<string, SkillHeldIn | null>();
  const originOf = (row: Loaded) => {
    const key = `${row.by}:${row.skill}:${row.file ?? ''}`;
    if (!memo.has(key)) {
      const found = row.file ?? skillFolderOf(home, run, step, row.skill);
      const copied = found !== undefined && !found.startsWith(plugin) && copies.some((dir) => found.startsWith(dir));
      const file = copied ? sourceOf(row.skill) : found;
      memo.set(key, file === undefined ? null : skillOriginOf(file, roots));
    }
    return memo.get(key) ?? null;
  };
  return tries.map((t) => t?.map((row) => ({ ...row, origin: originOf(row) })) ?? null);
}
