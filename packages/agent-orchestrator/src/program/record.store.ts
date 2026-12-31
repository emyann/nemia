/**
 * The programs' controller's record (`<home>/programs.json`): each task it keeps, the program it runs, and the factories it serves and
 * those it was told to leave and may still work for. What a reader finds a factory's program's task by, and what says which factories a
 * shared program may act in now.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';

/**
 * A task the controller keeps: its id, its program's name, whether factories share it, the number of its last telling, the factories it
 * serves, and those it was told to leave and may still work for. A task that is not shared has one factory, served or left.
 */
const KeptProgramSchema = Schema.Struct({
  id: Schema.String,
  program: Schema.String,
  shared: Schema.Boolean,
  generation: Schema.Finite,
  factories: Schema.Array(Schema.String),
  leaving: Schema.Array(Schema.String),
});
export type KeptProgram = typeof KeptProgramSchema.Type;

/** The record as it is read: a task, or, in a record written before factories shared one, its bare id. */
const RecordSchema = Schema.fromJsonString(Schema.Array(Schema.Union([Schema.String, KeptProgramSchema])));

/** The record's file in the store. */
const recordFile = (home: string) => path.join(home, 'programs.json');

/**
 * The record as it is written, or none where there is none or one that does not read: its tasks, and the bare ids of an older one.
 * @param home The store's root folder.
 */
export const programsRecorded = (home: string) => {
  try {
    return Schema.decodeUnknownSync(RecordSchema)(fileReads.readFileSync(recordFile(home), 'utf8'));
  } catch {
    return [];
  }
};

/**
 * The tasks the controller keeps, a reader's: a record of bare ids says nothing until the controller has read it.
 * @param home The store's root folder.
 */
export const programsKept = (home: string) => programsRecorded(home).filter((one) => typeof one !== 'string');

/**
 * The record, written whole where it changed: a daemon killed while it writes leaves the one before, never an empty one, which would
 * forget the tasks it filed and leave their processes running beside their successors.
 * @param home The store's root folder.
 * @param kept The tasks the controller keeps.
 */
export const programsWritten = (home: string, kept: readonly KeptProgram[]) => {
  const text = `${JSON.stringify(kept, null, 2)}\n`;
  const file = recordFile(home);
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) writeWhole(file, text);
};

/**
 * The factories the task `task` serves now, none where the controller keeps none under that id: what a shared program may act in.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const factoriesServed = (home: string, task: string) => programsKept(home).find((one) => one.id === task)?.factories ?? [];
