/**
 * A fix's record, `<home>/fixes/<id>.json`: which need of which factory's workflow it fixes, which of the need's fixes it is, the
 * pattern of the code its output shows, and the runtime's task that runs it — what `fixOf` reads the fix back by. Written whole by a
 * temporary file and a rename; never its answers, which go to the task's environment alone. Removed once the fix's task is forgotten
 * (`forget/own/sweep.verb.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { fileReads } from '../file-reads/file-reads.store.ts';

/** A fix as its record holds it. */
export const FixRecord = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.String,
    need: Schema.String,
    factory: Schema.optionalKey(Schema.String),
    workflow: Schema.optionalKey(Schema.String),
    index: Schema.Number,
    code: Schema.optionalKey(Schema.String),
    taskId: Schema.String,
    startedAt: Schema.String,
    swept: Schema.optionalKey(Schema.Boolean),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
export type FixRecord = typeof FixRecord.Type;

/**
 * The folder of the fixes' records of the store at `home`.
 * @param home The store's root folder.
 */
const fixesDir = (home: string) => path.join(home, 'fixes');

/**
 * The record of the fix `id` of the store at `home`.
 * @param home The store's root folder.
 * @param id The fix's id.
 */
const fixFile = (home: string, id: string) => path.join(fixesDir(home), `${id}.json`);

/**
 * Writes `record` whole, by a temporary file and a rename, so no reader meets half of one.
 * @param home The store's root folder.
 * @param record The fix's record, written to its id's file.
 */
export function writeFixRecord(home: string, record: FixRecord) {
  fs.mkdirSync(fixesDir(home), { recursive: true });
  const file = fixFile(home, record.id);
  const hidden = path.join(fixesDir(home), `.${record.id}-${process.pid}`);
  fs.writeFileSync(hidden, `${JSON.stringify(record, null, 2)}\n`);
  fs.renameSync(hidden, file);
}

/**
 * Every fix's record of the store at `home` that reads, in no order; none where no fix was started.
 * @param home The store's root folder.
 */
export function fixRecords(home: string) {
  let names: string[];
  try {
    names = fileReads.readdirSync(fixesDir(home));
  } catch {
    return [];
  }
  return names.flatMap((name) => {
    if (!name.endsWith('.json')) return [];
    const record = readFixRecord(home, name.slice(0, -'.json'.length));
    return record === undefined ? [] : [record];
  });
}

/**
 * Removes the record of a fix whose task the engine has forgotten; nothing where there is none.
 * @param home The store's root folder.
 * @param id The fix's id, as its record holds it.
 */
export const removeFixRecord = (home: string, id: string) => fs.rmSync(fixFile(home, id), { force: true });

/**
 * The newest record, by `startedAt`, of a fix of the need `of.need` of the factory and workflow `of` names (a field `of` leaves out
 * matches a record that has none), only of its `index` where one is given, or undefined where the store has none.
 * @param home The store's root folder.
 * @param of The need's name, the factory and workflow it is of where it has them, and which of its fixes.
 */
export function latestFixRecord(
  home: string,
  of: { readonly need: string; readonly factory?: string; readonly workflow?: string; readonly index?: number },
) {
  const records = fixRecords(home).filter(
    (record) =>
      record.need === of.need &&
      record.factory === of.factory &&
      record.workflow === of.workflow &&
      (of.index === undefined || record.index === of.index),
  );
  return records.reduce<FixRecord | undefined>((last, r) => (last === undefined || r.startedAt > last.startedAt ? r : last), undefined);
}

/**
 * The record of the fix `id`, or undefined where the store has none that reads: an id no fix was started under is no fix.
 * @param home The store's root folder.
 * @param id The fix's id, as a caller gave it.
 */
export function readFixRecord(home: string, id: string) {
  if (id === '' || id.includes('/') || id.startsWith('.')) return undefined;
  try {
    return Schema.decodeUnknownSync(Schema.fromJsonString(FixRecord))(fileReads.readFileSync(fixFile(home, id), 'utf8'));
  } catch {
    return undefined;
  }
}
