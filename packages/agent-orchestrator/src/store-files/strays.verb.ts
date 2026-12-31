/**
 * The files the store keeps and their rows made to agree, by what the disk sweep's walk met (`straysSettled`): the rows of each run at rest
 * say lost what is gone, and what no row names is found, said on the feed, and removed once its time is up (`strayFate`). It walks nothing
 * of its own. The transcripts of the factories' harness folders that no task names are the runtime's to tell and to remove, asked at most
 * once an hour. `straysPruned` is a person's word on those that wait on one.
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
import { EngineService } from '../runtime-client.ts';
import { strayKey, strayWhere, transcriptName, transcriptOf, type FilesMet, type StrayName, type StraySized } from './index.ts';
import { strayLooked } from './paths.store.ts';
import type { StrayLook } from './strays.store.ts';

/** How long the runtime's last answer of the transcripts no task names stands before it is asked again, in milliseconds. */
const ASKED_EVERY = 60 * 60 * 1000;

/** How many strays are looked at at once. */
const LOOKS = 16;

/** What the sweeps of one daemon remember of the strays: when the runtime was last asked, and whether the store's runs were not there. */
export type StraysMemory = { askedAt: number | null; unlisted: boolean };

/** What a sweep of the disk met, for its files and their rows to agree by. */
export type StoreMet = {
  /** Whether the folder of the runs is there to be judged by: false where it lists no run and the rows hold some. */
  readonly listed: boolean;
  /** What the store's files take, in bytes. */
  readonly bytes: number;
  /** What was met in the files folders of each run at rest walked whole, at the stamp it was read at. */
  readonly runs: readonly { readonly id: string; readonly stamp: string; readonly files: FilesMet }[];
  /** The folders and closeouts met that no row named as the sweep began. */
  readonly names: readonly StraySized[];
};

/** The transcripts the runtime says no task names, in the harness folders of this store's factories. */
const transcriptLooks = Effect.fnUntraced(function* (home: string) {
  const e = yield* EngineService;
  const looks: StrayLook[] = [];
  const folders = HARNESSES.filter((harness) => declarationOf(harness)?.can.includes('harnessFolder') === true).flatMap((harness) =>
    harnessFoldersAt(home, harness).map((one) => ({ harness, ...one })),
  );
  if (folders.length === 0) return looks;
  const { records } = yield* e.strayRecords(folders.map(({ folder }) => folder));
  for (const { harness, folder, sessionId, bytes, removed, left } of records) {
    const of = folders.find((one) => one.harness === harness && one.folder === folder);
    if (of === undefined) continue;
    const name = transcriptName(harness, of.factory, sessionId);
    looks.push({ kind: 'transcript', name, size: bytes, there: true, checkout: false, unread: removed.length === 0 || left.length > 0 });
  }
  return looks;
});

/**
 * The transcripts as the runtime tells them now, and each finding of one it tells no more, which is gone, or named again; undefined where
 * the runtime does not answer.
 */
const transcriptsLooked = (home: string, held: readonly StraySized[]) =>
  Effect.map(transcriptLooks(home), (looks) => {
    const told = new Set(looks.map(strayKey));
    const gone = held.filter((one) => one.kind === 'transcript' && !told.has(strayKey(one)));
    return [...looks, ...gone.map((one) => ({ ...one, there: false, checkout: false, unread: false }) satisfies StrayLook)];
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.as(
        Effect.logWarning(`the transcripts no task names could not be read, and are asked again later: ${whyOf(cause)}`),
        undefined,
      ),
    ),
  );

/** What is there now of each of `strays`, one that does not read said so. */
const looked = (home: string, strays: readonly StraySized[]) =>
  Effect.forEach(
    strays,
    ({ kind, name, size }) => {
      if (kind === 'transcript') return Effect.succeed([]);
      return Effect.promise(() => strayLooked(home, kind, name)).pipe(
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

/** The bytes of `take` removed, each marked before, and said removed with `gone`, those that went before: what went. */
const removed = Effect.fnUntraced(function* (home: string, take: readonly StraySized[], gone: readonly StraySized[]) {
  const { products } = yield* RunDoor;
  const went = [...gone];
  for (const stray of take) {
    if (stray.kind === 'transcript') continue;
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
  if (went.length > 0) yield* said(yield* products.straysGone(went, new Date(yield* Clock.currentTimeMillis).toISOString()));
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
 * One step over what a sweep of the disk met: how many strays it found and how many it removed. Where the runs' folder lists no run and the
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
  const now = yield* Clock.currentTimeMillis;
  const asks = memory.askedAt === null || now - memory.askedAt >= ASKED_EVERY;
  if (asks) memory.askedAt = now;
  const transcripts = (asks ? yield* transcriptsLooked(home, held) : undefined) ?? [];
  const sizes = new Map(met.names.map((one) => [strayKey(one), one]));
  const strays = new Map(
    [...held.map((one) => sizes.get(strayKey(one)) ?? one), ...met.names, ...files].map((one) => [strayKey(one), one]),
  );
  const looks = [...(yield* looked(home, [...strays.values()])), ...transcripts];
  const judged = yield* products.straysJudged(looks, met.bytes, now);
  yield* said(judged.said);
  const went = yield* removed(home, judged.take, judged.gone);
  const known = new Set(held.map(strayKey));
  const after = (yield* products.strays()) ?? [];
  return { found: after.filter((one) => !known.has(strayKey(one))).length, removed: went.length };
});

/**
 * The strays that wait on a person, as they are now, and without `preview` those removed that hold no git checkout: a person's word, as
 * `nemia prune --strays` hands it, refused to an agent's session.
 * @param caller Who asks.
 * @param preview Whether they are only listed.
 */
export const straysPruned = Effect.fn('straysPruned')(function* (caller: ProposalCaller, preview: boolean) {
  if (!preview && caller.kind !== 'user')
    return yield* new Forbidden({
      message: "Only a person removes the files no run names, not an agent's session. Nothing was removed.",
      details: { causes: [{ reason: 'PersonOnly' }], remedies: strayFixes() },
    });
  const home = yield* StoreRoot;
  const { products } = yield* RunDoor;
  const waiting = ((yield* products.strays()) ?? []).filter((one) => one.waits || one.removing);
  const transcripts = waiting.some((one) => one.kind === 'transcript') ? ((yield* transcriptsLooked(home, waiting)) ?? []) : [];
  const waits = new Set(waiting.map(strayKey));
  const looks = [...(yield* looked(home, waiting)), ...transcripts.filter((look) => waits.has(strayKey(look)))].filter(
    (look) => look.there,
  );
  const went = preview ? [] : yield* removed(home, yield* products.straysLet(looks), []);
  const gone = new Set(went.map(strayKey));
  return {
    strays: looks.map((look) => ({
      path: strayWhere(look),
      bytes: look.size ?? 0,
      repository: look.checkout,
      removed: gone.has(strayKey(look)),
    })),
  } satisfies StraysPruned;
});
