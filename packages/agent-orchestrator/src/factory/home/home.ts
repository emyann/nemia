/**
 * What a factory's home holds and who owns each file of it: the page its sessions read, the template's, and each skill, one with a
 * `SKILL.md`, its own folder (`homeFileOwner`, proved by `contracts/home-files.contract.ts`). A file nobody owns is shown, on the
 * factory's `HomeOwned` condition (`homeOwnedOf`) and by `nemia doctor`, and a proposal may remove it (`homeFiles`); a write that would
 * add one is refused (`homeFilesRefused`), and one the factory already holds never is. Pure: `home.store.ts` reads the folder.
 */
import { ADDED_FOLDER_READS, DEFAULT_HARNESS } from 'agent-runtime/vocabulary';
import type { HomeFileOwnerOf } from '../../../contracts/home-files.contract.ts';
import { shellArg } from '../../command/command.ts';
import { HOME_FOLDER } from '../../step/step.ts';
import type { FactoryConditionReason } from '../factory.ts';

/** What the harness a home is a project of reads of it. */
const READS = ADDED_FOLDER_READS[DEFAULT_HARNESS];

/** The files of a home a proposal removes, each path null: a proposal writes none. */
export type HomeFilesSent = Readonly<Record<string, null>>;

/** The home's page, the memory file its sessions read, as its path in the home. */
export const HOME_PAGE = READS?.memory ?? '';

/** The home's folder of skills, as its path in the home with its trailing `/`. */
export const HOME_SKILLS = `${(READS?.skills ?? []).join('/')}/`;

/** The settings files the sessions of a home read, each by its path in the home: nobody owns one. */
export const HOME_SETTINGS: readonly string[] = ['settings.json', 'settings.local.json'].map((file) =>
  [...(READS?.skills ?? []).slice(0, -1), file].join('/'),
);

/**
 * Who owns a file of a home: the template its page, a skill every file of its folder, and nobody any other.
 * @param file The file's path in the home.
 * @param page The path of the home's page.
 * @param folders The folder of each skill the home holds, with its trailing `/`.
 * @public tsverify proves it.
 */
export const homeFileOwner: HomeFileOwnerOf = (file, page, folders) => {
  if (file === page) return 'template';
  return folders.some((folder) => file.startsWith(folder)) ? 'skill' : null;
};

/** The folder of each skill the files `files` of a home hold: one with a `SKILL.md`. */
const skillFoldersAmong = (files: readonly string[]) =>
  files.flatMap((file) => {
    const [name, page, ...more] = file.startsWith(HOME_SKILLS) ? file.slice(HOME_SKILLS.length).split('/') : [];
    return name !== undefined && page === 'SKILL.md' && more.length === 0 ? [`${HOME_SKILLS}${name}/`] : [];
  });

/**
 * Who owns each of the files of a home, by its path.
 * @param files Every file of the home, by its path in it.
 */
export const homeOwners = (files: readonly string[]) => {
  const folders = skillFoldersAmong(files);
  return new Map(files.map((file) => [file, homeFileOwner(file, HOME_PAGE, folders)] as const));
};

/**
 * The files of a home nobody owns.
 * @param files Every file of the home, by its path in it.
 */
export const unownedAmong = (files: readonly string[]) => [...homeOwners(files)].flatMap(([file, owner]) => (owner === null ? [file] : []));

/** The files of a home among `paths`, the paths of a tree or a template, each by its path in the home. */
const inHome = (paths: readonly string[]) =>
  paths.flatMap((at) => (at.startsWith(`${HOME_FOLDER}/`) ? [at.slice(HOME_FOLDER.length + 1)] : []));

/**
 * The files of a template's `home/` that have an owner, each by its path in the template: what its layout gives a place.
 * @param files Every file of the template, by its path from its root.
 */
export const ownedInTemplate = (files: readonly string[]) => {
  const unowned = new Set(unownedAmong(inHome(files)));
  return new Set(inHome(files).flatMap((file) => (unowned.has(file) ? [] : [`${HOME_FOLDER}/${file}`])));
};

/**
 * Why a write would add to a home a file nobody owns, a line for each such file; none for a file `held` already has, which is shown and
 * never refused.
 * @param files Every path of the tree the write gives the factory.
 * @param held Every path the factory holds already, in its tree or its base.
 */
export const homeFilesRefused = (files: readonly string[], held: readonly string[]) =>
  unownedAmong(inHome(files)).flatMap((file) =>
    held.includes(`${HOME_FOLDER}/${file}`) ? [] : [`${HOME_FOLDER}/${file} ${unownedWords()}: remove it from the template.`],
  );

/** Why a file nobody owns has no place in a home. */
const unownedWords = () => `belongs to nobody: a home holds its ${HOME_PAGE} and its skills alone`;

/**
 * The command that proposes the removal of `files` from the home of `factory`.
 * @param factory The factory's name.
 * @param files The files to remove, each by its path in the home.
 */
export const removalLine = (factory: string, files: readonly string[]) => {
  const homeFiles = Object.fromEntries(files.map((file) => [file, null]));
  const objects = [{ kind: 'Factory', metadata: { name: factory }, spec: { homeFiles } }];
  return `nemia propose -n ${factory} --title 'Remove home files' --objects ${shellArg(JSON.stringify(objects))}`;
};

/**
 * The `HomeOwned` condition of a factory's home: whether each file of it has an owner, naming each that has none and the command that
 * proposes its removal.
 * @param factory The factory's name.
 * @param unowned The files of its home nobody owns (`unownedAmong`).
 */
export const homeOwnedOf = (factory: string, unowned: readonly string[]) => {
  const owned = unowned.length === 0;
  return {
    type: 'HomeOwned' as const,
    status: owned ? ('True' as const) : ('False' as const),
    reason: (owned ? 'AllOwned' : 'UnownedFiles') satisfies FactoryConditionReason as FactoryConditionReason,
    message: owned
      ? `Every file of the home has an owner: its ${HOME_PAGE}, the template's, and its skills.`
      : `${unownedSaid(unowned)} Propose ${unowned.length === 1 ? 'its' : 'their'} removal: ${removalLine(factory, unowned)}`,
  };
};

/** The most characters of a path a sentence holds whole. */
const PATH_WHOLE = 48;

/** `file` as a sentence names it: a long path cut in its middle, its start and its own name kept; the command beside it holds it whole. */
const pathSaid = (file: string) => (file.length <= PATH_WHOLE ? file : `${file.slice(0, 16)}…${file.slice(16 + 1 - PATH_WHOLE)}`);

/**
 * The files of a home nobody owns, said in a sentence, a long path cut in its middle.
 * @param unowned The files, each by its path in the home; one at least.
 */
export const unownedSaid = (unowned: readonly string[]) =>
  `The home holds ${unowned.map(pathSaid).join(', ')}, which ${unowned.length === 1 ? 'belongs' : 'belong'} to nobody: a home holds its ${HOME_PAGE} and its skills alone.`;
