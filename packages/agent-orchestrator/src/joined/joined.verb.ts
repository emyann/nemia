/**
 * The parts of a run's joins, read on each pass (`readJoins`): where each part's run stands and what it asks, written on the join's
 * record where it differs, and, once every part is over, what they concluded kept and the join marked passed. A verb: it reads the runs
 * and the engine.
 */
import { isDeepStrictEqual } from 'node:util';
import { Effect } from 'effect';
import { joinCountWords } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { parentCloseouts } from '../brief/handed.verb.ts';
import type { ParentCloseout } from '../brief/index.ts';
import type { JoinPart, JoinRecord, Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { partStates, type PartState } from '../run-status/run-status.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import type { Engine } from '../runtime-client.ts';
import type { StepSpec } from '../step/step.ts';
import { keptParent, type Parents } from '../views/views.verb.ts';
import type { ParentRun } from '../wait/wait.ts';
import { releasedOf } from '../wait-point/wait-point.ts';
import { over } from '../runtime-client.ts';
import { concluded, type Conclusions } from './conclusions.store.ts';
import { isJoin, joinedRuns, partsJoined } from './joined.ts';

/** The runs the split of `join` started, or undefined while it has started none. */
const startedFor = (run: Run, join: StepSpec) => {
  const split = join.after[0];
  const sent = split === undefined ? undefined : run.steps[split]?.sent;
  return split !== undefined && sent !== undefined && 'runs' in sent ? { split, runs: sent.runs } : undefined;
};

/** What the fixes of a part whose run never succeeds without a person are offered from; nothing of any other. */
const mendedBy = ({ standing, record, tried }: ParentRun) =>
  standing.kind === 'yours'
    ? {
        ...(tried === undefined ? {} : { tried }),
        ...(record?.cancelledAt === undefined ? {} : { cancelledAt: record.cancelledAt }),
        ...(record?.factory === undefined ? {} : { factory: record.factory }),
      }
    : {};

/**
 * Each part as its run stands now: where a wait on it stands, its state in the list, what it is on, what it asks of a person, and what
 * its fixes are offered from.
 */
const partsRead = Effect.fnUntraced(function* (runs: readonly { part: string; run: string }[], parents: Parents) {
  const states = yield* partStates(runs.map((r) => r.run));
  const parts: JoinPart[] = [];
  for (const { part, run } of runs) {
    const parent = yield* keptParent(run, parents);
    const seen = states.get(run);
    const said = seen === undefined ? {} : { ...(seen.on ? { on: seen.on } : {}), ...(seen.needs ? { needs: seen.needs } : {}) };
    parts.push({ part, run, standing: parent.standing, state: seen?.state ?? null, ...said, ...mendedBy(parent) });
  }
  return parts;
});

/**
 * How the run of a part that is over ended: a run released by hand may have failed, been called off, or still be going. One whose check
 * was refused has `failed` though it waits on a person, so its status says it and not its state alone.
 */
const endedOf = Effect.fnUntraced(function* (part: JoinPart, failed: boolean) {
  if (part.standing.kind === 'released' && part.standing.by === 'succeeded') return 'succeeded' as const;
  const record = yield* (yield* RunDoor).runs.find(RunId.read(part.run));
  if (record?.cancelledAt !== undefined) return 'cancelled' as const;
  return failed || part.state === 'finished' || part.state === null ? ('failed' as const) : ('going' as const);
});

/** What a run concluded, as the join's file keeps it: the account alone, without how it was handed. */
const accountIn = ({ how: _, succeeded: __, ...account }: ParentCloseout) => account;

/** What each part concluded, read off its run as it stands now. */
const conclusionsOf = Effect.fnUntraced(function* (e: Engine, split: string, parts: readonly JoinPart[]) {
  const said = yield* parentCloseouts(
    e,
    parts.map((p) => p.run),
    'joined',
  );
  const states = yield* partStates(parts.map((p) => p.run));
  const out: Conclusions['parts'][number][] = [];
  for (const part of parts) {
    const own = said.find((s) => s.run === part.run);
    const account = own === undefined ? { run: part.run, unreadable: 'it was not read' } : accountIn(own);
    out.push({ part: part.part, run: part.run, ended: yield* endedOf(part, states.get(part.run)?.failed ?? false), concluded: account });
  }
  return { split, parts: out } satisfies Conclusions;
});

/** The join's record over `parts`: `since` moves only where the join turns to or from asking a person. */
const recordOver = (was: JoinRecord | undefined, split: string, parts: readonly JoinPart[], now: string) => {
  const asks = partsJoined(parts).kind === 'yours';
  const same = was !== undefined && (partsJoined(was.parts).kind === 'yours') === asks;
  return { split, parts, since: same ? was.since : now } satisfies JoinRecord;
};

/**
 * Read the parts of each join of `run` whose split has started them, until it has passed: what was seen is written on the join's record
 * where it differs. A join whose parts are all over keeps what they concluded first, then is marked passed, so a pass that dies between
 * the two does both again. Nothing of a run called off is read. Answers whether the record was written, and a note for each join passed.
 * @param e The engine the parts' closeouts are read through.
 * @param run The run, whose record is written.
 * @param steps The run's steps.
 * @param parents The runs the pass has read as runs others wait on.
 */
export const readJoins = Effect.fn('readJoins')(function* (e: Engine, run: Run, steps: readonly StepSpec[], parents: Parents) {
  const notes: string[] = [];
  let wrote = false;
  for (const step of run.cancelledAt ? [] : steps.filter(isJoin)) {
    const at = run.steps[step.name];
    const started = startedFor(run, step);
    if (started === undefined || at?.join?.passedAt !== undefined) continue;
    const parts = yield* partsRead(started.runs, parents).pipe(over(e));
    const now = new Date().toISOString();
    const next = recordOver(at?.join, started.split, parts, now);
    const standing = partsJoined(parts);
    if (standing.kind === 'joined') {
      concluded(yield* StoreRoot, run, step.name, yield* conclusionsOf(e, started.split, parts));
      notes.push(`${step.name}: joined, ${joinCountWords(standing)}`);
    } else if (isDeepStrictEqual(at?.join, next)) continue;
    run.steps[step.name] = { ...at, taskId: null, join: standing.kind === 'joined' ? { ...next, passedAt: now } : next };
    wrote = true;
  }
  return { wrote, notes };
});

/**
 * Whether a part reads otherwise now than its join last saw it: its state, what it is on or what it asks moved, or a person released it
 * since.
 */
const movedSince = (part: JoinPart, seen: PartState | undefined, judged: Run) =>
  part.state !== (seen?.state ?? null) ||
  part.on !== seen?.on ||
  part.needs !== seen?.needs ||
  (releasedOf(judged) !== undefined && part.standing.kind !== 'released');

/**
 * The runs of `open` whose join last saw one of the runs just judged otherwise than it stands now: what to reconcile so a join hears of
 * a part that starts or stops asking, ends or is released, with no timer waited for.
 * @param open The runs still going.
 * @param judged The runs just judged, their observed status written.
 */
export const joinsMoved = Effect.fn('joinsMoved')(function* (open: Iterable<Run>, judged: readonly Run[]) {
  const by = new Map(judged.map((run) => [run.id, run]));
  const waiting = [...open].filter((run) => joinedRuns(run).some((id) => by.has(id)));
  if (!waiting.length) return [];
  const states = yield* partStates([...new Set(waiting.flatMap(joinedRuns))].filter((id) => by.has(id)));
  return waiting
    .filter((run) =>
      Object.values(run.steps).some(
        ({ join }) =>
          join !== undefined &&
          join.passedAt === undefined &&
          join.parts.some((p) => {
            const now = by.get(p.run);
            return now !== undefined && movedSince(p, states.get(p.run), now);
          }),
      ),
    )
    .map((run) => run.id);
});
