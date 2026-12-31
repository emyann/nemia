/**
 * The informer: each run's judgement (`Judgement`, summary/judgement.verb.ts), kept in memory for a process that serves, so the tick's
 * pass judges a run once and the requests that read it — the run object and its sub-resources — answer from that one
 * judgement instead of judging it again. A daemon gives one (`informerLayer`), which its passes fill and its requests read; a process
 * that gives none (`nemia record`, `nemia get runs`, a test) judges each run on demand, as before.
 *
 * A cache of a pure function, never a source of truth, keyed by what the run was judged on — its files in the store (its stamp in the Run
 * door, the record and every marker and ask a person writes beside it), each of its tasks' journals (a line on the engine's feed,
 * `followedFeed`), the tips of the branches git was asked about for it with its base branch, as the read's `git` gives them
 * (`BranchReader.heads`), and where its factory's programs stand, for a moving run judged on them (`programsStanding`) — and by whether it
 * was at rest when judged and by which pass: whether an entry is served is `informedOf`'s (rest.ts). A run at rest is served across passes
 * while its inputs hold; a run still moving only within the pass that judged it, since its judgement rests on sightings of its harnesses
 * that no stamp or feed line announces. In memory alone: nothing is written for it, and a process started again starts with none and judges
 * every run afresh.
 *
 * The runs' lists are not served from it: they are answered by queries of the `runs` table (`run-list.verb.ts`), which holds the status
 * the run controller records of each run. The informer serves the run object and its sub-resources.
 *
 * A request waits while the first pass of a process fills the informer (`firstPass`, `informerFilling`): each read through it
 * (`informerRead`) starts once that pass has ended, so a cold start reads the store and judges each run once, whatever the number of
 * requests that overlap it, as client-go has a reader wait for its informer's cache to sync. The pass reads through `informerReadNow`,
 * which never waits. A process that will tick closes the gate when it is made (`awaitingFirstPass`), and it opens whatever the pass does
 * (`firstPassOver`): a process that never ticks never waits.
 *
 * A run the pass advanced without acting was judged off the views that advance read (`made`, `judgementOfRead`), so the pass reads its
 * tasks once; any other is judged off a listing.
 *
 * A run at rest keeps its summary alone (`RunSummary`, the list's row of it: a few KB) and its whole judgement only while it is one of the
 * `WHOLE_KEPT` asked whole most lately (`InformerMemo.whole`): the readers of many runs (the list, the cards' runs, a run's phase) read
 * the summary (`informedSummaries`), and the run's object and the pass read the whole judgement (`informedJudgements`), judged again
 * where the entry no longer holds it. So what the informer holds of the runs that are not moving does not grow with the store by a
 * judgement a run; `informedOf` (rest.ts) says what serves which reader.
 *
 * `WF_VERIFY_REST=1` judges each run the informer answers afresh too, and a read whose answer differs is refused (`answered`) while what
 * the run was judged on still stands: a change it missed is a bug in what it watches, and one written since the read began is not missed.
 * Such a read reads every run's record afresh (the Run door keeps none). A verb: it reads the feed through the client, the store's stamps
 * and the tips its reader gives, and writes nothing.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Context, Effect, Latch, Layer } from 'effect';
import type { InformedShape } from '../../contracts/informed.contract.ts';
import type { Engine } from '../runtime-client.ts';
import { cardReadsMemo, type CardReads, type InboxListing } from '../inbox/index.ts';
import type { Refusal } from '../refusal/refusal.ts';
import type { BranchReader } from '../branches/branches.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { type Judgements, type Judgement, type JudgedOrWhy, judgementsOf, restingOf, sameJudgement } from '../summary/judgement.verb.ts';
import { type RunSummary, summaryOf } from '../summary/run-summary.verb.ts';
import { runStartedAt } from '../timeline/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import type { ProgramStanding } from '../program/index.ts';
import { programsStanding } from '../program/program.verb.ts';
import { followedFeed } from './rest.verb.ts';
import type { Parents } from '../views/views.verb.ts';
import { evictedBy, informedOf, type Watch } from './rest.ts';
import { NeedsMemory, needsVersionOf, wallNeedRead } from '../needs/needs.verb.ts';
import { hasStarted } from '../wait/wait.ts';
import type { SecretsStanding } from '../secret/index.ts';
import { secretsStanding } from '../secret/standing.verb.ts';

/**
 * One run's kept value and what it was judged on: the run as it was read, which `judgedOn` compares; whether it was
 * at rest; and the pass that judged it, none where no pass had started. A run at rest holds its `summary` and no `value`, its whole
 * judgement kept by `InformerMemo.whole` while it is among the latest asked; any other holds its `value` alone.
 */
type Entry<T> = {
  stamp: string;
  run: Run;
  tips: Readonly<Record<string, string | null>>;
  atRest: boolean;
  pass: number | undefined;
  /**
   * Where this process's memory of its needs' readings stood when the run was judged (`needsVersionOf`), every need's for a run that had
   * filed nothing, the machine's wall's for one begun: it is held on those readings, so a reading changed since is judged again. Not read
   * of a begun run at rest, which has nothing for a need to hold.
   */
  needs?: number | undefined;
  /** Where its factory's programs stood when it was judged, undefined where it was judged on none, or was at rest: it waits on none. */
  programs: readonly ProgramStanding[] | undefined;
  /** Where its factory's Secrets stood when it was judged, undefined where it was judged on none, or was at rest: it waits on none. */
  secrets: SecretsStanding | undefined;
  summary: RunSummary | undefined;
  value: T | undefined;
};

/** How many whole judgements of runs at rest the informer keeps beside their summaries: the latest asked; any other is judged again. */
export const WHOLE_KEPT = 16;

/** What a read of the informer is served: the run's whole judgement, or its summary. */
export type Kept<T> = { readonly judgement: T } | { readonly summary: RunSummary };

/**
 * The informer's memory: each run's entry, where on the engine's feed it has read to (undefined until a read has read the feed), the
 * pass now running (none until a pass starts: `passStarted`), how many answers it gave from memory, and the gate a request waits at
 * while the process's first pass fills it (`firstPass`).
 */
export type InformerMemo<T = Judgement> = {
  /**
   * The inbox as it was last judged (`inboxJudged`) and what it was judged on: the keyspace head and the pass now running. A cache of a
   * pure function, never a source of truth: served only while its key holds, in memory alone, and empty after a restart.
   */
  inbox?: { key: string; listing: readonly InboxListing[] };
  /** Each card's parse by its file and text, served while the text holds, swept to the cards listed; in memory alone. */
  cards: CardReads;
  cursor?: number;
  runs: Map<string, Entry<T>>;
  /** The whole judgements of runs at rest kept beside their entries, the one asked longest ago first: at most `WHOLE_KEPT`. */
  whole: Map<string, T>;
  pass?: number;
  hits: number;
  /** Open unless the first pass of a process that ticks is still to end: `informerRead` waits at it, `informerReadNow` does not. */
  firstPass: Latch.Latch;
};

/** An informer that holds nothing: what a serving process starts with. */
export const informerMemo = <T = Judgement>() =>
  ({
    runs: new Map(),
    whole: new Map(),
    hits: 0,
    cards: cardReadsMemo(),
    firstPass: Latch.makeUnsafe(true),
  }) satisfies InformerMemo<T> as InformerMemo<T>;

/**
 * This process's informer, a `Context.Reference` whose default is none: a daemon gives one (`informerLayer`) that its passes fill and its
 * requests read, and a program given none judges every run on demand.
 */
export const Informer = Context.Reference<InformerMemo | undefined>('agent-orchestrator/Informer', { defaultValue: () => undefined });

/** One informer for a process, made by its layer: the api gives one per app, read by the daemon's pass and every request alike. */
export const informerLayer = () => Layer.sync(Informer, () => informerMemo());

/**
 * A pass begins: an entry of a run still moving that an earlier pass or request kept is judged again from now on.
 * @param memo The informer.
 */
export const passStarted = (memo: InformerMemo<unknown>) => {
  memo.pass = (memo.pass ?? 0) + 1;
};

/**
 * The informer's reads wait from now on until the first pass of the process ends (`firstPassOver`): what a process that will tick does
 * before it serves, so a request that arrives while `up` adopts and files waits too.
 * @param memo The informer.
 */
export const awaitingFirstPass = (memo: InformerMemo<unknown>) => {
  memo.firstPass.closeUnsafe();
};

/**
 * The waiting reads released: the first pass ended, failed or was interrupted, or the process's daemon ended before any pass.
 * @param memo The informer.
 */
export const firstPassOver = (memo: InformerMemo<unknown>) => memo.firstPass.open;

/**
 * `pass` run as the pass that fills `memo`: where the informer has had no pass yet, its reads wait until `pass` ends, however it ends
 * (`firstPassOver`); a later pass runs as it is.
 * @param memo The informer.
 * @param pass The pass.
 */
export const informerFilling = <A, E, R>(memo: InformerMemo<unknown>, pass: Effect.Effect<A, E, R>) =>
  memo.pass !== undefined
    ? pass
    : Effect.suspend(() => {
        awaitingFirstPass(memo);
        return Effect.ensuring(pass, firstPassOver(memo));
      });

/**
 * Forget the run `id`: a write just touched it, and the next read judges it again.
 * @param memo The informer.
 * @param id The run's id.
 */
export const dropInformed = (memo: InformerMemo<unknown>, id: string) => {
  memo.runs.delete(id);
  memo.whole.delete(id);
};

/** What a read reads the informer through: the store stamped and the feed read once, before any record is. */
export type InformerRead<T> = {
  /** Whether each answer from memory is judged afresh too (`WF_VERIFY_REST=1`). */
  verify: boolean;
  /**
   * The whole value kept for `run`, where `informedOf` serves it: its stamp, its tasks' feed and its tips as they were, it at rest or
   * judged within this pass, and the entry still holding the whole value. The run is the one the Run door kept, or a record read afresh
   * that says the same.
   */
  kept(run: Run): T | undefined;
  /**
   * What is kept for `run` where a reader wants its summary alone: its summary where it is at rest, else its whole value, served on the
   * same terms as `kept`.
   */
  keptSummary(run: Run): Kept<T> | undefined;
  /**
   * Refuses `fresh`, `run` judged afresh, where this read answered `run` from memory otherwise (`same` says whether two agree) and the
   * informer would still answer it so: where what the run was judged on moved since the read looked, the answer was right when it was
   * read, and `fresh` is what the next read answers. A summary served is compared with `summarize` of `fresh`.
   */
  answered(run: Run, fresh: T, summarize?: (fresh: T) => RunSummary): Effect.Effect<void, Refusal>;
  /**
   * Keep `value` for `run`, judged on its record as read, on the tips of `branches` — the result branches git was asked about for it, and
   * its base branch with them — as `heads` gives them, and on `standing`, where its factory's programs and its Secrets stood, `atRest` as
   * the judgement
   * says, in the pass now running. Held until `commit`. A run still moving is kept only once a pass has started: kept before, it would be
   * served by nothing. What is not kept takes out what the informer held for the run. A run at rest keeps `summary` and its `value` goes to
   * the whole judgements held beside.
   */
  keep(
    run: Run,
    value: T,
    branches: readonly string[],
    heads: (repo: string) => ReadonlyMap<string, string>,
    atRest: boolean,
    summary: RunSummary | undefined,
    whole: boolean,
    standing: Pick<Entry<T>, 'programs' | 'secrets'>,
  ): void;
  /**
   * Put what `keep` held into memory: all of it, where nobody read the feed on past this read; otherwise each run no line of whose tasks
   * is on the feed since this read read it, read again from there; none where the feed cannot be read, or went back.
   */
  commit(): Effect.Effect<void>;
  /** Take `run` out: judged afresh, it does not read. */
  drop(run: Run): void;
  /** Count an answer given from memory. */
  hit(): void;
  /** Forget every run but `ids`, the runs the store has. */
  only(ids: Iterable<string>): void;
};

/**
 * The branches of `run`'s steps whose try behind carries the commit its check was filed on (`CheckTask.tip`): where a blocked step may
 * have that check run again turns on each one's tip (`blockedRecheck`), so a judgement is kept on them too.
 */
const recheckBranches = (run: Run) => Object.values(run.steps).flatMap((r) => (r.branch && r.tries?.at(-1)?.check?.tip ? [r.branch] : []));

/** The tips of `branches` and `run`'s base branch, as `heads` gives them for its repository; none for a folder run or no branch. */
const tipsOf = (run: Run, branches: readonly string[], heads: (repo: string) => ReadonlyMap<string, string>) =>
  isRepositoryRun(run) && branches.length
    ? Object.fromEntries([...new Set([...branches, run.branch])].map((b) => [b, heads(run.repo).get(b) ?? null]))
    : {};

/**
 * What a read kept (`held`) put into `memo`: all of it, where the memo's place on the feed is still `readTo`, where the read read it
 * to; otherwise each run no line of whose tasks is on the feed past `readTo`, read again from there; none where it cannot be read, or
 * went back, or where the store no longer keeps the lines after `readTo` (`expired`).
 */
const committed = <T>(e: Engine, memo: InformerMemo<T>, held: ReadonlyMap<string, Entry<T>>, readTo: number | undefined) =>
  Effect.gen(function* () {
    if (!held.size || readTo === undefined) return;
    if (memo.cursor === readTo) {
      for (const [id, entry] of held) settled(memo, id, entry);
      return;
    }
    const since = yield* Effect.result(e.feed(readTo));
    if (since._tag === 'Failure' || since.success.cursor < readTo || since.success.expired !== undefined) return;
    const moved = evictedBy(
      since.success.entries.map((f) => f.taskId),
      new Set(held.keys()),
    );
    for (const [id, entry] of held) if (!moved.has(id)) settled(memo, id, entry);
  });

/**
 * Put `entry` into `memo`: a run at rest as its summary alone, its whole judgement the newest of `memo.whole` (the oldest let go past
 * `WHOLE_KEPT`); any other as it is, with nothing beside it.
 */
const settled = <T>(memo: InformerMemo<T>, id: string, entry: Entry<T>) => {
  memo.whole.delete(id);
  if (entry.summary === undefined || entry.value === undefined) {
    memo.runs.set(id, entry);
    return;
  }
  memo.whole.set(id, entry.value);
  for (const oldest of memo.whole.keys()) {
    if (memo.whole.size <= WHOLE_KEPT) break;
    memo.whole.delete(oldest);
  }
  memo.runs.set(id, { ...entry, value: undefined });
};

/**
 * The digest of each run object's JSON compared (`recordDigest`), kept by identity: a run is never changed in place, and the tick's memo
 * hands the very run it kept to every pass while its stamp holds (`keptOf`), so a run at rest is written out once, not twice a pass. A
 * digest, not the JSON, so a kept run costs a few bytes here whatever its record's size.
 */
const recordDigests = new WeakMap<Run, string>();

/** The sha256 of `run` as JSON, worked out once per run object (`recordDigests`). */
const recordDigest = (run: Run) => {
  const known = recordDigests.get(run);
  if (known !== undefined) return known;
  const digest = createHash('sha256').update(JSON.stringify(run)).digest('hex');
  recordDigests.set(run, digest);
  return digest;
};

/**
 * Whether `entry` was judged on `run` as it is now: the run's `stamp`, the run itself, and where the needs' readings that may hold it
 * stand (`needs`, `needsVersionOf`).
 */
const judgedOn = <T>(entry: Entry<T>, run: Run, stamp: string | undefined, needs: number | undefined) =>
  entry.stamp === stamp &&
  (entry.run === run || recordDigest(entry.run) === recordDigest(run)) &&
  (entry.needs === needs || (entry.atRest && hasStarted(run)));

/**
 * What the informer checks before it serves a run from memory, by each watch of `RUN_INPUTS` but `request`: the run's stamp
 * (`stampHeld`), with where the needs' readings that may hold it stood (`needsVersionOf`) and its factory's Secrets (`secretsHeld`), the
 * feed (`quiet`), the
 * tips (`tipsHeld`) and its factory's programs (`programsHeld`). A watch added there fails the typecheck here until the informer checks it.
 */
const INFORMER_CHECKS = { stamp: 'stampHeld', feed: 'quiet', tips: 'tipsHeld', programs: 'programsHeld' } as const satisfies Record<
  Exclude<Watch, 'request'>,
  string
>;

/**
 * The stamp of each of `ids` the store holds, one read each, by the run's id.
 * @param stamp Reads a run's stamp, where it has one.
 * @param ids The runs whose stamps are read.
 */
const stampsOf = Effect.fnUntraced(function* <E, R>(
  stamp: (id: ReturnType<typeof RunId.read>) => Effect.Effect<string | undefined, E, R>,
  ids: readonly string[],
) {
  const read = yield* Effect.forEach(ids, (id) => Effect.map(stamp(RunId.read(id)), (one) => [id, one] as const));
  return new Map(read.flatMap(([id, one]) => (one === undefined ? [] : [[id, one] as const])));
});

/** What a read served of a run, and the entry it was served from. */
type Served<T> = { readonly kept: Kept<T>; readonly entry: Entry<T> };

/**
 * What `serving` reads an entry against: the feed's quiet, the stamps, the needs' readings, the tips now, where each factory's programs
 * stand (undefined where no entry that could be served was judged on them), where the Secrets of each factory such an entry was judged on
 * stand, and what it served.
 */
type Standing<T> = {
  fed: boolean;
  stamps: ReadonlyMap<string, string>;
  needsMemo: Parameters<typeof needsVersionOf>[0];
  now: (repo: string) => ReadonlyMap<string, string>;
  programs: ReadonlyMap<string, readonly ProgramStanding[]> | undefined;
  secrets: ReadonlyMap<string, SecretsStanding>;
  gave: Map<string, Served<T>>;
};

/** Whether `entry` was judged within the pass now running. */
const inPass = (memo: InformerMemo<unknown>, entry: Entry<unknown>) => entry.pass !== undefined && entry.pass === memo.pass;

/** Whether the programs `run`'s entry was judged on stand as they stood, or it was judged on none. */
const programsHeld = (entry: Entry<unknown>, run: Run, programs: Standing<unknown>['programs']) =>
  entry.programs === undefined || isDeepStrictEqual(entry.programs, programs?.get(run.factory ?? DEFAULT_NAMESPACE) ?? []);

/** Whether the Secrets `run`'s entry was judged on stand as they stood, or it was judged on none. */
const secretsHeld = (entry: Entry<unknown>, run: Run, secrets: Standing<unknown>['secrets']) =>
  entry.secrets === undefined || isDeepStrictEqual(entry.secrets, secrets.get(run.factory ?? DEFAULT_NAMESPACE));

/**
 * What a read of the informer is served of a run, as `wants` says: the entry where `informedOf` serves it (its summary where the reader
 * wants that and the entry has it, else its whole value, the newest of `memo.whole` where the reader wants the whole), recorded in
 * `standing.gave` for the verified read to compare.
 * @param memo The informer.
 * @param standing What an entry is read against.
 */
const serving =
  <T>(memo: InformerMemo<T>, standing: Standing<T>) =>
  (run: Run, wants: InformedShape) => {
    const entry = memo.runs.get(run.id);
    if (!entry) return undefined;
    const whole = entry.value ?? memo.whole.get(run.id);
    const verdict = informedOf({
      [INFORMER_CHECKS.stamp]:
        judgedOn(entry, run, standing.stamps.get(run.id), needsVersionOf(standing.needsMemo, run)) &&
        secretsHeld(entry, run, standing.secrets),
      [INFORMER_CHECKS.feed]: standing.fed,
      [INFORMER_CHECKS.tips]: isDeepStrictEqual(tipsOf(run, Object.keys(entry.tips), standing.now), entry.tips),
      [INFORMER_CHECKS.programs]: programsHeld(entry, run, standing.programs),
      atRest: entry.atRest,
      samePass: inPass(memo, entry),
      wants,
      holds: whole === undefined ? 'summary' : 'judgement',
    });
    if (verdict === 'judge') return undefined;
    const served: Kept<T> | undefined =
      wants === 'summary' && entry.summary !== undefined
        ? { summary: entry.summary }
        : whole === undefined
          ? undefined
          : { judgement: whole };
    if (served === undefined) return undefined;
    if (wants === 'judgement' && entry.value === undefined && whole !== undefined) {
      memo.whole.delete(run.id);
      memo.whole.set(run.id, whole);
    }
    standing.gave.set(run.id, { kept: served, entry });
    return served;
  };

/**
 * Whether what a read was served differs from `fresh`, the run judged afresh: a whole judgement by `same`, a summary by `summarize` of it.
 * @param was What the read was served.
 * @param fresh The run judged afresh.
 * @param summarize The summary of a judgement, where a summary may have been served.
 * @param same Whether two judgements agree.
 */
const differs = <T>(was: Kept<T>, fresh: T, summarize: ((fresh: T) => RunSummary) | undefined, same: (kept: T, fresh: T) => boolean) =>
  'summary' in was ? summarize === undefined || !isDeepStrictEqual(was.summary, summarize(fresh)) : !same(was.judgement, fresh);

/**
 * What an entry is checked against, read now: the machine's wall and the needs' readings, the engine's feed followed (`followedFeed`), the
 * stamps, and where the programs and each factory's Secrets stand, read only where an entry of the pass now running was judged on them.
 * @param e The engine the feed and the programs' tasks are read through.
 * @param memo The informer.
 * @param ids The runs the read is about, every run where left out.
 */
const watched = Effect.fnUntraced(function* (e: Engine, memo: InformerMemo<unknown>, ids?: readonly string[]) {
  const needsMemo = yield* NeedsMemory;
  if (needsMemo !== undefined) yield* wallNeedRead(needsMemo, e);
  const fed = yield* followedFeed(e, memo);
  const door = (yield* RunDoor).runs;
  const stamps = ids === undefined ? yield* door.stamps() : yield* stampsOf(door.stamp, ids);
  const entries = ids === undefined ? [...memo.runs.values()] : ids.flatMap((id) => memo.runs.get(id) ?? []);
  const programs = entries.some((entry) => entry.programs !== undefined && inPass(memo, entry))
    ? yield* programsStanding(e, yield* StoreRoot)
    : undefined;
  const factories = new Set(
    entries.filter((entry) => entry.secrets !== undefined && inPass(memo, entry)).map(({ run }) => run.factory ?? DEFAULT_NAMESPACE),
  );
  const secrets = new Map<string, SecretsStanding>();
  for (const factory of factories) secrets.set(factory, yield* secretsStanding(factory));
  return { fed, stamps, needsMemo, programs, secrets };
});

/**
 * The informer brought up to the engine's feed (`followedFeed`) and the store stamped: made before the read takes a record, so what
 * changes between the two is read as changed on the next read, never missed. A read made while the feed cannot be read serves and keeps
 * nothing. The feed is read through `e`, `verify` is `WF_VERIFY_REST` as the caller's environment gives it, the tips a kept value is
 * checked against are what `git` read, with no process, and `same` says whether a value from memory and one judged afresh agree. With
 * `ids`, only those runs are stamped, one read each, and no other run's stamp is read.
 */
export const informerReadNow = Effect.fn('informerReadNow')(function* <T>(
  e: Engine,
  memo: InformerMemo<T>,
  verify: boolean,
  git: BranchReader,
  same: (kept: T, fresh: T) => boolean = isDeepStrictEqual,
  ids?: readonly string[],
) {
  const context = yield* Effect.context<Effect.Services<ReturnType<typeof watched>>>();
  const seen = yield* watched(e, memo, ids);
  const { fed, stamps, needsMemo } = seen;
  const readTo = memo.cursor;
  const heads = new Map<string, ReadonlyMap<string, string>>();
  const now = (repo: string) => {
    const at = path.resolve(repo);
    const known = heads.get(at);
    if (known !== undefined) return known;
    const found = git.heads(at);
    heads.set(at, found);
    return found;
  };
  const gave = new Map<string, Served<T>>();
  const held = new Map<string, Entry<T>>();
  const serve = serving(memo, { ...seen, now, gave });
  const moved = Effect.fnUntraced(function* (run: Run, { kept, entry }: Served<T>) {
    const again = yield* watched(e, memo, [run.id]);
    if (memo.runs.get(run.id) !== entry) return true;
    return serving(memo, { ...again, now, gave: new Map() })(run, 'summary' in kept ? 'summary' : 'judgement') === undefined;
  });
  const read: InformerRead<T> = {
    verify,
    kept(run) {
      const served = serve(run, 'judgement');
      return served !== undefined && 'judgement' in served ? served.judgement : undefined;
    },
    keptSummary: (run) => serve(run, 'summary'),
    answered: Effect.fnUntraced(function* (run: Run, fresh: T, summarize?: (fresh: T) => RunSummary) {
      const was = gave.get(run.id);
      if (was === undefined || !differs(was.kept, fresh, summarize, same)) return;
      if (yield* moved(run, was)) return;
      throw new Error(
        `The informer answered ${run.id} differently from a fresh judgement (WF_VERIFY_REST): something it was judged on is not watched.`,
      );
    }, Effect.provide(context)),
    keep(run, value, branches, heads, atRest, summary, whole, standing) {
      const stamp = stamps.get(run.id);
      if (!fed || stamp === undefined || (!atRest && memo.pass === undefined)) {
        dropInformed(memo, run.id);
        return;
      }
      const needs = needsVersionOf(needsMemo, run);
      held.set(run.id, {
        stamp,
        run,
        tips: tipsOf(run, branches, heads),
        atRest,
        pass: memo.pass,
        needs,
        programs: atRest ? undefined : standing.programs,
        secrets: atRest ? undefined : standing.secrets,
        summary: atRest ? summary : undefined,
        value: atRest && summary !== undefined && !whole ? undefined : value,
      });
    },
    commit: () => committed(e, memo, held, readTo),
    drop(run) {
      dropInformed(memo, run.id);
      held.delete(run.id);
    },
    hit() {
      memo.hits++;
    },
    only(ids) {
      const present = new Set(ids);
      for (const id of memo.runs.keys()) if (!present.has(id)) dropInformed(memo, id);
      for (const id of memo.whole.keys()) if (!present.has(id)) memo.whole.delete(id);
    },
  };
  return read;
});

/**
 * `informerReadNow` once the first pass of the process has ended (`firstPass`): what every request reads the informer through. The pass
 * itself reads through `informerReadNow`, since it is what it waits on.
 * @param e The engine the feed is read through.
 * @param memo The informer.
 * @param verify Whether each answer from memory is judged afresh too.
 * @param git Where the tips a kept value is checked against are read.
 * @param same Whether a value from memory and one judged afresh agree.
 * @param ids The runs the request reads, where it names them: only those are stamped, so it costs the same whatever the store holds.
 */
export const informerRead = <T>(
  e: Engine,
  memo: InformerMemo<T>,
  verify: boolean,
  git: BranchReader,
  same?: (kept: T, fresh: T) => boolean,
  ids?: readonly string[],
) => Effect.andThen(memo.firstPass.await, informerReadNow(e, memo, verify, git, same, ids));

/** What a read judges runs by besides the runs: where branches stand, the store's runs, what the pass made, and whether it is verified. */
type JudgedBy = {
  readonly git: BranchReader;
  readonly store?: (() => readonly Run[]) | undefined;
  readonly made?: ((run: Run) => Effect.Effect<JudgedOrWhy | undefined, Refusal>) | undefined;
  readonly verify: boolean;
  readonly parents?: Parents | undefined;
};

/**
 * `runs` judged: each the pass made a judgement of (`made`) taken as made, the others judged off one listing (`judgementsOf`). Where the
 * read is verified every run is judged off the listing too, and one that was made differently is refused.
 * @param e The engine.
 * @param home The store's root folder.
 * @param runs The runs to judge.
 * @param by What they are judged by besides.
 */
const judgedByPass = Effect.fnUntraced(function* (e: Engine, home: string, runs: readonly Run[], by: JudgedBy) {
  const own = new Map<string, JudgedOrWhy>();
  const afresh: Run[] = [];
  for (const run of runs) {
    const one = by.made === undefined ? undefined : yield* by.made(run);
    if (one !== undefined) own.set(run.id, one);
    if (one === undefined || by.verify) afresh.push(run);
  }
  const listed: Judgements =
    afresh.length || by.made === undefined
      ? yield* judgementsOf(e, home, afresh, by.git, by.store, by.parents)
      : { runs: new Map(), views: new Map(), unreadable: new Map() };
  for (const [id, made] of own) {
    const fresh = listed.runs.get(id);
    if (by.verify && 'judgement' in made && fresh !== undefined && 'judgement' in fresh && !sameJudgement(made.judgement, fresh.judgement))
      throw new Error(
        `The pass judged ${id} from its own read differently from a fresh judgement (WF_VERIFY_REST): something it was judged on is not read the same.`,
      );
  }
  return { ...listed, runs: new Map([...own, ...listed.runs]) } satisfies Judgements;
});

/** The run not judged, as `judgementsOf` answers it (`JudgedOrWhy`). */
type Unjudged = Exclude<JudgedOrWhy, { judgement: Judgement }>;

/**
 * A run's summary as the list gives it (`summaryOf`), with its start (`runStartedAt`) off the views of its judgement.
 * @param home The store's root folder.
 * @param run The run as the list read it.
 * @param judgement The run's judgement.
 */
const summarized = (home: string, run: Run, judgement: Judgement) =>
  ({ ...summaryOf(judgement, home), startedAt: runStartedAt(run, judgement.views) }) satisfies RunSummary;

/**
 * `runs` judged through the informer's `read`, each answered as `shape` says of its judgement and read as `wants` says: each one it
 * serves (`kept`, `keptSummary`) from memory, the rest judged off one listing (`judgementsOf`) and kept, at rest or not (`restingOf`),
 * in the pass now running — and on a verified read every one judged afresh too and compared (`answered`). A run not judged leaves the
 * informer. What is kept is put into memory once all are judged (`commit`).
 */
const informed = Effect.fnUntraced(function* <A>(
  e: Engine,
  home: string,
  runs: readonly Run[],
  read: InformerRead<Judgement>,
  git: BranchReader,
  serve: (run: Run) => A | undefined,
  shape: (run: Run, judgement: Judgement) => A,
  keepWhole: boolean,
  store?: () => readonly Run[],
  made?: (run: Run) => Effect.Effect<JudgedOrWhy | undefined, Refusal>,
  parents?: Parents,
) {
  const out = new Map<string, A | Unjudged>();
  const toJudge: Run[] = [];
  for (const run of runs) {
    const kept = serve(run);
    if (kept !== undefined) {
      out.set(run.id, kept);
      read.hit();
    }
    if (kept === undefined || read.verify) toJudge.push(run);
  }
  const fresh = yield* judgedByPass(e, home, toJudge, { git, store, made, verify: read.verify, parents });
  for (const run of toJudge) {
    const one = fresh.runs.get(run.id);
    if (one === undefined) continue;
    if ('unjudged' in one) {
      out.set(run.id, one);
      read.drop(run);
      continue;
    }
    yield* read.answered(run, one.judgement, (judgement) => summarized(home, run, judgement));
    if (out.has(run.id)) continue;
    out.set(run.id, shape(run, one.judgement));
    const branches = [...one.judgement.asked.branches, ...recheckBranches(run)];
    const resting = yield* restingOf(e, one.judgement);
    read.keep(
      run,
      one.judgement,
      branches,
      git.heads,
      resting,
      resting ? summarized(home, run, one.judgement) : undefined,
      keepWhole,
      one.judgement,
    );
  }
  yield* read.commit();
  return { runs: out, views: fresh.views, unreadable: fresh.unreadable };
});

/**
 * `runs` judged through the informer's `read`, each as a whole judgement (`informed`): the run's object and the pass read it so.
 * @param e The engine.
 * @param home The store's root folder.
 * @param runs The runs to judge.
 * @param read The informer's read.
 * @param git Where branches stand.
 * @param store The store's runs, where a read of them is wanted once.
 * @param made What the pass made of a run, where it advanced it without acting.
 * @param parents The runs the pass reads as runs others wait on, which the daemon keeps across passes where they are at rest.
 */
export const informedJudgements = Effect.fn('informedJudgements')(function* (
  e: Engine,
  home: string,
  runs: readonly Run[],
  read: InformerRead<Judgement>,
  git: BranchReader,
  store?: () => readonly Run[],
  made?: (run: Run) => Effect.Effect<JudgedOrWhy | undefined, Refusal>,
  parents?: Parents,
) {
  const judged = yield* informed(
    e,
    home,
    runs,
    read,
    git,
    (run) => {
      const judgement = read.kept(run);
      return judgement === undefined ? undefined : { judgement };
    },
    (_run, judgement) => ({ judgement }),
    true,
    store,
    made,
    parents,
  );
  return judged satisfies Judgements;
});

/**
 * `runs` as summaries through the informer's `read` (`informed`): what the readers of many runs ask, so a run at rest is answered from
 * the summary the informer keeps of it and its whole judgement is not kept for each.
 * @param e The engine.
 * @param home The store's root folder.
 * @param runs The runs to summarize.
 * @param read The informer's read.
 * @param git Where branches stand.
 * @param store The store's runs, where a read of them is wanted once.
 */
export const informedSummaries = Effect.fn('informedSummaries')(function* (
  e: Engine,
  home: string,
  runs: readonly Run[],
  read: InformerRead<Judgement>,
  git: BranchReader,
  store?: () => readonly Run[],
) {
  const shape = (run: Run, judgement: Judgement) => ({ summary: summarized(home, run, judgement) });
  return yield* informed(
    e,
    home,
    runs,
    read,
    git,
    (run) => {
      const kept = read.keptSummary(run);
      return kept === undefined ? undefined : 'summary' in kept ? kept : shape(run, kept.judgement);
    },
    shape,
    false,
    store,
  );
});
