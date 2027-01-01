/**
 * The conversion of the runs written before the frozen store: each run's record is given the digests of what it froze, its content kept
 * once in the store (`FrozenDoor`) and its pointers written, and once none of its tasks is at work its own copies are removed
 * (`formerRemoved`). Run by the tick before any run is reconciled, so nothing is filed on a record it has not converted.
 *
 * Level-triggered: each pass reads the disk and the records. The first pass of a process streams `runs/` (`formerRunsOf`, one run at a
 * time, never a list of every record) and reads the record of each run that holds a folder of the former layout; the runs still waiting are
 * remembered by the process and the later passes look at those alone. Once a scan leaves nothing waiting the row
 * `frozen` of the `conversions` table is written, and every process after reads that one key and nothing more.
 */
import { Effect } from 'effect';
import type { TaskView } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { fromThrow } from '../door/door.store.ts';
import type { Run } from '../record/record.ts';
import { conversionOf, FROZEN_CONVERTED_KEY, runAtWork } from './frozen-keys.ts';
import {
  formerAgentsOf,
  formerFilesOf,
  formerFoldersOf,
  formerRemoved,
  formerRunsOf,
  frozenFilesOf,
} from '../store-files/frozen-files.store.ts';
import { FrozenDoor } from './frozen.store.ts';

/** What this process knows of a store's conversion, by root: done, or the runs still waiting for their copies to be removed. */
const KNOWN = new Map<string, { readonly done: true } | { readonly waiting: Set<string> }>();

/** The phases of a task that have settled. */
const SETTLED: ReadonlySet<string> = new Set(['succeeded', 'failed', 'stopped']);

/**
 * What one pass of the conversion did: the runs it converted, those whose copies it removed, and those left waiting for a task.
 * @public
 */
export type FrozenConversion = { readonly converted: number; readonly removed: number; readonly waiting: number };

/**
 * Converts one run: keeps the content its record names, or its former folders hold, in the store, then rewrites the record with the digests
 * and `agentFiles`, which marks it converted, its pointers written with it.
 */
const convertedRun = Effect.fnUntraced(function* (home: string, run: Run) {
  const door = yield* FrozenDoor;
  const keptOf = Effect.fnUntraced(function* (hex: string | undefined, kind: 'workflow' | 'carried') {
    if (hex === undefined) return undefined;
    const files = yield* fromThrow(() => formerFilesOf(home, run.id, kind, hex));
    if (files !== undefined) return yield* door.frozen.keep(files);
    const kept = yield* fromThrow(() => frozenFilesOf(home, hex));
    if (kept !== undefined) return yield* door.frozen.keep(kept);
    yield* Effect.logWarning(
      `run ${run.id}: its ${kind} folder ${hex} is neither under its own folder nor in the frozen store, so its record no longer names it: start the run again to give it one`,
    );
    return undefined;
  });
  const workflowFiles = yield* keptOf(run.workflowFiles, 'workflow');
  const carriedFiles = yield* keptOf(run.carriedFiles, 'carried');
  const dependencies = yield* fromThrow(() => formerFilesOf(home, run.id, 'dependencies'));
  const dependencyFiles = dependencies === undefined ? undefined : yield* door.frozen.keep(dependencies);
  const agents = yield* fromThrow(() => formerAgentsOf(home, run.id));
  const agentFiles: Record<string, string> = {};
  for (const [name, files] of agents) agentFiles[name] = yield* door.frozen.keep(files);
  const converted = { ...run, agentFiles } satisfies Run;
  if (workflowFiles === undefined) delete converted.workflowFiles;
  else converted.workflowFiles = workflowFiles;
  if (carriedFiles === undefined) delete converted.carriedFiles;
  else converted.carriedFiles = carriedFiles;
  if (dependencyFiles !== undefined) converted.dependencyFiles = dependencyFiles;
  return converted;
});

/**
 * One run of the conversion: its record converted where it is not (`convert`), its former folders removed where it is and no task of
 * it is at work (`remove`), or left for a later pass (`wait`). A run with no record is left alone.
 */
const converting = Effect.fnUntraced(function* (home: string, id: string, views: readonly TaskView[]) {
  const doorOfRuns = (yield* RunDoor).runs;
  const run = yield* doorOfRuns.find(RunId.read(id));
  if (run === undefined) return { did: 'none' as const, newly: false };
  const tasks = views.map((v) => ({ id: v.id, settled: SETTLED.has(v.phase) }));
  const left = yield* fromThrow(() => formerFoldersOf(home, id).length > 0);
  const done = conversionOf({ converted: run.agentFiles !== undefined, copiesLeft: left, atWork: runAtWork(id, tasks) });
  if (done === 'convert') {
    const converted = yield* convertedRun(home, run);
    yield* doorOfRuns.rewrite(converted);
    return { did: runAtWork(id, tasks) ? ('wait' as const) : yield* copiesRemoved(home, id), newly: true };
  }
  if (done === 'remove') return { did: yield* copiesRemoved(home, id), newly: false };
  return { did: done, newly: false };
});

/** The former folders of the run `id` removed, said in the log. */
const copiesRemoved = Effect.fnUntraced(function* (home: string, id: string) {
  const gone = yield* fromThrow(() => formerRemoved(home, id));
  if (gone.length > 0)
    yield* Effect.logInfo(`run ${id}: its own copies (${gone.join(', ')}) are in the frozen store now, and were removed`);
  return 'remove' as const;
});

/**
 * One pass of the conversion, on the views the runtime just reported.
 * @param views The tasks the tick read on this pass, which say which runs are at work.
 */
export const frozenConverted = Effect.fn('frozenConverted')(function* (views: readonly TaskView[]) {
  const home = yield* StoreRoot;
  let known = KNOWN.get(home);
  if (known !== undefined && 'done' in known) return { converted: 0, removed: 0, waiting: 0 } satisfies FrozenConversion;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  if (known === undefined && (yield* keyspace.docGet(FROZEN_CONVERTED_KEY)) !== undefined) {
    KNOWN.set(home, { done: true });
    return { converted: 0, removed: 0, waiting: 0 } satisfies FrozenConversion;
  }
  const ids =
    known !== undefined && 'waiting' in known ? [...known.waiting].sort() : yield* fromThrow(() => [...formerRunsOf(home)].sort());
  const waiting = new Set<string>();
  let converted = 0;
  let removed = 0;
  for (const id of ids) {
    const { did, newly } = yield* converting(home, id, views).pipe(
      Effect.catch((err) =>
        Effect.logWarning(
          `run ${id}: its own copies could not be converted to the frozen store — ${err.message}. Mend or remove what it names under runs/${id}/; the next pass tries this run again and no other is held back.`,
        ).pipe(Effect.as({ did: 'wait', newly: false } as const)),
      ),
    );
    if (did === 'wait') waiting.add(id);
    if (did === 'remove') removed += 1;
    if (newly) converted += 1;
  }
  known = { waiting };
  KNOWN.set(home, known);
  if (waiting.size === 0) {
    yield* keyspace
      .docWrite(FROZEN_CONVERTED_KEY, { verb: 'create', expected: null, value: JSON.stringify({ at: new Date().toISOString() }) })
      .pipe(Effect.catchTag('KeyRefused', (err) => (err.refusal === 'exists' ? Effect.void : Effect.die(err))));
    KNOWN.set(home, { done: true });
  }
  if (converted + removed > 0 || waiting.size > 0)
    yield* Effect.logInfo(
      `frozen store: ${converted} runs converted, ${removed} had their own copies removed, ${waiting.size} waiting for a task to settle`,
    );
  return { converted, removed, waiting: waiting.size } satisfies FrozenConversion;
});
