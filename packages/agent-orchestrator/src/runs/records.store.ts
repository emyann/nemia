/**
 * The Run door's rows (`runs`, `run_asks`, `run_said`, `run_children`, `card_claims`, `run_forgetting`, `labels`) in the keyspace
 * (`src/keyspace/keyspace.store.ts`): a run's record, the claim it holds on the card it was started from and a person's asks of it, each
 * written with the run's row. What belongs together is one transaction: a run and its claim (`create`); the pass's record and the asks it
 * answers (`settle`); a run's removal with its claim and asks and markers (`forget`); an approval taken back (`takeBack`). A person's
 * markers beside a run (its cancellation, pruning, hold, labels, a refresh ask) are columns of its row, what was said before a step was
 * filed rows of `run_said` (`marks.store.ts`), each guarded write one transaction asking the marks' machine (`runMarkMove`), composed
 * onto each run read; `nemia delete runs`'s marker is a row of `run_forgetting`, since it outlives the run's row. What a write moves of the
 * row's stamp is `runWriteMoves`' (`run-status/run-row.ts`).
 *
 * The door opens the store's keyspace (`markedKeyspace`) and nothing else: a store kept before the tables is opened once by the release
 * that moved its records into them, which the keyspace's open asks for (`schema.store.ts`).
 */
import path from 'node:path';
import { Actor, type ProductsFate } from 'objects';
import { Effect, Option, Schema } from 'effect';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { StoreConfig } from '../config/config.store.ts';
import { keepRun, keptRun } from './kept-runs.store.ts';
import { fromThrow } from '../door/door.store.ts';
import { keyspaceAt, keyspaceFile, type Keyspace } from '../keyspace/keyspace.store.ts';
import { mergeSpent } from '../merge/merge.ts';
import { factoryGoingFixes, nameKeptFixes } from '../fixes/index.ts';
import { readPause } from '../pause/pause.store.ts';
import { AlreadyExists, Conflict, NotFound } from '../refusal/refusal.ts';
import { spentAsks, type RetryAsk } from '../retry/index.ts';
import { spentRoundAsks } from '../round/round.ts';
import { routeAsk } from '../route/index.ts';
import { conditionAsk, personConditions } from '../condition/condition.ts';
import { spentAcceptances, type RoundAsk } from '../status/status.ts';
import { spentApprovals } from '../wait-point/wait-point.ts';
import { approvalsKept } from '../gate-files/gate-files.ts';
import { paused } from '../record/files.store.ts';
import {
  approvalHoldOffIn,
  holdPutIn,
  letGoIn,
  markerMethods,
  ownKey,
  prunedPutIn,
  pruneStandsIn,
  raced,
  racedOn,
  type Held,
  type Opened,
  type Shape,
} from './marks.store.ts';
import {
  acceptanceIn,
  answersIn,
  askIn,
  asksCounted,
  roundAskIn,
  approvalIn,
  approvalsIn,
  asksIn,
  FilesSentBackSchema,
  composedRun,
  heldText,
  readAs,
  recordIn,
  recordValue,
  sayOnce,
  UnreadableRecord,
  When,
  type AskEntry,
} from '../record/record.store.ts';
import { runFolderRemoved } from '../store-files/paths.store.ts';
import { processTexts } from '../shared-text/shared-text.ts';
import type { AskKey, AskWritten, PersonRequest, Run } from '../record/record.ts';
import type { AskHeld } from '../../contracts/ask-take-back.contract.ts';
import { claimOnStart } from '../inbox/index.ts';
import { claimsHeld, releasedClaim } from './claims.store.ts';
import type { RunId } from '../record/record.model.ts';
import { runKey, RUN_MARKERS } from './run-keys.ts';
import { askName, askNamed, cardClaimNamed, childClaimNamed, runNamed, runPartNamed, spentAskNamed } from './run-names.ts';
import { triesFiled, triesForgotten, triesSettled } from './tries.store.ts';
import { productsForgotten, productsHeldOf, productsHoldName } from '../store-files/products-gone.store.ts';
import { factoryIsDeleted } from '../factory/deletion/deletion.store.ts';
import { runFolderThere } from '../store-files/run-files.store.ts';
import { askWritten, asksOf, asksSetAside, runPut, runPutIfThere, runRemoved, runRow, standsAt, type AskRow } from './rows.store.ts';
import { runRowColumns } from '../run-status/index.ts';
import { claimPut, claimRowOf } from './claims.store.ts';
import { DUTIES_OF, dutiesFrom, dutiesMadeIn } from './duties.store.ts';
import { eventsMadeIn } from './events.store.ts';
import { runListsOf } from './run-lists.store.ts';
import { RUNS, runPagesOf } from './run-pages.store.ts';
import { pointing } from '../frozen/index.ts';
import { frozenStepsAt } from '../frozen/steps.store.ts';
import { keptDeclared, owesFrozenSteps } from '../pinned/pinned.ts';

export type { Shape } from './marks.store.ts';

/**
 * A record already at the id of a new run, as a refusal.
 * @param id The id of the new run.
 */
export const runTaken = (id: string) =>
  new AlreadyExists({
    details: { kind: 'Run', name: id },
    message: `run ${id} already exists: start it under a new id, or forget the one there with nemia delete runs/${id}`,
  });

/**
 * A new run's id that files kept of a deleted run hold, as a refusal: the new run would take them over.
 * @param id The id of the new run.
 */
export const nameKept = (id: string) =>
  new AlreadyExists({
    details: { kind: 'Run', name: id, remedies: nameKeptFixes(id) },
    message: `run ${id} was deleted and files it left are kept under its name: start it under a new id, or remove them first`,
  });

/**
 * A run started in a factory whose delete is under way or over, as a refusal.
 * @param factory The factory's name.
 */
export const factoryGoing = (factory: string) =>
  new Conflict({
    details: { kind: 'Factory', name: factory, causes: [{ reason: 'Removing' }], remedies: factoryGoingFixes() },
    message: `the factory ${factory} is deleted, and starts no run: start it in another factory.`,
  });

/**
 * A run from a card another run from it stands for, as a refusal: one run per card, held by the card's claim.
 * @param card The card the new run is started from.
 * @param run The id of the run already started from it.
 */
export const cardStartedTwice = (card: string, run: string) =>
  new AlreadyExists({
    details: { kind: 'Run', name: run, causes: [{ reason: 'FieldValueDuplicate', field: 'payload.card' }] },
    message: `card ${card} was started already as run ${run}: read it with nemia get runs/${run}, or forget it with nemia delete runs/${run} and start the card again`,
  }) satisfies AlreadyExists;

/**
 * A workflow node's run started twice, as a refusal: one run per node of a run, or per part of its list, held by the node's claim.
 * @param parent The id of the run the node is in.
 * @param node The workflow node's name.
 * @param run The id of the run the node started already.
 * @param part The name of the part the run was started for; absent for a node that starts one run.
 */
export const childStartedTwice = (parent: string, node: string, run: string, part?: string) =>
  new AlreadyExists({
    details: { kind: 'Run', name: run, causes: [{ reason: 'FieldValueDuplicate', field: `steps[${node}]` }] },
    message: `the node ${node}${part === undefined ? '' : ` of its part ${part}`} of run ${parent} started run ${run} already: read it with nemia get runs/${run}, or forget it with nemia delete runs/${run}`,
  }) satisfies AlreadyExists;

/** The waiting asks among a run's rows, each named as it is and found where a person finds it. */
const waitingOf = (id: string, rows: readonly AskRow[]) =>
  rows.filter((r) => r.spent === 0).map((r) => ({ name: r.name, text: r.doc, where: askNamed(id, r.name) }) satisfies AskEntry);

/** Each of a run's asks, waiting and spent, named from its prefix (`done/<name>` for a spent one). */
const allOf = (id: string, rows: readonly AskRow[]) =>
  rows
    .map((r) =>
      r.spent === 0
        ? ({ name: r.name, text: r.doc, where: askNamed(id, r.name) } satisfies AskEntry)
        : ({ name: `done/${r.name}`, text: r.doc, where: spentAskNamed(id, r.name) } satisfies AskEntry),
    )
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

const MergeAskSchema = Schema.StructWithRest(
  Schema.Struct({
    loop: Schema.NonEmptyString,
    round: Schema.Int,
    onto: Schema.NonEmptyString,
    sha: Schema.NonEmptyString,
    at: When,
    conflicts: Schema.optional(Schema.Array(Schema.String)),
    message: Schema.optional(Schema.String),
    head: Schema.optional(Schema.String),
    files: Schema.optional(FilesSentBackSchema),
    actor: Schema.optional(Actor),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);

/**
 * One merge ask, read: the loop's target and its try from its name; the looping step, the round it is on, the base branch, its commit and
 * when from what it holds — as a round ask of that looping step and round, with what it merges (`RoundAsk.merge`) — or why it cannot be
 * read.
 * @param text What the merge ask holds.
 * @param step The loop's target, from its name.
 * @param n The target's try that merges, from its name.
 */
function mergeAskIn(text: string, step: string, n: number) {
  const held = heldText(text);
  if ('unreadable' in held) return held.unreadable satisfies RoundAsk | string;
  const read = readAs(MergeAskSchema, held.read);
  if ('refused' in read)
    return (read.refused === 'at' ? 'it says no time it was given' : 'it is not an ask nemia refresh --base wrote') satisfies
      | RoundAsk
      | string;
  const { loop, round, onto, sha, at, conflicts, message, head, files, actor } = read.read;
  const merge = {
    target: step,
    try: n,
    onto,
    sha,
    ...(conflicts ? { conflicts } : {}),
    ...(message === undefined ? {} : { message }),
    ...(head === undefined ? {} : { head }),
    ...(files === undefined ? {} : { files }),
  };
  return { step: loop, round, at, merge, ...(actor === undefined ? {} : { actor }) } satisfies RoundAsk | string;
}

/** The asks waiting among a run's (`asksIn`), a person's merges among its rounds. */
function allAsksIn(asks: readonly AskEntry[]) {
  const read = asksIn(asks);
  for (const { name, text, where } of asks) {
    const [, target, n] = /^merge-(.+)-(\d+)$/.exec(name) ?? [];
    if (target === undefined || n === undefined) continue;
    const ask = mergeAskIn(text, target, Number(n));
    if (typeof ask === 'string')
      read.notes.push(
        `${where}: ${ask}, so it is not honoured — at the target's next try, take it back (nemia refresh <runId> [<step>] --base --off) and ask again with nemia refresh --base; one at any other key blocks no ask, and goes with the run (nemia delete runs)`,
      );
    else read.rounds.push(ask);
  }
  return read;
}

/** What an ask holds, by its kind: the ask as its verb gave it, but a merge's, which holds its loop, round, base, commit and time, and what
 * was said with it. */
function askHeld(person: PersonRequest) {
  if (person.of !== 'base') return person.ask;
  const { step, round, at, merge, actor } = person.ask;
  const { onto, sha, conflicts, message, head, files } = merge;
  return {
    loop: step,
    round,
    onto,
    sha,
    at,
    ...(conflicts ? { conflicts } : {}),
    ...(message === undefined ? {} : { message }),
    ...(head === undefined ? {} : { head }),
    ...(files === undefined ? {} : { files }),
    ...(actor === undefined ? {} : { actor }),
  };
}

/** Each kind of ask's reader: what it holds read as that ask, or why it is not one. */
const ASK_READERS: Record<PersonRequest['of'], (text: string, step: string, n: number) => unknown> = {
  try: askIn,
  round: roundAskIn,
  gate: approvalIn,
  loop: acceptanceIn,
  base: mergeAskIn,
};

/** Why the text at an ask's name is no ask of its kind, read as the tick reads it: null where it reads as one. */
function strayOf(person: PersonRequest, text: string, step: string, n: number) {
  const read = ASK_READERS[person.of](text, step, n);
  return typeof read === 'string' ? read : null;
}

/** What the text at an ask's key holds, read by its kind's reader: an ask, a stray that reads as none, or nothing. */
const heldAs = (key: AskKey, text: string | undefined) => {
  const held: AskHeld = text === undefined ? 'none' : typeof ASK_READERS[key.of](text, key.step, key.n) === 'string' ? 'stray' : 'ask';
  return held;
};

/** `run` with the files kept that the approvals waiting among `waiting` accepted and that are over: `run` itself where none did. */
const filesKeptOf = (run: Run, waiting: readonly AskEntry[]) => {
  const steps = approvalsKept(run, spentApprovals({ ...run, approvals: approvalsIn(waiting).approvals }));
  return steps === run.steps ? run : { ...run, steps };
};

/** The names of the asks a run's record answers: tries, rounds, approvals and acceptances it spent, merges it took, and the void. */
function spentNames(
  run: Run,
  asks: readonly RetryAsk[],
  rounds: readonly RoundAsk[],
  voided: readonly (RetryAsk | RoundAsk)[],
  waiting: readonly AskEntry[],
) {
  return [
    ...[...new Set([...spentAsks(run, asks), ...voided.filter((a) => 'try' in a)])].map((a) =>
      askName({ of: 'try', step: a.step, n: a.try }),
    ),
    ...spentRoundAsks(
      run,
      rounds.filter((a) => !a.merge),
    ).map((a) => askName({ of: 'round', step: a.step, n: a.round })),
    ...spentApprovals({ ...run, approvals: approvalsIn(waiting).approvals }).map((a) => askName({ of: 'gate', step: a.step, n: a.try })),
    ...spentAcceptances(run).map((a) => askName({ of: 'loop', step: a.step, n: a.try })),
    ...[...new Set([...rounds, ...voided.filter((a): a is RoundAsk => !('try' in a))])].flatMap((a) =>
      a.merge && (voided.includes(a) || mergeSpent(run, a)) ? [askName({ of: 'base', step: a.merge.target, n: a.merge.try })] : [],
    ),
  ];
}

/**
 * `run` with each step's record that was written before `declared` was kept given it, where its closeout schema has not moved since
 * (`keptDeclared`), judged against the steps the run froze. A run whose frozen steps do not read is left as it is: the reader that
 * needs its steps says so. A run that owes nothing to them (`owesFrozenSteps`) is left as it is without reading them.
 * @param home The store's root folder, whose `frozen/` holds the steps.
 * @param run The run as its record reads.
 */
const keptSteps = (home: string, run: Run) => {
  if (run.stepsFiles === undefined || !owesFrozenSteps(Object.values(run.steps))) return run;
  try {
    return keptDeclared(run, frozenStepsAt(home, run.stepsFiles));
  } catch {
    return run;
  }
};

/** A run's row as a read selects it: its record's text and its markers' columns. */
type RunRead = {
  readonly name: string;
  readonly stamp_revision: number;
  readonly doc: string;
  readonly cancelled: string | null;
  readonly pruned: string | null;
  readonly hold: string | null;
  readonly unheld: string | null;
  readonly lifted: string | null;
  readonly assignee: string | null;
  readonly unassigned: string | null;
  readonly released: string | null;
  readonly labels: string | null;
  readonly duties: string | null;
  readonly letGo: string | null;
};

/** The columns a read of runs selects. */
const RUN_COLUMNS = `name, stamp_revision, doc, cancelled, pruned, hold, unheld, lifted, assignee, unassigned, released, labels, letGo, ${DUTIES_OF}`;

/** A run's markers as its row holds them, with the words said to its steps. */
const marksOfRow = (row: RunRead, said: readonly string[]) => {
  const marks: { -readonly [K in Exclude<keyof RunMarksOf, 'said' | 'duties'>]?: string } = {};
  for (const key of ['cancelled', 'pruned', 'hold', 'unheld', 'lifted', 'assignee', 'unassigned', 'released', 'labels', 'letGo'] as const) {
    const text = row[key];
    if (text !== null) marks[key] = text;
  }
  return { ...marks, said, duties: dutiesFrom(row.duties) } satisfies RunMarksOf;
};

/** The marks a run is composed with. */
type RunMarksOf = Parameters<typeof composedRun>[2];

/** The ids of `ids` cut into the chunks one query takes. */
const chunked = (ids: readonly string[]) => {
  const out: string[][] = [];
  for (let at = 0; at < ids.length; at += 400) out.push(ids.slice(at, at + 400));
  return out;
};

/** The run at `row` with its asks and markers, before the pause: undefined where its record cannot be read, which `said` says. */
const composedBare = (row: RunRead, asks: readonly AskRow[], words: readonly string[], said: (line: string) => void) =>
  Effect.gen(function* () {
    const run = yield* Effect.result(
      fromThrow(() =>
        composedRun(recordIn(row.name, row.doc, runKey(row.name), processTexts), waitingOf(row.name, asks), marksOfRow(row, words)),
      ),
    );
    if (run._tag === 'Success') return run.success;
    if (!(run.failure instanceof UnreadableRecord)) return yield* Effect.fail(run.failure);
    said(`left out: ${run.failure.message}`);
    return undefined;
  });

/** The run at `row` composed with its asks and its markers, and kept at the row's stamp: undefined where its record cannot be read. */
const composedOf = (
  ks: Keyspace,
  home: string,
  row: RunRead,
  asks: readonly AskRow[],
  words: readonly string[],
  said: (line: string) => void,
) =>
  Effect.gen(function* () {
    const run = yield* composedBare(row, asks, words, said);
    return run === undefined ? undefined : keepRun(ks, row.name, row.stamp_revision, yield* fromThrow(() => keptSteps(home, run)));
  });

/** Whether the program verifies what memory answers (`WF_VERIFY_REST` of the program's `StoreConfig`), false where it has none. */
const verifies = Effect.flatMap(Effect.serviceOption(StoreConfig), (config) =>
  Option.isNone(config) ? Effect.succeed(false) : fromThrow(() => config.value.verifyRest),
);

/** The stamp of the run `id`'s row, none where there is no row. */
const stampOf = (ks: Keyspace, id: string) =>
  Effect.map(
    ks.rows.all<{ readonly stamp: number }>("SELECT stamp_revision AS stamp FROM runs WHERE namespace = '' AND name = ?", [id]),
    (rows) => rows[0]?.stamp,
  );

/** The rows of the runs `ids`: each with its asks and its words, by the run's name. */
const rowsOfRuns = (ks: Keyspace, ids: readonly string[]) =>
  Effect.gen(function* () {
    const runs: RunRead[] = [];
    const asks = new Map<string, AskRow[]>();
    const said = new Map<string, string[]>();
    for (const part of chunked(ids)) {
      const marks = `(${part.map(() => '?').join(', ')})`;
      const params = part;
      runs.push(
        ...(yield* ks.rows.all<RunRead>(`SELECT ${RUN_COLUMNS} FROM runs WHERE namespace = '' AND name IN ${marks} ORDER BY name`, params)),
      );
      for (const r of yield* ks.rows.all<AskRow>(`SELECT run, name, spent, doc FROM run_asks WHERE run IN ${marks}`, params))
        asks.set(r.run, [...(asks.get(r.run) ?? []), r]);
      for (const r of yield* ks.rows.all<{ readonly run: string; readonly text: string }>(
        `SELECT run, text FROM run_said WHERE run IN ${marks} ORDER BY run, n`,
        params,
      ))
        said.set(r.run, [...(said.get(r.run) ?? []), r.text]);
    }
    return { runs, asks, said };
  });

/**
 * A page of the runs of the store `home`, each whole: one kept at its row's stamp handed back with no record read, one whose record
 * cannot be read said and left out. A run read for a page is not kept, so a walk of the store leaves none in memory.
 */
function pagedRuns(home: string, held: Held) {
  const method: Shape['runs']['page'] = (asked, said = sayOnce) =>
    Effect.gen(function* () {
      const ks = yield* held;
      if (ks === undefined) return { items: [] };
      const pause = yield* fromThrow(() => readPause(home));
      const verify = yield* verifies;
      const page = yield* RUNS.page<{ readonly name: string; readonly stamp: number }>(ks, 'name, stamp_revision AS stamp', asked);
      const there = new Map(page.items.map(({ name, stamp }) => [name, keptRun(ks, name, stamp, verify)]));
      const read = yield* rowsOfRuns(
        ks,
        page.items.map(({ name }) => name).filter((name) => there.get(name) === undefined),
      );
      for (const row of read.runs) {
        const run = yield* composedBare(row, read.asks.get(row.name) ?? [], read.said.get(row.name) ?? [], said);
        if (run !== undefined) there.set(row.name, yield* fromThrow(() => keptSteps(home, run)));
      }
      const items = page.items.flatMap(({ name }) => {
        const run = there.get(name);
        return run === undefined ? [] : [paused(home, run, pause)];
      });
      return { items, ...(page.next === undefined ? {} : { next: page.next }) };
    });
  return method;
}

/** The asks of the run `id` the keyspace read holds, none where there is no keyspace or `id` names no row of its own. */
const asksHeld = (held: Held, id: string) =>
  Effect.flatMap(held, (ks) => (ks === undefined || !ownKey(id) ? Effect.succeed([] as AskRow[]) : asksOf(ks, id)));

/** The row of the run `id` with its asks and its words, none where there is no row. */
const oneOf = (ks: Keyspace, id: string) =>
  Effect.map(rowsOfRuns(ks, [id]), (read) => {
    const row = read.runs[0];
    return row === undefined ? undefined : { row, asks: read.asks.get(id) ?? [], said: read.said.get(id) ?? [] };
  });

/** The run kept for `id` where its row still has the stamp it was kept at. */
const kept = (ks: Keyspace, id: string) =>
  Effect.gen(function* () {
    const stamp = yield* stampOf(ks, id);
    return keptRun(ks, id, stamp, yield* verifies);
  });

/** The Run door's reads of one run and of every run in `held`, the store's pause read in `home`. */
function runReads(home: string, held: Held) {
  const find: Shape['runs']['find'] = (id, said = sayOnce) =>
    Effect.gen(function* () {
      const ks = yield* held;
      if (ks === undefined || !ownKey(id)) return undefined;
      const pause = yield* fromThrow(() => readPause(home));
      const there = yield* kept(ks, id);
      if (there !== undefined) return paused(home, there, pause);
      const one = yield* oneOf(ks, id);
      const run = one === undefined ? undefined : yield* composedOf(ks, home, one.row, one.asks, one.said, said);
      return run === undefined ? undefined : paused(home, run, pause);
    });
  const reads: Pick<Shape['runs'], 'read' | 'find' | 'page' | 'exists' | 'taken' | 'fromCards' | 'claims'> = {
    read: (id) =>
      Effect.gen(function* () {
        const ks = yield* held;
        const there = ks === undefined || !ownKey(id) ? undefined : yield* kept(ks, id);
        if (there !== undefined) return yield* fromThrow(() => paused(home, there));
        const one = ks === undefined || !ownKey(id) ? undefined : yield* oneOf(ks, id);
        if (ks === undefined || one === undefined)
          return yield* new NotFound({ details: { kind: 'Run', name: id }, message: `no such run: ${id}  (try 'nemia get runs')` });
        const run = yield* fromThrow(() =>
          keepRun(
            ks,
            id,
            one.row.stamp_revision,
            keptSteps(
              home,
              composedRun(recordIn(id, one.row.doc, runKey(id), processTexts), waitingOf(id, one.asks), marksOfRow(one.row, one.said)),
            ),
          ),
        );
        return yield* fromThrow(() => paused(home, run));
      }),
    find,
    fromCards: (cards) =>
      Effect.gen(function* () {
        const ks = yield* held;
        if (ks === undefined) return [];
        const found: Run[] = [];
        for (const card of cards) {
          const claim = yield* claimRowOf(ks, card);
          const id = claim?.run;
          const run = id === undefined || !ownKey(id) ? undefined : yield* find(id as RunId);
          if (run?.from?.inbox === card) found.push(run);
        }
        return found;
      }),
    page: pagedRuns(home, held),
    claims: claimsHeld(held),
    exists: (id) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined || !ownKey(id) ? Effect.succeed(false) : Effect.map(runRow(ks, id), (row) => row !== undefined),
      ),
    taken: (id) =>
      Effect.gen(function* () {
        const ks = yield* held;
        if (ks !== undefined && ownKey(id)) {
          const [there] = yield* ks.rows.all<{ readonly one: number }>(
            `SELECT 1 AS one WHERE EXISTS (SELECT 1 FROM runs WHERE namespace = '' AND name = ?)
              OR EXISTS (SELECT 1 FROM run_asks WHERE run = ?) OR EXISTS (SELECT 1 FROM run_said WHERE run = ?)
              OR EXISTS (SELECT 1 FROM run_children WHERE parent = ?)
              OR EXISTS (SELECT 1 FROM run_forgetting WHERE namespace = '' AND name = ?)`,
            [id, id, id, id, id],
          );
          if (there !== undefined || (yield* productsHoldName(ks, id))) return true;
        }
        return yield* fromThrow(() => ownKey(id) && runFolderThere(home, id));
      }),
  };
  return { ...reads, ...runListsOf(held), ...runPagesOf(held) };
}

/**
 * A new run's row, the duties it froze, what is told of its events and its card's claim written in one transaction, each taken already said
 * as its refusal: a card's claim that a run holds refuses (`cardStartedTwice`), and one a card node released is taken over
 * (`claimOnStart`); an id files of a deleted run are kept under, and a factory being deleted, refuse; a node that started a run already
 * refuses another (`childStartedTwice`), the claim it holds a row of `run_children`.
 */
function createdRun(open: Opened) {
  const method: Shape['runs']['create'] = (run) =>
    Effect.gen(function* () {
      const ks = yield* open;
      const card = run.from?.inbox;
      const by = run.startedBy;
      yield* ks
        .within((tx) =>
          Effect.gen(function* () {
            if ((yield* runRow(tx, run.id)) !== undefined) return yield* Effect.fail(runTaken(run.id));
            if (yield* productsHoldName(tx, run.id)) return yield* Effect.fail(nameKept(run.id));
            if (run.factory !== undefined && (yield* factoryIsDeleted(tx, run.factory)))
              return yield* Effect.fail(factoryGoing(run.factory));
            const place = by === undefined ? undefined : { parent: by.run, node: by.node, part: by.part ?? '' };
            if (place !== undefined) {
              const [held] = yield* tx.rows.all<{ readonly child: string }>(
                'SELECT child FROM run_children WHERE parent = ? AND node = ? AND part = ?',
                [place.parent, place.node, place.part],
              );
              if (held !== undefined) return yield* Effect.fail(childStartedTwice(place.parent, place.node, held.child, by?.part));
            }
            const there = card === undefined ? undefined : yield* claimRowOf(tx, card);
            if (card !== undefined) {
              const step = claimOnStart(there ?? null);
              if (step === 'refused') return yield* Effect.fail(cardStartedTwice(card, there?.run ?? 'another run'));
            }
            const made = pointing({ doc: recordValue(run) }, run);
            yield* runPut(tx, run.id, 'record', { ...runRowColumns(run, made.doc) }, made.points);
            yield* dutiesMadeIn(tx, run.id, run.duties ?? []);
            yield* eventsMadeIn(tx, run.id);
            if (card !== undefined) yield* claimPut(tx, card, { run: run.id, released: false }, there !== undefined);
            if (place !== undefined) {
              yield* tx.rows.run('INSERT INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)', [
                place.parent,
                place.node,
                place.part,
                run.id,
              ]);
              yield* runPutIfThere(tx, place.parent, 'child');
            }
          }),
        )
        .pipe(
          Effect.catchTag('KeyRefused', (err) =>
            err.refusal === 'exists' && err.key === runKey(run.id) ? Effect.fail(runTaken(run.id)) : Effect.fail(raced(err)),
          ),
        );
    });
  return method;
}

/** The names of the parts of a run, the run's own: what `forget` answers for the parts it removed. */
const namesOfParts = (id: string, asks: readonly AskRow[], marks: readonly string[], words: number, started: readonly string[]) => [
  ...asks.map((a) => (a.spent === 0 ? askNamed(id, a.name) : spentAskNamed(id, a.name))).sort(),
  ...[
    ...marks.map((m) => runPartNamed(id, m)),
    ...Array.from({ length: words }, (_, k) => runPartNamed(id, `said/${k + 1}`)),
    ...started,
  ].sort(),
];

/** The run's row removed with its claim, its asks and its markers in one transaction of `ks`, answering the name of each row removed. */
const forgottenRows = (ks: Keyspace, id: string, fate: ProductsFate) =>
  racedOn(
    ks.within((tx) =>
      Effect.gen(function* () {
        const removed: string[] = [];
        const [row] = yield* tx.rows.all<{ readonly card: string | null; readonly parent: string | null } & Record<string, string | null>>(
          "SELECT card, parent, cancelled, pruned, hold, unheld, lifted, assignee, unassigned, refresh, released, labels FROM runs WHERE namespace = '' AND name = ?",
          [id],
        );
        const card = row?.card ?? undefined;
        const claim = card === undefined ? undefined : yield* claimRowOf(tx, card);
        const [place] = yield* tx.rows.all<{ readonly parent: string; readonly node: string; readonly part: string }>(
          'SELECT parent, node, part FROM run_children WHERE child = ?',
          [id],
        );
        const asks = yield* asksOf(tx, id);
        const [words] = yield* tx.rows.all<{ readonly n: number }>('SELECT COUNT(*) AS n FROM run_said WHERE run = ?', [id]);
        const children = yield* tx.rows.all<{ readonly node: string; readonly part: string }>(
          'SELECT node, part FROM run_children WHERE parent = ? ORDER BY node, part',
          [id],
        );
        const marks = row === undefined ? [] : RUN_MARKERS.filter((m) => row[m] !== null && row[m] !== undefined);
        if (row !== undefined) removed.push(runNamed(id));
        if (place !== undefined) removed.push(childClaimNamed(place.parent, place.node, place.part === '' ? undefined : place.part));
        if (card !== undefined && claim !== undefined && claim.run === id) removed.push(cardClaimNamed(card));
        removed.push(
          ...namesOfParts(
            id,
            asks,
            marks,
            words?.n ?? 0,
            children.map((c) => childClaimNamed(id, c.node, c.part === '' ? undefined : c.part)),
          ),
        );
        if (card !== undefined && claim !== undefined && claim.run === id)
          yield* tx.put('card_claims', { verb: 'delete', namespace: '', name: card, expected: null, columns: {}, files: [] });
        yield* runRemoved(tx, id);
        yield* triesForgotten(tx, id);
        yield* productsForgotten(tx, id, fate);
        if (place !== undefined) yield* runPutIfThere(tx, place.parent, 'child');
        return removed;
      }),
    ),
  );

/** What `run` writes as its record: its cancellation left out where a person's marker holds it, as it is composed on read. */
const bareValue = (run: Run, cancelled: boolean) => {
  if (!cancelled) return recordValue(run);
  const { cancelledAt: _, cancelledBy: __, ...bare } = run;
  return recordValue(bare);
};

/** Remove a run's own directory but the files `kept` of it: answers each path removed from the store's root. */
const removeRunFiles = (home: string, id: string, kept: Effect.Success<ReturnType<typeof productsHeldOf>>) =>
  runFolderRemoved(home, id, kept).map((at) => `${path.relative(home, at)}${at.endsWith('/') ? '/' : ''}`);

/** The Run door's writes of a run's record in `open`, and its removal from `held` with its markers, and its own directory in `home`. */
function runWrites(home: string, open: Opened, held: Held) {
  const writes: Pick<Shape['runs'], 'create' | 'release' | 'rewrite' | 'settle' | 'forget' | 'close'> = {
    close: (id, stamp) =>
      Effect.flatMap(open, (ks) =>
        racedOn(
          ks.within((tx) =>
            Effect.gen(function* () {
              yield* tx.rows.run("UPDATE runs SET open = 0 WHERE namespace = '' AND name = ? AND stamp_revision = ?", [id, Number(stamp)]);
              const [changed] = yield* tx.rows.all<{ readonly n: number }>('SELECT changes() AS n');
              return (changed?.n ?? 0) > 0;
            }),
          ),
        ),
      ),
    create: createdRun(open),
    release: releasedClaim(open),
    rewrite: (run) =>
      Effect.flatMap(open, (ks) =>
        racedOn(
          ks.within((tx) =>
            Effect.gen(function* () {
              const [row] = yield* tx.rows.all<{ readonly cancelled: string | null }>(
                "SELECT cancelled FROM runs WHERE namespace = '' AND name = ?",
                [id(run)],
              );
              if (row === undefined) return false;
              const made = pointing({ doc: bareValue(run, row.cancelled !== null) }, run);
              yield* runPut(tx, run.id, 'record', runRowColumns(run, made.doc), made.points);
              yield* triesFiled(tx, run);
              return true;
            }),
          ),
        ),
      ),
    settle: (judged, spent) =>
      Effect.flatMap(open, (ks) =>
        racedOn(
          ks.within((tx) =>
            Effect.gen(function* () {
              const [row] = yield* tx.rows.all<{ readonly cancelled: string | null; readonly doc: string; readonly open: number }>(
                "SELECT cancelled, doc, open FROM runs WHERE namespace = '' AND name = ?",
                [judged.id],
              );
              if (row === undefined) return false;
              const waiting = waitingOf(judged.id, yield* asksOf(tx, judged.id));
              const run = filesKeptOf(judged, waiting);
              const made = spent.write || run !== judged ? pointing({ doc: bareValue(run, row.cancelled !== null) }, run) : undefined;
              const moved = made !== undefined && !(row.open === 1 && row.doc === made.doc);
              if (moved) {
                yield* runPut(tx, run.id, 'record', runRowColumns(run, made.doc), made.points);
                yield* triesFiled(tx, run);
              }
              if (spent.rows !== undefined) {
                yield* triesSettled(tx, run.id, spent.rows);
                if (!moved && spent.rows.tries.length + spent.rows.checks.length > 0) yield* runPut(tx, run.id, 'products', {});
              }
              yield* asksSetAside(tx, run.id, spentNames(run, spent.asks, spent.rounds, spent.voided ?? [], waiting));
              return true;
            }),
          ),
        ),
      ),
    forget: (id, fate = 'delete') =>
      Effect.gen(function* () {
        const ks = yield* held;
        const keys = ks === undefined ? [] : yield* forgottenRows(ks, id, fate);
        const kept = ks === undefined ? [] : yield* productsHeldOf(ks, id);
        return [...keys, ...(yield* fromThrow(() => removeRunFiles(home, id, kept)))];
      }),
  };
  return writes;
}

const id = (run: Run) => run.id;

/**
 * A person's ask written at its name in `open`, the run's pruned mark taken back with it where it says so; an ask already there answered
 * with why it is no ask of its kind, if it is not. One that takes no mark back is not written where the run carries one now, read in the
 * same transaction: the mark was put after the verb read the run, and no pass honours an ask under it. One judged at a stamp is not
 * written once the run has moved from it, read there too: what it was judged on, a step waiting at its gate, may be over.
 */
function askWrittenBy(open: Opened) {
  const method: Shape['asks']['write'] = (id, person) =>
    Effect.gen(function* () {
      const ks = yield* open;
      const [step, n] =
        person.of === 'base'
          ? [person.ask.merge.target, person.ask.merge.try]
          : [person.ask.step, 'round' in person.ask ? person.ask.round : person.ask.try];
      const name = askName({ of: person.of, step, n });
      const key = askNamed(id, name);
      return yield* racedOn(
        ks.within((tx) =>
          Effect.gen(function* () {
            const [there] = yield* tx.rows.all<{ readonly doc: string }>(
              'SELECT doc FROM run_asks WHERE run = ? AND spent = 0 AND name = ?',
              [id, name],
            );
            if (there === undefined && !person.unprune && (yield* pruneStandsIn(tx, id)))
              return { written: false, where: key, stray: null, pruned: true } satisfies AskWritten;
            if (there === undefined && person.stamp !== undefined && !(yield* standsAt(tx, id, person.stamp)))
              return { written: false, where: key, stray: null, moved: true } satisfies AskWritten;
            if (there === undefined && person.continues !== undefined && (yield* letGoIn(tx, id, person.continues)))
              return { written: false, where: key, stray: null, letGo: true } satisfies AskWritten;
            const hold = person.of === 'gate' && there === undefined ? person.hold : undefined;
            if (hold !== undefined && (yield* holdPutIn(tx, id, hold, person.unprune)) === null)
              return { written: false, where: key, stray: null, unheld: true } satisfies AskWritten;
            if (yield* askWritten(tx, id, name, JSON.stringify(askHeld(person)), false)) {
              if (person.unprune) yield* prunedPutIn(tx, id, undefined);
              return { written: true, where: key } satisfies AskWritten;
            }
            const stray = there === undefined ? null : strayOf(person, there.doc, step, n);
            return { written: false, where: key, stray } satisfies AskWritten;
          }),
        ),
      );
    });
  return method;
}

/** The Run door's asks: read from `held`, written, taken back and routed in `open`. */
function askMethods(open: Opened, held: Held) {
  const docOf = (tx: Pick<Keyspace, 'rows'>, id: string, name: string) =>
    Effect.map(
      tx.rows.all<{ readonly doc: string }>('SELECT doc FROM run_asks WHERE run = ? AND spent = 0 AND name = ?', [id, name]),
      (rows) => rows[0]?.doc,
    );
  const asks: Shape['asks'] = {
    read: (id) => asksCounted(Effect.map(asksHeld(held, id), (rows) => allAsksIn(waitingOf(id, rows)))),
    answers: (id) => asksCounted(Effect.map(asksHeld(held, id), (rows) => answersIn(allOf(id, rows)))),
    write: askWrittenBy(open),
    where: (id, key) => Effect.succeed(askNamed(id, askName(key))),
    held: (id, key) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined || !ownKey(id)
          ? Effect.succeed<AskHeld>('none')
          : Effect.map(docOf(ks, id, askName(key)), (at) => heldAs(key, at)),
      ),
    takeBack: (id, key, takenBack) =>
      Effect.flatMap(open, (ks) =>
        racedOn(
          ks.within((tx) =>
            Effect.gen(function* () {
              const name = askName(key);
              const at = yield* docOf(tx, id, name);
              if (at === undefined) return null;
              const stray = heldAs(key, at) === 'stray';
              const read = heldText(at);
              const said = 'read' in read && read.read !== null && typeof read.read === 'object' ? read.read : undefined;
              const [done] = yield* asksSetAside(tx, id, [name], () =>
                JSON.stringify(stray || said === undefined ? { stray: at, takenBack } : { ...said, takenBack }),
              );
              if (done === undefined) return null;
              if (key.of === 'gate') yield* approvalHoldOffIn(tx, id, { step: key.step, try: key.n }, takenBack.actor);
              return { where: spentAskNamed(id, done), stray };
            }),
          ),
        ),
      ),
    condition: (id, written) =>
      Effect.flatMap(open, (ks) => {
        const name = conditionAsk(written.step, written.try, written.name);
        return racedOn(
          ks.within((tx) =>
            Effect.gen(function* () {
              const there = yield* docOf(tx, id, name);
              const before = there === undefined ? undefined : personConditions([name], () => heldText(there))[0];
              const kept = before !== undefined && before.status === written.status ? before.transitionedAt : written.at;
              const whole = { ...written, transitionedAt: kept };
              yield* askWritten(tx, id, name, JSON.stringify(whole), true);
              return whole;
            }),
          ),
        );
      }),
    route: (id, step, n, route) =>
      Effect.flatMap(open, (ks) =>
        racedOn(ks.within((tx) => askWritten(tx, id, routeAsk(step, n), JSON.stringify(route), true))).pipe(
          Effect.as(askNamed(id, routeAsk(step, n))),
        ),
      ),
  };
  return asks;
}

/**
 * The run store over the keyspace `open` opens at the store's root `home`: the Run door's layer, each method an Effect. `held` is the
 * keyspace
 * a read reads, undefined where the store has none and nothing to import, so a read makes no file.
 * @param home The store's root folder, where the pause and a run's files directory are.
 * @param open The keyspace a write writes, opened and its files imported and moved.
 * @param held The keyspace a read reads, or undefined where there is none.
 */
export function runRecords(home: string, open: Opened, held: Held) {
  const { holds, released, assignees, said, labels, refresh, forgetting, duties, events, products, ...markers } = markerMethods(
    home,
    open,
    held,
  );
  return {
    runs: { ...runReads(home, held), ...runWrites(home, open, held), ...markers },
    asks: askMethods(open, held),
    holds,
    released,
    assignees,
    said,
    labels,
    refresh,
    forgetting,
    duties,
    events,
    products,
  } satisfies Shape;
}

/**
 * The keyspace of the store `home` the Run door's writes write: its file, opened and migrated.
 * @param home The store's root folder.
 */
export const markedKeyspace = (home: string) => keyspaceAt(keyspaceFile(home));

/**
 * The keyspace of the store `home` a read reads: undefined where the store has no keyspace file, so a read makes no file.
 * @param home The store's root folder.
 */
export const markedKeyspaceHeld = (home: string) =>
  Effect.suspend(() => (fileReads.existsSync(keyspaceFile(home)) ? markedKeyspace(home) : Effect.succeed(undefined)));
