/**
 * The contract between the orchestrator and a place (the git-out design, *The seam* and *The contracts*): the verbs a place answers, the
 * request each is handed, the answer each gives, and what a place declares of itself. Types and constants alone: `place.store.ts` holds
 * the service a caller asks.
 *
 * A verb is a question asked of the place the program was given, and has one of three outcomes (`PlaceOutcome`): its answer, a refusal the
 * place words itself, or unread, when it gave neither in time.
 */
import type { Need } from 'objects';
import type { PathKind } from '../../contracts/base-file.contract.ts';
import type { FileAt, GateFileChange } from '../../contracts/gate-files.contract.ts';
import type { Beside } from '../../contracts/beside-mounts.contract.ts';

/** The verbs a place may answer, in the order a run meets them: `root` first, asked of a folder before any run. */
export const PLACE_VERBS = [
  'root',
  'open',
  'follow',
  'locate',
  'fetch',
  'make',
  'beside',
  'handoff',
  'read',
  'report',
  'changed',
  'list',
  'search',
  'log',
  'standing',
  'trial',
  'inventory',
  'remove',
  'export',
  'seal',
  'clone',
  'snapshot',
  'init',
] as const;

/** A verb a place may answer. */
export type PlaceVerb = (typeof PLACE_VERBS)[number];

/**
 * How long a verb may take before it is unread, in milliseconds: two minutes, and ten for `make`, whose fan-in merge is slow, and for
 * `clone`, which fetches a whole repository, and `snapshot`, which fetches one commit; `init` makes one folder a repository
 * with one empty commit, in two.
 */
export const PLACE_DEADLINE_MS: Readonly<Record<PlaceVerb, number>> = {
  root: 120_000,
  open: 120_000,
  follow: 120_000,
  locate: 120_000,
  fetch: 120_000,
  make: 600_000,
  beside: 120_000,
  handoff: 120_000,
  read: 120_000,
  report: 120_000,
  changed: 120_000,
  list: 120_000,
  search: 120_000,
  log: 120_000,
  standing: 120_000,
  trial: 120_000,
  inventory: 120_000,
  remove: 120_000,
  export: 120_000,
  seal: 120_000,
  clone: 600_000,
  snapshot: 600_000,
  init: 120_000,
};

/**
 * What `root` answers of a folder: the root of the main checkout of the repository it is in, from that root, a folder inside it or a
 * workspace cut from it alike, or null for a folder in no repository.
 */
type Rooted = { readonly root: string | null };

/**
 * What `open` answers at `nemia start`: the repo, the commit a run starts from, and the line of work it is on.
 */
export type Opened = { readonly repo: string; readonly baseRef: string; readonly branch: string };

/**
 * The two answers of a follow that moved nothing and say why: a reading of the checkout, never kept.
 * @public Named so its glossary row can register it.
 */
export type FollowStopped = 'left' | 'unfetched';

/**
 * What `follow` answers of a checkout, once it has read its remote: the branch it is on follows `upstream` (the remote's branch, as git
 * names it), and the checkout is
 * - `no-upstream`: on a branch that follows none, or on no branch in a repository with no remote — nothing to follow, nothing changed;
 * - `up-to-date`: at its upstream's commit, or `ahead`: past it with nothing of it missing — nothing changed;
 * - `fast-forwarded`: was clean and only behind, and is now at its upstream's commit, moved `from` one commit `to` the other;
 * - `left`: behind but not to be moved without a person — commits of its own, a merge in progress, changes not committed, no branch —
 *   left as it is, `message` saying why and what to do;
 * - `unfetched`: its remote could not be read, `message` saying git's words and what to do; nothing changed.
 */
export type Followed =
  | { readonly state: 'no-upstream' }
  | { readonly state: 'up-to-date' | 'ahead'; readonly upstream: string }
  | { readonly state: 'fast-forwarded'; readonly upstream: string; readonly from: string; readonly to: string }
  | { readonly state: FollowStopped; readonly upstream?: string; readonly message: string };

/**
 * What `locate` answers of a name: the commit it stands for now, null where the repository has none of that name; the whole name it was
 * found by (`ref`), null for a commit named by its id; whether it is the base branch, the one the repository's own folder is on, which
 * is what no name stands for (`base`); and whether that branch follows one of a remote, so a `fetch` may move it (`remote`, false for
 * any other name). The base branch stands for the commit a run started now would start from: its remote's, as last read, where the
 * repository's own folder is only behind it, else the folder's own.
 */
export type Located = {
  readonly commit: string | null;
  readonly ref: string | null;
  readonly base: boolean;
  readonly remote: boolean;
};

/** How a `fetch` that was answered ended: the remote was read, or there was none to read. */
export type FetchEnded = 'no-upstream' | 'fetched';

/**
 * What `fetch` answers once it has read the remote branch the base branch follows, no file of any folder moved: `fetched`;
 * `no-upstream`, it follows none; or `unfetched`, the remote could not be read, `message` saying its words and what to do.
 */
export type Fetched = { readonly state: FetchEnded } | { readonly state: 'unfetched'; readonly message: string };

/**
 * What `make` answers: the directory a step works in, its line of work, the paths a fan-in merge left conflicted, and notes for the run's
 * log — what `.worktreeinclude` copied or refused, and a merge that failed with nothing conflicted. `given`, when it was asked a copy
 * (`PlaceRequests['make']`'s `given`): the path from the workspace it copied the folder to, kept out of what a hand-off commits. An answer
 * without it, to a request with one, made no copy.
 */
export type Made = {
  readonly workspace: string;
  readonly branch: string;
  readonly conflicts: readonly string[];
  readonly notes: readonly string[];
  readonly given?: string;
};

/**
 * What `beside` answers of a workspace: each path its own programs need that lies outside it, a folder or a file, and whether they read it
 * or write it (`Beside`). A path may lie inside another, or inside the workspace, to be read there and not written. Each is absolute and
 * named once, and is there, but one with a `from`: the session finds at its `path`, which need be no path of this machine, what lies at
 * `from`, which is there. None for a folder that needs nothing besides itself.
 */
type BesideOf = { readonly beside: readonly Beside[] };

/** What `handoff` answers: the commit it made of what a step left, or null when there was nothing to commit. */
type HandedOff = { readonly commit: string | null };

/**
 * What a commit holds at a path (`PathKind`). A `file` is given with an `id` that names its content alone, so two files are the same bytes
 * exactly where their ids are equal, whatever their paths and commits; its `size` in bytes; and its `bytes`, null where none were asked
 * or it is larger than the most asked. A link is never followed, so a path through one is `absent`.
 */
export type PathAt =
  | { readonly kind: 'file'; readonly id: string; readonly size: number; readonly bytes: Uint8Array | null }
  | { readonly kind: Exclude<PathKind, 'file'> };

/** What `read` answers: for each commit, by the name it was asked by, what is at each path asked, or null where the place has none. */
type Read = { readonly at: Readonly<Record<string, Readonly<Record<string, PathAt>> | null>> };

/**
 * How a file changed over a range, in the place's words (GitHub's for a commit's files): `added`, `modified`, `removed`, `renamed` (its
 * `from` says where it came from), `copied` (`from` names the original), and `changed`, its type and not its text — a file turned into a
 * symbolic link. A place translates its own record into these; the git place maps git's status letters (`report.ts`).
 */
export type FileChange = 'added' | 'modified' | 'removed' | 'renamed' | 'copied' | 'changed';

/**
 * One file a result branch changed: its path, where it came `from` when renamed or copied, how (`FileChange`), and its lines added and
 * removed (null for binary).
 */
export type ChangedFile = {
  readonly path: string;
  readonly from?: string;
  readonly status: FileChange;
  readonly added: number | null;
  readonly removed: number | null;
};

/** Whether a result branch merges onto the base as it is: cleanly, with conflicts in these paths, or not known, and why. */
export type TrialMerge =
  | { readonly clean: true }
  | { readonly clean: false; readonly conflicts: readonly string[] }
  | { readonly unknown: string };

/**
 * What `report` answers: the base, the commit `onto` names now (null where the place has none), each branch's tip it read and the commit
 * it measured the branch from (`from`); the files each branch changed since that commit; for each branch, the whole diff of each path asked
 * of that it changed; and each path's text at the base (null if absent). A branch the place does not have is in none of them: not known,
 * never a branch that changed nothing.
 *
 * A branch merged onto `onto`, or onto the branch `onto` follows, is measured from the commit it shares with the first parent of the
 * merge that brought it in; one not merged, from the latest commit it shares with `onto`, the branch `onto` follows or `baseRef`; one
 * `onto` was fast-forwarded onto, from the commit it shares with `baseRef`.
 */
export type Changes = {
  readonly at: {
    readonly baseRef: string;
    readonly onto: string | null;
    readonly tips: Readonly<Record<string, string>>;
    readonly from: Readonly<Record<string, string>>;
  };
  readonly files: Readonly<Record<string, readonly ChangedFile[]>>;
  readonly diffs: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly atBase: Readonly<Record<string, string | null>>;
};

/**
 * What `changed` answers: the commit the branch shares with its base, the commit the branch is at, and each file that differs between
 * them, with its change and what names its content, null for one removed. No rename is followed: a file moved is removed at one path and
 * added at the other.
 */
export type Changed = {
  readonly base: string;
  readonly tip: string;
  readonly files: readonly (FileAt & { readonly change: GateFileChange })[];
};

/** One entry of a commit's files: its path from the root, its kind, and a file's size in bytes, null for what is no file. */
export type ListedEntry = {
  readonly path: string;
  readonly kind: Exclude<PathKind, 'absent'>;
  readonly size: number | null;
};

/**
 * What `list` answers: the window asked of a folder's entries, or of the files a pattern matches, by path in order, and how many there
 * are in all; or what is at the path asked where that is no folder.
 */
export type Listed =
  | { readonly at: 'directory'; readonly items: readonly ListedEntry[]; readonly total: number }
  | { readonly at: Exclude<PathKind, 'directory'> };

/** What `search` answers: the window asked of the lines that match, by path then line, counted from 1, and how many match in all. */
export type Searched = {
  readonly items: readonly { readonly path: string; readonly line: number; readonly text: string }[];
  readonly total: number;
};

/**
 * What `log` answers: the window asked of the commits, the latest first, each with its author's name, never an address, its date as an
 * ISO time and its message; and whether there are more.
 */
export type Logged = {
  readonly items: readonly { readonly commit: string; readonly author: string; readonly date: string; readonly message: string }[];
  readonly more: boolean;
};

/**
 * One result branch as `standing` reads it: its tip, whether it is on its base, whether it holds work past the run's base, and how far
 * ahead.
 */
export type BranchStood = {
  readonly branch: string;
  readonly tip: string | null;
  readonly onBase: 'yes' | 'no' | 'unknown';
  readonly pastBase: boolean | null;
  readonly ahead: number | null;
};

/**
 * What was last read of a result branch against its run's `baseRef`, handed back to `standing`: the commit judged (null where none was) and
 * its `pastBase`. The place lists no distance from that `baseRef` for it, and believes `pastBase` only while the branch's commit is `tip`.
 */
export type KnownStood = { readonly tip: string | null; readonly pastBase: boolean | null };

/** What `standing` answers: the tip of every branch of the repo by name, and each result branch asked of. */
export type Standing = { readonly tips: Readonly<Record<string, string>>; readonly branches: readonly BranchStood[] };

/** What `trial` answers: the commit each base asked of names now (null where the place has none), and each trial in the order asked. */
export type Trials = { readonly at: Readonly<Record<string, string | null>>; readonly trials: readonly TrialMerge[] };

/**
 * One workspace a run left, as `inventory` reads it: where, for which step, on which branch, at which commit (`tip`), whether the place
 * may remove it (`removable`: `yes`, `gone` when its folder is no longer there and the place only forgets it, `held` when someone holds
 * it, their words in `heldBy`), whether its work is on a branch (`onBranch`: it is on one, or it is clean and its commit is in the
 * branch it was cut on), whether it holds anything no commit has — `clean` null where that could not be read — and the paths it holds
 * uncommitted (`changes`).
 */
export type Held = {
  readonly path: string;
  readonly step?: string;
  readonly branch?: string;
  readonly tip?: string;
  readonly removable: 'yes' | 'gone' | 'held';
  readonly heldBy?: string;
  readonly onBranch: boolean;
  readonly clean: boolean | null;
  readonly changes?: readonly string[];
};

/**
 * What `inventory` answers: the workspaces a run left, and the branches the place named for that run, with whether each is merged — no
 * other run's.
 */
export type Inventory = {
  readonly workspaces: readonly Held[];
  readonly branches: readonly { readonly branch: string; readonly merged: boolean }[];
};

/** What `remove` answers: the workspaces removed and those left with why, the lines of work deleted and those kept with why. */
export type Removed = {
  readonly removed: readonly string[];
  readonly left: readonly { readonly path: string; readonly said: string }[];
  readonly deleted: readonly string[];
  readonly kept: readonly { readonly branch: string; readonly said: string }[];
};

/** What `export` answers: the commit the tag names, whose tree it wrote. */
type Exported = { readonly commit: string };

/** What `seal` answers: whether an exported tree held the empty repository `export` gave it, now removed. */
type Sealed = { readonly removed: boolean };

/**
 * What `clone` answers: the repository it made or found at the folder asked of, and whether it made it now (`made`) or found one there
 * already. The place clones with the machine's own credentials and holds none.
 */
type Cloned = { readonly repo: string; readonly made: boolean };

/**
 * What `snapshot` answers: the commit whose tree it wrote into the folder asked of, and the branch or tag it fetched it by (the remote's
 * default branch, named, where none was asked).
 */
type Snapshotted = { readonly commit: string; readonly ref: string };

/**
 * What `init` answers: the repository at the folder asked of, with a first commit a run can cut a worktree from, and whether it made
 * either now (`made`) or found the folder a repository with a commit already.
 */
type Initialized = { readonly repo: string; readonly made: boolean };

/** Each verb's answer. */
export type PlaceAnswers = {
  readonly root: Rooted;
  readonly open: Opened;
  readonly follow: Followed;
  readonly locate: Located;
  readonly fetch: Fetched;
  readonly make: Made;
  readonly beside: BesideOf;
  readonly handoff: HandedOff;
  readonly read: Read;
  readonly report: Changes;
  readonly changed: Changed;
  readonly list: Listed;
  readonly search: Searched;
  readonly log: Logged;
  readonly standing: Standing;
  readonly trial: Trials;
  readonly inventory: Inventory;
  readonly remove: Removed;
  readonly export: Exported;
  readonly seal: Sealed;
  readonly clone: Cloned;
  readonly snapshot: Snapshotted;
  readonly init: Initialized;
};

/**
 * Each verb's request, as the code hands it. A run's branches are the place's to name: `make` is handed the run and the leaf of the
 * step's cut, and `inventory` the run, and the place lists that run's branches alone. `make`'s `given`, where the run copies a folder
 * into the workspace: the folder `from`, by its absolute path, written whole at `to`, a path from the workspace, on every ask, a take-up
 * included, and never part of what a hand-off commits. Its `again` asks for a workspace made before and gone since: brought back on its
 * branch as the branch stands, never on a new one. `read`'s paths are from the repository's root, each as written; its `most` is the
 * largest file whose bytes are answered, null for none: whether a path is there, and whether two commits hold the same, need no bytes.
 * `list`, `search` and `log` read one commit, by its id, and answer the `most` items after the first `skip`. `list` reads one folder
 * (`path`, null for the root) or, across every folder, the files `match` names; `search` reads the text files `match` names, or all.
 * A `match` is a pattern of a whole path: `*` and `?` stay within one folder, and `**` crosses them. A search's `pattern` is an
 * extended regular expression, or the text itself where `fixed`.
 */
export type PlaceRequests = {
  readonly root: { readonly dir: string };
  readonly open: { readonly root: string; readonly isolate: boolean };
  readonly follow: { readonly repo: string };
  readonly locate: { readonly repo: string; readonly ref: string | null };
  readonly fetch: { readonly repo: string };
  readonly make: {
    readonly repo: string;
    readonly at: string;
    readonly run: string;
    readonly leaf: string;
    readonly from: string;
    readonly also: readonly string[];
    readonly given?: { readonly from: string; readonly to: string };
    readonly again?: true;
  };
  readonly beside: { readonly workspace: string; readonly run: string | null };
  readonly handoff: { readonly workspace: string; readonly step: string; readonly why: string; readonly run: string | null };
  readonly read: {
    readonly repo: string;
    readonly at: readonly string[];
    readonly paths: readonly string[];
    readonly most: number | null;
  };
  readonly changed: { readonly repo: string; readonly onto: string; readonly branch: string };
  readonly list: {
    readonly repo: string;
    readonly commit: string;
    readonly path: string | null;
    readonly match: string | null;
    readonly skip: number;
    readonly most: number;
  };
  readonly search: {
    readonly repo: string;
    readonly commit: string;
    readonly pattern: string;
    readonly fixed: boolean;
    readonly ignoreCase: boolean;
    readonly match: string | null;
    readonly skip: number;
    readonly most: number;
  };
  readonly log: {
    readonly repo: string;
    readonly commit: string;
    readonly path: string | null;
    readonly skip: number;
    readonly most: number;
  };
  readonly report: {
    readonly repo: string;
    readonly baseRef: string;
    readonly onto: string;
    readonly branches: readonly string[];
    readonly diffOf: readonly string[];
    readonly atBase: readonly string[];
  };
  readonly standing: {
    readonly repo: string;
    readonly branches: readonly {
      readonly branch: string;
      readonly tip?: string;
      readonly baseRef: string;
      readonly known?: KnownStood;
    }[];
    readonly base: string;
  };
  readonly trial: { readonly repo: string; readonly trials: readonly { readonly onto: string; readonly branch: string }[] };
  readonly inventory: { readonly repo: string; readonly under: string; readonly run: string; readonly base: string };
  readonly remove: { readonly repo: string; readonly workspaces: readonly string[]; readonly branches: readonly string[] };
  readonly export: { readonly repo: string; readonly tag: string; readonly into: string };
  readonly seal: { readonly tree: string };
  readonly clone: { readonly url: string; readonly into: string };
  readonly snapshot: { readonly url: string; readonly ref: string | null; readonly into: string };
  readonly init: { readonly dir: string };
};

/** A verb that gave no answer: which, the place's words on why it was not heard, and when, as an ISO time. */
export type Unread = { readonly verb: PlaceVerb; readonly said: string; readonly at: string };

/**
 * A verb's outcome: its answer, the place's refusal in its own words, or unread. Unread is never a verdict: the verb is asked again. A
 * refusal says `sourceGone` where what it was to make its answer from is no longer there, so asking again changes nothing until it is back.
 */
export type PlaceOutcome<V extends PlaceVerb> =
  | { readonly answer: PlaceAnswers[V] }
  | { readonly refused: string; readonly sourceGone?: true }
  | { readonly unread: Unread };

/** The keys of a place's `say`: the sentences the code prints that name a place's own commands, as templates with `{name}` holes. */
export const PLACE_SAYS = [
  'look',
  'readResult',
  'ship',
  'drop',
  'conflicts',
  'unlock',
  'attach',
  'commit',
  'inspect',
  'orphans',
  'results',
  'merge',
  'showMerge',
  'lastMerge',
  'showSince',
] as const;

/** A key of a place's `say`. */
type SayKey = (typeof PLACE_SAYS)[number];

/** The keys of `say` that are a list of lines, each line a template: the others are one line. */
const SAY_LISTS = ['look', 'results'] as const;

/**
 * The holes the code fills in each `say` template: `look` the commit a step's work started from, `results` each result branch and the
 * base it lands on, `merge` the commit a round merges in, `showMerge` and `lastMerge` none, `showSince` the
 * commit a step had read, whose later commits it is shown.
 */
const SAY_HOLES: Readonly<Record<SayKey, readonly string[]>> = {
  look: ['baseRef'],
  readResult: ['repo', 'baseRef', 'branch'],
  ship: ['repo', 'branch'],
  drop: ['repo', 'branches'],
  conflicts: [],
  unlock: ['repo', 'path'],
  attach: ['path'],
  commit: ['path'],
  inspect: ['path'],
  orphans: [],
  results: ['base', 'branch'],
  merge: ['sha'],
  showMerge: [],
  lastMerge: [],
  showSince: ['from'],
};

/** What a place's `say` holds: each list key a list of templates, each other key one template. */
export type PlaceSay = { readonly [K in (typeof SAY_LISTS)[number]]: readonly string[] } & {
  readonly [K in Exclude<SayKey, (typeof SAY_LISTS)[number]>]: string;
};

/**
 * What a place declares of itself: its name and what it is for, the sentences the code prints for it (`PlaceSay`), the machine
 * needs a run in it has (`needs`, src/needs/): each a check and the fixes that put it in place, which a run of a repository waits
 * on before its first session and the readiness read lists. A builtin place declares them, so its fixes are started for any caller. And
 * what the tools its fixes install need of the daemon's environment, each relative to the store's tools folder: `toolsEnv`, variables
 * set to a folder under it, and `toolsPath`, folders under it put on PATH right after its `bin/` and, on an install, the release's own
 * `bin/` (`toolsOnPath`, at the daemon's start).
 */
export type PlaceDeclared = {
  /** The name it is served and read by (`Place`, in `objects`). */
  readonly name: string;
  /** What it is for, in one sentence a person new to it reads. */
  readonly description: string;
  readonly say: PlaceSay;
  /**
   * What the place's workspace is to a step, in a paragraph a person reads: where the step works, what it leaves there and what becomes
   * of it. Every step of a run in this place is told it, in its brief under `## Your workspace`, whatever its agent names.
   */
  readonly contract: string;
  readonly needs?: readonly Need[];
  readonly toolsEnv?: Readonly<Record<string, string>>;
  readonly toolsPath?: readonly string[];
};

/**
 * The holes `say` names that the code does not fill for their key (`SAY_HOLES`), each as `{ key, hole }` in the order of `PLACE_SAYS`:
 * such a hole would be printed as written. Empty when every one is filled. Pure.
 * @param say The place's `say`, its templates by key.
 */
export function unknownHoles(say: PlaceSay) {
  return PLACE_SAYS.flatMap((key) => {
    const templates: readonly string[] = typeof say[key] === 'string' ? [say[key]] : say[key];
    const named = templates.flatMap((template) =>
      [...template.matchAll(/\{(\w+)\}/g)].flatMap(([, hole]) => (hole === undefined ? [] : [hole])),
    );
    return [...new Set(named)].filter((hole) => !SAY_HOLES[key].includes(hole)).map((hole) => ({ key, hole }));
  });
}

/**
 * A `say` template of a place filled: each `{name}` hole `holes` names replaced by its value, and any other text — a hole it does not
 * name, a `<branch>` left for a person — as written. Pure.
 * @param template The `say` template, with its `{name}` holes.
 * @param holes The value of each hole, by its name.
 */
export const sayFilled = (template: string, holes: Readonly<Record<string, string>>) =>
  template.replace(/\{(\w+)\}/g, (hole: string, name: string) => (Object.hasOwn(holes, name) ? holes[name] : undefined) ?? hole);

/**
 * What a place verb said instead of answering: its refusal in its words, or why it was not heard. Pure.
 * @param outcome The verb's outcome that is no answer: its refusal, or its unread.
 */
export const unansweredWords = (outcome: { readonly refused: string } | { readonly unread: Unread }) =>
  'refused' in outcome ? outcome.refused : outcome.unread.said;

/**
 * The names of the needs the builtin places declare (`PlaceDeclared.needs`), which a template's workflow need may fill (`fills`): read
 * by the template's check, which reaches no place's code, and held equal to the git place's declaration by `src/place/place.store.test.ts`.
 */
export const SHIPPED_PLACE_NEEDS: readonly string[] = ['git-identity', 'mise', 'repository-toolchain'];
