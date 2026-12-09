/**
 * What a factory's list of skills gives one run, read from the files when the run starts: the skills its folders hold (the home's, each
 * volume's and its dependencies', the factory's own tree's) and the library's and Nemia's own that the list holds a row of, each judged by
 * who gets it (`skillGetsOf`) and whether it reaches this run (`givenToRunOf`). The run freezes the answer (`Run.skillsOff`,
 * `Run.skillsGiven`, and the files of the skills it gives in its plugin of given skills), so a later change to the list changes no run
 * started.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { SkillHeldIn } from 'objects';
import { DEFAULT_NAMESPACE, type Factory } from '../factory/factory.ts';
import { libraryVolumesOf } from '../factory/volume/index.ts';
import { SKILLS_FOLDER } from '../step/step.ts';
import { BUILTIN_SKILLS, entriesOf, homeSkillsOff, volumeSkillsOf } from './read.store.ts';
import { givenToRunOf, skillGetsOf } from './skills.ts';
import { librarySkillOrigin, readSkillList, type SkillList } from './skill-list.store.ts';

/**
 * A skill as one folder holds it: its name, where the folder is, where it is stored, the volume that stores it and that volume's
 * switch.
 */
type Held = {
  readonly name: string;
  readonly dir: string;
  readonly storedIn: SkillHeldIn;
  readonly volume: string | null;
  readonly switchedOn: boolean;
};

/** The skills of the folder `dir`, each a folder that holds a SKILL.md, sorted. */
const skillFoldersIn = (dir: string) =>
  entriesOf(dir)
    .sort()
    .filter((name) => fs.statSync(path.join(dir, name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile() === true);

/**
 * Whether a session of the run is offered the skills of the folder that stores `held`, with no help from the list: the home's always, a
 * shared volume's and the run's own repository's (with its dependencies') by their switch, never another repository's, the factory's own
 * files', the library's or Nemia's own.
 */
const offeredTo = (held: Held, runRepository: string | null) => {
  if (held.storedIn === 'home') return true;
  if (held.storedIn === 'shared') return held.switchedOn;
  if (held.storedIn === 'repository' || held.storedIn === 'dependency') return held.switchedOn && held.volume === runRepository;
  return false;
};

/**
 * Every skill of the factory's folders and of the library the list holds a row of, with where each is stored.
 * @param home The store's root.
 * @param factory The factory, or undefined for the default one.
 * @param list The factory's list of skills.
 */
function heldOf(home: string, factory: Factory | undefined, list: SkillList) {
  const homeDir = factory?.tree === undefined ? undefined : path.join(factory.tree, 'home');
  const volumes = factory === undefined ? [] : libraryVolumesOf(factory);
  const held: Held[] = volumeSkillsOf(homeDir, volumes).map((one) => ({
    name: one.name,
    dir: one.dir,
    storedIn: one.heldIn,
    volume: one.volume,
    switchedOn: one.switchedOn,
  }));
  if (factory?.tree !== undefined) {
    const own = path.join(factory.tree, 'workflows', SKILLS_FOLDER);
    for (const name of skillFoldersIn(own))
      held.push({ name, dir: path.join(own, name), storedIn: 'factory', volume: null, switchedOn: true });
  }
  for (const name of Object.keys(list)) {
    if (held.some((one) => one.name === name)) continue;
    const origin = librarySkillOrigin(home, name);
    if (origin === undefined) continue;
    const dir = path.join(origin === 'user' ? path.join(home, 'workflows', SKILLS_FOLDER) : BUILTIN_SKILLS, name);
    held.push({ name, dir, storedIn: origin === 'user' ? 'library' : 'builtin', volume: null, switchedOn: true });
  }
  return { held, homeDir, volumes };
}

/**
 * The skills the factory's list gives or withholds from a run in the repository `repo`, as it starts.
 * @param home The store's root.
 * @param factory The run's factory, or undefined for the default factory.
 * @param repo The folder the run works in, or undefined for a run that works in none.
 */
export function skillsOfRun(home: string, factory: Factory | undefined, repo: string | undefined) {
  const list = readSkillList(home, factory?.name ?? DEFAULT_NAMESPACE);
  const { held, homeDir, volumes } = heldOf(home, factory, list);
  const off = homeSkillsOff(homeDir);
  const at = repo === undefined ? undefined : path.resolve(repo);
  const runRepository = volumes.find((v) => at !== undefined && path.resolve(v.path) === at && !v.readOnly)?.name ?? null;
  const verdicts = held.map((one) => {
    const row = list[one.name];
    const gets = skillGetsOf({ storedIn: one.storedIn, switchedOn: one.switchedOn, chosen: row?.gets ?? null, homeOff: off.has(one.name) });
    const given = givenToRunOf({ gets, repository: row?.repository ?? one.volume, runRepository });
    return { one, given, offered: offeredTo(one, runRepository) };
  });
  const names = [...new Set(held.map((one) => one.name))].sort();
  const skillsOff: string[] = [];
  const toGive = new Map<string, Held>();
  for (const name of names) {
    const of = verdicts.filter((v) => v.one.name === name);
    const taken = of.find((v) => v.given);
    if (taken === undefined) {
      if (of.some((v) => v.offered)) skillsOff.push(name);
    } else if (!of.some((v) => v.offered)) toGive.set(name, taken.one);
  }
  return {
    skillsOff,
    given: new Map([...toGive].map(([name, one]) => [name, one.dir] as const)),
    skillsGiven: Object.fromEntries([...toGive].map(([name, one]) => [name, one.storedIn])),
  };
}
