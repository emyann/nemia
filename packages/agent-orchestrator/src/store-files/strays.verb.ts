/**
 * The files the store keeps and their rows made to agree, by what the disk sweep's walk met (`straysSettled`): the rows of each run at rest
 * say lost what is gone, and what no row names is found, said on the feed, and removed once its time is up (`strayFate`). It walks nothing
 * of its own. The transcripts of the factories' harness folders that no task names are the runtime's to tell and to remove, asked at most
 * once an hour. `straysPruned` lists what was found, and is a person's word on those that wait on one.
 */
import { Clock, Effect } from 'effect';
import type { StraysPruned } from 'objects';
import type { ProposalCaller } from '../caller/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { harnessFoldersAt } from '../factory/harness-folder/harness-folders.store.ts';
import { strayFixes } from '../fixes/index.ts';
import type { FeedAppended } from '../feed/index.ts';
import { committedLines } from '../feed/feed.verb.ts';
import { declarationOf, HARNESSES } from '../harness/harness.ts';
import { whyOf } from '../pace/paced.verb.ts';
import { Forbidden } from '../refusal/refusal.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { EngineService, type StrayReport } from '../runtime-client.ts';
import { STRAY_KEPT, strayKey, strayWhere, transcriptName, transcriptOf, type FilesMet, type StrayName, type StraySized } from './index.ts';
import { strayLooked } from './paths.store.ts';
import { STRAY_BATCH, type Stray, type StrayLook } from './strays.store.ts';
import { Uploads } from './uploads.store.ts';

/** How long the runtime's last answer of the transcripts no task names stands before it is asked again, in milliseconds. */
const ASKED_EVERY = 60 * 60 * 1000;

/** How many strays are looked at at once. */
const LOOKS = 16;

/**
 * What the sweeps of one daemon remember of the strays: when the runtime was last asked, whether the store's runs were not there, and the
 * runs' folders the last sweep met that no row named.
 */
export type StraysMemory = { askedAt: number | null; unlisted: boolean; unnamed: ReadonlySet<string> };

/** What a sweep of the disk met, for its files and their rows to agree by. */
export type StoreMet = {
  /** Whether the folder of the runs is there to be judged by: false where it lists no run and the rows hold some. */
  readonly listed: boolean;
  /** What the store's files take, in bytes. */
  readonly bytes: number;
  /** What was met in the files folders of each run at rest walked whole, at the stamp it was read at. */
  readonly runs: readonly { readonly id: string; readonly stamp: string; readonly files: FilesMet }[];
  /** The folders and closeouts met that no row named as the sweep began, and the uploads met, each to be asked of its rows. */
  readonly names: readonly StraySized[];
  /** The folders of runs and of their worktrees with a git checkout in them, as `runs/<run>` and `worktrees/<run>`. */
  readonly checkouts: ReadonlySet<string>;
};

/** The harness folders of this store's factories the runtime may be asked of. Throws where they do not read. */
const foldersAsked = (home: string) =>
  HARNESSES.filter((harness) => declarationOf(harness)?.can.includes('harnessFolder') === true).flatMap((harness) =>
    harnessFoldersAt(home, harness).map((one) => ({ harness, ...one })),
  );

/** What the runtime told of the sessions in `folders`, as looks: one a task names said so, one it is unsure of or leaves in part unread. */
const looksOf = (folders: ReturnType<typeof foldersAsked>, { records }: Pick<StrayReport, 'records'>) =>
  records.flatMap(({ harness, folder, sessionId, bytes, removed: goes, left }) => {
    const of = folders.find((one) => one.harness === harness && one.folder === folder);
    if (of === undefined) return [];
    const name = transcriptName(harness, of.factory, sessionId);
    const named = left.some(({ tasks = [] }) => tasks.length > 0);
    const unread = goes.length === 0 || left.length > 0;
    return [{ kind: 'transcript', name, size: bytes, there: true, checkout: false, unread, named } satisfies StrayLook];
  });

/**
 * Each finding of `missing`, a transcript the runtime's answer left out, asked of by its session, since an answer without it does not say
 * it is gone: named by a task again, left in a folder the runtime did not look in, or gone.
 */
const missingLooked = Effect.fnUntraced(function* (folders: ReturnType<typeof foldersAsked>, missing: readonly StraySized[]) {
  if (missing.length === 0) return [];
  const e = yield* EngineService;
  const sessions = [...new Set(missing.map((one) => transcriptOf(one.name).session))];
  const asked =
    folders.length === 0
      ? { records: [], left: [] }
      : yield* e.strayRecords(
          folders.map(({ folder }) => folder),
          { sessions },
        );
  const told = new Map(looksOf(folders, asked).map((look) => [strayKey(look), look]));
  return missing.map(({ kind, name, size }) => {
    const { harness, factory } = transcriptOf(name);
    const folder = folders.find((one) => one.harness === harness && one.factory === factory)?.folder;
    const unread = folder !== undefined && asked.left.some((at) => at === folder || at.startsWith(`${folder}/`));
    return told.get(strayKey({ kind, name })) ?? ({ kind, name, size, there: unread, checkout: false, unread } satisfies StrayLook);
  });
});

/**
 * The transcripts no task names, as the runtime tells them now, and what became of each finding of one it tells no more; where they could
 * not be read, each finding is left as it is.
 */
const transcriptsLooked = (home: string, held: readonly StraySized[]) => {
  const found = held.filter((one) => one.kind === 'transcript');
  return Effect.gen(function* () {
    const e = yield* EngineService;
    const folders = foldersAsked(home);
    const looks = folders.length === 0 ? [] : looksOf(folders, yield* e.strayRecords(folders.map(({ folder }) => folder)));
    const told = new Set(looks.map(strayKey));
    const missing = found.filter((one) => !told.has(strayKey(one)));
    return [...looks, ...(yield* missingLooked(folders, missing))] satisfies StrayLook[];
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.as(
        Effect.logWarning(`the transcripts no task names could not be read, and are asked again later: ${whyOf(cause)}`),
        found.map(({ kind, name, size }) => ({ kind, name, size, there: true, checkout: false, unread: true }) satisfies StrayLook),
      ),
    ),
  );
};

/**
 * What is there now of each of `strays`, one that does not read said so. `holds` says whether a checkout is in one a walk just read, and
 * nothing of any other, which is then walked.
 */
const looked = (home: string, strays: readonly StraySized[], holds: (stray: StrayName) => boolean | undefined = () => undefined) =>
  Effect.forEach(
    strays,
    ({ kind, name, size }) => {
      if (kind === 'transcript') return Effect.succeed([]);
      return Effect.promise(() => strayLooked(home, kind, name, holds({ kind, name }))).pipe(
        Effect.map((now) => [{ kind, name, ...now, size: now.size ?? size, unread: false } satisfies StrayLook]),
        Effect.catchCause((cause) =>
          Effect.as(Effect.logWarning(`${strayWhere({ kind, name })} did not read, and is left as it is: ${whyOf(cause)}`), [
            { kind, name, size, there: true, checkout: false, unread: true } satisfies StrayLook,
          ]),
        ),
      );
    },
    { concurrency: LOOKS },
  ).pipe(Effect.map((looks) => looks.flat()));

/** The transcripts of `strays` removed by the runtime: those every record of which went. */
const transcriptsTaken = Effect.fnUntraced(function* (home: string, strays: readonly StraySized[]) {
  const transcripts = strays.filter((one) => one.kind === 'transcript');
  if (transcripts.length === 0) return [];
  const e = yield* EngineService;
  const byFolder = new Map<string, StraySized[]>();
  for (const one of transcripts) {
    const { harness, factory } = transcriptOf(one.name);
    const folder = harnessFoldersAt(home, harness).find((at) => at.factory === factory)?.folder;
    if (folder !== undefined) byFolder.set(folder, [...(byFolder.get(folder) ?? []), one]);
  }
  const taken: StraySized[] = [];
  for (const [folder, inIt] of byFolder) {
    const { records } = yield* e.strayRecords([folder], { sessions: inIt.map((one) => transcriptOf(one.name).session), yes: true });
    const went = new Set(records.filter((r) => r.folder === folder && r.removed.length > 0 && r.left.length === 0).map((r) => r.sessionId));
    taken.push(...inIt.filter((one) => went.has(transcriptOf(one.name).session)));
  }
  return taken;
});

/** A line of the feed a transaction wrote, logged and published now that it is committed. */
const said = (appended: FeedAppended | null) => (appended === null ? Effect.void : committedLines(appended));

/** Of a removal that did not go: it is said, and the next sweep takes it up again, its mark standing. */
const stays = (stray: StrayName) => (cause: Parameters<typeof whyOf>[0]) =>
  Effect.as(Effect.logWarning(`${strayWhere(stray)} could not be removed, and is tried again by the next sweep: ${whyOf(cause)}`), false);

/** The closeouts of `strays` removed: those that went. */
const closeoutsGone = Effect.fnUntraced(function* (strays: readonly StraySized[]) {
  const { products } = yield* RunDoor;
  const closeouts = strays.filter((one) => one.kind === 'check-closeout');
  if (closeouts.length === 0) return [];
  const went = yield* products
    .closeoutsTaken(closeouts)
    .pipe(Effect.catchCause((cause) => Effect.as(Effect.logWarning(`the closeouts of checks: ${whyOf(cause)}`), [])));
  if (went.length < closeouts.length)
    yield* Effect.logWarning(
      `${closeouts.length - went.length} closeouts of checks were not removed, and are tried again by the next sweep`,
    );
  return went;
});

/** The bytes of `take` removed, each marked before, and said removed with `gone`, those that went before: what went. */
const removed = Effect.fnUntraced(function* (home: string, take: readonly StraySized[], gone: readonly StraySized[]) {
  const { products } = yield* RunDoor;
  const went = [...gone, ...(yield* closeoutsGone(take))];
  for (const stray of take) {
    if (stray.kind === 'transcript' || stray.kind === 'check-closeout') continue;
    if (yield* products.strayTaken(stray).pipe(Effect.catchCause(stays(stray)))) went.push(stray);
    yield* Effect.yieldNow;
  }
  went.push(
    ...(yield* transcriptsTaken(home, take).pipe(
      Effect.catchCause((cause) =>
        Effect.as(Effect.logWarning(`transcripts no task names could not be removed, and are tried again later: ${whyOf(cause)}`), []),
      ),
    )),
  );
  for (let n = 0; n < went.length; n += STRAY_BATCH) {
    yield* said(yield* products.straysGone(went.slice(n, n + STRAY_BATCH), new Date(yield* Clock.currentTimeMillis).toISOString()));
    yield* Effect.yieldNow;
  }
  return went;
});

/** Each run at rest the walk read whole made to agree with its rows, a run at a time: the files met that no row names. */
const runsAgreed = Effect.fnUntraced(function* (runs: StoreMet['runs']) {
  const { products } = yield* RunDoor;
  const strays: StraySized[] = [];
  for (const { id, stamp, files } of runs) {
    const found = yield* products
      .agreed(id, stamp, files)
      .pipe(
        Effect.catchCause((cause) =>
          Effect.as(Effect.logWarning(`the files of ${id} could not be compared with their rows, and are later: ${whyOf(cause)}`), []),
        ),
      );
    strays.push(...found);
    yield* Effect.yieldNow;
  }
  return strays;
});

/**
 * What was met but the uploads with a row. The uploads are asked for their names before any of their bytes is judged, which gives a
 * record of before the database its row first; a store with none met asks nothing.
 */
const unnamedOf = Effect.fnUntraced(function* (names: StoreMet['names']) {
  if (!names.some((one) => one.kind === 'upload')) return names;
  const named = yield* (yield* Uploads).uploads.names();
  return names.filter((one) => one.kind !== 'upload' || !named.has(one.name));
});

/**
 * Whether a run's folder no row names was met for the first time, those met remembered: a start writes the folder a moment before the run's
 * row, so what the store lacks is told by the next sweep, which finds the row or the folder still without one.
 */
const metFirst = (memory: StraysMemory, met: StoreMet, held: readonly StraySized[]) => {
  const before = new Set([...memory.unnamed, ...held.flatMap((one) => (one.kind === 'run-folder' ? [one.name] : []))]);
  memory.unnamed = new Set(met.names.flatMap((one) => (one.kind === 'run-folder' ? [one.name] : [])));
  return [...memory.unnamed].some((name) => !before.has(name));
};

/**
 * One step over what a sweep of the disk met: how many strays it found and how many it removed. A sweep that meets a run's folder no row
 * names for the first time judges no stray (`metFirst`). Where the runs' folder lists no run and the
 * rows hold some, as with a disk not mounted, it stops before it judges anything, and says so once.
 * @param memory What the daemon's sweeps remember of the strays.
 * @param met What the sweep met.
 */
export const straysSettled = Effect.fn('straysSettled')(function* (memory: StraysMemory, met: StoreMet) {
  const none = { found: 0, removed: 0 };
  if (!met.listed) {
    if (!memory.unlisted)
      yield* Effect.logWarning(
        "the store's runs/ lists none of the runs its database holds: no file is judged lost or stray until it does. Mount the disk that holds it, or put the folder back.",
      );
    memory.unlisted = true;
    return none;
  }
  memory.unlisted = false;
  const home = yield* StoreRoot;
  const { products } = yield* RunDoor;
  const held = yield* products.strays();
  if (held === undefined) return none;
  const files = yield* runsAgreed(met.runs);
  if (metFirst(memory, met, held)) return none;
  const now = yield* Clock.currentTimeMillis;
  const asks = memory.askedAt === null || now - memory.askedAt >= ASKED_EVERY;
  if (asks) memory.askedAt = now;
  const transcripts = asks ? yield* transcriptsLooked(home, held) : [];
  const sizes = new Map(met.names.map((one) => [strayKey(one), one]));
  const strays = new Map(
    [...held.map((one) => sizes.get(strayKey(one)) ?? one), ...(yield* unnamedOf(met.names)), ...files].map((one) => [strayKey(one), one]),
  );
  const holds = (stray: StrayName) => (sizes.has(strayKey(stray)) ? met.checkouts.has(strayWhere(stray)) : undefined);
  const looks = [...(yield* looked(home, [...strays.values()], holds)), ...transcripts];
  const judged = yield* products.straysJudged(looks, met.bytes, now);
  yield* Effect.forEach(judged.said, said);
  const went = yield* removed(home, judged.take, judged.gone);
  const known = new Set(held.map(strayKey));
  const after = (yield* products.strays()) ?? [];
  return { found: after.filter((one) => !known.has(strayKey(one))).length, removed: went.length };
});

/** When the clock takes a finding, an ISO time, or undefined where it waits on a person. */
const goesAt = (one: Stray, look: StrayLook) =>
  one.waits || one.removing || look.checkout ? undefined : new Date(one.foundMs + STRAY_KEPT).toISOString();

/**
 * The strays found, as they are now: all of them listed, or, of `paths`, those that wait on a person and hold no git checkout removed, as
 * `nemia prune --strays` hands what it listed. A removal is refused to an agent's session.
 * @param caller Who asks.
 * @param paths Those to remove, as the listing names them; undefined to list.
 */
export const straysPruned = Effect.fn('straysPruned')(function* (caller: ProposalCaller, paths: readonly string[] | undefined) {
  if (paths !== undefined && caller.kind !== 'user')
    return yield* new Forbidden({
      message: "Only a person removes the files no run, card or proposal names, not an agent's session. Nothing was removed.",
      details: { causes: [{ reason: 'PersonOnly' }], remedies: strayFixes() },
    });
  const home = yield* StoreRoot;
  const { products } = yield* RunDoor;
  const wanted = paths === undefined ? undefined : new Set(paths);
  const held = ((yield* products.strays()) ?? []).filter((one) => wanted?.has(strayWhere(one)) ?? true);
  const found = new Map(held.map((one) => [strayKey(one), one]));
  const transcripts = held.some((one) => one.kind === 'transcript') ? yield* transcriptsLooked(home, held) : [];
  const all: readonly StrayLook[] = [...(yield* looked(home, held)), ...transcripts];
  const looks = all.filter((look) => look.there && look.named !== true);
  const went = wanted === undefined ? [] : yield* removed(home, yield* products.straysLet(looks), []);
  const gone = new Set(went.map(strayKey));
  return {
    strays: looks.flatMap((look) => {
      const one = found.get(strayKey(look));
      if (one === undefined) return [];
      const goes = goesAt(one, look);
      return [
        {
          path: strayWhere(look),
          bytes: look.size ?? one.size ?? 0,
          repository: look.checkout,
          removed: gone.has(strayKey(look)),
          ...(goes === undefined ? {} : { goesAt: goes }),
        },
      ];
    }),
  } satisfies StraysPruned;
});
