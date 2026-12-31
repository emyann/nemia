/**
 * The files of a step's closeouts with their pairs laid on them (`filesPaired`): the facts `beforeBy` judges read off the step's files
 * folder and asked of the run's place, and what `beforesTaken` keeps laid as `before` on the after and `beforeOf` on the before. The one
 * reader of a pair: the api's read of a step, a run's decision and the closeout handed to the next step all call it, so none disagrees.
 *
 * Beneath the verbs: it asks the place it is handed, and a place that refuses or is not heard leaves a picture with no before at the base.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { FILE_LIMIT } from 'objects';
import type { AtBase, BeforeClaim, BeforeSaid } from '../../contracts/file-before.contract.ts';
import { artifactFile } from '../artifacts/artifacts.store.ts';
import { artifactPlace, isFilePath } from '../artifacts/artifacts.ts';
import type { PathAt } from '../place/place.ts';
import type { Place } from '../place/place.store.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { typeOf } from '../resource/index.ts';
import type { StepArtifact } from '../resource/files.store.ts';
import { beforeBy, beforeNameOf, beforesTaken } from './file-before.ts';

/** How long the place is given to say what the base holds, each time it is asked, in ms: past it a picture has no before at the base. */
const BASE_DEADLINE_MS = 10_000;

/** The most bytes a file at the base is served with, so the most one that is a before has. */
const MOST = Number(FILE_LIMIT);

/** A file the api serves. */
type Served = Extract<StepArtifact, { url: string }>;

/** Whether a file is a picture the run has: served, and drawn as an image. */
const isPicture = (file: StepArtifact): file is Served => 'url' in file && file.kind === 'image';

/** The before a step said of a file, found: a closeout's file by its path from the step's folder, or a path to look for at the base. */
type Said = { readonly from: 'closeout' | 'base'; readonly path: string };

/** One picture as its before is looked for: its path from the step's folder, that path at the base where it has one, and what was said. */
type Looked = {
  readonly name: string;
  readonly own: string | undefined;
  readonly said: Said | 'unread' | undefined;
  readonly size: number;
};

/** A path from the repository's root that the base may hold a picture at, as the file route takes it; undefined for any other. */
const basePath = (file: string) => {
  if (path.isAbsolute(file)) return undefined;
  const rel = path.normalize(file).split(path.sep).join('/');
  return isFilePath(rel) && typeOf(rel).kind === 'image' ? rel : undefined;
};

/**
 * What the step said the before of the file `name` is, looked for among the closeout's `pictures` first and then at the base; a file that
 * names its own path means that path at the base. `unread` where it can be neither.
 */
function saidOf(stated: string | undefined, name: string, pictures: ReadonlyMap<string, Served>, dir: string) {
  if (stated === undefined) return undefined;
  const placed = artifactPlace(stated, dir);
  const inFolder = placed === 'files' ? path.relative(path.resolve(dir), path.resolve(stated)) : path.normalize(stated);
  const key = inFolder.split(path.sep).join('/');
  if ((placed === 'files' || placed === 'workspace') && key !== name && pictures.has(key))
    return { from: 'closeout', path: key } satisfies Said;
  const at = basePath(stated);
  return at === undefined ? ('unread' as const) : ({ from: 'base', path: at } satisfies Said);
}

/** The pictures of one closeout, each under its path from the step's folder, the first of a file named twice. */
function picturesOf(files: readonly StepArtifact[]) {
  const pictures = new Map<string, Served>();
  for (const file of files) if (isPicture(file) && !pictures.has(file.name)) pictures.set(file.name, file);
  return pictures;
}

/** What the place says the base of `run` holds at `paths`, with the bytes of files where `most` is given; nothing where it did not say. */
const askedAtBase = (place: Place, run: Run, paths: readonly string[], most: number | null) => {
  if (!isRepositoryRun(run) || !paths.length) return Effect.succeed<Readonly<Record<string, PathAt>>>({});
  return place
    .ask('read', { repo: run.repo, at: [run.baseRef], paths: [...new Set(paths)], most }, { deadlineMs: BASE_DEADLINE_MS })
    .pipe(Effect.map((outcome) => ('answer' in outcome ? (outcome.answer.at[run.baseRef] ?? {}) : {})));
};

/** The size of the file the base holds at a path, where it can be served; undefined where it holds none. */
const sizeAt = (held: Readonly<Record<string, PathAt>>, at: string | undefined) => {
  const there = at === undefined ? undefined : held[at];
  return there?.kind === 'file' && there.size <= MOST ? there.size : undefined;
};

/** Where the api serves the file at `at` of a run's repository, as it was at the run's base. */
const baseUrl = (run: Pick<Run, 'id'>, at: string) => `/api/runs/${encodeURIComponent(run.id)}/base/files/${encodeURIComponent(at)}`;

/** The files of one closeout with the pairs `taken` laid on the first entry of each. */
function laid(run: Pick<Run, 'id'>, files: readonly StepArtifact[], pictures: ReadonlyMap<string, Served>, taken: readonly BeforeClaim[]) {
  const pairOf = new Map(taken.map((c) => [c.after, c]));
  const afterOf = new Map(taken.flatMap((c) => (c.from === 'closeout' ? [[c.before, c.after] as const] : [])));
  return files.map((file) => {
    if (!isPicture(file) || pictures.get(file.name) !== file) return file;
    const pair = pairOf.get(file.name);
    const beforeOf = afterOf.get(file.name);
    const url = pair?.from === 'base' ? baseUrl(run, pair.before) : pictures.get(pair?.before ?? '')?.url;
    return {
      ...file,
      ...(pair && url !== undefined ? { before: { path: pair.before, from: pair.from, url } } : {}),
      ...(beforeOf === undefined ? {} : { beforeOf }),
    };
  });
}

/**
 * The files each of a step's closeouts named, with the pair of each picture that has one: `before` on the after, where it is read and
 * where the api serves it, and `beforeOf` on a before the closeout named too. A before a step said that makes no pair stays as it said it,
 * its path alone. Every other entry is as it was given, in its order.
 *
 * The place is asked once for every closeout together, sizes alone, and once more for the bytes of the pictures whose size is the same at
 * the base; not at all for a run in folders, or where no picture can have a before there. What the run collected is what is compared, so
 * a branch moved or removed since changes nothing.
 * @param home The store's root.
 * @param place The run's place, asked what the base holds.
 * @param run The run, whose recorded base is read.
 * @param step The step's name.
 * @param lists The files of each closeout, as `filesNamed` gives them.
 */
export const filesPaired = Effect.fnUntraced(function* (
  home: string,
  place: Place,
  run: Run,
  step: string,
  lists: readonly (readonly StepArtifact[])[],
) {
  const dir = artifactsDir(home, run, step);
  const read = lists.map((files) => {
    const pictures = picturesOf(files);
    const looked = [...pictures.values()].map((file) => ({
      name: file.name,
      own: basePath(file.path),
      said: saidOf(file.before?.path, file.name, pictures, dir),
      size: file.size,
    })) satisfies Looked[];
    return { files, pictures, looked };
  });
  const all = read.flatMap(({ looked }) => looked);
  const wanted = all.flatMap(({ own, said }) => {
    const at = said === undefined ? own : said !== 'unread' && said.from === 'base' ? said.path : undefined;
    return at === undefined ? [] : [at];
  });
  const held = yield* askedAtBase(place, run, wanted, null);
  const sameSize = all.flatMap(({ own, said, size }) =>
    said === undefined && own !== undefined && sizeAt(held, own) === size ? [own] : [],
  );
  const whole = yield* askedAtBase(place, run, sameSize, MOST);
  const atBaseOf = ({ name, own, size }: Looked) => {
    const there = sizeAt(held, own);
    if (own === undefined || there === undefined) return 'none' satisfies AtBase;
    if (there !== size) return 'differs' satisfies AtBase;
    const was = whole[own];
    const now = artifactFile(home, run, step, name);
    if (was?.kind !== 'file' || was.bytes === null || now === null) return 'none' satisfies AtBase;
    return (now.equals(was.bytes) ? 'same' : 'differs') satisfies AtBase;
  };
  const stands = (said: Looked['said']) => {
    if (said === undefined) return 'none' satisfies BeforeSaid;
    if (said === 'unread' || (said.from === 'base' && sizeAt(held, said.path) === undefined)) return 'unread' satisfies BeforeSaid;
    return 'read' satisfies BeforeSaid;
  };
  return read.map(({ files, pictures, looked }) => {
    const claims = { said: [] as BeforeClaim[], base: [] as BeforeClaim[], name: [] as BeforeClaim[] };
    for (const file of looked) {
      const { name: after, said, own } = file;
      const named = beforeNameOf(after);
      const by = beforeBy({
        picture: true,
        said: stands(said),
        atBase: said === undefined ? atBaseOf(file) : 'none',
        named: named !== undefined && pictures.has(named),
      });
      if (by === 'said' && said !== undefined && said !== 'unread') claims.said.push({ after, before: said.path, from: said.from });
      if (by === 'base' && own !== undefined) claims.base.push({ after, before: own, from: 'base' });
      if (by === 'name' && named !== undefined) claims.name.push({ after, before: named, from: 'closeout' });
    }
    return laid(run, files, pictures, beforesTaken([...claims.said, ...claims.base, ...claims.name])) satisfies StepArtifact[];
  });
});
