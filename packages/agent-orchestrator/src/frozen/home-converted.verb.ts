/**
 * The conversion of the runs that hold their own copy of their factory's home, `runs/<id>/home/<hex>/` (`Run.homeFiles`), written before
 * the store kept the home once (`Run.frozenHome`). A run that is not over keeps the folder its sessions started in, since a harness
 * resumes a session only from the folder it ran in; once it is over and no task of it is at work (`homeConversionOf`), its copy is kept in
 * the store, its record rewritten to name it there and the old copy's trust taken back and the copy moved under `imported/frozen/<id>/`.
 * Run by the tick before any run is reconciled, after `frozenConverted`.
 *
 * Level-triggered: each pass reads the disk, the records and the observed statuses. The first pass of a process streams `runs/`
 * (`formerHomeRunsOf`, one run at a time) and the runs still waiting are remembered by the process, the later passes looking at those
 * alone. Once a scan leaves nothing waiting the row `home` of the `conversions` table is written, and every process after reads that
 * one row and nothing more.
 */
import fs from 'node:fs';
import { Effect } from 'effect';
import type { TaskView } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { fromThrow } from '../door/door.store.ts';
import { runStatusesHeld } from '../run-status/run-status.store.ts';
import { runOver } from '../run-ending/run-ending.ts';
import { untrustRunHome } from '../trust/home.verb.ts';
import { homeConversionOf, HOME_CONVERTED_KEY, runAtWork } from './frozen-keys.ts';
import { formerHomeMovedAside, formerHomeOf, formerHomeRunsOf } from './former.store.ts';
import { FrozenDoor } from './frozen.store.ts';
import { workflowFilesOf } from './files.store.ts';
import type { Run } from '../record/record.ts';

/** What this process knows of a store's conversion, by root: done, or the runs still waiting to be converted. */
const KNOWN = new Map<string, { readonly done: true } | { readonly waiting: Set<string> }>();

/** The phases of a task that have settled. */
const SETTLED: ReadonlySet<string> = new Set(['succeeded', 'failed', 'stopped']);

/** What one pass of the conversion did: the runs it converted or moved a copy aside of, and left waiting. */
type HomeConversion = { readonly converted: number; readonly aside: number; readonly waiting: number };

/**
 * Keeps the run's own copy of its home in the store, rewrites its record to name it (`frozenHome`, no `homeFiles`) and takes back the
 * copy's trust, then moves the copy aside. A copy that is not there is dropped from the record with a warning.
 */
const convertedRun = Effect.fnUntraced(function* (home: string, run: Run) {
  const door = yield* FrozenDoor;
  const hex = run.homeFiles ?? '';
  const present = yield* fromThrow(() => fs.statSync(formerHomeOf(home, run.id, hex), { throwIfNoEntry: false })?.isDirectory() === true);
  const files = present ? yield* fromThrow(() => workflowFilesOf(formerHomeOf(home, run.id, hex))) : undefined;
  const frozenHome = files === undefined ? undefined : yield* door.frozen.keep(files);
  if (files === undefined)
    yield* Effect.logWarning(
      `run ${run.id}: its own copy of its factory's home (${hex}) is not under runs/${run.id}/home, so its record no longer names it: start the run again to give it one`,
    );
  const { homeFiles: _own, ...rest } = run;
  const converted = frozenHome === undefined ? rest : { ...rest, frozenHome };
  yield* (yield* RunDoor).runs.rewrite(converted);
  return converted;
});

/** The copy of the run `id` moved aside, its trust taken back first, said in the log. */
const movedAside = Effect.fnUntraced(function* (home: string, id: string) {
  const left = yield* fromThrow(() => untrustRunHome(home, id));
  if (left !== undefined) yield* Effect.logWarning(`run ${id}: a harness still trusts its old home: ${left}`);
  const moved = yield* fromThrow(() => formerHomeMovedAside(home, id));
  if (moved)
    yield* Effect.logInfo(`run ${id}: its home is in the frozen store now, and its own copy was moved under imported/frozen/${id}/home`);
});

/**
 * One run: its copy kept in the store (`convert`), the copy its record no longer names moved aside (`aside`), or left for a later pass
 * (`wait`). A run with no record is left alone.
 */
const converting = Effect.fnUntraced(function* (home: string, id: string, views: readonly TaskView[]) {
  const doorOfRuns = (yield* RunDoor).runs;
  const run = yield* doorOfRuns.find(RunId.read(id));
  if (run === undefined) return { did: 'none' as const, newly: false };
  const status = (yield* runStatusesHeld([id])).get(id)?.record.status.status;
  const tasks = views.map((v) => ({ id: v.id, settled: SETTLED.has(v.phase) }));
  const copyLeft = yield* fromThrow(() => fs.statSync(formerHomeOf(home, id), { throwIfNoEntry: false })?.isDirectory() === true);
  const done = homeConversionOf({
    ownCopy: run.homeFiles !== undefined,
    copyLeft,
    over: status !== undefined && runOver(status),
    atWork: runAtWork(id, tasks),
    storeConverted: run.agentFiles !== undefined,
  });
  if (done === 'convert') {
    yield* convertedRun(home, run);
    yield* movedAside(home, id);
    return { did: 'aside' as const, newly: true };
  }
  if (done === 'aside') {
    yield* movedAside(home, id);
    return { did: 'aside' as const, newly: false };
  }
  return { did: done, newly: false };
});

/**
 * One pass of the conversion, on the views the runtime just reported.
 * @param views The tasks the tick read on this pass, which say which runs are at work.
 */
export const homeConverted = Effect.fn('homeConverted')(function* (views: readonly TaskView[]) {
  const home = yield* StoreRoot;
  let known = KNOWN.get(home);
  if (known !== undefined && 'done' in known) return { converted: 0, aside: 0, waiting: 0 } satisfies HomeConversion;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  if (known === undefined && (yield* keyspace.docGet(HOME_CONVERTED_KEY)) !== undefined) {
    KNOWN.set(home, { done: true });
    return { converted: 0, aside: 0, waiting: 0 } satisfies HomeConversion;
  }
  const ids =
    known !== undefined && 'waiting' in known ? [...known.waiting].sort() : yield* fromThrow(() => [...formerHomeRunsOf(home)].sort());
  const waiting = new Set<string>();
  let converted = 0;
  let aside = 0;
  for (const id of ids) {
    const { did, newly } = yield* converting(home, id, views).pipe(
      Effect.catch((err) =>
        Effect.logWarning(
          `run ${id}: its own copy of its home could not be kept in the frozen store — ${err.message}. Mend or remove what it names under runs/${id}/home; the next pass tries this run again and no other is held back.`,
        ).pipe(Effect.as({ did: 'wait', newly: false } as const)),
      ),
    );
    if (did === 'wait') waiting.add(id);
    if (did === 'aside') aside += 1;
    if (newly) converted += 1;
  }
  known = { waiting };
  KNOWN.set(home, known);
  if (waiting.size === 0) {
    yield* keyspace
      .docWrite(HOME_CONVERTED_KEY, { verb: 'create', expected: null, value: JSON.stringify({ at: new Date().toISOString() }) })
      .pipe(Effect.catchTag('KeyRefused', (err) => (err.refusal === 'exists' ? Effect.void : Effect.die(err))));
    KNOWN.set(home, { done: true });
  }
  if (converted + aside > 0 || waiting.size > 0)
    yield* Effect.logInfo(
      `frozen homes: ${converted} runs converted, ${aside} copies moved aside, ${waiting.size} waiting for the run to end`,
    );
  return { converted, aside, waiting: waiting.size } satisfies HomeConversion;
});
