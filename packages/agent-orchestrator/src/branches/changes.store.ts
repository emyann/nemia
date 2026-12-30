/**
 * What a repository run's branches changed, as its place's `report` says it on each read: for a decision, with the diffs it shows
 * (`changesOf`), and with none, its files and what they touched (`branchesChanged`). Nothing is kept between reads: each reads the
 * place live, and an answer the place refuses or never gives is said as not known (`notKnown`), never as a branch that changed nothing.
 *
 * Beneath the verbs, beside `branches.store.ts`: it asks the place it is handed and reads nothing else, and `runner.ts`
 * re-exports `changesOf`.
 */
import { Effect, Option, Schema } from 'effect';
import type { ChangedFile, PlaceOutcome, PlaceRequests } from '../place/place.ts';
import type { Place } from '../place/place.store.ts';
import type { RepositoryRun } from '../record/record.ts';
import { NO_RADIUS, notKnown, radius, sensitivePaths, type Radius, type RadiusGlobs } from './branches.ts';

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

/** What a read of `run`'s branches asks of `report`: the branches, and any of the diffs and texts it wants of them. */
type Ask = Partial<PlaceRequests['report']> & Pick<PlaceRequests['report'], 'branches'>;

/** The whole `report` request of `ask` on `run`'s repository and base. */
const requestOf = (run: RepositoryRun, ask: Ask) =>
  ({
    repo: run.repo,
    baseRef: run.baseRef,
    onto: run.branch,
    diffOf: [],
    atBase: [],
    ...ask,
  }) satisfies PlaceRequests['report'];

/** The answer of a `report`, or what the place said instead: its refusal, or why it was not heard, and which. */
function heardOf(outcome: PlaceOutcome<'report'>) {
  if ('answer' in outcome) return outcome.answer;
  if ('refused' in outcome) return { unknown: outcome.refused, why: 'refused' } as const;
  return { unknown: `the place's report was not heard: ${outcome.unread.said}`, why: 'unheard' } as const;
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
 * One branch as a `report` read it: its commit, the commit it was measured from, its files and what it touched; or the sentence saying it
 * is not known, and why: `gone` where the place has no branch of the name, `refused` where it refused the read, `unheard` where it gave no
 * answer, so asking again may.
 */
type BranchRead =
  | {
      readonly branch: string;
      readonly commit: string;
      readonly from: string;
      readonly files: readonly ChangedFile[];
      readonly radius: Radius;
    }
  | { readonly branch: string; readonly error: string; readonly why: 'gone' | 'refused' | 'unheard' };

/**
 * Each of `branches`, a name or a commit, read by one `report` that asks no diff: its files, grouped by the workspaces of the base's
 * `package.json` (`workspacesIn`). Asks nothing for none.
 */
const branchesRead = Effect.fnUntraced(function* (place: Place, run: RepositoryRun, branches: readonly string[], globs: RadiusGlobs) {
  const none: BranchRead[] = [];
  if (!branches.length) return none;
  const report = yield* reportOf(place, run, { branches, atBase: ['package.json'] });
  const workspaces = 'unknown' in report ? [] : workspacesIn(report.atBase['package.json']);
  const read: BranchRead[] = branches.map((branch) => {
    if ('unknown' in report) return { branch, error: notKnown(report.unknown), why: report.why };
    const [files, commit, from] = [report.files[branch], report.at.tips[branch], report.at.from[branch]];
    if (files === undefined || commit === undefined || from === undefined)
      return { branch, error: notKnown(`the place has no branch ${branch} in ${run.repo}`), why: 'gone' };
    return { branch, commit, from, files, radius: radius(files, workspaces, globs) };
  });
  return read;
});

/**
 * What each of `branches` changed, its files and what they touched, under the branch's name: read by its name, or by the tip the
 * run recorded (`run.tips`) where the place no longer has the branch. One the place cannot read either way is not known, in the place's
 * words.
 * @param place The run's place, which reads the repository.
 * @param run The repository run, whose base the branches are read against.
 * @param branches The branches read.
 */
export const branchesChanged = Effect.fnUntraced(function* (place: Place, run: RepositoryRun, branches: readonly string[]) {
  const named = yield* branchesRead(place, run, [...new Set(branches)], NO_RADIUS);
  const tipOf = (one: BranchRead) => ('error' in one && one.why === 'gone' ? run.tips?.[one.branch] : undefined);
  const tips = named.map(tipOf).filter((tip) => tip !== undefined);
  const kept = yield* branchesRead(place, run, [...new Set(tips)], NO_RADIUS);
  return named.map((one) => {
    const at = kept.find(({ branch }) => branch === tipOf(one));
    if (at === undefined || ('error' in at && at.why !== 'unheard')) return one;
    return { ...at, branch: one.branch };
  });
});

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
  const read = yield* branchesRead(place, run, [...new Set(branches)], globs);
  const wanted = (files: readonly ChangedFile[]) => [...sensitivePaths(files, sensitive), ...notesIn(files)];
  const diffOf = [...new Set(read.flatMap((one) => ('error' in one ? [] : wanted(one.files))))];
  const readable = read.filter((one) => !('error' in one)).map(({ branch }) => branch);
  const second = diffOf.length ? yield* reportOf(place, run, { branches: readable, diffOf }) : undefined;
  return read.map((one) => {
    if ('error' in one) {
      const unknown = { error: one.error };
      return { branch: one.branch, radius: unknown, inFull: unknown, notes: unknown } satisfies BranchChanges;
    }
    const { branch, files, radius: r } = one;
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
