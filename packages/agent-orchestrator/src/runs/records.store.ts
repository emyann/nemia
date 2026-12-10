/**
 * The Run door's rows (`runs`, `run_asks`, `run_said`, `run_children`, `card_claims`, `run_forgetting`, `labels`) in the keyspace
 * (`src/keyspace/keyspace.store.ts`): a run's record, the claim it holds on the card it was started from and a person's asks of it, each
 * written with the run's row. What belongs together is one transaction: a run and its claim (`create`); the pass's record and the asks it
 * answers (`settle`); a run's removal with its claim and asks and markers (`forget`); an approval taken back (`takeBack`). A person's
 * markers beside a run (its cancellation, pruning, hold, labels, a refresh ask) are columns of its row, what was said before a step was
 * filed rows of `run_said` (`marks.store.ts`), each guarded write one transaction asking the marks' machine (`runMarkMove`), composed
 * onto each run read; `nemia delete runs`'s marker is a row of `run_forgetting`, since it outlives the run's row. What a write moves of the
 * row's stamp is `runWriteMoves`' (`run-row.ts`).
 *
 * A store kept before its runs were records has its run files, ask files and claims imported the first time a process opens it
 * (`runsImported`, `runKeyspace`): each run's in one transaction, a key already held never written over, every file read then moved
 * aside under `<root>/imported/`, never deleted; and a store kept before the tables has its run records moved into them at each open until
 * Kine holds none (`runsMoved`, `moved.store.ts`). Level-triggered: an import or a move cut short by a crash is taken up by the next open.
 * The markers' files are imported by their own kind (`RUN_MARK_FILES`), taken up on each open after the run files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Option, Schema, Semaphore } from 'effect';
import { KeyRefused } from '../keyspace/keyspace.store.ts';
import { fromThrow, type DoorOf } from '../door/door.store.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING, type Keyspace } from '../keyspace/keyspace.store.ts';
import { mergeSpent } from '../merge/merge.ts';
import { readPause } from '../pause/pause.store.ts';
import { Conflict, Invalid, Missing, type Refusal } from '../refusal/refusal.ts';
import { spentAsks, type RetryAsk } from '../retry/index.ts';
import { spentRoundAsks } from '../round/round.ts';
import { routeAsk } from '../route/index.ts';
import { conditionAsk, personConditions } from '../condition/condition.ts';
import { spentAcceptances, type RoundAsk } from '../status/status.ts';
import { spentApprovals } from '../wait-point/wait-point.ts';
import { paused } from '../record/files.store.ts';
import { create, markerMethods, ownKey, raced, racedOn, RUN_MARK_FILES, type Held, type Opened } from './marks.store.ts';
import { kindKeyspace, kindKeyspaceHeld } from '../keyspace/import.store.ts';
import {
  acceptanceIn,
  answersIn,
  askIn,
  asksCounted,
  roundAskIn,
  approvalIn,
  approvalsIn,
  asksIn,
  composedRun,
  heldText,
  readAs,
  recordIn,
  recordValue,
  lstatOf,
  runsDir,
  sayOnce,
  UnreadableRecord,
  When,
  type AskEntry,
} from '../record/record.store.ts';
import { SHARED_TEXT_CHARS, sharedTexts } from '../shared-text/shared-text.ts';
import type { AskKey, AskWritten, PersonRequest, Run, RunStore } from '../record/record.ts';
import type { AskHeld } from '../../contracts/ask-take-back.contract.ts';
import { claimOnStart } from '../inbox/index.ts';
import { cardIn, claimedBy, claimsHeld, releasedClaim } from './claims.store.ts';
import type { RunId } from '../record/record.model.ts';
import {
  ASK_WORDS,
  askDoneKey,
  askKey,
  askKeyOf,
  askName,
  asksPrefix,
  ASKS_PREFIX,
  claimKey,
  runKey,
  runStatsKey,
  runMarksPrefix,
  childClaimKey,
  runForgettingKey,
  saidKey,
  runMarkKey,
  RUN_MARKERS,
} from './run-keys.ts';
import { runsMoved } from './moved.store.ts';
import { askWritten, asksOf, asksSetAside, runPut, runPutIfThere, runRemoved, runRow, type AskRow } from './rows.store.ts';
import { runRowColumns } from './run-row.ts';
import { claimPut, claimRowOf } from './claims.store.ts';
import { pointing } from '../frozen/frozen-keys.ts';
import { frozenStepsAt } from '../frozen/steps.store.ts';
import { stepsConverted } from '../frozen/steps-converted.store.ts';
import { runFilesOf, startedDir, type Planted } from './run-files.store.ts';
import { keptDeclared } from '../pinned/pinned.ts';

/** The Run door's shape: each method of the run store answering an Effect, a run's id taken as `RunId`. */
type Shape = DoorOf<RunStore, RunId>;

/**
 * A record already at the id of a new run, as a refusal.
 * @param id The id of the new run.
 */
export const runTaken = (id: string) =>
  new Conflict({ message: `run ${id} already exists: start it under a new id, or forget the one there with nemia delete runs/${id}` });

/**
 * A run from a card another run from it stands for, as a refusal: one run per card, held by the card's claim.
 * @param card The card the new run is started from.
 * @param run The id of the run already started from it.
 */
export const cardStartedTwice = (card: string, run: string) =>
  new Conflict({
    message: `card ${card} was started already as run ${run}: read it with nemia get runs/${run}, or forget it with nemia delete runs/${run} and start the card again`,
  }) satisfies Conflict;

/**
 * A workflow node's run started twice, as a refusal: one run per node of a run, or per part of its list, held by the node's claim.
 * @param parent The id of the run the node is in.
 * @param node The workflow node's name.
 * @param run The id of the run the node started already.
 * @param part The name of the part the run was started for; absent for a node that starts one run.
 */
export const childStartedTwice = (parent: string, node: string, run: string, part?: string) =>
  new Conflict({
    message: `the node ${node}${part === undefined ? '' : ` of its part ${part}`} of run ${parent} started run ${run} already: read it with nemia get runs/${run}, or forget it with nemia delete runs/${run}`,
  }) satisfies Conflict;

const startedByIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ startedBy: Schema.Struct({ run: Schema.String, node: Schema.String, part: Schema.optional(Schema.String) }) }),
  ),
);


/** The waiting asks among a run's rows, each named as it is and found where a person finds it. */
const waitingOf = (id: string, rows: readonly AskRow[]) =>
  rows.filter((r) => r.spent === 0).map((r) => ({ name: r.name, text: r.doc, where: askKeyOf(id, r.name) }) satisfies AskEntry);

/** Each of a run's asks, waiting and spent, named from its prefix (`done/<name>` for a spent one). */
const allOf = (id: string, rows: readonly AskRow[]) =>
  rows
    .map((r) =>
      r.spent === 0
        ? ({ name: r.name, text: r.doc, where: askKeyOf(id, r.name) } satisfies AskEntry)
        : ({ name: `done/${r.name}`, text: r.doc, where: askDoneKey(id, r.name) } satisfies AskEntry),
    )
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

const MergeAskSchema = Schema.StructWithRest(
  Schema.Struct({
    loop: Schema.NonEmptyString,
    round: Schema.Int,
    onto: Schema.NonEmptyString,
    sha: Schema.NonEmptyString,
    at: When,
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
  const { loop, round, onto, sha, at } = read.read;
  return { step: loop, round, at, merge: { target: step, try: n, onto, sha } } satisfies RoundAsk | string;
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

/** What an ask holds, by its kind: the ask as its verb gave it, but a merge's, which holds its loop, round, base, commit and time. */
function askHeld(person: PersonRequest) {
  if (person.of !== 'base') return person.ask;
  const { step, round, at, merge } = person.ask;
  return { loop: step, round, onto: merge.onto, sha: merge.sha, at };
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

/** The names of the asks a run's record answers: tries, rounds, approvals and acceptances it spent, merges it took, and the void. */
function spentNames(
  run: Run,
  asks: readonly RetryAsk[],
  rounds: readonly RoundAsk[],
  voided: readonly RetryAsk[],
  waiting: readonly AskEntry[],
) {
  return [
    ...[...new Set([...spentAsks(run, asks), ...voided])].map((a) => askName({ of: 'try', step: a.step, n: a.try })),
    ...spentRoundAsks(
      run,
      rounds.filter((a) => !a.merge),
    ).map((a) => askName({ of: 'round', step: a.step, n: a.round })),
    ...spentApprovals({ ...run, approvals: approvalsIn(waiting).approvals }).map((a) => askName({ of: 'gate', step: a.step, n: a.try })),
    ...spentAcceptances(run).map((a) => askName({ of: 'loop', step: a.step, n: a.try })),
    ...rounds.flatMap((a) => (a.merge && mergeSpent(run, a) ? [askName({ of: 'base', step: a.merge.target, n: a.merge.try })] : [])),
  ];
}

/**
 * The run a memo kept, noted in `given` by identity: listed as given, labels and all, since its stamp still holds, and the very run is
 * handed back (`keptOf`).
 */
function givenOf(given: Set<Run>, run: Run | undefined) {
  if (run) given.add(run);
  return run;
}

/**
 * The Run door's table of long texts its records share (`sharedTexts`): one for the process, holding no run. Content-keyed and bounded, it
 * answers equal strings whichever door asks, so a table per door would only keep a second copy of each text.
 */
const sharedRecordTexts = sharedTexts(SHARED_TEXT_CHARS);

/**
 * `run` with each step's record that was written before `declared` was kept given it, where its closeout schema has not moved since
 * (`keptDeclared`), judged against the steps the run froze. A run whose frozen steps do not read is left as it is: the reader that
 * needs its steps says so.
 * @param home The store's root folder, whose `frozen/` holds the steps.
 * @param run The run as its record reads.
 */
const keptSteps = (home: string, run: Run) => {
  if (run.stepsFiles === undefined) return run;
  try {
    return keptDeclared(run, frozenStepsAt(home, run.stepsFiles));
  } catch {
    return run;
  }
};


/** A run's row as a read selects it: its record's text and its markers' columns. */
type RunRead = {
  readonly name: string;
  readonly doc: string;
  readonly cancelled: string | null;
  readonly pruned: string | null;
  readonly hold: string | null;
  readonly unheld: string | null;
  readonly assignee: string | null;
  readonly unassigned: string | null;
  readonly released: string | null;
  readonly labels: string | null;
};

/** The columns a read of runs selects. */
const RUN_COLUMNS = 'name, doc, cancelled, pruned, hold, unheld, assignee, unassigned, released, labels';

/** A run's markers as its row holds them, with the words said to its steps. */
const marksOfRow = (row: RunRead, said: readonly string[]) => {
  const marks: { -readonly [K in Exclude<keyof RunMarksOf, 'said'>]?: string } = {};
  for (const key of ['cancelled', 'pruned', 'hold', 'unheld', 'assignee', 'unassigned', 'released', 'labels'] as const) {
    const text = row[key];
    if (text !== null) marks[key] = text;
  }
  return { ...marks, said } satisfies RunMarksOf;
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
      fromThrow(() => composedRun(recordIn(row.name, row.doc, runKey(row.name), sharedRecordTexts), waitingOf(row.name, asks), marksOfRow(row, words))),
    );
    if (run._tag === 'Success') return run.success;
    if (!(run.failure instanceof UnreadableRecord)) return yield* Effect.fail(run.failure);
    said(`left out: ${run.failure.message}`);
    return undefined;
  });

/** The run at `row` composed with its asks, its markers and the pause: undefined where its record cannot be read. */
const composedOf = (
  home: string,
  row: RunRead,
  asks: readonly AskRow[],
  words: readonly string[],
  said: (line: string) => void,
  pause: ReturnType<typeof readPause>,
) =>
  Effect.gen(function* () {
    const run = yield* composedBare(row, asks, words, said);
    return run === undefined ? undefined : yield* fromThrow(() => paused(home, keptSteps(home, run), pause));
  });

/** The rows of the runs `ids` (every run's where none are given): each with its asks and its words, by the run's name. */
const rowsOfRuns = (ks: Keyspace, ids: readonly string[] | undefined) =>
  Effect.gen(function* () {
    const runs: RunRead[] = [];
    const asks = new Map<string, AskRow[]>();
    const said = new Map<string, string[]>();
    for (const part of ids === undefined ? [undefined] : chunked(ids)) {
      const marks = part === undefined ? '' : `(${part.map(() => '?').join(', ')})`;
      const params = part ?? [];
      runs.push(...(yield* ks.rows.all<RunRead>(`SELECT ${RUN_COLUMNS} FROM runs${part === undefined ? '' : ` WHERE name IN ${marks}`} ORDER BY name`, params)));
      for (const r of yield* ks.rows.all<AskRow>(`SELECT run, name, spent, doc FROM run_asks${part === undefined ? '' : ` WHERE run IN ${marks}`}`, params))
        asks.set(r.run, [...(asks.get(r.run) ?? []), r]);
      for (const r of yield* ks.rows.all<{ readonly run: string; readonly text: string }>(
        `SELECT run, text FROM run_said${part === undefined ? '' : ` WHERE run IN ${marks}`} ORDER BY run, n`,
        params,
      ))
        said.set(r.run, [...(said.get(r.run) ?? []), r.text]);
    }
    return { runs, asks, said };
  });

/** Every run of the store `home`, a run a memo kept (`kept`) taken as kept, one whose record cannot be read said and left out. */
function listedRuns(home: string, held: Held) {
  const method: Shape['runs']['list'] = (said = sayOnce, kept) =>
    Effect.gen(function* () {
      const ks = yield* held;
      if (ks === undefined) return [];
      const pause = yield* fromThrow(() => readPause(home));
      const given = new Set<Run>();
      const ids = (yield* ks.rows.all<{ readonly name: string }>('SELECT name FROM runs ORDER BY name')).map((row) => row.name);
      const due = ids.filter((id) => givenOf(given, kept?.(id)) === undefined);
      const read = yield* rowsOfRuns(ks, due.length === ids.length ? undefined : due);
      const out: Run[] = [...given].map((run) => paused(home, run, pause));
      for (const row of read.runs) {
        const run = yield* composedOf(home, row, read.asks.get(row.name) ?? [], read.said.get(row.name) ?? [], said, pause);
        if (run !== undefined) out.push(run);
      }
      return out.sort((a, b) => a.id.localeCompare(b.id));
    });
  return method;
}

/** The asks of the run `id` the keyspace read holds, none where there is no keyspace or `id` names no row of its own. */
const asksHeld = (held: Held, id: string) =>
  Effect.flatMap(held, (ks) => (ks === undefined || !ownKey(id) ? Effect.succeed([] as AskRow[]) : asksOf(ks, id)));

/** The Run door's reads of one run and of every run in `held`, the store's pause read in `home`. */
function runReads(home: string, held: Held) {
  const oneOf = (id: string) =>
    Effect.flatMap(held, (ks) =>
      ks === undefined || !ownKey(id)
        ? Effect.succeed(undefined)
        : Effect.map(rowsOfRuns(ks, [id]), (read) => {
            const row = read.runs[0];
            return row === undefined ? undefined : { row, asks: read.asks.get(id) ?? [], said: read.said.get(id) ?? [] };
          }),
    );
  const find: Shape['runs']['find'] = (id, said = sayOnce) =>
    Effect.gen(function* () {
      const pause = yield* fromThrow(() => readPause(home));
      const one = yield* oneOf(id);
      return one === undefined ? undefined : yield* composedOf(home, one.row, one.asks, one.said, said, pause);
    });
  const reads: Pick<Shape['runs'], 'read' | 'find' | 'list' | 'exists' | 'taken' | 'ids' | 'stamp' | 'stamps' | 'opened' | 'fromCards' | 'claims'> = {
    stamp: (id, options) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(undefined)
          : Effect.map(
              ks.rows.all<{ readonly stamp: number }>(
                `SELECT ${options?.facts === true ? 'facts_revision' : 'stamp_revision'} AS stamp FROM runs WHERE namespace = '' AND name = ?`,
                [id],
              ),
              (rows) => (rows[0] === undefined ? undefined : String(rows[0].stamp)),
            ),
      ),
    stamps: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(new Map<string, string>())
          : Effect.map(
              ks.rows.all<{ readonly name: string; readonly stamp: number }>('SELECT name, stamp_revision AS stamp FROM runs'),
              (rows) => new Map(rows.map((row) => [row.name, String(row.stamp)])),
            ),
      ),
    opened: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>('SELECT name FROM runs WHERE open = 1 ORDER BY name'), (rows) =>
              rows.map((row) => row.name),
            ),
      ),
    read: (id) =>
      Effect.gen(function* () {
        const one = yield* oneOf(id);
        if (one === undefined) return yield* new Missing({ message: `no such run: ${id}  (try 'nemia get runs')` });
        const run = yield* fromThrow(() =>
          keptSteps(
            home,
            composedRun(recordIn(id, one.row.doc, runKey(id), sharedRecordTexts), waitingOf(id, one.asks), marksOfRow(one.row, one.said)),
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
    list: listedRuns(home, held),
    claims: claimsHeld(held),
    exists: (id) =>
      Effect.flatMap(held, (ks) => (ks === undefined || !ownKey(id) ? Effect.succeed(false) : Effect.map(runRow(ks, id), (row) => row !== undefined))),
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
          if (there !== undefined) return true;
        }
        return yield* fromThrow(() => ownKey(id) && fs.existsSync(path.join(runsDir(home), id)));
      }),
    ids: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>('SELECT name FROM runs ORDER BY name'), (rows) => rows.map((row) => row.name)),
      ),
  };
  return reads;
}

/**
 * A new run's row and its card's claim written in one transaction, each taken already said as its refusal: a card's claim that a run
 * holds refuses (`cardStartedTwice`), and one a card node released is taken over (`claimOnStart`); a node that started a run already
 * refuses another (`childStartedTwice`), the claim it holds a row of `run_children`.
 */
function createdRun(open: Opened) {
  const method: Shape['runs']['create'] = (run) =>
    Effect.gen(function* () {
      const ks = yield* open;
      const card = run.from?.inbox;
      const by = run.startedBy;
      yield* ks.within((tx) =>
        Effect.gen(function* () {
          if ((yield* runRow(tx, run.id)) !== undefined) return yield* Effect.fail(runTaken(run.id));
          const place = by === undefined ? undefined : { parent: by.run, node: by.node, part: by.part ?? '' };
          if (place !== undefined) {
            const [held] = yield* tx.rows.all<{ readonly child: string }>('SELECT child FROM run_children WHERE parent = ? AND node = ? AND part = ?', [
              place.parent,
              place.node,
              place.part,
            ]);
            if (held !== undefined) return yield* Effect.fail(childStartedTwice(place.parent, place.node, held.child, by?.part));
          }
          const there = card === undefined ? undefined : yield* claimRowOf(tx, card);
          if (card !== undefined) {
            const step = claimOnStart(there ?? null);
            if (step === 'refused') return yield* Effect.fail(cardStartedTwice(card, there?.run ?? 'another run'));
          }
          const made = pointing(
            { doc: recordValue(run) },
            run,
          );
          yield* runPut(tx, run.id, 'record', { ...runRowColumns(run, made.doc) }, made.points);
          if (card !== undefined) yield* claimPut(tx, card, { run: run.id, released: false }, there !== undefined);
          if (place !== undefined) {
            yield* tx.rows.run('INSERT INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)', [place.parent, place.node, place.part, run.id]);
            yield* runPutIfThere(tx, place.parent, 'child');
          }
        }),
      ).pipe(
        Effect.catchTag('KeyRefused', (err) =>
          err.refusal === 'exists' && err.key === runKey(run.id) ? Effect.fail(runTaken(run.id)) : Effect.fail(raced(err)),
        ),
      );
    });
  return method;
}

/** The places a person finds the parts of a run by, the run's own: what `forget` answers for the parts it removed. */
const namesOfParts = (id: string, asks: readonly AskRow[], marks: readonly string[], words: number, started: readonly string[]) => [
  ...asks.map((a) => (a.spent === 0 ? askKeyOf(id, a.name) : askDoneKey(id, a.name))).sort(),
  ...[...marks.map((m) => runMarkKey(id, m as (typeof RUN_MARKERS)[number])), ...Array.from({ length: words }, (_, k) => saidKey(id, k + 1)), ...started].sort(),
];

/** The run's row removed with its claim, its asks and its markers in one transaction of `ks`, answering the key each part is named by. */
const forgottenRows = (ks: Keyspace, id: string) =>
  racedOn(
    ks.within((tx) =>
      Effect.gen(function* () {
        const removed: string[] = [];
        const [row] = yield* tx.rows.all<{ readonly card: string | null; readonly parent: string | null } & Record<string, string | null>>(
          "SELECT card, parent, cancelled, pruned, hold, unheld, assignee, unassigned, refresh, released, labels FROM runs WHERE namespace = '' AND name = ?",
          [id],
        );
        const card = row?.card ?? undefined;
        const claim = card === undefined ? undefined : yield* claimRowOf(tx, card);
        const [place] = yield* tx.rows.all<{ readonly parent: string; readonly node: string; readonly part: string }>(
          'SELECT parent, node, part FROM run_children WHERE child = ?',
          [id],
        );
        const stats = yield* tx.get(runStatsKey(id));
        const asks = yield* asksOf(tx, id);
        const [words] = yield* tx.rows.all<{ readonly n: number }>('SELECT COUNT(*) AS n FROM run_said WHERE run = ?', [id]);
        const children = yield* tx.rows.all<{ readonly node: string; readonly part: string }>('SELECT node, part FROM run_children WHERE parent = ? ORDER BY node, part', [id]);
        const marks = row === undefined ? [] : RUN_MARKERS.filter((m) => row[m] !== null && row[m] !== undefined);
        if (stats !== undefined) {
          yield* tx.write(runStatsKey(id), { verb: 'delete', expected: null, value: '' });
          removed.push(runStatsKey(id));
        }
        if (row !== undefined) removed.push(runKey(id));
        if (place !== undefined) removed.push(childClaimKey(place.parent, place.node, place.part === '' ? undefined : place.part));
        if (card !== undefined && claim !== undefined && claim.run === id) removed.push(claimKey(card));
        removed.push(
          ...namesOfParts(
            id,
            asks,
            marks,
            words?.n ?? 0,
            children.map((c) => childClaimKey(id, c.node, c.part === '' ? undefined : c.part)),
          ),
        );
        if (card !== undefined && claim !== undefined && claim.run === id)
          yield* tx.put('card_claims', { verb: 'delete', namespace: '', name: card, expected: null, columns: {}, files: [] });
        yield* runRemoved(tx, id);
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

/** Remove a run's own directory, and a folder of words said that an import left empty: answers each path removed from the store's root. */
const removeRunFiles = (home: string, id: string) => {
  const removed: string[] = [];
  for (const at of [path.join(runsDir(home), `${id}.said`), path.join(runsDir(home), id)]) {
    const st = lstatOf(at);
    if (!st) continue;
    fs.rmSync(at, { recursive: true, force: true });
    if (at.endsWith(id)) removed.push(`${path.relative(home, at)}/`);
  }
  return removed;
};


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
              const [row] = yield* tx.rows.all<{ readonly cancelled: string | null }>("SELECT cancelled FROM runs WHERE namespace = '' AND name = ?", [id(run)]);
              if (row === undefined) return false;
              const made = pointing({ doc: bareValue(run, row.cancelled !== null) }, run);
              yield* runPut(tx, run.id, 'record', runRowColumns(run, made.doc), made.points);
              return true;
            }),
          ),
        ),
      ),
    settle: (run, spent) =>
      Effect.flatMap(open, (ks) =>
        racedOn(
          ks.within((tx) =>
            Effect.gen(function* () {
              const [row] = yield* tx.rows.all<{ readonly cancelled: string | null }>("SELECT cancelled FROM runs WHERE namespace = '' AND name = ?", [run.id]);
              if (row === undefined) return false;
              if (spent.write) {
                const made = pointing({ doc: bareValue(run, row.cancelled !== null) }, run);
                yield* runPut(tx, run.id, 'record', runRowColumns(run, made.doc), made.points);
              }
              const waiting = waitingOf(run.id, yield* asksOf(tx, run.id));
              yield* asksSetAside(tx, run.id, spentNames(run, spent.asks, spent.rounds, spent.voided ?? [], waiting));
              return true;
            }),
          ),
        ),
      ),
    forget: (id) =>
      Effect.gen(function* () {
        const ks = yield* held;
        const keys = ks === undefined ? [] : yield* forgottenRows(ks, id);
        return [...keys, ...(yield* fromThrow(() => removeRunFiles(home, id)))];
      }),
  };
  return writes;
}

const id = (run: Run) => run.id;

/** A person's ask written at its name in `open`, an ask already there answered with why it is no ask of its kind, if it is not. */
function askWrittenBy(open: Opened) {
  const method: Shape['asks']['write'] = (id, person) =>
    Effect.gen(function* () {
      const ks = yield* open;
      const [step, n] =
        person.of === 'base'
          ? [person.ask.merge.target, person.ask.merge.try]
          : [person.ask.step, 'round' in person.ask ? person.ask.round : person.ask.try];
      const name = askName({ of: person.of, step, n });
      const key = askKey(id, { of: person.of, step, n });
      return yield* racedOn(
        ks.within((tx) =>
          Effect.gen(function* () {
            if (yield* askWritten(tx, id, name, JSON.stringify(askHeld(person)), false)) return { written: true, where: key } satisfies AskWritten as AskWritten;
            const [there] = yield* tx.rows.all<{ readonly doc: string }>('SELECT doc FROM run_asks WHERE run = ? AND spent = 0 AND name = ?', [id, name]);
            const stray = there === undefined ? null : strayOf(person, there.doc, step, n);
            return { written: false, where: key, stray } satisfies AskWritten as AskWritten;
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
    where: (id, key) => Effect.succeed(askKey(id, key)),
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
              return done === undefined ? null : { where: askDoneKey(id, done), stray };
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
        racedOn(ks.within((tx) => askWritten(tx, id, routeAsk(step, n), JSON.stringify(route), true))).pipe(Effect.as(askKeyOf(id, routeAsk(step, n)))),
      ),
  };
  return asks;
}

/**
 * The run store over the keyspace `open` opens at the store's root `home`: the Run door's layer, each method an Effect. `held` is the keyspace
 * a read reads, undefined where the store has none and nothing to import, so a read makes no file.
 * @param home The store's root folder, where the pause and a run's files directory are.
 * @param open The keyspace a write writes, opened and its files imported and moved.
 * @param held The keyspace a read reads, or undefined where there is none.
 */
export function runRecords(home: string, open: Opened, held: Held) {
  const { holds, released, assignees, said, labels, refresh, forgetting, ...markers } = markerMethods(home, open, held);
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
  } satisfies Shape;
}

/** The text of `file`, or undefined where it is gone. */
const textOf = (file: string) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
};

/** Move `file` to `aside`, never over a file there: the first of `aside`, `aside.2`, … no file holds. One gone already is passed over. */
const moveAside = (file: string, aside: string) => {
  fs.mkdirSync(path.dirname(aside), { recursive: true });
  let to = aside;
  for (let k = 2; fs.existsSync(to) && k < 1000; k++) to = `${aside}.${k}`;
  try {
    fs.renameSync(file, to);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
};

/** Whether `text` reads as JSON: an ask that does not is left where it is. */
const isJson = (text: string) => Option.isSome(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text));

/** An import's own write raced by another, as a refusal. */
const importRaced = (err: KeyRefused) =>
  new Conflict({ message: `${err.key} was written while it was imported: run again.` }) satisfies Refusal as Refusal;

/**
 * Why the waiting ask at `key` is no ask of the kind its name says, read as the tick reads it (`strayOf`): null where it reads as one, is
 * spent, or has a name no kind of ask has, which nothing reads and so blocks no ask.
 */
const strayPlanted = (key: string, text: string) => {
  const name = key.slice(key.indexOf('/', ASKS_PREFIX.length) + 1);
  const [, word, step, n] = /^([a-z]+)-(.+)-(\d+)$/.exec(name) ?? [];
  const of = (Object.keys(ASK_WORDS) as PersonRequest['of'][]).find((kind) => ASK_WORDS[kind] === word);
  if (of === undefined || step === undefined || n === undefined) return null;
  const read = ASK_READERS[of](text, step, Number(n));
  return typeof read === 'string' ? read : null;
};

/**
 * Each of a run's files that reads as it should, with its text: an ask that does not read as JSON, or as the ask its name says, left where
 * it is and said in the log, so no stray ask is ever a record that holds its name.
 */
const plantedTexts = (planted: readonly Planted[], record: Planted | undefined) =>
  Effect.gen(function* () {
    const read: { planted: Planted; text: string }[] = [];
    for (const one of planted) {
      const text = yield* fromThrow(() => textOf(one.file));
      if (text === undefined) continue;
      const stray = one === record ? null : !isJson(text) ? 'it is no JSON, so it is no ask' : strayPlanted(one.key, text);
      if (stray !== null) yield* Effect.logWarning(`${one.file} was not imported: ${stray}; remove it (rm ${one.file}), and ask again`);
      else read.push({ planted: one, text });
    }
    return read;
  });

/** Write each `read` file at its key in one transaction of `keyspace`, a key already held left as it is; answers how many it wrote. */
const writtenOnce = (keyspace: Keyspace, read: readonly { planted: Planted; text: string }[]) =>
  keyspace
    .within((tx) =>
      Effect.gen(function* () {
        let wrote = 0;
        for (const { planted, text } of read) {
          if ((yield* tx.get(planted.key)) !== undefined) continue;
          yield* tx.write(planted.key, create(text));
          wrote++;
        }
        return wrote;
      }),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.fail(importRaced(err))));

/** One run's record and asks imported in one transaction, then each file moved aside and its emptied folders removed. */
const runImported = (home: string, keyspace: Keyspace, run: ReturnType<typeof runFilesOf>['runs'][number]) =>
  Effect.gen(function* () {
    const read = yield* plantedTexts([...(run.record ? [run.record] : []), ...run.asks], run.record);
    const made = yield* writtenOnce(keyspace, read);
    yield* fromThrow(() => {
      for (const { planted } of read) moveAside(planted.file, planted.aside);
      for (const dir of [path.join(runsDir(home), `${run.id}.asks`, 'done'), path.join(runsDir(home), `${run.id}.asks`)])
        try {
          fs.rmdirSync(dir);
        } catch {}
    });
    return made;
  });

/** One claim imported where its run's record says it was started from its card, then moved aside, a stale one unimported. */
const claimImported = (keyspace: Keyspace, claim: ReturnType<typeof runFilesOf>['claims'][number]) =>
  Effect.gen(function* () {
    const text = yield* fromThrow(() => textOf(claim.file));
    if (text === undefined) return 0;
    const by = claimedBy(text);
    const record = by === undefined ? undefined : yield* keyspace.get(runKey(by));
    const made = record !== undefined && cardIn(record.value) === claim.card ? yield* writtenOnce(keyspace, [{ planted: claim, text }]) : 0;
    yield* fromThrow(() => moveAside(claim.file, claim.aside));
    return made;
  });

/**
 * Import a store's run files into its keyspace, once: each run's record and asks in one transaction, a key already held left as it is, then
 * every file read moved aside under `<root>/imported/`, never deleted; then each claim whose run's record holds that it was started from
 * its card, a stale one (its run gone, or from another card) moved aside unimported. An ask that does not read as JSON, or as the ask its
 * name says, stays where it is, and is said in the log. A record or an ask larger than a record holds stops the import before anything
 * moves: `Invalid`, naming the file. Answers how many records it made.
 * @param home The store's root folder.
 * @param keyspace The store's keyspace.
 */
export const runsImported = Effect.fnUntraced(function* (home: string, keyspace: Keyspace) {
  const { runs, claims } = runFilesOf(home);
  const every = [...runs.flatMap((r) => [...(r.record ? [r.record] : []), ...r.asks]), ...claims];
  const over = every.find((f) => (fs.statSync(f.file, { throwIfNoEntry: false })?.size ?? 0) > RECORD_CEILING);
  if (over !== undefined)
    return yield* new Invalid({
      message: `${over.file} is larger than a record of the keyspace holds (${RECORD_CEILING} bytes): nothing was imported or moved; move it aside and run again.`,
    });
  let made = 0;
  for (const run of runs) made += yield* runImported(home, keyspace, run);
  for (const claim of claims) made += yield* claimImported(keyspace, claim);
  return made;
});

/**
 * Where the store `home` keeps its run files stands, as the folders that hold them say it: the change time of `runs/` and of `started/`,
 * which a file made, renamed or removed in either moves. Read before each open, so a file planted since the last import is imported too.
 */
const plantedMark = (home: string) =>
  [runsDir(home), startedDir(home)].map((dir) => String(fs.statSync(dir, { bigint: true, throwIfNoEntry: false })?.mtimeNs ?? 0)).join(':');

/** The mark of each store's run folders as this process last imported them, by root. */
const IMPORTED = new Map<string, string>();

/** One import at a time, so two fibers opening one store import it once. */
const IMPORTING = Semaphore.makeUnsafe(1);

/**
 * The keyspace of the store `home`, its run files imported whenever the folders that hold them moved since this process last imported
 * them (`runsImported`): level-triggered, so a file an older process writes beside the keyspace is imported on the next open, and a file
 * already imported is gone from its folder, moved aside. The mark is read before the import, so a file planted while it runs is imported
 * by the next open, and the import's own moves cost one more pass that finds nothing. A failed import is not kept, so the next open
 * imports again.
 * @param home The store's root folder.
 */
const runKeyspace = (home: string) =>
  Effect.flatMap(keyspaceAt(keyspaceFile(home)), (keyspace) => {
    const due = () => IMPORTED.get(home) !== plantedMark(home);
    return Effect.flatMap(fromThrow(due), (stale) =>
      !stale
        ? Effect.succeed(keyspace)
        : IMPORTING.withPermits(1)(
            Effect.flatMap(fromThrow(due), (still) =>
              !still
                ? Effect.succeed(keyspace)
                : Effect.flatMap(
                    fromThrow(() => plantedMark(home)),
                    (mark) =>
                      Effect.map(
                        Effect.flatMap(runsImported(home, keyspace), (made) => stepsConverted(home, keyspace, made)),
                        () => {
                          IMPORTED.set(home, mark);
                          return keyspace;
                        },
                      ),
                  ),
            ),
          ),
    );
  });

/** Whether the store `home` keeps a run file to import: a record, an asks folder or a claim. */
const runFilesPlanted = (home: string) => {
  const planted = (dir: string, end: string) => {
    try {
      return fs.readdirSync(dir).some((n) => n.endsWith(end));
    } catch {
      return false;
    }
  };
  return planted(runsDir(home), '.json') || planted(runsDir(home), '.asks') || planted(startedDir(home), '.json');
};

/**
 * The keyspace of the store `home` a read reads: undefined where the store has no keyspace file and no run file to import, so a read
 * makes no file; else `runKeyspace`'s.
 * @param home The store's root folder.
 */
const runKeyspaceHeld = (home: string) =>
  Effect.suspend(() => (!fs.existsSync(keyspaceFile(home)) && !runFilesPlanted(home) ? Effect.succeed(undefined) : runKeyspace(home)));

/**
 * The keyspace of the store `home` with its run files and then its run's marker files imported (`runKeyspace`, `RUN_MARK_FILES`) and its
 * run records moved into the tables (`runsMoved`).
 * @param home The store's root folder.
 */
export const markedKeyspace = (home: string) =>
  Effect.flatMap(runKeyspace(home), () =>
    Effect.flatMap(kindKeyspace(home, RUN_MARK_FILES), (keyspace) => Effect.as(runsMoved(keyspace), keyspace)),
  );

/**
 * The keyspace of the store `home` a read reads: undefined where the store has no keyspace file and no run or marker file to import.
 * @param home The store's root folder.
 */
export const markedKeyspaceHeld = (home: string) =>
  Effect.flatMap(
    Effect.flatMap(runKeyspaceHeld(home), (ks) =>
      ks === undefined ? kindKeyspaceHeld(home, RUN_MARK_FILES) : kindKeyspace(home, RUN_MARK_FILES),
    ),
    (keyspace) => (keyspace === undefined ? Effect.succeed(keyspace) : Effect.as(runsMoved(keyspace), keyspace)),
  );
