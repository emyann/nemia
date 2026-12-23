/**
 * What a repository run's branches changed, as its place's `report` says it on each read (`changesOf`), and what is at a path on a branch
 * (`presentOn`). Nothing is kept between reads: a decision reads the place live, and an answer the place refuses or never gives is said
 * as not known (`notKnown`), never as a branch that changed nothing.
 *
 * Beneath the verbs, beside `branches.store.ts`: it asks the place it is handed and reads nothing else, and `runner.ts`
 * re-exports `changesOf`.
 */
import { Effect, Option, Schema } from 'effect';
import type { ChangedFile, PlaceOutcome, PlaceRequests } from '../place/place.ts';
import type { Place } from '../place/place.store.ts';
import type { RepositoryRun } from '../record/record.ts';
import { notKnown, radius, sensitivePaths, type Radius, type RadiusGlobs } from './branches.ts';

/** A root `package.json`'s `workspaces`, as npm writes them: a list of globs, or an object holding them as `packages`. */
const workspacesOf = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      workspaces: Schema.optional(
        Schema.Union([Schema.Array(Schema.Unknown), Schema.Struct({ packages: Schema.optional(Schema.Array(Schema.Unknown)) })]),
      ),
    }),
  ),
);

/** Whether `value` is a list: `Array.isArray`, which narrows no readonly array. */
const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value);

/**
 * The npm `workspaces` of a repository's root `package.json` text, as written — its list, or its `packages` — and none when there is no
 * file or it does not read: `radius` reads `./packages/*` as `packages/*`, and names a glob with `**` (`workspaceGlob`, `deepWorkspaces`).
 * @param packageJson The root `package.json`'s text; null or undefined where there is no file.
 */
export function workspacesIn(packageJson: string | null | undefined) {
  const workspaces = Option.getOrUndefined(workspacesOf(packageJson ?? '{}'))?.workspaces;
  const globs: readonly unknown[] = workspaces === undefined ? [] : isList(workspaces) ? workspaces : (workspaces.packages ?? []);
  return globs.filter((g): g is string => typeof g === 'string');
}

/** A top-level markdown file a branch added, and its text. */
export type Note = { readonly file: string; readonly text: string };

/**
 * What one branch changed against the run's base: what it touched (`radius`), the whole diff of its files a glob names, and the
 * top-level markdown files it added — each the sentence saying it is not known where the place did not say.
 */
export type BranchChanges = {
  readonly branch: string;
  readonly radius: Radius | { readonly error: string };
  readonly inFull: string | { readonly error: string };
  readonly notes: readonly Note[] | { readonly error: string };
};

/** What a read of `run`'s branches asks of `report`: the branches, and any of the diffs, paths and texts it wants of them. */
type Ask = Partial<PlaceRequests['report']> & Pick<PlaceRequests['report'], 'branches'>;

/** The whole `report` request of `ask` on `run`'s repository and base. */
const requestOf = (run: RepositoryRun, ask: Ask) =>
  ({
    repo: run.repo,
    baseRef: run.baseRef,
    onto: run.branch,
    diffOf: [],
    present: [],
    atBase: [],
    ...ask,
  }) satisfies PlaceRequests['report'];

/** The answer of a `report`, or what the place said instead: its refusal, or why it was not heard. */
function heardOf(outcome: PlaceOutcome<'report'>) {
  if ('answer' in outcome) return outcome.answer;
  return { unknown: 'refused' in outcome ? outcome.refused : `the place's report was not heard: ${outcome.unread.said}` };
}

/**
 * What `place` answers `report` for `run` (`heardOf`), asked off the loop (`ask`): a report starts several commands, and the daemon that
 * reads a decision answers every other request meanwhile.
 */
const reportOf = (place: Place, run: RepositoryRun, ask: Ask) => place.ask('report', requestOf(run, ask)).pipe(Effect.map(heardOf));

/** The top-level markdown files of `files` a branch added. */
const notesIn = (files: readonly ChangedFile[]) =>
  files.filter((f) => f.status === 'added' && f.path.endsWith('.md') && !f.path.includes('/')).map((f) => f.path);

/** The text of a file a diff adds whole: its added lines, after the hunk's head. */
const addedText = (diff: string) =>
  diff
    .split('\n')
    .slice(diff.split('\n').findIndex((l) => l.startsWith('@@')) + 1)
    .filter((l) => l.startsWith('+'))
    .map((l) => l.slice(1))
    .join('\n');

/**
 * What each of `branches` changed against the run's base, read from `place`:
 * once for the files each changed and the base's `package.json`, whose `workspaces` group them (`workspacesIn`), then once for the diffs
 * of the files `sensitive` names and of the notes each added. A branch the place has not is not known,
 * and so is everything of a read the place refused or never answered, in the place's words.
 * @param place The run's place, which reads the repository.
 * @param run The repository run, whose base the branches are read against.
 * @param branches The branches read.
 * @param globs The factory's radius: each list flags its own files.
 * @param sensitive The globs whose files' diffs are read whole; the radius's `checkAffecting` where absent.
 */
export const changesOf = Effect.fnUntraced(function* (
  place: Place,
  run: RepositoryRun,
  branches: readonly string[],
  globs: RadiusGlobs,
  sensitive: readonly string[] = globs.checkAffecting,
) {
  const asked = [...new Set(branches)];
  if (!asked.length) return [] satisfies BranchChanges[];
  const first = yield* reportOf(place, run, { branches: asked, atBase: ['package.json'] });
  const workspaces = 'unknown' in first ? [] : workspacesIn(first.atBase['package.json']);
  const read = asked.map((branch) => {
    const files = 'unknown' in first ? undefined : first.files[branch];
    const said = 'unknown' in first ? first.unknown : `the place has no branch ${branch} in ${run.repo}`;
    return { branch, files, radius: files ? radius(files, workspaces, globs) : { error: notKnown(said) } };
  });
  const wanted = (files: readonly ChangedFile[]) => [...sensitivePaths(files, sensitive), ...notesIn(files)];
  const diffOf = [...new Set(read.flatMap(({ files }) => (files ? wanted(files) : [])))];
  const readable = read.filter(({ files }) => files).map(({ branch }) => branch);
  const second = diffOf.length ? yield* reportOf(place, run, { branches: readable, diffOf }) : undefined;
  return read.map(({ branch, files, radius: r }) => {
    if (!files) return { branch, radius: r, inFull: r as { error: string }, notes: r as { error: string } };
    const diffOfPath = (p: string) => {
      if (!second) return { error: notKnown(`the place was asked no diff of ${p} on ${branch}`) };
      if ('unknown' in second) return { error: notKnown(second.unknown) };
      return second.diffs[branch]?.[p] ?? { error: notKnown(`the place gave no diff of ${p} on ${branch}`) };
    };
    const inFull = joined(sensitivePaths(files, sensitive).map(diffOfPath));
    return {
      branch,
      radius: r,
      inFull: inFull ?? '',
      notes: notesFrom(notesIn(files), diffOfPath),
    } satisfies BranchChanges;
  });
});

/** The diffs, end to end, or the first that is not known; undefined for none. */
function joined(diffs: readonly (string | { error: string })[]) {
  if (!diffs.length) return undefined;
  const texts = diffs.filter((d) => typeof d === 'string');
  return diffs.find((d) => typeof d !== 'string') ?? texts.join('');
}

/** Each note's text out of its diff, or the first that is not known. */
function notesFrom(files: readonly string[], diffOf: (p: string) => string | { error: string }) {
  const notes: Note[] = [];
  for (const file of files) {
    const diff = diffOf(file);
    if (typeof diff !== 'string') return diff;
    notes.push({ file, text: addedText(diff) });
  }
  return notes;
}

/**
 * What is at each of `paths` at the tip of `branch` of `run`, as `place` answers: a file, a directory, or absent — absent for every
 * path of a branch the place has not, whose files are on no branch — or what the place said instead of answering.
 * @param place The run's place, which reads the repository.
 * @param run The repository run.
 * @param branch The branch whose tip is read.
 * @param paths The paths looked for, each from the repository's root.
 */
export function presentOn(place: Place, run: RepositoryRun, branch: string, paths: readonly string[]) {
  const read = heardOf(place.askNow('report', requestOf(run, { branches: [branch], present: paths })));
  return 'unknown' in read ? read : (read.present[branch] ?? {});
}
