/**
 * `nemia hold`: hold a run until other runs succeed, or until a person lifts it (`hold`), and lift a hold by hand (`unhold`), each
 * writing the
 * person's own file, refused before anything is written. A verb, reaching the runtime through the client (`runtime-client.ts`): each
 * verb is a program that fails with its refusal (`Invalid`, `NotFound`, `Conflict`) and dies of anything else the store, git or the engine
 * throws.
 */
import os from 'node:os';
import { Effect } from 'effect';
import type { Actor } from 'objects';
import { honoursAsks, type Hold, type Run } from '../record/record.ts';
import { holdRefusal, waitStanding, type HoldRefused } from './wait.ts';
import { idRefusal } from '../forget/forget.ts';
import { assess } from '../tick/assess.ts';
import { askEdges } from '../step-asks/asks-read.verb.ts';
import { parentRead } from '../views/views.verb.ts';
import { readRun } from '../tick/told.verb.ts';
import { EngineService } from '../runtime-client.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { RunDoor, runsKept } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { holdOf, holdWait } from '../wait-point/wait-point.ts';
import { WaitPoint } from '../wait-point/wait-point.store.ts';

/**
 * A hold refused, as a `Conflict` on the run: the stop or the `--until` it is refused for.
 * @param id The run.
 * @param refused What `holdRefusal` said.
 */
const heldRefused = (id: string, refused: HoldRefused) =>
  new Conflict({
    message: refused.message,
    details: {
      kind: 'Run',
      name: id,
      causes: [{ reason: refused.cause, ...(refused.field === undefined ? {} : { field: refused.field }) }],
    },
  });

/** What `nemia hold` did: the run, and the hold that now stands on it. */
export type Holding = { run: Run; hold: Hold };

/**
 * Hold a run until other runs succeed — `nemia hold <run> --until <run>…`: while any of them has not released its waiters — it succeeded,
 * as `nemia get runs` says its status, or a person ran `nemia release` on it (`parentRead`, which `--after` reads too) — nothing of this
 * run is filed and nothing of it is asked of a person (`assess`); what is in flight runs on. The tick lifts the hold on the pass that
 * reads every one of them released (`advanceRun`). Naming no run — `nemia hold <run>`, as Kubernetes' Job `spec.suspend` — the run is
 * held the same way until a person lifts it (`unhold`), and no tick does. No git is read.
 *
 * Fails before anything is written, with what to do instead: an id that is not a run's (`idRefusal`), and one named after `--until`, whose
 * fix keeps the run to hold (`Invalid`); a run not there (`NotFound`); and what `holdRefusal` refuses (`Conflict`) — a run cancelled,
 * pruned or succeeded, asked of the engine only for a run nothing else refuses, a run already held; and of each run named: twice, the run
 * itself, one not there, cancelled, already succeeded or released — and one that already waits on this run, through `--after` or a hold.
 * Writes the `hold` of the run's row, once: a hold two people put at once is the first one's, and the second is refused as
 * already held. Dies of anything else the store or the engine throws.
 *
 * @param said The person's words for why (`--why`), and who they are (`--by`): without a name, the user this process runs as, and none when
 * the system has no name for it; and the caller who puts it (`actor`), kept beside `by` where it is known.
 */
export const hold = Effect.fn('hold')(function* (id: string, until: readonly string[], said: Pick<Hold, 'why' | 'by' | 'actor'> = {}) {
  const bad = idRefusal(id, 'hold');
  if (bad)
    return yield* Effect.fail(
      new Invalid({ message: bad, details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'name' }] } }),
    );
  for (const named of until) {
    const badUntil = idRefusal(named, 'hold', `nemia hold ${id} --until`);
    if (badUntil)
      return yield* Effect.fail(
        new Invalid({
          message: `--until ${badUntil}`,
          details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'payload.until' }] },
        }),
      );
  }
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. nemia hold takes a run by its id, as nemia get runs lists it: nemia hold <runId> [--until <runId>].`,
      }),
    );
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const read = new Map(
    yield* Effect.all(
      [...new Set(until)].filter((u) => u !== id).map((u) => Effect.map(parentRead(u), (parent) => [u, parent] as const)),
      { concurrency: 'unbounded' },
    ),
  );
  let succeeded = false;
  if (honoursAsks(run)) {
    const { read: runRead } = yield* readRun(yield* EngineService, run);
    succeeded = assess(runRead).status === 'succeeded';
  }
  const others = yield* runsKept({}, (r) => (r.after?.length || holdOf(r) ? [r] : []));
  const refused = holdRefusal(
    run,
    until,
    (u) => read.get(u) ?? { standing: waitStanding({ known: false, status: null, released: false }) },
    others,
    succeeded,
    yield* askEdges(until),
  );
  if (refused) return yield* Effect.fail(heldRefused(id, refused));
  const put = yield* (yield* RunDoor).holds.put(RunId.read(id), until, { ...said, by: said.by ?? osUser() });
  if (!put) {
    const again = yield* (yield* RunDoor).runs.read(RunId.read(id));
    const lost = holdRefusal(
      again,
      until,
      (u) => read.get(u) ?? { standing: waitStanding({ known: false, status: null, released: false }) },
      [],
    );
    return yield* Effect.fail(
      lost
        ? heldRefused(id, lost)
        : new Conflict({
            details: { kind: 'Run', name: id, causes: [{ reason: 'Raced' }] },
            message: `${id} is already held: nemia get runs ${id}.`,
          }),
    );
  }
  return { run: { ...run, hold: put }, hold: put } satisfies Holding;
});

/** Who this process runs as, by the name the system gives the user — or undefined, for a user it has no entry for. */
function osUser() {
  try {
    return os.userInfo().username || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Lift a person's hold by hand — `nemia hold <run> --off`: the run goes on at the next tick, and what its steps asked while it was held is
 * asked again. Fails, before anything is written: an id that is not a run's (`Invalid`), a run not there (`NotFound`), a run nobody holds,
 * and a hold lifted and put again since it was read, which is a person's newer word and stays (the Run door's `holds.lift` takes only the
 * hold read, by its `at`) — each a `Conflict`; dies of anything else the store throws. Reads no engine, so it requires nothing. Who lifts
 * it (`actor`, which the api hands of its caller) is kept beside the run (`unheld`), and the feed's lift of the hold carries it.
 */
export const unhold = Effect.fn('unhold')(function* (id: string, actor?: Actor) {
  const bad = idRefusal(id, 'hold');
  if (bad)
    return yield* Effect.fail(
      new Invalid({ message: bad, details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'name' }] } }),
    );
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. nemia hold takes a run by its id, as nemia get runs lists it: nemia hold <runId> --off.`,
      }),
    );
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const held = holdOf(run);
  if (!held)
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Run', name: id, causes: [{ reason: 'NotHeld' }] },
        message: `${id} is not held, so there is no hold to lift. To hold it until you lift it: nemia hold ${id}; until other runs succeed: nemia hold ${id} --until <runId>.`,
      }),
    );
  const waitPoint = yield* WaitPoint;
  if (!(yield* waitPoint.lift(holdWait(run), { at: held.at, ...(actor ? { actor } : {}) })) && (yield* waitPoint.holdStands(holdWait(run))))
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Run', name: id, causes: [{ reason: 'Raced' }] },
        message: `${id}'s hold changed as it was lifted: read it again (nemia get runs ${id}), then lift it: nemia hold ${id} --off.`,
      }),
    );
  return { run, hold: held } satisfies Holding;
});
