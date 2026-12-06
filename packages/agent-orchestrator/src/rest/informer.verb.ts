/**
 * The informer: each run's judgement (`Judgement`, summary/judgement.verb.ts), kept in memory for a process that serves, so the tick's
 * pass judges a run once and the requests that read it — the run object, its sub-resources, the runs list — answer from that one
 * judgement instead of judging it again. A daemon gives one (`informerLayer`), which its passes fill and its requests read; a process
 * that gives none (`nemia record`, `nemia get runs`, a test) judges each run on demand, as before.
 *
 * A cache of a pure function, never a source of truth, keyed by what the run was judged on — its files in the store (its stamp in
 * the Run door, the record and every marker and ask a person writes beside it), each of its tasks' journals (a line on the engine's feed,
 * `followedFeed`), and the tips of the branches git was asked about for it with its base branch, as the read's `git` gives them
 * (`BranchReader.heads`) — and by whether it was at rest when judged and by which pass: whether an entry is served is `informedOf`'s
 * (rest.ts). A run at rest is served across passes while its inputs hold; a run still moving only within the pass that judged it, since
 * its judgement rests on sightings of its harnesses that no stamp or feed line announces. In memory alone: nothing is written for it, and
 * a process started again starts with none and judges every run afresh.
 *
 * Beside a run's judgement it keeps the run's listed object built on it (`keepObject`), for the RunList: served exactly while that
 * judgement is (`keptObject`), and gone with it. So is the mark of what the pass recorded of a run's observed status (`keepStatus`), which
 * lets the pass leave a finished run's status unbuilt and uncompared while its judgement holds (`statusKept`). The object's parts no stamp
 * watches — what is on disk, a folder run's step files, what the workflow folder says now — are read on every request instead
 * (`diskPartsOf`, object/run.verb.ts).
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
 * `WF_VERIFY_REST=1` judges each run the informer answers afresh too, and a read whose answer differs is refused (`answered`): a change
 * it missed is a bug in what it watches. Such a read hands the store nothing from memory (`given`). A verb: it reads the feed
 * through the client, the store's stamps and the tips its reader gives, and writes nothing.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Context, Effect, Latch, Layer } from 'effect';
import type { Engine } from '../runtime-client.ts';
import { cardReadsMemo, type CardReads, type InboxListing } from '../inbox/index.ts';
import type { Refusal } from '../refusal/refusal.ts';
import type { BranchReader } from '../branches/branches.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { StampIndex } from '../runs/stamps.store.ts';
import { RunId } from '../record/record.model.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { type Judgements, type Judgement, type JudgedOrWhy, judgementsOf, restingOf, sameJudgement } from '../summary/judgement.verb.ts';
import { followedFeed } from './rest.verb.ts';
import { evictedBy, informedOf, type Watch } from './rest.ts';
import type { Run as RunObject } from '../object/run.model.ts';
import { NeedsMemory, needsVersionOf } from '../needs/needs.verb.ts';

/**
 * One run's kept value and what it was judged on: the run as it was read, which `given` hands back in place of its record; whether it was
 * at rest; and the pass that judged it, none where no pass had started.
 */
type Entry<T, O = unknown> = {
  stamp: string;
  run: Run;
  tips: Readonly<Record<string, string | null>>;
  atRest: boolean;
  pass: number | undefined;
  /**
   * Where this process's memory of its needs' readings stood when a run that had filed nothing was judged (`needsVersionOf`): such a run is
   * held on those readings, so a reading changed since is judged again. None for any other run.
   */
  needs?: number | undefined;
  value: T;
  /**
   * The run's listed object built on `value` (`keepObject`), before its disk parts (`runObjectCore`, its core `resourceVersion` on it),
   * laid with them on every request (`withDiskParts`): served while `value` is.
   */
  object?: O;
  /**
   * What the daemon's pass recorded of the run's observed status on `value` (`keepStatus`): the revision the record was left at, the
   * instant it was observed, and whether it says the run is finished. Served exactly while `value` is, and gone with it.
   */
  status?: StatusMark;
};

/** What the pass kept of a run's observed status: its record's revision, when it was observed (epoch ms), and whether it was finished. */
export type StatusMark = { readonly revision: number; readonly at: number; readonly finished: boolean };

/**
 * The informer's memory: each run's entry, where on the engine's feed it has read to (undefined until a read has read the feed), the
 * pass now running (none until a pass starts: `passStarted`), how many answers it gave from memory, how many of the RunList's
 * objects it served kept (`objectHits`), and the gate a request waits at while the process's first pass fills it (`firstPass`).
 */
export type InformerMemo<T = Judgement, O = RunObject> = {
  /**
   * The inbox as it was last judged (`inboxJudged`) and what it was judged on: the keyspace head and the pass now running. A cache of a
   * pure function, never a source of truth: served only while its key holds, in memory alone, and empty after a restart.
   */
  inbox?: { key: string; listing: readonly InboxListing[] };
  /** Each card's parse by its file and text, served while the text holds, swept to the cards listed; in memory alone. */
  cards: CardReads;
  cursor?: number;
  runs: Map<string, Entry<T, O>>;
  pass?: number;
  hits: number;
  objectHits: number;
  /** Open unless the first pass of a process that ticks is still to end: `informerRead` waits at it, `informerReadNow` does not. */
  firstPass: Latch.Latch;
};

/** An informer that holds nothing: what a serving process starts with. */
export const informerMemo = <T = Judgement, O = RunObject>() =>
  ({ runs: new Map(), hits: 0, objectHits: 0, cards: cardReadsMemo(), firstPass: Latch.makeUnsafe(true) }) satisfies InformerMemo<
    T,
    O
  > as InformerMemo<T, O>;

/**
 * The listed object kept for the run `id` on the very entry that holds `judgement`, the one this read was served or judged: none where
 * the entry holds another judgement, since an object is served exactly while the judgement it was built on is.
 * @param memo The informer.
 * @param id The run's id.
 * @param judgement The judgement the read was served or judged on.
 */
export const keptObject = <T, O>(memo: InformerMemo<T, O>, id: string, judgement: T) => {
  const entry = memo.runs.get(id);
  return entry !== undefined && entry.value === judgement ? entry.object : undefined;
};

/**
 * Keep `object`, the run `id`'s listed object built on `judgement`, on the entry that holds that judgement, and on no other: an entry a
 * request since replaced with a newer judgement is never given an older object. Its disk parts are read again on every request.
 * @param memo The informer.
 * @param id The run's id.
 * @param judgement The judgement the object was built on.
 * @param object The run's listed object.
 */
export const keepObject = <T, O>(memo: InformerMemo<T, O>, id: string, judgement: T, object: O) => {
  const entry = memo.runs.get(id);
  if (entry !== undefined && entry.value === judgement) entry.object = object;
};

/**
 * The mark of the run `id`'s observed status kept on the very entry that holds `judgement`: none where the entry holds another
 * judgement, since a mark is served exactly while the judgement it was recorded on is.
 * @param memo The informer.
 * @param id The run's id.
 * @param judgement The judgement the read was served or judged on.
 */
export const keptStatus = <T, O>(memo: InformerMemo<T, O>, id: string, judgement: T) => {
  const entry = memo.runs.get(id);
  return entry !== undefined && entry.value === judgement ? entry.status : undefined;
};

/**
 * Keep `mark`, what the pass recorded of the run `id`'s status on `judgement`, on the entry that holds that judgement and on no other.
 * @param memo The informer.
 * @param id The run's id.
 * @param judgement The judgement the status was observed on.
 * @param mark The revision the record stands at, when it was observed, and whether the run is finished.
 */
export const keepStatus = <T, O>(memo: InformerMemo<T, O>, id: string, judgement: T, mark: StatusMark) => {
  const entry = memo.runs.get(id);
  if (entry !== undefined && entry.value === judgement) entry.status = mark;
};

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
};

/** What a read reads the informer through: the store stamped and the feed read once, before any record is. */
export type InformerRead<T> = {
  /** Whether each answer from memory is judged afresh too (`WF_VERIFY_REST=1`). */
  verify: boolean;
  /**
   * The value kept for `run`, where `informedOf` serves it: its stamp, its tasks' feed and its tips as they were, and it at rest or judged
   * within this pass. The run is the one `given` handed the store, or a record read afresh that says the same.
   */
  kept(run: Run): T | undefined;
  /**
   * The run kept for `id`, for the store to list in place of a read of its record, while its files stamp as they did; undefined otherwise,
   * and for every run on a verified read, which judges each kept value against a record read afresh.
   */
  given: (id: string) => Run | undefined;
  /** Refuses `fresh`, `run` judged afresh, where this read answered `run` from memory otherwise (`same` says whether two agree). */
  answered(run: Run, fresh: T): void;
  /**
   * Keep `value` for `run`, judged on its record as read, on the tips of `branches` — the result branches git was asked about for it, and
   * its base branch with them — as `heads` gives them, `atRest` as the judgement says, in the pass now running. Held until `commit`. A
   * run still moving is kept only once a pass has started: kept before, it would be served by nothing. What is not kept takes out what
   * the informer held for the run.
   */
  keep(run: Run, value: T, branches: readonly string[], heads: (repo: string) => ReadonlyMap<string, string>, atRest: boolean): void;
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
const committed = <T, O>(e: Engine, memo: InformerMemo<T, O>, held: ReadonlyMap<string, Entry<T, O>>, readTo: number | undefined) =>
  Effect.gen(function* () {
    if (!held.size || readTo === undefined) return;
    if (memo.cursor === readTo) {
      for (const [id, entry] of held) memo.runs.set(id, entry);
      return;
    }
    const since = yield* Effect.result(e.feed(readTo));
    if (since._tag === 'Failure' || since.success.cursor < readTo || since.success.expired !== undefined) return;
    const moved = evictedBy(
      since.success.entries.map((f) => f.taskId),
      new Set(held.keys()),
    );
    for (const [id, entry] of held) if (!moved.has(id)) memo.runs.set(id, entry);
  });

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
 * Whether `entry` was judged on `run` as it is now: the run's `stamp`, the run itself, and, for a run that has filed nothing, where the
 * needs' readings stand (`needs`, `needsVersionOf`).
 */
const judgedOn = <T, O>(entry: Entry<T, O>, run: Run, stamp: string | undefined, needs: number | undefined) =>
  entry.stamp === stamp && (entry.run === run || recordDigest(entry.run) === recordDigest(run)) && entry.needs === needs;

/**
 * What the informer checks before it serves a run from memory, by each watch of `RUN_INPUTS` but `request`: the run's stamp
 * (`stampHeld`), with, for a run that has filed nothing, where the needs' readings stood (`needsVersionOf`), the feed (`quiet`) and the
 * tips (`tipsHeld`). A watch added there fails the typecheck here until the informer checks it.
 */
const INFORMER_CHECKS = { stamp: 'stampHeld', feed: 'quiet', tips: 'tipsHeld' } as const satisfies Record<
  Exclude<Watch, 'request'>,
  string
>;

/**
 * Dies naming the run whose stamp the process's index holds otherwise than a whole read of the keyspace does (`WF_VERIFY_REST`):
 * a write the changes it replays missed.
 * @param read Reads the stamps, which it does through no index where given none.
 * @param stamps The stamps the index gave.
 */
const stampsVerified = (read: () => Effect.Effect<ReadonlyMap<string, string>, Refusal>, stamps: ReadonlyMap<string, string>) =>
  Effect.gen(function* () {
    const whole = yield* Effect.provideService(read(), StampIndex, undefined);
    const wrong = [...new Set([...stamps.keys(), ...whole.keys()])].find((id) => stamps.get(id) !== whole.get(id));
    if (wrong !== undefined)
      return yield* Effect.die(
        new Error(
          `The stamp index holds a different stamp for ${wrong} than the keyspace does (WF_VERIFY_REST): the changes it replays miss a write.`,
        ),
      );
  });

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

/**
 * The informer brought up to the engine's feed (`followedFeed`) and the store stamped: made before the read takes a record, so what
 * changes between the two is read as changed on the next read, never missed. A read made while the feed cannot be read serves and keeps
 * nothing. The feed is read through `e`, `verify` is `WF_VERIFY_REST` as the caller's environment gives it, the tips a kept value is
 * checked against are what `git` read, with no process, and `same` says whether a value from memory and one judged afresh agree. With
 * `ids`, only those runs are stamped, one read each, and no other run's stamp is read.
 */
export const informerReadNow = Effect.fn('informerReadNow')(function* <T, O = unknown>(
  e: Engine,
  memo: InformerMemo<T, O>,
  verify: boolean,
  git: BranchReader,
  same: (kept: T, fresh: T) => boolean = isDeepStrictEqual,
  ids?: readonly string[],
) {
  const needsMemo = yield* NeedsMemory;
  const fed = yield* followedFeed(e, memo);
  const readTo = memo.cursor;
  const door = (yield* RunDoor).runs;
  const stamps = ids === undefined ? yield* door.stamps() : yield* stampsOf(door.stamp, ids);
  if (verify && ids === undefined) yield* stampsVerified(door.stamps, stamps);
  const heads = new Map<string, ReadonlyMap<string, string>>();
  const now = (repo: string) => {
    const at = path.resolve(repo);
    const known = heads.get(at);
    if (known !== undefined) return known;
    const found = git.heads(at);
    heads.set(at, found);
    return found;
  };
  const gave = new Map<string, T>();
  const held = new Map<string, Entry<T, O>>();
  const read: InformerRead<T> = {
    verify,
    kept(run) {
      const entry = memo.runs.get(run.id);
      if (!entry) return undefined;
      const verdict = informedOf({
        [INFORMER_CHECKS.stamp]: judgedOn(entry, run, stamps.get(run.id), needsVersionOf(needsMemo, run)),
        [INFORMER_CHECKS.feed]: fed,
        [INFORMER_CHECKS.tips]: isDeepStrictEqual(tipsOf(run, Object.keys(entry.tips), now), entry.tips),
        atRest: entry.atRest,
        samePass: entry.pass !== undefined && entry.pass === memo.pass,
      });
      if (verdict === 'judge') return undefined;
      gave.set(run.id, entry.value);
      return entry.value;
    },
    given: (id) => {
      if (verify) return undefined;
      const entry = memo.runs.get(id);
      return entry && entry.stamp === stamps.get(id) ? entry.run : undefined;
    },
    answered(run, fresh) {
      const was = gave.get(run.id);
      if (was !== undefined && !same(was, fresh))
        throw new Error(
          `The informer answered ${run.id} differently from a fresh judgement (WF_VERIFY_REST): something it was judged on is not watched.`,
        );
    },
    keep(run, value, branches, heads, atRest) {
      const stamp = stamps.get(run.id);
      if (!fed || stamp === undefined || (!atRest && memo.pass === undefined)) {
        memo.runs.delete(run.id);
        return;
      }
      const needs = needsVersionOf(needsMemo, run);
      held.set(run.id, { stamp, run, tips: tipsOf(run, branches, heads), atRest, pass: memo.pass, needs, value });
    },
    commit: () => committed(e, memo, held, readTo),
    drop(run) {
      memo.runs.delete(run.id);
      held.delete(run.id);
    },
    hit() {
      memo.hits++;
    },
    only(ids) {
      const present = new Set(ids);
      for (const id of memo.runs.keys()) if (!present.has(id)) memo.runs.delete(id);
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
 */
export const informerRead = <T, O = unknown>(
  e: Engine,
  memo: InformerMemo<T, O>,
  verify: boolean,
  git: BranchReader,
  same?: (kept: T, fresh: T) => boolean,
) => Effect.andThen(memo.firstPass.await, informerReadNow(e, memo, verify, git, same));

/** What a read judges runs by besides the runs: where branches stand, the store's runs, what the pass made, and whether it is verified. */
type JudgedBy = {
  readonly git: BranchReader;
  readonly store?: (() => readonly Run[]) | undefined;
  readonly made?: ((run: Run) => Effect.Effect<JudgedOrWhy | undefined, Refusal>) | undefined;
  readonly verify: boolean;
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
      ? yield* judgementsOf(e, home, afresh, by.git, by.store)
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

/**
 * `runs` judged through the informer's `read`: each one it serves (`kept`) from memory, the rest judged off one listing
 * (`judgementsOf`) and kept, at rest or not (`restingOf`), in the pass now running — and on a verified read every one judged afresh too
 * and compared (`answered`). A run not judged leaves the informer. What is kept is put into memory once all are judged (`commit`).
 */
export const informedJudgements = Effect.fn('informedJudgements')(function* (
  e: Engine,
  home: string,
  runs: readonly Run[],
  read: InformerRead<Judgement>,
  git: BranchReader,
  store?: () => readonly Run[],
  made?: (run: Run) => Effect.Effect<JudgedOrWhy | undefined, Refusal>,
) {
  const out = new Map<string, JudgedOrWhy>();
  const toJudge: Run[] = [];
  for (const run of runs) {
    const kept = read.kept(run);
    if (kept) {
      out.set(run.id, { judgement: kept });
      read.hit();
    }
    if (!kept || read.verify) toJudge.push(run);
  }
  const fresh = yield* judgedByPass(e, home, toJudge, { git, store, made, verify: read.verify });
  for (const run of toJudge) {
    const one = fresh.runs.get(run.id);
    if (one === undefined) continue;
    if ('unjudged' in one) {
      out.set(run.id, one);
      read.drop(run);
      continue;
    }
    read.answered(run, one.judgement);
    if (out.has(run.id)) continue;
    out.set(run.id, one);
    const branches = [...one.judgement.asked.branches, ...recheckBranches(run)];
    read.keep(run, one.judgement, branches, git.heads, yield* restingOf(e, one.judgement));
  }
  yield* read.commit();
  return { runs: out, views: fresh.views, unreadable: fresh.unreadable } satisfies Judgements;
});
