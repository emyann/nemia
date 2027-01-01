/**
 * What a proposal may do to where a factory keeps a skill, judged as it is filed and again as it is written: the folder one it makes goes
 * in, its home's or its files' (`skillPlace`), and whether one may be removed (`skillRemovalJudged`), which is refused while an agent or
 * a step of the factory names it and would find none of that name, and otherwise says who names it still.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { ProposedObject } from 'objects';
import { Invalid, Conflict } from '../refusal/refusal.ts';
import { tried } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { workedOn, type Factory } from '../factory/factory.ts';
import { libraryVolumesOf } from '../factory/volume/index.ts';
import { entriesIn, type Entry } from '../factory/applied/applied.store.ts';
import { textIn } from '../folder/folder.ts';
import { agentSkillsGiven, stepsFilled } from '../roster/fills.store.ts';
import { volumeSkillsOf } from '../skills/read.store.ts';
import { librarySkillOrigin, readSkillList } from '../skills/skill-list.store.ts';
import { HOME_FOLDER } from '../step/step.ts';
import { homeSkillsBeside, skillsHolder, treeDir, type ProposalPlace } from './current.verb.ts';
import { namersAfter, namersInTree, namersSaid, skillRemoval, type SkillNamer } from './skill-removal.ts';
import type { SkillProposed } from './skill-proposed.model.ts';

/**
 * The folder of skills a proposal's Skill is written in: where it is stored now, or, for one it makes, the folder its `storedIn` names,
 * the factory's files where it names none. Refused (`Invalid`): a home the factory has not, and another place than where it is stored.
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param name The skill's name.
 * @param spec The spec the proposal gives it.
 * @param made Whether the proposal makes the skill.
 */
export const skillPlace = Effect.fn('skillPlace')(function* (
  place: ProposalPlace,
  factory: string,
  name: string,
  spec: Pick<SkillProposed, 'storedIn'>,
  made: boolean,
) {
  const tree = yield* treeDir(place.home, factory, 'skills');
  const home = homeSkillsBeside(tree);
  const refused = (message: string) =>
    new Invalid({
      message,
      details: { kind: 'Skill', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.storedIn' }] },
    });
  if (!made) {
    const at = yield* skillsHolder(place.home, factory, name);
    const held = at === home ? 'home' : 'factory';
    if (spec.storedIn === undefined || spec.storedIn === held) return at;
    return yield* refused(
      `Skill ${name}: it is stored in the factory's ${held === 'home' ? 'home' : 'files'}, and a change leaves it there: leave storedIn out, or delete it and make it again in the other place, in two proposals.`,
    );
  }
  if (spec.storedIn !== 'home') return tree;
  const folder = path.join(path.dirname(path.dirname(tree)), HOME_FOLDER);
  if (yield* tried(() => fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true)) return home;
  return yield* refused(
    `Skill ${name}: the factory ${factory} has no home to store it in, since its template has none: leave storedIn out, and name the skill on the agents and the steps that use it.`,
  );
});

/** The markdown files of a tree's entries, each by its path with its text. */
const pagesOf = (entries: readonly Entry[]) =>
  entries.flatMap(({ path: at, bytes }) => {
    const text = at.endsWith('.md') ? textIn(bytes) : null;
    return text === null ? [] : [[at, text] as const];
  });

/** The agents outside the tree that fill a step of the tree's workflows and name `skill`, which they find as its steps do. */
const hiredNamers = (home: string, factory: Factory & { readonly tree: string }, skill: string) =>
  stepsFilled(workedOn(factory)[0], home, factory)
    .filter(({ from, file }) => from === 'factory' && !path.resolve(file).startsWith(path.resolve(factory.tree) + path.sep))
    .filter(({ file }) => agentSkillsGiven(file).includes(skill))
    .map(({ file }) => ({ by: 'agent', name: path.basename(file, '.md') }) satisfies SkillNamer);

/**
 * The removal of the skill `name` of a factory's files or its home: the folder it is in, whether its name is found elsewhere once it is
 * gone, and what the approver is told: who names it still, and that the factory's choice of who gets it goes with it. Refused
 * (`Conflict`) where one names it and would find none of that name; none is refused while the upgrade whose
 * conflicts it resolves is judged by the tree that upgrade composes, which `resolving` says.
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param name The skill's name.
 * @param given What is written before it: `earlier`, the objects of the same proposal not yet written; `against`, the tree an upgrade
 * composes, read in place of the factory's; `resolving`, whether the factory holds an upgrade's resolutions still to apply.
 */
export const skillRemovalJudged = Effect.fn('skillRemovalJudged')(function* (
  place: ProposalPlace,
  factory: string,
  name: string,
  given: {
    readonly earlier?: readonly ProposedObject[];
    readonly against?: readonly Entry[] | undefined;
    readonly resolving?: boolean;
  } = {},
) {
  const skills = yield* treeDir(place.home, factory, 'skills');
  const at = yield* skillsHolder(place.home, factory, name);
  const filed = yield* factoryOrNone(factory).pipe(Effect.provideService(StoreRoot, place.home));
  const tree = filed?.tree;
  if (filed === undefined || tree === undefined) return { at, foundElsewhere: false, warnings: [] as string[] };
  const { now, foundElsewhere, chosen } = yield* tried(() => {
    const files = pagesOf(given.against ?? entriesIn(tree, 'workflows'));
    const shared = volumeSkillsOf(undefined, libraryVolumesOf(filed)).some((one) => one.name === name);
    const inFiles = at !== skills && fs.existsSync(path.join(skills, name, 'SKILL.md'));
    return {
      now: [...namersInTree(files, name), ...hiredNamers(place.home, { ...filed, tree }, name)],
      chosen: readSkillList(place.home, factory)[name] !== undefined,
      foundElsewhere: inFiles || shared || librarySkillOrigin(place.home, name) !== undefined,
    };
  });
  const removal = skillRemoval({ namedBy: namersSaid(namersAfter(now, given.earlier ?? [], name)), foundElsewhere });
  const named = [...new Set(removal.namedBy)];
  if (removal.kind === 'refused' && given.resolving !== true)
    return yield* new Conflict({
      message: `Skill ${name}: ${named.join(', ')} still ${named.length === 1 ? 'names' : 'name'} it, and would find none of that name. Take it off ${named.length === 1 ? 'its' : 'their'} skills first: give that change in the same proposal, before this removal.`,
      details: { kind: 'Skill', name, causes: named.map((field) => ({ reason: 'InUse' as const, field })) },
    });
  const warnings = [
    ...(named.length === 0
      ? []
      : [
          `${named.join(', ')} still ${named.length === 1 ? 'names' : 'name'} ${name}, and ${named.length === 1 ? 'is' : 'are'} given the skill of that name found elsewhere.`,
        ]),
    ...(chosen && !foundElsewhere
      ? [`The factory's choice of who gets ${name} goes with it, and no undo brings it back: choose again once the skill is back.`]
      : []),
  ];
  return { at, foundElsewhere, warnings };
});
