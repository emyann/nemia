/**
 * A skill installed from its source, pinned (agent-orchestrator, src/skills/install/install.ts): what the source a person types names
 * (`skillSourceOf`, and `skillsShSourceOf` for a page of skills.sh), and what an update of an installed skill does (`skillUpdateOf`).
 *
 * A source is read as the `skills` CLI reads one: `owner/repo`, a repository on GitHub; a GitHub URL of a folder,
 * `https://github.com/<owner>/<repo>/tree/<ref>/<path>`, which names the ref and the skill's path; any other git URL, over https, http,
 * ssh, git or file, or in git's scp-like form; or an absolute path on the daemon's machine, a git repository there (the client resolves a
 * relative one before it sends it). Nemia holds no credential: a URL that carries a password is refused. The ref of a tree URL is its
 * first segment after `/tree/`, as the `skills` CLI takes it; a ref with a slash in it is given by `--ref`.
 *
 * The address of a page of skills.sh, `https://www.skills.sh/<owner>/<repo>/<skill>` (with or without `www.`), is read before any of these,
 * by its segments: that repository on GitHub and the skill's name, or, for `https://www.skills.sh/<owner>/<repo>`, the repository alone.
 * The page is never fetched. Any other address there is refused: a page under `/site/`, whose skill is a website's and in no repository,
 * among them.
 *
 * An update is judged on digests alone, each the digest of a skill's whole folder (`installDigest`): the pin the lock holds (its commit,
 * and the folder's digest at the install), the library's folder now, and the folder at the tip of the ref the pin follows. A local edit
 * is never written over unless the person said so (`--discard-edits`): an update whose upstream moved, of a skill edited in the library,
 * is refused and names the edited files.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a source names: a git repository with the ref, the skill's path and the skill's name where the source says them, or the refusal,
 * naming the fix.
 */
export type SkillSource =
  | {
      readonly kind: 'git';
      readonly url: string;
      readonly ref: string | null;
      readonly path: string | null;
      readonly skill: string | null;
    }
  | { readonly kind: 'refused'; readonly message: string };

const GITHUB = 'https://github.com/';
const TREE = '/tree/';

/** Whether `given` is the shorthand `owner/repo`: one slash with a name on each side, and nothing a path or a URL holds. */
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

/** Whether `given` is git's scp-like form, `[<user>@]<host>:<path>`: a colon with no slash before it, and no scheme. */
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

/** Whether the scheme form carries a password: an `@` after the authority's first colon. A path or a shorthand carries none. */
const holdsPassword = (given: string) => {
  if (!knownScheme(given)) return false;
  const authority = authorityOf(given);
  const colon = authority.indexOf(':');
  return colon >= 0 && authority.slice(colon).includes('@');
};

/** Whether `given` is a GitHub URL of a folder at a ref, `https://github.com/…/tree/…`. */
const isTree = (given: string) => given.startsWith(GITHUB) && given.includes(TREE);

/**
 * Whether a tree URL is whole: `https://github.com/<owner>/<repo>/tree/<ref>/<path>`, an owner, a repository, a ref and a path each
 * named, and no `/tree/` but the one.
 */
const isWholeTree = (given: string) => {
  const repo = given.slice(GITHUB.length);
  const tree = repo.indexOf(TREE);
  const named = repo.slice(0, Math.max(tree, 0));
  const slash = named.indexOf('/');
  const after = repo.slice(tree).slice(6);
  const refEnd = after.indexOf('/');
  return (
    tree > 0 &&
    slash > 0 &&
    slash < named.length - 1 &&
    !named.slice(slash).slice(1).includes('/') &&
    refEnd > 0 &&
    refEnd < after.length - 1 &&
    !after.includes(TREE) &&
    staysInside(after.slice(refEnd).slice(1))
  );
};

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

const skillSourceSpec = spec<(given: string) => SkillSource>({
  requires: ({ input: [given] }) => given.length > 0,
  ensures: {
    localPathAsTyped: {
      description: "An absolute path names the git repository at that folder of the daemon's machine, at its checked-out branch",
      condition: ({ input: [given], output }) =>
        !given.startsWith('/') || (output.kind === 'git' && output.url === given && output.ref === null && output.path === null),
    },
    noFormRefused: {
      description: 'A source in none of the forms (a bare word, a relative path, an unknown scheme) is refused',
      condition: ({ input: [given], output }) => hasForm(given) || output.kind === 'refused',
    },
    passwordRefused: {
      description: 'A URL that carries a password is refused: Nemia holds no credential, the machine does',
      condition: ({ input: [given], output }) => !holdsPassword(given) || output.kind === 'refused',
    },
    brokenTreeRefused: {
      description: 'A GitHub folder URL that does not name an owner, a repository, a ref and a path is refused',
      condition: ({ input: [given], output }) => !isTree(given) || isWholeTree(given) || output.kind === 'refused',
    },
    formsAccepted: {
      description: 'A source in one of the forms, with no password and no broken folder URL, names a repository',
      condition: ({ input: [given], output }) =>
        !hasForm(given) || holdsPassword(given) || (isTree(given) && !isWholeTree(given)) || output.kind === 'git',
    },
    treeNamesRefAndPath: {
      description: 'A whole GitHub folder URL names its ref and its path',
      condition: ({ input: [given], output }) =>
        !isTree(given) || !isWholeTree(given) || holdsPassword(given) || (output.kind === 'git' && output.path !== null),
    },
    pathStaysInside: {
      description: "A skill's path never climbs out of its repository nor steps aside",
      condition: ({ output }) => output.kind !== 'git' || output.path === null || staysInside(output.path),
    },
    namesNoSkill: {
      description: 'None of these forms names a skill: `--skill` does, or a page of skills.sh',
      condition: ({ output }) => output.kind !== 'git' || output.skill === null,
    },
  },
});

/** `skillSourceOf`'s type, which `src/skills/install/install.ts` takes. */
export type SkillSourceOf = Implementation<typeof skillSourceSpec>;

/** Whether `name` is a name in a page's address: not empty, no query, fragment or space in it, and no step aside. */
const isName = (name: string) =>
  name.length > 0 && name !== '.' && name !== '..' && !name.includes('?') && !name.includes('#') && !name.includes(' ');

/** Whether the page is one of a repository, whose first segment is its owner: under `site` are the skills of websites. */
const isRepositorys = (segments: readonly string[]) =>
  (segments.length === 2 || segments.length === 3) && segments.every(isName) && segments.at(0) !== 'site';

const skillsShSourceSpec = spec<(segments: readonly string[]) => SkillSource>({
  ensures: {
    repositoryOnGitHub: {
      description: 'A page of a repository, or of a skill of it, names that repository on GitHub, at its default branch and no folder',
      condition: ({ input: [segments], output }) =>
        !isRepositorys(segments) ||
        (output.kind === 'git' &&
          output.url === GITHUB + (segments.at(0) ?? '') + '/' + (segments.at(1) ?? '') &&
          output.ref === null &&
          output.path === null),
    },
    skillNamedByItsPage: {
      description: "A skill's page names the skill, and a repository's page names none",
      condition: ({ input: [segments], output }) => output.kind !== 'git' || output.skill === (segments.at(2) ?? null),
    },
    otherPageRefused: {
      description: "Any other page is refused, a website's skill under /site/ among them: it names no repository",
      condition: ({ input: [segments], output }) => isRepositorys(segments) || output.kind === 'refused',
    },
  },
});

/** `skillsShSourceOf`'s type, which `src/skills/install/install.ts` takes: the segments of the page's path, its host left out. */
export type SkillsShSourceOf = Implementation<typeof skillsShSourceSpec>;

/**
 * What an update is judged on: the pin (`pinned`, the commit and the folder's digest at the install), the library's folder now (`local`,
 * its digest, null where the folder is gone), the folder at the tip of the ref the pin follows (`fetched`, its commit and digest, null
 * where the skill's path is gone there), and whether the person said to discard a local edit (`discard`).
 */
export type SkillUpdateSeen = {
  readonly pinned: { readonly commit: string; readonly digest: string };
  readonly local: string | null;
  readonly fetched: { readonly commit: string; readonly digest: string } | null;
  readonly discard: boolean;
};

/**
 * What an update does: nothing (`current`); the lock's commit moved, no file written (`repinned`); the folder written and the pin moved
 * (`updated`); or refused, nothing written: a local edit kept (`edited`), the library's folder gone (`missing`), the skill gone from its
 * source (`gone`).
 */
export type SkillUpdateKind = 'current' | 'repinned' | 'updated' | 'edited' | 'missing' | 'gone';

/** Whether the library's folder is as the pin installed it, or the person said to discard its edit. */
const mayWrite = (seen: SkillUpdateSeen) => seen.local === seen.pinned.digest || seen.discard;

/** Whether the tip of the ref is the pin: the same commit, the same folder. */
const nothingNew = (seen: SkillUpdateSeen) =>
  seen.fetched !== null && seen.fetched.commit === seen.pinned.commit && seen.fetched.digest === seen.pinned.digest;

const skillUpdateSpec = spec<(seen: SkillUpdateSeen) => SkillUpdateKind>({
  ensures: {
    missingRefused: {
      description: 'A skill whose library folder is gone is not updated: it is installed again',
      condition: ({ input: [seen], output }) => seen.local !== null || output === 'missing',
    },
    goneRefused: {
      description: "A skill whose path is gone from its source's ref is refused, and its folder kept",
      condition: ({ input: [seen], output }) => seen.local === null || seen.fetched !== null || output === 'gone',
    },
    editNeverWrittenOver: {
      description: 'An update writes the folder only where it is as the pin installed it, or the person said to discard its edit',
      condition: ({ input: [seen], output }) => output !== 'updated' || mayWrite(seen),
    },
    editShown: {
      description: 'A skill edited in the library, whose source moved, is refused and its edit named, unless the person said to discard it',
      condition: ({ input: [seen], output }) =>
        seen.local === null || seen.fetched === null || mayWrite(seen) || nothingNew(seen) || output === 'edited',
    },
    nothingNewIsCurrent: {
      description: 'Where the tip of the ref is the pin, nothing is written, an edit kept unless the person said to discard it',
      condition: ({ input: [seen], output }) =>
        seen.local === null || !nothingNew(seen) || (seen.discard && seen.local !== seen.pinned.digest) || output === 'current',
    },
    sameFilesRepinned: {
      description: "Where the ref moved and the skill's folder there is the one the library holds, only the pin moves",
      condition: ({ input: [seen], output }) =>
        seen.local === null ||
        seen.fetched === null ||
        !mayWrite(seen) ||
        seen.local !== seen.fetched.digest ||
        nothingNew(seen) ||
        output === 'repinned',
    },
    newFilesUpdated: {
      description:
        "Where the skill's folder at the tip differs from the library's, and the library's may be written, it is written and the pin moves",
      condition: ({ input: [seen], output }) =>
        seen.local === null || seen.fetched === null || !mayWrite(seen) || seen.local === seen.fetched.digest || output === 'updated',
    },
  },
});

/** `skillUpdateOf`'s type, which `src/skills/install/install.ts` takes. */
export type SkillUpdateOf = Implementation<typeof skillUpdateSpec>;
