/**
 * The conversion of the records written before a run named its steps by digest: each held its parsed steps inline (`workflow`), each with
 * its agent's text. Run when a store is opened (`runKeyspace`), beside the import of the run files, so every process converts before it
 * reads or writes a record: a record the new code rewrote before it was converted would lose its steps.
 *
 * In order: a copy of the file is made first (`db/state.db.before-steps`, unless it is there), for a rollback; the keys of the records are
 * read, then each record one at a time, never a list of every record; the steps of each that holds some are kept once in the frozen store
 * under their digest (`steps.json`), and its record is written again with the digest (`stepsFiles`), its pointers and no `workflow`, every
 * other field as it was; then the keys under `/registry/revisions/`, which nothing reads, are deleted; then the key
 * `/registry/conversions/steps` is written with the head. Level-triggered: a conversion cut short is taken up by the next open, and a
 * record already converted is left as it is. A store with no run record and no revision key is opened with nothing written: it has nothing
 * to convert, and a write at its first open would move the revision every definition was read at. The file is rebuilt later, once the
 * compaction has passed the head (`shrinkDue`).
 */
import path from 'node:path';
import { Effect, Schema } from 'effect';
import type { Keyspace } from '../keyspace/keyspace.store.ts';
import { approvedFirstIn } from '../former/former.ts';
import { RUNS_PREFIX } from '../runs/run-keys.ts';

/** Where an open run's mark was kept before the run's row (`moved.store.ts`): what a store converted before its runs moved still holds. */
const OPENRUNS_PREFIX = '/registry/openruns/';
import { frozenKeysOf, STEPS_CONVERTED_KEY } from './frozen-keys.ts';
import { keptIn } from './frozen.store.ts';
import { stepsFilesOf } from './steps.store.ts';

/** Where the copy of the file made before the conversion is, from the store's root. */
const BEFORE_STEPS = path.join('db', 'state.db.before-steps');

/** The ledger of revisions an earlier release kept, whose keys nothing reads. */
const REVISIONS_PREFIX = '/registry/revisions/';

/** The stores this process knows are converted, by root. */
const CONVERTED = new Set<string>();

/** The fields a run's record names its frozen content by, as the raw record holds them. */
const namedOf = (record: Record<string, unknown>) => {
  const text = (key: string) => {
    const value = record[key];
    return typeof value === 'string' ? value : undefined;
  };
  const agents = record.agentFiles;
  return {
    workflowFiles: text('workflowFiles'),
    carriedFiles: text('carriedFiles'),
    dependencyFiles: text('dependencyFiles'),
    stepsFiles: text('stepsFiles'),
    frozenHome: text('frozenHome'),
    agentFiles:
      typeof agents === 'object' && agents !== null
        ? Object.fromEntries(Object.entries(agents).flatMap(([name, hex]) => (typeof hex === 'string' ? [[name, hex]] : [])))
        : undefined,
  };
};

/** A key's text as the value it holds, whatever it is. */
const fromJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

/**
 * What the key of the conversion says: when it was done, the keyspace's head then, and whether the file was rebuilt since.
 * @param text The key's value.
 * @public
 */
export const stepsConvertedOf = (text: string) => {
  const read = fromJson(text);
  const held = typeof read === 'object' && read !== null ? read : {};
  const head = Reflect.get(held, 'head');
  return {
    at: String(Reflect.get(held, 'at') ?? ''),
    head: typeof head === 'number' ? head : undefined,
    shrunk: Reflect.get(held, 'shrunk') === true,
  };
};

/**
 * One record converted: its steps kept in the store and the record written again without them, at the revision it was read. A record
 * another writer moved meanwhile is read again; one already converted is left as it is. Answers whether it was converted now.
 */
const converting = (home: string, keyspace: Keyspace, key: string, beforeWrite: Effect.Effect<void>) =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const held = yield* keyspace.get(key);
      if (held === undefined) return false;
      const raw = fromJson(held.value);
      if (typeof raw !== 'object' || raw === null || !('workflow' in raw)) return false;
      const { workflow, ...rest }: Record<string, unknown> = Object.fromEntries(Object.entries(raw));
      yield* beforeWrite;
      const steps = Array.isArray(workflow) ? workflow : [];
      const approvedFirst = approvedFirstIn({
        workflow: steps,
        ...(Array.isArray(rest.gates) ? { gates: rest.gates.map(String) } : {}),
        ...(Array.isArray(rest.approvedFirst) ? { approvedFirst: rest.approvedFirst.map(String) } : {}),
      });
      const stepsFiles = yield* keptIn(keyspace, home, stepsFilesOf(steps));
      const converted = { ...rest, ...(approvedFirst.length ? { approvedFirst } : {}), stepsFiles };
      const written = yield* keyspace
        .write(key, {
          verb: 'update',
          expected: held.revision,
          value: JSON.stringify(converted),
          points: frozenKeysOf(frozenNamedFields(converted)),
        })
        .pipe(
          Effect.as(true),
          Effect.catchTag('KeyRefused', (err) => (err.refusal === 'stale' ? Effect.succeed(false) : Effect.die(err))),
        );
      if (written) return true;
    }
    return yield* Effect.die(
      new Error(
        `steps: the record ${key} was changed by another writer on each of five tries, so its steps are not moved; open the store again once nothing else writes it`,
      ),
    );
  });

/** The digests a converted record names, as `frozenKeysOf` reads them. */
const frozenNamedFields = (record: Record<string, unknown>) => {
  const named = namedOf(record);
  return {
    workflow: named.workflowFiles,
    carried: named.carriedFiles,
    dependencies: named.dependencyFiles,
    steps: named.stepsFiles,
    home: named.frozenHome,
    agents: named.agentFiles === undefined ? undefined : Object.values(named.agentFiles),
  };
};

/**
 * Converts the store `home`'s records, once (`/registry/conversions/steps`): the first process that opens it does the work and the others
 * read the one key. Answers how many records it converted. A copy of the file for a rollback is made before the first thing is written.
 * @param home The store's root folder.
 * @param keyspace The store's keyspace.
 * @param imported How many records the import of run files just made: where it made any, a record of the former layout may be among them,
 * so every record is looked at again though the store is converted.
 */
export const stepsConverted = Effect.fnUntraced(function* (home: string, keyspace: Keyspace, imported: number) {
  const done = CONVERTED.has(home) || (yield* keyspace.get(STEPS_CONVERTED_KEY)) !== undefined;
  if (done && imported === 0) {
    CONVERTED.add(home);
    return 0;
  }
  let copied = false;
  const copy = Effect.suspend(() => {
    if (copied) return Effect.void;
    copied = true;
    return Effect.flatMap(keyspace.copyTo(path.join(home, BEFORE_STEPS)), (made) =>
      made ? Effect.logInfo(`steps: the keyspace was copied to ${BEFORE_STEPS} before it changes`) : Effect.void,
    );
  });
  const keys = yield* keyspace.keys(RUNS_PREFIX);
  const open = new Set((yield* keyspace.keys(OPENRUNS_PREFIX)).map((key) => key.slice(OPENRUNS_PREFIX.length)));
  let finished = 0;
  let unfinished = 0;
  for (const key of keys) {
    if (!(yield* converting(home, keyspace, key, copy))) continue;
    if (open.has(key.slice(RUNS_PREFIX.length))) unfinished += 1;
    else finished += 1;
  }
  const leftover = yield* keyspace.keys(REVISIONS_PREFIX);
  if (leftover.length) yield* copy;
  for (const key of leftover)
    yield* keyspace
      .write(key, { verb: 'delete', expected: null, value: '' })
      .pipe(Effect.catchTag('KeyRefused', (err) => (err.refusal === 'missing' ? Effect.void : Effect.die(err))));
  if (keys.length === 0 && leftover.length === 0) {
    CONVERTED.add(home);
    return 0;
  }
  yield* keyspace
    .write(STEPS_CONVERTED_KEY, {
      verb: 'create',
      expected: null,
      value: JSON.stringify({ at: new Date().toISOString(), head: yield* keyspace.head }),
    })
    .pipe(Effect.catchTag('KeyRefused', (err) => (err.refusal === 'exists' ? Effect.void : Effect.die(err))));
  CONVERTED.add(home);
  if (finished + unfinished + leftover.length > 0)
    yield* Effect.logInfo(
      `steps: ${finished + unfinished} runs moved their steps into the frozen store (${finished} finished, ${unfinished} open); ${leftover.length} leftover revision keys removed`,
    );
  return finished + unfinished;
});
