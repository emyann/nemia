/**
 * The row of a folder a run leaves behind (agent-orchestrator, src/store-files/folders.ts; no code yet): which folder of the store is a
 * run's to have a row (`runFolderOf`), and what a look at it writes of its row (`folderWritten`). The rows are written by those answers
 * alone, by one store (`src/store-files/folders.store.ts`), read afresh from the row and the disk each time, so a look cut short is
 * finished by the next and one taken again writes nothing.
 *
 * A folder is asked about by its names from the store's root and never by a path, so a factory's own volume, a person's folder, has no
 * way to be asked about; a clone of one, under `clones/`, and a link to one are refused here.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a folder a run leaves is: a folder step's `work` folder; a `worktree`, and the `dependencies` installed in it; the run's `cache`;
 * its own copy of its factory's `home`; a session's `transcript`; its checks' logs (`check-logs`) and closeouts (`check-closeouts`), one
 * row a run each; and its `inputs`, which a person handed it.
 */
export type RunFolderKind =
  | 'work'
  | 'worktree'
  | 'dependencies'
  | 'cache'
  | 'home'
  | 'transcript'
  | 'check-logs'
  | 'check-closeouts'
  | 'inputs';

/** A folder of a run: its kind, and its name among the run's of that kind, empty where a run has one alone. */
export type RunFolder = { readonly kind: RunFolderKind; readonly name: string };

/**
 * A name of the store as a look finds it, `<top>/<run>/<folder>` or `<top>/<run>/<folder>/<leaf>`, `leaf` null for the first; and whether
 * it is a directory of its own, a link being none.
 */
export type FolderFound = {
  readonly top: string;
  readonly folder: string;
  readonly leaf: string | null;
  readonly directory: boolean;
};

/** Whether `f` is a worktree of the run, or a name inside one: the store's own, as `.clearing`, starts with a dot. */
const inWorktree = (f: FolderFound) => f.top === 'worktrees' && !f.folder.startsWith('.');

/** Whether `f` is the folder a step works in: `runs/<run>/work/<step>`. */
const isWork = (f: FolderFound) => f.top === 'runs' && f.folder === 'work' && f.leaf !== null;

/** Whether `f` is one of the folders a run has one of, directly under its own. */
const isAlone = (f: FolderFound) =>
  f.top === 'runs' && f.leaf === null && (f.folder === 'cache' || f.folder === 'home' || f.folder === 'inputs');

const runFolderOfSpec = spec<(found: FolderFound) => RunFolder | null>({
  ensures: {
    aLinkIsNoFolder: {
      description: 'A name that is no directory of its own, a link to a volume among them, has no row',
      condition: ({ input: [f], output }) => f.directory || output === null,
    },
    aWorktreeByItsName: {
      description: 'A worktree of a run has a row under its own name',
      condition: ({ input: [f], output }) =>
        !(f.directory && inWorktree(f) && f.leaf === null) || (output !== null && output.kind === 'worktree' && output.name === f.folder),
    },
    itsDependenciesApart: {
      description: 'The dependencies installed in a worktree have a row of their own, under the name of the worktree',
      condition: ({ input: [f], output }) =>
        !(f.directory && inWorktree(f) && f.leaf === 'node_modules') ||
        (output !== null && output.kind === 'dependencies' && output.name === f.folder),
    },
    aWorkFolderByItsStep: {
      description: 'The folder a step of a folder run works in has a row under the name of the step it was made for',
      condition: ({ input: [f], output }) =>
        !(f.directory && isWork(f)) || (output !== null && output.kind === 'work' && output.name === f.leaf),
    },
    oneOfEachOther: {
      description: 'A run has one row for its cache, one for its home and one for its inputs, each of the kind its folder is named',
      condition: ({ input: [f], output }) =>
        !(f.directory && isAlone(f)) || (output !== null && output.kind === f.folder && output.name === ''),
    },
    nothingElse: {
      description: 'Nothing else has a row: no clone, no factory’s folder, no upload, no frozen content, and no name inside a folder that has one',
      condition: ({ input: [f], output }) =>
        (inWorktree(f) && (f.leaf === null || f.leaf === 'node_modules')) || isWork(f) || isAlone(f) || output === null,
    },
  },
});
export type RunFolderOf = Implementation<typeof runFolderOfSpec>;

/** Whether a folder that has a row is `there`, or was and is `gone`. */
export type RunFolderState = 'there' | 'gone';

/** What was read of a folder: the sum of its files' sizes in bytes, and how many they are, null where its reader counts none. */
export type FolderMeasure = { readonly size: number; readonly files: number | null };

/** A folder's row: its state, and what it was last measured at; null for a folder not measured since it was made. */
export type FolderRow = { readonly state: RunFolderState; readonly measure: FolderMeasure | null };

/**
 * What a look finds of a folder: whether it is there now, and what a walk read of it, null where none did, its run is at work, or a name
 * in it did not read.
 */
export type FolderSeen = { readonly there: boolean; readonly measure: FolderMeasure | null };

/** What a look writes of a folder's row: nothing, or the row as given. A row goes only with its run. */
export type FolderWrite = { readonly kind: 'none' } | { readonly kind: 'put'; readonly row: FolderRow };

/** Whether two measures say the same. */
const sameMeasure = (a: FolderMeasure | null, b: FolderMeasure | null) =>
  a === null ? b === null : b !== null && a.size === b.size && a.files === b.files;

/** The measure of the folder `held` is the row of, while it is there; a folder that went and came back is another. */
const standing = (held: FolderRow | null) => (held === null || held.state === 'gone' ? null : held.measure);

/** Whether `n` is a whole number well inside what a double holds exactly. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;
const wholeMeasure = (m: FolderMeasure | null) => m === null || (whole(m.size) && (m.files === null || whole(m.files)));

const folderWrittenSpec = spec<(held: FolderRow | null, seen: FolderSeen) => FolderWrite>({
  requires: ({ input: [held, seen] }) => wholeMeasure(seen.measure) && (held === null || wholeMeasure(held.measure)),
  ensures: {
    aFolderNeverSeenHasNoRow: {
      description: 'A folder that is not there and has no row is given none',
      condition: ({ input: [held, seen], output }) => held !== null || seen.there || output.kind === 'none',
    },
    aFolderThereSaysSo: {
      description: 'A folder that is there has a row that says so, one that had gone among them',
      condition: ({ input: [held, seen], output }) =>
        !seen.there || (output.kind === 'put' ? output.row.state === 'there' : held !== null && held.state === 'there'),
    },
    whatWasReadIsItsSize: {
      description: 'A folder that is there and was measured has a row of that measure',
      condition: ({ input: [held, seen], output }) =>
        !seen.there ||
        seen.measure === null ||
        sameMeasure(output.kind === 'put' ? output.row.measure : standing(held), seen.measure),
    },
    notMeasuredKeepsWhatItWas: {
      description: 'A folder that is there and was not measured keeps its last size, and has none where it was made since',
      condition: ({ input: [held, seen], output }) =>
        !seen.there ||
        seen.measure !== null ||
        sameMeasure(output.kind === 'put' ? output.row.measure : standing(held), standing(held)),
    },
    aFolderGoneKeepsItsLastSize: {
      description: 'The row of a folder that is gone says so, with the size it last had, whatever a walk that began before read of it',
      condition: ({ input: [held, seen], output }) =>
        seen.there ||
        held === null ||
        (output.kind === 'put'
          ? output.row.state === 'gone' && sameMeasure(output.row.measure, held.measure)
          : held.state === 'gone'),
    },
    whatChangesNothingIsNotWritten: {
      description: 'A row that would say what it says already is not written',
      condition: ({ input: [held], output }) =>
        output.kind === 'none' || held === null || output.row.state !== held.state || !sameMeasure(output.row.measure, held.measure),
    },
  },
});
export type FolderWritten = Implementation<typeof folderWrittenSpec>;
