/**
 * The Run door's stamps: the revision of each run's record, asks and markers, joined by run, which the tick's memo and the informer judge a
 * run unchanged by. Read whole off the three prefixes of the keyspace, or, where a process keeps an index (`StampIndex`), brought up by the
 * keyspace's changes since the index's head (`since`), as an informer lists once and then watches. A cache of what the keyspace holds,
 * never a source of truth: in memory alone, a process starts with none, a keyspace that refuses the watch is read whole, and a verified
 * read (`WF_VERIFY_REST=1`, `informerReadNow`) compares the index with a whole read.
 */
import { Context, Effect, Layer, SynchronizedRef } from 'effect';
import type { Keyspace, KeyTxn } from '../keyspace/keyspace.store.ts';
import type { Held } from './marks.store.ts';
import { ASKS_PREFIX, asksPrefix, RUNMARKS_PREFIX, runKey, runMarksPrefix, RUNS_PREFIX, type RunMarker } from './run-keys.ts';

/** One revision of a run's stamp: which part it is of (record, ask, mark) and its name, as the stamp words it. */
type StampPart = { readonly group: 0 | 1 | 2; readonly label: string; readonly revision: number };

/** What a run's stamp is made of: the revision of each of its keys. */
type StampParts = ReadonlyMap<string, StampPart>;

/**
 * What a process keeps of the keyspace's run stamps: the keyspace they were read from and the head they were brought up to, the revision
 * of each part of each run (by its key), and each run's stamp joined from them. A stamp map is replaced when it changes, never changed in
 * place, so a caller holding one holds it as it was read.
 */
type StampState = {
  readonly from: unknown;
  readonly head: number;
  readonly parts: ReadonlyMap<string, StampParts>;
  readonly stamps: ReadonlyMap<string, string>;
};

/**
 * The index of the Run door's stamps this process keeps, a `Context.Reference` whose default is none: a daemon gives one
 * (`stampIndexLayer`) that the pass and every request read through; a process given none reads the three prefixes whole.
 */
export const StampIndex = Context.Reference<SynchronizedRef.SynchronizedRef<StampState | undefined> | undefined>(
  'agent-orchestrator/StampIndex',
  { defaultValue: () => undefined },
);

/** One stamp index for a process, made by its layer: the api gives one per app. */
export const stampIndexLayer = () => Layer.effect(StampIndex, SynchronizedRef.make<StampState | undefined>(undefined));

/** The prefixes a stamp is made of, in the order its parts are joined. */
const PREFIXES = [RUNS_PREFIX, ASKS_PREFIX, RUNMARKS_PREFIX] as const;

/**
 * The part of a run's stamp that `key` is, with the run it belongs to: its record, an ask or a marker; none for a key of another prefix.
 * @param key A key of the Run door's keyspace.
 */
const stampPartOf = (key: string) => {
  const group = PREFIXES.findIndex((prefix) => key.startsWith(prefix));
  if (group === 0) return { id: key.slice(RUNS_PREFIX.length), group, label: 'record' } as const;
  if (group !== 1 && group !== 2) return undefined;
  const rest = key.slice(PREFIXES[group].length);
  const slash = rest.indexOf('/');
  return { id: rest.slice(0, slash), group, label: `${group === 2 ? 'mark:' : ''}${rest.slice(slash + 1)}` } as const;
};

/** Whether a part labelled `label` is the record of a marker in `leaving`. */
const leftOut = (label: string, leaving: ReadonlySet<RunMarker>) =>
  label.startsWith('mark:') && (leaving as ReadonlySet<string>).has(label.slice('mark:'.length));

/** The stamp a run's parts make: its record, then its asks and then its markers, each in the order of its key. */
const stampJoined = (parts: StampParts) =>
  [...parts]
    .sort(([a, x], [b, y]) => x.group - y.group || (a < b ? -1 : a > b ? 1 : 0))
    .map(([, part]) => `${part.label}=${part.revision}`)
    .join(';');

/** The revision of every key of the three prefixes in `ks`, with the head read before them: what a stamp is made of, read whole. */
const revisionsWhole = (ks: Keyspace) =>
  Effect.gen(function* () {
    const head = yield* ks.head;
    const held: [string, number][] = [];
    for (const prefix of PREFIXES) held.push(...(yield* ks.revisions(prefix)));
    const parts = new Map<string, Map<string, StampPart>>();
    for (const [key, revision] of held) {
      const part = stampPartOf(key);
      if (part === undefined) continue;
      const own = parts.get(part.id) ?? new Map<string, StampPart>();
      own.set(key, { group: part.group, label: part.label, revision });
      parts.set(part.id, own);
    }
    return { from: ks, head, parts, stamps: new Map([...parts].map(([id, own]) => [id, stampJoined(own)])) } satisfies StampState;
  });

/** A change of a key the keyspace replays: the record it holds and whether it deletes the key. */
type Changed = { readonly key: string; readonly revision: number; readonly deleted: boolean };

/**
 * `state` with `changes` applied: each key set to the revision it was last written at, or dropped where it was deleted, a change older than
 * what the state holds ignored, and the stamp of each run touched joined again. The state's own maps are left as they were.
 */
const stampsApplied = (state: StampState, changes: readonly Changed[], head: number) => {
  const parts = new Map(state.parts);
  const stamps = new Map(state.stamps);
  const touched = new Set<string>();
  for (const change of changes) {
    const part = stampPartOf(change.key);
    if (part === undefined) continue;
    const own = new Map(parts.get(part.id) ?? []);
    if ((own.get(change.key)?.revision ?? 0) >= change.revision) continue;
    if (change.deleted) own.delete(change.key);
    else own.set(change.key, { group: part.group, label: part.label, revision: change.revision });
    parts.set(part.id, own);
    touched.add(part.id);
  }
  for (const id of touched) {
    const own = parts.get(id);
    if (own === undefined || own.size === 0) {
      parts.delete(id);
      stamps.delete(id);
    } else stamps.set(id, stampJoined(own));
  }
  return { from: state.from, head, parts, stamps } satisfies StampState;
};

/**
 * `state` brought up to the head of `ks`: the changes of each prefix since its head applied; the state whole where `ks` is not the one it
 * was read from or the keyspace refuses the watch (`since` answers `gone` or `ahead`).
 */
const stampsCaughtUp = (ks: Keyspace, state: StampState | undefined) =>
  Effect.gen(function* () {
    if (state === undefined || state.from !== ks) return yield* revisionsWhole(ks);
    const changes: Changed[] = [];
    let head = Infinity;
    for (const prefix of PREFIXES) {
      const read = yield* ks.since(state.head, prefix);
      if ('refused' in read) return yield* revisionsWhole(ks);
      changes.push(...read.changes);
      head = Math.min(head, read.head);
    }
    return stampsApplied(state, changes, Math.max(state.head, head));
  });

/**
 * The revision of each run's record, asks and markers in `held`, joined by run: off the process's index where it keeps one
 * (`StampIndex`), brought up by the keyspace's changes since it was last read, one catch-up at a time; read whole where it keeps none.
 * A refused read of the changes, a first read or another keyspace reads whole and starts the index again.
 * @param held The keyspace the stamps are read from, or undefined where the store holds none.
 */
export const stampsOf = (held: Held) =>
  Effect.gen(function* () {
    const ks = yield* held;
    if (ks === undefined) return new Map<string, string>();
    const index = yield* StampIndex;
    if (index === undefined) return new Map((yield* revisionsWhole(ks)).stamps);
    const kept = yield* SynchronizedRef.modifyEffect(index, (state) =>
      Effect.map(stampsCaughtUp(ks, state), (next) => [next.stamps, next] as const),
    );
    return new Map(kept);
  });

/**
 * One run's stamp, read through `tx` from the three places a stamp is made of (`stampPartOf`) and joined as `stampsOf` joins it: the
 * same text, so a stamp read here and one read there compare. Undefined for a run the store holds nothing of.
 * @param tx What reads the keyspace: a transaction, or a keyspace's reads.
 * @param id The run's id.
 * @param leaving The markers whose records are left out of the stamp: a reader's stamp that a write of one does not move.
 */
export const runStampIn = (tx: Pick<KeyTxn, 'get' | 'list'>, id: string, leaving: ReadonlySet<RunMarker> = new Set()) =>
  Effect.gen(function* () {
    const own = new Map<string, StampPart>();
    const record = yield* tx.get(runKey(id));
    if (record !== undefined) own.set(record.key, { group: 0, label: 'record', revision: record.revision });
    const related = [...(yield* tx.list(asksPrefix(id))), ...(yield* tx.list(runMarksPrefix(id)))];
    for (const { key, revision } of related) {
      const part = stampPartOf(key);
      if (part !== undefined && !leftOut(part.label, leaving)) own.set(key, { group: part.group, label: part.label, revision });
    }
    return own.size === 0 ? undefined : stampJoined(own);
  });
