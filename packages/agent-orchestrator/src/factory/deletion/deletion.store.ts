/**
 * A factory's delete as a row of `factory_deletions`, one a name, and its one writer: the ask, judged and written in one transaction with
 * the runs it reads (`factoryDeletionAsked`), what a pass learns, and the end. The row says `removing` from the ask until nothing of the
 * factory is left, then `removed`, until a factory of the name is made again. What is left to do is never written: it is read from the
 * runs, the factory's row and the kept files, so a pass cut short anywhere is finished by the next. The Factory door serves it as its
 * `deletions` (`door/records.store.ts`).
 */
import { Clock, Effect, Schema } from 'effect';
import { Actor, DEFAULT_NAMESPACE, FactoryDeletion, type ProductsFate } from 'objects';
import { tableKeyOf } from '../../keyspace/index.ts';
import type { KeyTxn } from '../../keyspace/keyspace.store.ts';
import { docRow, docRows, dropDocRow, putDocRow } from '../../keyspace/rows.store.ts';
import { deleteUnfinishedFixes, factoryGoingFixes, noDeletionFixes } from '../../fixes/index.ts';
import { Conflict, NotFound, type Refusal } from '../../refusal/refusal.ts';
import { factoryRunsLeft, type FactoryRunsLeft, type RowReads } from '../../runs/rows.store.ts';
import { productsKeptOf } from '../../store-files/products-gone.store.ts';
import { factoryDeletionAsked } from './deletion.ts';

/** The prefix a deletion's row is published under, which wakes the pass. */
export const FACTORY_DELETIONS_PREFIX = tableKeyOf('factory_deletions', '', '');

/**
 * A deletion as its row holds it: what was asked, when and by whom; how many runs the factory had then; the files kept, known once the
 * factory's row is gone; the transcripts left; why each run a pass could not remove is still there; and why the last pass
 * stopped, where it failed.
 */
const DeletionSchema = Schema.Struct({
  factory: Schema.String,
  state: FactoryDeletion.fields.state,
  products: FactoryDeletion.fields.products,
  cancelRuns: Schema.Boolean,
  askedAt: Schema.String,
  askedBy: Schema.optionalKey(Actor),
  runs: Schema.Number,
  kept: Schema.NullOr(FactoryDeletion.fields.kept),
  transcripts: FactoryDeletion.fields.transcripts,
  waiting: FactoryDeletion.fields.waiting,
  message: FactoryDeletion.fields.message,
});
export type Deletion = typeof DeletionSchema.Type;

/** A deletion read from its row's record. */
const deletionIn = Schema.decodeUnknownSync(Schema.fromJsonString(DeletionSchema));

/** What an ask says: what becomes of the files, whether it cancels, and who asks. */
export type DeletionAsk = { readonly products: ProductsFate; readonly cancelRuns: boolean; readonly by?: Actor };

/** What a pass learned: the transcripts one run's removal left, and why each run it could not remove stays. */
export type DeletionLearned = {
  readonly transcripts?: FactoryDeletion['transcripts'];
  readonly waiting?: FactoryDeletion['waiting'];
  readonly message?: string;
};

/** What is left of a factory being deleted: its deletion, whether its own row is there, and its runs. */
export type FactoryLeft = { readonly deletion: Deletion; readonly factoryThere: boolean } & FactoryRunsLeft;

/** The deletion the row of `factory` holds; undefined where it has none. */
const deletionRow = (tx: Parameters<typeof docRow>[0], factory: string) =>
  Effect.map(docRow(tx, 'factory_deletions', factory), (row) => (row === undefined ? undefined : deletionIn(row.doc)));

/** `deletion` written as its factory's row. */
const deletionPut = (tx: KeyTxn, deletion: Deletion) =>
  putDocRow(tx, 'factory_deletions', deletion.factory, { state: deletion.state, doc: JSON.stringify(deletion) });

/** Whether the delete of the factory is under way, so none is made under its name. */
const deletionUnderway = (tx: RowReads, factory: string) => Effect.map(deletionRow(tx, factory), (row) => row?.state === 'removing');

/**
 * Whether the factory is deleted, its delete under way or over, so no run is filed in it: one made again under the name drops the row.
 * @param tx The transaction that would make it.
 * @param factory The factory's name.
 */
export const factoryIsDeleted = (tx: RowReads, factory: string) =>
  Effect.map(tx.rows.all("SELECT 1 FROM factory_deletions WHERE namespace = '' AND name = ?", [factory]), (rows) => rows.length > 0);

/**
 * The row of a delete that is over dropped, in the transaction that makes a factory of the name again; refused while it is under way.
 * @param tx The transaction.
 * @param factory The factory's name.
 */
export const deletionCleared = (tx: KeyTxn, factory: string) =>
  Effect.gen(function* () {
    if (yield* deletionUnderway(tx, factory))
      return yield* new Conflict({
        message: `a factory named ${factory} is still being deleted: add this one once it is gone, or under another name. Nothing was filed.`,
        details: { kind: 'Factory', name: factory, causes: [{ reason: 'Removing' }], remedies: factoryGoingFixes() },
      });
    yield* dropDocRow(tx, 'factory_deletions', factory);
  });

/**
 * What the files kept come to, written on the deletion in the transaction that moved them, where one is under way.
 * @param tx The transaction that drops the factory's row.
 * @param factory The factory's name.
 * @param kept What the files come to.
 */
export const deletionKept = (tx: KeyTxn, factory: string, kept: FactoryDeletion['kept']) =>
  Effect.flatMap(deletionRow(tx, factory), (deletion) =>
    deletion?.state === 'removing' ? deletionPut(tx, { ...deletion, kept }) : Effect.void,
  );

/** A delete refused for the runs of the factory that are not finished, named, and the same delete that cancels them. */
const unfinishedRefusal = (factory: string, runs: readonly string[], products: ProductsFate) =>
  new Conflict({
    message: `the factory ${factory} has ${runs.length} ${runs.length === 1 ? 'run' : 'runs'} not finished: ${runs.join(', ')}. Wait for them, or cancel them with the delete. Nothing was removed.`,
    details: {
      kind: 'Factory',
      name: factory,
      users: [...runs],
      causes: [{ reason: 'InFlight' }],
      remedies: deleteUnfinishedFixes(factory, products),
    },
  });

/** `deletion` as it is served: what is left counted now, and each run it waits on with why. */
const servedOf = (tx: RowReads, deletion: Deletion) =>
  Effect.gen(function* () {
    const { factory: name, state, products, cancelRuns, askedAt, transcripts } = deletion;
    const left = yield* factoryRunsLeft(tx, name, 0);
    const counted = deletion.kept ?? (yield* productsKeptOf(tx, name));
    const refused = new Map(deletion.waiting.map(({ run, why }) => [run, why]));
    const unfinished = left.unfinished.map(({ run, cancelled }) => ({
      run,
      why: refused.get(run) ?? (cancelled ? 'it is cancelled, and settling' : 'it is not finished: wait for it, or cancel it'),
    }));
    const others = deletion.waiting.filter(({ run }) => !left.unfinished.some((one) => one.run === run));
    const over = state === 'removed';
    const homed = deletion.kept !== null && products === 'keep' && counted.files > 0;
    return {
      name,
      state,
      products,
      cancelRuns,
      askedAt,
      runs: { removed: over ? deletion.runs : Math.max(0, deletion.runs - left.count), left: over ? 0 : left.count },
      kept: products === 'keep' ? counted : { files: 0, bytes: 0 },
      ...(homed
        ? { keptIn: DEFAULT_NAMESPACE, keptLine: `nemia get products -n ${DEFAULT_NAMESPACE} --field-selector spec.factory=${name}` }
        : {}),
      transcripts,
      waiting: over ? [] : [...unfinished, ...others],
      ...(over || deletion.message === undefined ? {} : { message: deletion.message }),
    } satisfies FactoryDeletion;
  });

/**
 * The delete of `factory` asked in the transaction `tx`, as `factoryDeletionAsked` judges it: started, told to cancel too, or answered as
 * it stands; refused where a run is not finished and nobody asked to cancel it, naming each.
 * @param tx The transaction.
 * @param factory The factory's name.
 * @param ask What was asked.
 * @param there Refuses a name with no factory; run only where no delete of it is under way.
 */
export const deletionAsked = <E>(tx: KeyTxn, factory: string, ask: DeletionAsk, there: Effect.Effect<unknown, E>) =>
  Effect.gen(function* () {
    const was = yield* deletionRow(tx, factory);
    const underway = was?.state === 'removing' ? was : undefined;
    if (underway === undefined) yield* there;
    const { unfinished, count } = yield* factoryRunsLeft(tx, factory, 0);
    const answer = factoryDeletionAsked({
      underway: underway === undefined ? 'none' : underway.cancelRuns ? 'cancels' : 'waits',
      unfinished: unfinished.length > 0,
      cancelRuns: ask.cancelRuns,
    });
    if (answer === 'refused')
      return yield* Effect.fail(
        unfinishedRefusal(
          factory,
          unfinished.map(({ run }) => run),
          ask.products,
        ),
      );
    const next: Deletion = underway ?? {
      factory,
      state: 'removing',
      products: ask.products,
      cancelRuns: ask.cancelRuns,
      askedAt: new Date(yield* Clock.currentTimeMillis).toISOString(),
      ...(ask.by === undefined ? {} : { askedBy: ask.by }),
      runs: count,
      kept: null,
      transcripts: { left: 0, folders: [] },
      waiting: [],
    };
    const written = answer === 'cancelToo' ? { ...next, cancelRuns: true, ...(ask.by === undefined ? {} : { askedBy: ask.by }) } : next;
    if (answer !== 'already') yield* deletionPut(tx, written);
    return yield* servedOf(tx, written);
  });

/**
 * The delete of `factory` as it stands, or the refusal that says none was asked.
 * @param tx The keyspace, or a transaction.
 * @param factory The factory's name.
 */
export const deletionServed = (tx: Parameters<typeof docRow>[0] & RowReads, factory: string) =>
  Effect.gen(function* () {
    const deletion = yield* deletionRow(tx, factory);
    if (deletion === undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `no delete of a factory named ${factory} was asked.`,
          details: { kind: 'Factory', name: factory, remedies: noDeletionFixes(factory) },
        }) satisfies Refusal,
      );
    return yield* servedOf(tx, deletion);
  });

/**
 * Every factory a delete is under way of, with when it was asked, by name.
 * @param tx The keyspace.
 */
export const deletionsUnderway = (tx: Parameters<typeof docRows>[0]) =>
  Effect.map(docRows(tx, 'factory_deletions'), (rows) =>
    rows.map((row) => deletionIn(row.doc)).filter((deletion) => deletion.state === 'removing'),
  );

/**
 * What is left of a factory being deleted, read afresh: its deletion, whether its own row is there, its runs not finished, and the first
 * of its finished ones, newest first.
 * @param tx The keyspace.
 * @param factory The factory's name.
 * @param most How many finished runs are named at most.
 */
export const deletionLeft = (tx: Parameters<typeof docRow>[0] & RowReads, factory: string, most: number) =>
  Effect.gen(function* () {
    const deletion = yield* deletionRow(tx, factory);
    if (deletion?.state !== 'removing') return undefined;
    const factoryThere = (yield* tx.rows.all("SELECT 1 FROM factories WHERE namespace = '' AND name = ?", [factory])).length > 0;
    return { deletion, factoryThere, ...(yield* factoryRunsLeft(tx, factory, most)) } satisfies FactoryLeft;
  });

/**
 * What a pass learned written on the deletion, where it says anything new: a write that says the same would wake the pass for nothing.
 * @param tx The transaction.
 * @param factory The factory's name.
 * @param learned The transcripts one more run left, the runs that stay, and why the pass failed.
 */
export const deletionLearned = (tx: KeyTxn, factory: string, learned: DeletionLearned) =>
  Effect.gen(function* () {
    const deletion = yield* deletionRow(tx, factory);
    if (deletion === undefined) return;
    const { left, folders } = learned.transcripts ?? { left: 0, folders: [] };
    const { message: before, ...rest } = deletion;
    const message = learned.message ?? (learned.waiting === undefined ? before : undefined);
    const next: Deletion = {
      ...rest,
      transcripts: {
        left: deletion.transcripts.left + left,
        folders: [...new Set([...deletion.transcripts.folders, ...folders])].sort(),
      },
      waiting: learned.waiting ?? deletion.waiting,
      ...(message === undefined ? {} : { message }),
    };
    if (JSON.stringify(next) !== JSON.stringify(deletion)) yield* deletionPut(tx, next);
  });

/**
 * The deletion said over: nothing of the factory is left.
 * @param tx The transaction.
 * @param factory The factory's name.
 */
export const deletionOver = (tx: KeyTxn, factory: string) =>
  Effect.flatMap(deletionRow(tx, factory), (deletion) => {
    if (deletion === undefined) return Effect.void;
    const { message: _, ...rest } = deletion;
    return deletionPut(tx, { ...rest, state: 'removed', waiting: [] });
  });
