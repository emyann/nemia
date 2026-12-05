/**
 * Where the skills a run's sessions loaded were held: the folder a step's session finds a skill by name (`skillFolderOf`, which the stats'
 * cost of a skill reads too), the places a run reads skills from (`originRootsOf`), and each loaded row given its origin
 * (`loadedSkillsOf`). A verb: it reads the run's frozen copies and the checkout's folders on disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import { addedFolderReadsOf } from 'agent-runtime/vocabulary';
import type { OriginRoot } from '../../contracts/skills-loaded.contract.ts';
import { agentFilesDir } from '../agents/agents.store.ts';
import { pluginOf } from '../agents/agents.ts';
import { dependenciesDir, homeFilesDir } from '../frozen/frozen.store.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { bareSkillOf } from '../keys/index.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { skillOriginOf } from './loaded.ts';
import type { SkillHeldIn } from 'objects';
import { BUILTIN_SKILLS, libraryRootOf, PLACE_SKILLS, skillsFor } from './read.store.ts';

/**
 * The SKILL.md a session of `step` finds `skill` at, by name: the step's own plugin's copy, then the run's dependencies', then its
 * factory home's (`run.homeFiles`), then the run's repository and each folder it mounted, read now. Undefined where none holds it.
 * @param home The store's root.
 * @param run The run.
 * @param step The step whose session was offered the skill.
 * @param skill The skill, as the step writes it.
 */
export function skillFolderOf(home: string, run: Run, step: StepSpec, skill: string) {
  const bare = bareSkillOf(skill);
  const under = [
    ...(step.agent === undefined ? [] : [path.join(agentFilesDir(home, run, step.name), pluginOf(step.agent.name), 'skills')]),
    path.join(dependenciesDir(home, run), 'skills'),
  ];
  const folders = [
    ...(run.homeFiles === undefined ? [] : [homeFilesDir(home, run, run.homeFiles)]),
    ...(run.repo === undefined ? [] : [run.repo]),
    ...(run.volumes ?? []).map((m) => m.path),
  ];
  const own = addedFolderReadsOf(step.harness ?? DEFAULT_HARNESS)?.skills ?? [];
  return [...under, ...folders.map((f) => path.join(f, ...own))]
    .map((dir) => path.join(dir, bare, 'SKILL.md'))
    .find((file) => fs.existsSync(file));
}

/**
 * The places a run reads skills from, each ending in `/`: its frozen home copy (home), its dependencies' copy (dependency), each step's
 * workspace, its repository and each folder it mounted (repository), its volumes (shared), the store's library (library), Nemia's own
 * skills (builtin) and the workflow's own root (factory).
 * @param home The store's root.
 * @param run The run.
 */
export function originRootsOf(home: string, run: Run) {
  const library = libraryRootOf({ home });
  const roots: OriginRoot[] = [
    ...(run.homeFiles === undefined ? [] : [{ path: homeFilesDir(home, run, run.homeFiles), heldIn: 'home' as const }]),
    { path: dependenciesDir(home, run), heldIn: 'dependency' as const },
    ...Object.values(run.steps).flatMap((s) => (s.workspace ? [{ path: s.workspace, heldIn: 'repository' as const }] : [])),
    ...(run.repo === undefined ? [] : [{ path: run.repo, heldIn: 'repository' as const }]),
    ...(run.mounts ?? []).map((m) => ({ path: m.path, heldIn: 'repository' as const })),
    ...(run.volumes ?? []).map((m) => ({ path: m.path, heldIn: 'shared' as const })),
    ...(library === undefined ? [] : [{ path: library, heldIn: 'library' as const }]),
    { path: PLACE_SKILLS, heldIn: 'builtin' as const },
    { path: BUILTIN_SKILLS, heldIn: 'builtin' as const },
    { path: path.dirname(path.resolve(run.workflowDir)), heldIn: 'factory' as const },
  ];
  const ended = roots.map((r) => ({ ...r, path: r.path.endsWith('/') ? r.path : `${r.path}/` }));
  return ended.filter((r, i) => ended.findIndex((q) => q.path === r.path) === i);
}

/** A row a session loaded, before its origin: the skill, how, and the SKILL.md it read where it read it by path. */
type Loaded = { skill: string; by: 'tool' | 'path'; file: string | null };

/**
 * Each try's loaded skills of `step`, each given where it is held. A skill the Skill tool loaded is found where the step's session finds
 * it (`skillFolderOf`), a read by path at its file; a file in the step's own plugin copy is classified by where the factory's lookup finds
 * that skill now. Null where no place holds it. Each skill is resolved once.
 * @param home The store's root.
 * @param run The run.
 * @param step The step whose tries these are.
 * @param tries Each try's loaded skills, null where its session did not say.
 */
export function loadedSkillsOf(home: string, run: Run, step: StepSpec, tries: ReadonlyArray<readonly Loaded[] | null>) {
  const roots = originRootsOf(home, run);
  const own = step.agent === undefined ? undefined : `${agentFilesDir(home, run, step.name)}/`;
  let looked: ReturnType<typeof skillsFor> | undefined;
  const lookup = () => (looked ??= skillsFor(run.workflowDir, { ...(run.repo ? { repo: run.repo } : {}), home }));
  const memo = new Map<string, SkillHeldIn | null>();
  const originOf = (row: Loaded) => {
    const key = `${row.by}:${row.skill}:${row.file ?? ''}`;
    if (!memo.has(key)) {
      const found = row.file ?? skillFolderOf(home, run, step, row.skill);
      const held = found !== undefined && own !== undefined && found.startsWith(own) ? lookup().all.get(row.skill) : undefined;
      const file = typeof held === 'string' ? path.join(held, 'SKILL.md') : found;
      memo.set(key, file === undefined ? null : skillOriginOf(file, roots));
    }
    return memo.get(key) ?? null;
  };
  return tries.map((t) => t?.map((row) => ({ ...row, origin: originOf(row) })) ?? null);
}
