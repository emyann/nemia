/**
 * An upgrade's record, `<home>/upgrades/<id>.json`: the tag it upgrades to, the release the server ran when it started (`from`), the
 * runtime's task that runs `nemia upgrade <tag>`, and when it started — what `upgradeOf` reads the upgrade back by, and what the store's
 * last upgrade is found by (`lastUpgradeRecord`). Written whole by a temporary file and a rename, and removed once the upgrade's task is
 * forgotten (`forget/own/sweep.verb.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';

/** An upgrade as its record holds it. */
export const UpgradeRecord = Schema.StructWithRest(
  Schema.Struct({
    id: Schema.String,
    tag: Schema.String,
    from: Schema.optionalKey(Schema.String),
    taskId: Schema.String,
    startedAt: Schema.String,
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
export type UpgradeRecord = typeof UpgradeRecord.Type;

/**
 * The folder of the upgrades' records of the store at `home`.
 * @param home The store's folder.
 */
const upgradesDir = (home: string) => path.join(home, 'upgrades');

/**
 * The record of the upgrade `id` of the store at `home`.
 * @param home The store's folder.
 * @param id The upgrade's id.
 */
const upgradeFile = (home: string, id: string) => path.join(upgradesDir(home), `${id}.json`);

/**
 * Writes `record` whole, by a temporary file and a rename, so no reader meets half of one.
 * @param home The store's folder.
 * @param record The upgrade's record, its id naming the file.
 */
export function writeUpgradeRecord(home: string, record: UpgradeRecord) {
  fs.mkdirSync(upgradesDir(home), { recursive: true });
  const hidden = path.join(upgradesDir(home), `.${record.id}-${process.pid}`);
  fs.writeFileSync(hidden, `${JSON.stringify(record, null, 2)}\n`);
  fs.renameSync(hidden, upgradeFile(home, record.id));
}

/**
 * The record of the upgrade `id`, or undefined where the store has none that reads: an id no upgrade was started under is no upgrade.
 * @param home The store's folder.
 * @param id The upgrade's id; one that could leave the folder, or a dot name, reads as none.
 */
export function readUpgradeRecord(home: string, id: string) {
  if (id === '' || id.includes('/') || id.includes('\\') || id.startsWith('.')) return undefined;
  try {
    return Schema.decodeUnknownSync(Schema.fromJsonString(UpgradeRecord))(fs.readFileSync(upgradeFile(home, id), 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Every upgrade's record of the store at `home` that reads, in no order; none where no upgrade was started.
 * @param home The store's folder.
 */
export function upgradeRecords(home: string) {
  let names: string[];
  try {
    names = fs.readdirSync(upgradesDir(home));
  } catch {
    return [];
  }
  return names.flatMap((name) => {
    if (!name.endsWith('.json')) return [];
    const record = readUpgradeRecord(home, name.slice(0, -'.json'.length));
    return record === undefined ? [] : [record];
  });
}

/**
 * Removes the record of an upgrade whose task the engine has forgotten; nothing where there is none.
 * @param home The store's folder.
 * @param id The upgrade's id, as its record holds it.
 */
export const removeUpgradeRecord = (home: string, id: string) => fs.rmSync(upgradeFile(home, id), { force: true });

/**
 * The store's last upgrade: the record of the newest start by `startedAt` (its id breaking a tie), among those that read; undefined where
 * none was started, or none reads.
 * @param home The store's folder.
 */
export function lastUpgradeRecord(home: string) {
  let last: UpgradeRecord | undefined;
  for (const record of upgradeRecords(home)) {
    if (last === undefined || record.startedAt > last.startedAt || (record.startedAt === last.startedAt && record.id > last.id))
      last = record;
  }
  return last;
}
