/**
 * The removal of files of a factory's home a proposal asks (`homeFiles`, each path null), judged as it is filed and again as it is
 * written: each is there, and belongs to nobody (`homeOwners`), since the page is the template's and a skill is removed as a Skill.
 */
import { Effect } from 'effect';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { readAgainFixes } from '../fixes/index.ts';
import { tried } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { HOME_PAGE, HOME_SKILLS, homeOwners, type HomeFilesSent } from '../factory/home/home.ts';
import { homeFileNames } from '../factory/home/home.store.ts';
import type { ProposalPlace } from './current.verb.ts';

/** How an owned file of a home is changed, in place of a removal. */
const ownersWay = (file: string) => {
  if (file === HOME_PAGE)
    return `is the template's, and changes with its version: upgrade the factory, or write what it says of itself in its instruction`;
  const skill = file.slice(HOME_SKILLS.length).split('/')[0] ?? '';
  return `is part of the skill ${skill}: propose the Skill ${skill} without it, or with verb delete`;
};

/**
 * The paths `asked` removes of the home of `factory`; none for a proposal that removes none. Refused: a path the home does not hold
 * (`NotFound`), and one that has an owner (`Invalid`), naming how its owner changes it.
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param asked The files the proposal removes, each path null.
 */
export const homeFilesJudged = Effect.fn('homeFilesJudged')(function* (
  place: ProposalPlace,
  factory: string,
  asked: HomeFilesSent | undefined,
) {
  const files = Object.keys(asked ?? {});
  if (files.length === 0) return files;
  const filed = yield* factoryOrNone(factory).pipe(Effect.provideService(StoreRoot, place.home));
  const owners = homeOwners((yield* tried(() => homeFileNames(filed?.tree))) ?? []);
  for (const file of files) {
    const field = `spec.homeFiles[${file}]`;
    const owner = owners.get(file);
    if (owner === undefined)
      return yield* new NotFound({
        message: `Factory ${factory}: its home holds no file ${file}: its condition HomeOwned names those nobody owns.`,
        details: {
          kind: 'Factory',
          name: factory,
          causes: [{ reason: 'FieldValueNotFound', field }],
          remedies: readAgainFixes('factories', factory, factory),
        },
      });
    if (owner !== null)
      return yield* new Invalid({
        message: `Factory ${factory}: ${file} of its home ${ownersWay(file)}.`,
        details: { kind: 'Factory', name: factory, causes: [{ reason: 'FieldValueInvalid', field }] },
      });
  }
  return files;
});

/**
 * What the approver is told of the home's files a proposal removes: that their text stays with the proposal, for how long, who reads it,
 * and that no undo writes it back.
 * @param files The files removed, each by its path in the home.
 */
export const homeFilesWarnings = (files: readonly string[]) =>
  files.length === 0
    ? []
    : [
        `Once applied, no undo writes ${files.length === 1 ? 'it' : 'them'} back. The text of ${files.join(', ')} stays in this proposal as long as the factory is kept, and only who may approve it reads it there.`,
      ];
