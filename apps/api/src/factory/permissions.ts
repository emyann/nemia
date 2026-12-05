/**
 * A factory's permissions, read whole (`GET /api/factories/<name>/permissions`, `nemia factory permissions`): the permission rules of the
 * settings files of its home and each volume (`factoryRulesOf`) with which sessions read each, and each step of each workflow the factory
 * runs — its agent, its fence, where its session starts (`stepStartsIn`), the skills it names and its MCP servers — with the skills every
 * run is offered (`volumeSkillsOf`, `skillReachOf`). Reads files and definitions only: it starts no server and no session.
 */
import path from 'node:path';
import {
  factoryOrNone,
  factoryRulesOf,
  foldersIn,
  homeAt,
  homeSkillsOff,
  Invalid,
  libraryVolumesOf,
  rulesHold,
  skillReachOf,
  stepStartsIn,
  volumeSkillsOf,
  workedOn,
  type Factory,
} from 'agent-orchestrator';
import { toldLayers } from 'agent-orchestrator/run';
import type { FactoryPermissions, StepPermissions } from 'objects';
import type { Served } from '../layer.ts';
import { loadedAt, loadedOf } from '../workflows/workflows.ts';

/** The names of `names`, once each and sorted. */
const sorted = (names: Iterable<string>) => [...new Set(names)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

/**
 * The skills offered to every run, and to the runs of each repository: the home's and the shared volumes' that are switched on, and each
 * repository's own (`skillReachOf`), less any the factory or its home turned off.
 */
function offeredOf(factory: Factory, home: string | undefined) {
  const off = homeSkillsOff(home);
  const turnedOff = (name: string) => off.has(name) || factory.skillOverrides?.[name] === 'off';
  const reached = volumeSkillsOf(home, libraryVolumesOf(factory)).map((skill) => ({
    skill,
    reach: skillReachOf({ heldIn: skill.heldIn, switchedOn: skill.switchedOn, off: turnedOff(skill.name) }),
  }));
  const volumes = sorted(
    reached.flatMap(({ skill, reach }) => (reach === 'its-repository' && skill.volume !== null ? [skill.volume] : [])),
  );
  return {
    everyRun: sorted(reached.flatMap(({ skill, reach }) => (reach === 'every-run' ? [skill.name] : []))),
    byRepository: volumes.map((volume) => ({
      volume,
      names: sorted(reached.flatMap(({ skill, reach }) => (reach === 'its-repository' && skill.volume === volume ? [skill.name] : []))),
    })),
  };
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
      message: `${name} is the default factory, which has no home or volumes of its own. Name a factory: nemia get factories lists them.`,
    });
  const home = homeAt(factory.tree);
  const volumes = libraryVolumesOf(factory);
  const { sources, rules } = factoryRulesOf(home, volumes);
  const [only, ...more] = workedOn(factory);
  const onlyRepository = only !== undefined && !more.length ? only : undefined;
  const dirs = [
    ...(factory.tree === undefined
      ? []
      : foldersIn(path.join(factory.tree, 'workflows')).map((n) => [n, path.join(factory.tree ?? '', 'workflows', n)] as const)),
    ...foldersIn(path.join(s.home, 'workflows')).map((n) => [n, path.join(s.home, 'workflows', n)] as const),
  ]
    .filter(([n], at, all) => factory.workflows.includes(n) && all.findIndex(([m]) => m === n) === at)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const loaded = dirs.length
    ? await loadedOf(
        s.e,
        s,
        dirs.map(([, dir]) => dir),
        onlyRepository,
        s.home,
        factory,
      )
    : {};
  const steps: StepPermissions[] = [];
  const unloaded: FactoryPermissions['unloaded'][number][] = [];
  for (const [workflow, dir] of dirs) {
    const folder = loadedAt(loaded, dir);
    if ('error' in folder) {
      unloaded.push({ workflow, message: folder.error });
      continue;
    }
    for (const step of folder.steps) {
      const told = step.agent ? toldLayers(step, null) : null;
      const startsIn = stepStartsIn(step, home !== undefined);
      steps.push({
        workflow,
        step: step.name,
        agent: told?.agent ?? null,
        startsIn,
        rulesFrom: sources.filter((src) => rulesHold(src.heldIn, startsIn)).map(({ heldIn, volume }) => ({ heldIn, volume })),
        fence: told?.fence ?? [],
        named: [
          ...(told?.agentSkills ?? []).map((skill) => ({ name: skill, from: 'agent' as const })),
          ...(told?.addedSkills ?? step.skills ?? []).map((skill) => ({ name: skill, from: 'step' as const })),
        ],
        mcp: sorted([...(step.agent?.mcp ?? []), ...(step.mcp ?? [])]),
      });
    }
  }
  return {
    factory: name,
    home: home !== undefined,
    sources,
    rules,
    offered: offeredOf(factory, home),
    steps,
    unloaded,
  } satisfies FactoryPermissions;
}
