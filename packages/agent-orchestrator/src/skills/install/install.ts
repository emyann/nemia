/**
 * A skill installed from its source, pinned, and its update, judged by what is pure (`contracts/skill-install.contract.ts` proves
 * `skillSourceOf`, `skillsShSourceOf` and `skillUpdateOf`): what the source a person types names (`sourceRead`), which folder of a
 * fetched repository is the skill (`skillFolderIn`), what an update does (`skillUpdateOf`), and which files differ between two folders
 * (`filesChanged`). The fetch, the digests and the writes are `install.store.ts`'s and `install.verb.ts`'s.
 */
import type { SkillSourceOf, SkillsShSourceOf, SkillUpdateOf } from '../../../contracts/skill-install.contract.ts';

const GITHUB = 'https://github.com/';
const TREE = '/tree/';

/** Whether `given` is the shorthand `owner/repo`. */
const isShorthand = (given: string) => {
  const slash = given.indexOf('/');
  return (
    slash > 0 &&
    slash < given.length - 1 &&
    !given.slice(slash).slice(1).includes('/') &&
    !given.startsWith('.') &&
    !given.includes(':') &&
    !given.includes('@') &&
    !given.includes(' ') &&
    !given.includes('\\')
  );
};

/** Whether `given` is written in the scheme form over a scheme git fetches over. */
const knownScheme = (given: string) =>
  given.startsWith('https://') ||
  given.startsWith('http://') ||
  given.startsWith('ssh://') ||
  given.startsWith('git://') ||
  given.startsWith('file://');

/** Whether `given` is git's scp-like form, `[<user>@]<host>:<path>`. */
const isScpLike = (given: string) => {
  const colon = given.indexOf(':');
  const slash = given.indexOf('/');
  return colon > 0 && colon < given.length - 1 && (slash < 0 || slash > colon) && !given.includes('://');
};

/** Whether `given` is written in one of the forms a source takes. */
const hasForm = (given: string) => isShorthand(given) || given.startsWith('/') || knownScheme(given) || isScpLike(given);

/** The scheme form's authority: what lies between `://` and the next slash, or nothing for another form. */
const authorityOf = (given: string) => {
  const at = given.indexOf('://');
  if (at < 0) return '';
  const rest = given.slice(at).slice(3);
  const slash = rest.indexOf('/');
  return slash < 0 ? rest : rest.slice(0, slash);
};

/** Whether the scheme form carries a password: an `@` after the authority's first colon. */
const holdsPassword = (given: string) => {
  if (!knownScheme(given)) return false;
  const authority = authorityOf(given);
  const colon = authority.indexOf(':');
  return colon >= 0 && authority.slice(colon).includes('@');
};

/** Whether `given` is a GitHub URL of a folder at a ref. */
const isTree = (given: string) => given.startsWith(GITHUB) && given.includes(TREE);

/** Whether a skill's path stays inside the repository: relative, no segment empty, `.` or `..`. */
const staysInside = (at: string) =>
  at.length > 0 &&
  at !== '.' &&
  at !== '..' &&
  !at.startsWith('/') &&
  !at.endsWith('/') &&
  !at.includes('//') &&
  !at.startsWith('./') &&
  !at.startsWith('../') &&
  !at.endsWith('/.') &&
  !at.endsWith('/..') &&
  !at.includes('/./') &&
  !at.includes('/../');

/** The parts of a GitHub folder URL: the repository's URL, the ref (one segment) and the path; null where it is not whole. */
function treeParts(given: string) {
  const repo = given.slice(GITHUB.length);
  const tree = repo.indexOf(TREE);
  const named = repo.slice(0, Math.max(tree, 0));
  const slash = named.indexOf('/');
  const after = repo.slice(tree).slice(6);
  const refEnd = after.indexOf('/');
  const path = after.slice(refEnd).slice(1);
  const whole =
    tree > 0 &&
    slash > 0 &&
    slash < named.length - 1 &&
    !named.slice(slash).slice(1).includes('/') &&
    refEnd > 0 &&
    refEnd < after.length - 1 &&
    !after.includes(TREE) &&
    staysInside(path);
  return whole ? { url: GITHUB + named, ref: after.slice(0, refEnd), path } : null;
}

/**
 * What the source `given` names: a repository, with the ref and the skill's path where a GitHub folder URL says them; or the
 * refusal, naming
 * the forms a source takes.
 * @param given What a person typed after `nemia skills add`.
 */
export const skillSourceOf: SkillSourceOf = (given) => {
  if (holdsPassword(given))
    return {
      kind: 'refused',
      message:
        'A source URL that carries a password is refused: Nemia holds no credential. Give the URL without it, and set up a git credential helper or an SSH key on the machine Nemia runs on.',
    };
  if (isShorthand(given)) return { kind: 'git', url: GITHUB + given, ref: null, path: null, skill: null };
  if (given.startsWith('/')) return { kind: 'git', url: given, ref: null, path: null, skill: null };
  if (!hasForm(given))
    return {
      kind: 'refused',
      message: `${given} is no source a skill is installed from: give owner/repo, a GitHub folder URL (https://github.com/<owner>/<repo>/tree/<ref>/<path>), a page of skills.sh (https://www.skills.sh/<owner>/<repo>/<skill>), a git URL, or the absolute path of a git repository.`,
    };
  if (isTree(given)) {
    const parts = treeParts(given);
    if (parts === null)
      return {
        kind: 'refused',
        message: `${given} is no folder of a repository: give https://github.com/<owner>/<repo>/tree/<ref>/<path>, with a path inside the repository.`,
      };
    return { kind: 'git', url: parts.url, ref: parts.ref, path: parts.path, skill: null };
  }
  return { kind: 'git', url: given, ref: null, path: null, skill: null };
};

/** Whether `name` is a name in a page's address: not empty, no query, fragment or space in it, and no step aside. */
const isPageName = (name: string) =>
  name.length > 0 && name !== '.' && name !== '..' && !name.includes('?') && !name.includes('#') && !name.includes(' ');

/**
 * What a page of skills.sh names, by the segments of its path: the repository on GitHub, and the skill where the page is a skill's.
 * @param segments The segments of the page's path, its host left out.
 * @public The contract `skill-install` proves it by its name.
 */
export const skillsShSourceOf: SkillsShSourceOf = (segments) => {
  const [owner = '', repo = '', skill] = segments;
  const isPage = (segments.length === 2 || segments.length === 3) && segments.every(isPageName) && owner !== 'site';
  if (isPage) return { kind: 'git', url: GITHUB + owner + '/' + repo, ref: null, path: null, skill: skill ?? null };
  return {
    kind: 'refused',
    message:
      "That page of skills.sh names no repository: give a skill's page, https://www.skills.sh/<owner>/<repo>/<skill>, or a repository's, https://www.skills.sh/<owner>/<repo>.",
  };
};

/** The addresses skills.sh answers at. */
const SKILLS_SH = ['https://www.skills.sh', 'https://skills.sh'] as const;

/**
 * What the source `given` names, in every form a source takes: a page of skills.sh by its segments (`skillsShSourceOf`), which is never
 * fetched, and any other text as `skillSourceOf` reads it.
 * @param given The source as a person typed it.
 */
export const sourceRead = (given: string) => {
  const site = SKILLS_SH.find((host) => given === host || given.startsWith(`${host}/`));
  return site === undefined ? skillSourceOf(given) : skillsShSourceOf(given.slice(site.length + 1).split('/'));
};

/**
 * The skill folders a fetched repository holds: each by its path from the repository's root (`''` for the root), and the
 * name its SKILL.md gives.
 */
export type SkillFolder = { readonly path: string; readonly name: string };

/** What names the skill wanted in a fetched repository: its folder, or its name. */
export type SkillWanted = { readonly path: string | null; readonly skill: string | null };

/** The folder found, or the refusal. */
export type SkillFolderFound =
  | { readonly kind: 'found'; readonly folder: SkillFolder }
  | { readonly kind: 'refused'; readonly message: string };

/** The last segment of a folder's path. */
const baseOf = (folder: string) => folder.slice(folder.lastIndexOf('/') + 1);

/**
 * Which of the skill folders `folders` of a fetched repository is the skill wanted: the folder a folder URL names; else the one whose name
 * is `--skill`; else the only one there. Refused, listing what the repository holds, where none or several match.
 * @param folders Each folder holding a SKILL.md.
 * @param wanted The folder a URL named, and `--skill`'s name.
 */
export function skillFolderIn(folders: readonly SkillFolder[], wanted: SkillWanted) {
  const list = folders.map((f) => (f.path === '' ? f.name : `${f.name} (${f.path})`)).join(', ');
  const held = folders.length ? `It holds: ${list}.` : 'It holds no SKILL.md.';
  const named = (f: SkillFolder) => wanted.skill === null || f.name === wanted.skill || baseOf(f.path) === wanted.skill;
  const refused = (message: string) => ({ kind: 'refused', message }) satisfies SkillFolderFound;
  const found = (folder: SkillFolder) => ({ kind: 'found', folder }) satisfies SkillFolderFound;
  if (wanted.path !== null) {
    const there = folders.find((f) => f.path === wanted.path);
    if (there === undefined) return refused(`${wanted.path} holds no SKILL.md in that repository. ${held}`);
    return named(there)
      ? found(there)
      : refused(`${wanted.path} holds ${there.name}, not ${wanted.skill}: drop --skill, or give the folder of ${wanted.skill}.`);
  }
  const matching = folders.filter(named);
  if (matching.length === 1 && matching[0] !== undefined) return found(matching[0]);
  if (matching.length === 0)
    return refused(`${wanted.skill === null ? 'No skill' : `No skill named ${wanted.skill}`} in that repository. ${held}`);
  return refused(`${matching.length} skills match, and one is installed at a time: name one with --skill <name>. ${held}`);
}

/**
 * What an update of an installed skill does, judged on digests alone.
 * @param seen The pin, the library's folder now, the folder at the tip of the ref, and whether the person said to discard an edit.
 */
export const skillUpdateOf: SkillUpdateOf = (seen) => {
  if (seen.local === null) return 'missing';
  if (seen.fetched === null) return 'gone';
  const edited = seen.local !== seen.pinned.digest;
  const nothingNew = seen.fetched.commit === seen.pinned.commit && seen.fetched.digest === seen.pinned.digest;
  if (nothingNew && !(seen.discard && edited)) return 'current';
  if (edited && !seen.discard) return 'edited';
  return seen.local === seen.fetched.digest ? 'repinned' : 'updated';
};

/**
 * The files that differ between two folders, each a map from path to the file's digest: those only `to` holds, only `from`
 * holds, and both with another digest.
 */
export type FilesChanged = { readonly added: string[]; readonly removed: string[]; readonly changed: string[] };

/**
 * Which files differ between the folder `from` and the folder `to`, sorted.
 * @param from The files of the earlier folder, by path, each with its digest.
 * @param to The files of the later folder.
 */
export function filesChanged(from: Readonly<Record<string, string>>, to: Readonly<Record<string, string>>) {
  const sorted = (paths: string[]) => paths.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    added: sorted(Object.keys(to).filter((p) => !(p in from))),
    removed: sorted(Object.keys(from).filter((p) => !(p in to))),
    changed: sorted(Object.keys(to).filter((p) => p in from && from[p] !== to[p])),
  };
}
