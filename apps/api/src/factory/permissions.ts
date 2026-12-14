/**
 * A factory's permissions, read whole (`GET /api/factories/<name>/permissions`, `nemia factory permissions`): the permission rules of the
 * settings files of its home and each volume (`factoryRulesOf`) with which sessions read each, and each step of each workflow the factory
 * runs — its agent, its fence, where its session starts (`stepStartsIn`), the skills it names and its MCP servers — with the skills the
 * factory's list gives to every run (`volumeSkillsOf`, `skillGetsOf`). Reads files and definitions only: it starts no server and no
 * session.
 */
import path from 'node:path';
import {
  FENCE_KEYS,
  factoryOrNone,
  factoryRulesOf,
  foldersIn,
  homeAt,
  homeSkillsOff,
  Invalid,
  libraryVolumesOf,
  librarySkillOrigin,
  rulesHold,
  readSkillList,
  skillGetsOf,
  stepStartsIn,
  volumeSkillsOf,
  workedOn,
  type Factory,
  type RulesSource,
  type SkillList,
} from 'agent-orchestrator';
import { toldLayers } from 'agent-orchestrator/run';
import type { StepSpec } from 'agent-orchestrator/workflow';
import type { FactoryPermissions, StepPermissions } from 'objects';
import type { Served } from '../layer.ts';
import { loadedAt, loadedOf } from '../workflows/workflows.ts';

/** The names of `names`, once each and sorted. */
const sorted = (names: Iterable<string>) => [...new Set(names)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/**
 * The skills the factory's list gives to every run, and to the runs of each repository (`skillGetsOf`): the skills of its home, volumes
 * and own files with who gets each by its row or its starting value, less any its home's settings turn off, and the rows of skills of
 * the library and Nemia's own, a row of a skill found nowhere left out as a run's start leaves it. A list that does not read is refused,
 * naming the file and its fix.
 * @param factory The factory.
 * @param home The factory's home folder, or undefined where it has none.
 * @param root The store's root, which holds the factory's list of skills.
 */
function offeredOf(factory: Factory, home: string | undefined, root: string) {
  const off = homeSkillsOff(home);
  const list: SkillList = readSkillList(root, factory.name);
  const held = [
    ...volumeSkillsOf(home, libraryVolumesOf(factory)),
    ...(factory.tree === undefined
      ? []
      : foldersIn(path.join(factory.tree, 'workflows', 'skills')).map((name) => ({
          name,
          heldIn: 'factory' as const,
          switchedOn: true,
          volume: null,
        }))),
  ];
  const given = [
    ...held.map((skill) => {
      const row = list[skill.name];
      const gets = skillGetsOf({
        storedIn: skill.heldIn,
        switchedOn: skill.switchedOn,
        chosen: row?.gets ?? null,
        homeOff: off.has(skill.name),
      });
      return { name: skill.name, gets, repository: row?.repository ?? skill.volume };
    }),
    ...Object.entries(list)
      .filter(([name]) => !held.some((skill) => skill.name === name) && librarySkillOrigin(root, name) !== undefined)
      .map(([name, row]) => ({ name, gets: row.gets, repository: row.repository ?? null })),
  ];
  const volumes = sorted(given.flatMap(({ gets, repository }) => (gets === 'one-repository' && repository !== null ? [repository] : [])));
  return {
    everyRun: sorted(given.flatMap(({ name, gets }) => (gets === 'every-run' ? [name] : []))),
    byRepository: volumes.map((volume) => ({
      volume,
      names: sorted(given.flatMap(({ name, gets, repository }) => (gets === 'one-repository' && repository === volume ? [name] : []))),
    })),
  };
}

/** The workflow folders the factory runs: its tree's, its only repository's, then the store's, each attached name once, by name. */
function workflowDirsOf(factory: Factory, repository: string | undefined, home: string) {
  const under = (root: string) => foldersIn(root).map((n) => [n, path.join(root, n)] as const);
  return [
    ...(factory.tree === undefined ? [] : under(path.join(factory.tree, 'workflows'))),
    ...(repository === undefined ? [] : under(path.join(repository, 'workflows'))),
    ...under(path.join(home, 'workflows')),
  ]
    .filter(([n], at, all) => factory.workflows.includes(n) && all.findIndex(([m]) => m === n) === at)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** One step's reach: its agent, where it starts, the settings it runs under, its fence, the skills it names and its servers. */
function stepOf(workflow: string, step: StepSpec, sources: readonly RulesSource[], hasHome: boolean) {
  const told = step.agent ? toldLayers(step, null) : null;
  const startsIn = stepStartsIn(step, hasHome);
  return {
    workflow,
    step: step.name,
    agent: told?.agent ?? null,
    startsIn,
    rulesFrom: sources.filter((src) => rulesHold(src.heldIn, startsIn)).map(({ heldIn, volume }) => ({ heldIn, volume })),
    fence: FENCE_KEYS.flatMap((key) => {
      const value = step[key];
      return value === undefined || (Array.isArray(value) && !value.length)
        ? []
        : [{ key, value: Array.isArray(value) ? value.join(', ') : value }];
    }),
    named: [
      ...(told?.agentSkills ?? []).map((skill) => ({ name: skill, from: 'agent' as const })),
      ...(told?.addedSkills ?? step.skills ?? []).map((skill) => ({ name: skill, from: 'step' as const })),
    ],
    mcp: sorted([...(step.agent?.mcp ?? []), ...(step.mcp ?? [])]),
  } satisfies StepPermissions;
}

/**
 * The factory `name`'s permissions, as the page and the command read them.
 * @param s The request's services, whose engine loads the workflows.
 * @param name The factory's name.
 */
export async function permissionsRead(s: Served, name: string) {
  const factory = await s.inRequest(factoryOrNone(name));
  if (factory === undefined)
    throw new Invalid({
      details: { kind: 'Factory', name },
      message: `${name} is the default factory, which has no home or volumes of its own. Name a factory: nemia get factories lists them.`,
    });
  const home = homeAt(factory.tree);
  const { sources, rules } = factoryRulesOf(home, libraryVolumesOf(factory));
  const [first, ...more] = workedOn(factory);
  const only = more.length ? undefined : first;
  const dirs = workflowDirsOf(factory, only, s.home);
  const loaded = dirs.length
    ? await loadedOf(
        s.e,
        s,
        dirs.map(([, dir]) => dir),
        only,
        s.home,
        factory,
      )
    : {};
  const folders = dirs.map(([workflow, dir]) => ({ workflow, folder: loadedAt(loaded, dir) }));
  return {
    factory: name,
    home: home !== undefined,
    sources,
    rules,
    offered: offeredOf(factory, home, s.home),
    steps: folders.flatMap(({ workflow, folder }) =>
      'error' in folder ? [] : folder.steps.map((step) => stepOf(workflow, step, sources, home !== undefined)),
    ),
    unloaded: folders.flatMap(({ workflow, folder }) => ('error' in folder ? [{ workflow, message: folder.error }] : [])),
  } satisfies FactoryPermissions;
}
