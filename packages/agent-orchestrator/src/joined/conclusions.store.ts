/**
 * What a join hands on, kept as `parts.json` in the join's artifacts folder: each part of its split, how it ended, and what its run
 * concluded. Written whole before the join is marked passed, and read by every try of the steps right after it, so a part retried or
 * forgotten later changes nothing of what they are told.
 */
import { Option, Schema } from 'effect';
import type { JoinedParts, ParentCloseout } from '../brief/index.ts';
import { partsText, partsWritten } from '../store-files/step-files.store.ts';
import type { Run } from '../record/record.ts';

const Account = Schema.Struct({ name: Schema.String, summary: Schema.String, output: Schema.Record(Schema.String, Schema.Unknown) });

const Unreadable = Schema.Struct({ name: Schema.String, unreadable: Schema.String });

const Concluded = Schema.Union([
  Schema.Struct({ run: Schema.String, asked: Schema.String, steps: Schema.Array(Schema.Union([Account, Unreadable])) }),
  Schema.Struct({ run: Schema.String, unreadable: Schema.String }),
]);

const Conclusions = Schema.Struct({
  split: Schema.String,
  parts: Schema.Array(
    Schema.Struct({
      part: Schema.String,
      run: Schema.String,
      ended: Schema.Literals(['succeeded', 'failed', 'cancelled', 'going']),
      concluded: Concluded,
    }),
  ),
});

/** What a join hands on, as its file holds it. */
export type Conclusions = typeof Conclusions.Type;

const conclusionsIn = Schema.decodeUnknownOption(Schema.fromJsonString(Conclusions));

/**
 * Write what a join hands on, whole (`partsWritten`).
 * @param home The store's home folder.
 * @param run The run of the join.
 * @param join The join's name.
 * @param conclusions Its split and what each part concluded.
 */
export function concluded(home: string, run: Pick<Run, 'id'>, join: string, conclusions: Conclusions) {
  partsWritten(home, run, join, `${JSON.stringify(conclusions, null, 2)}\n`);
}

/**
 * What the join `join` hands the steps right after it: its parts and how each ended, then what each concluded. A file that is gone or
 * does not read says so in each part's place, off the join's record, rather than hand nothing in silence.
 * @param home The store's home folder.
 * @param run The run of the join.
 * @param join The join's name.
 */
export function joinedHanded(home: string, run: Pick<Run, 'id' | 'steps'>, join: string) {
  const record = run.steps[join]?.join;
  const none: readonly (JoinedParts | ParentCloseout)[] = [];
  if (record === undefined) return none;
  const text = partsText(home, run, join);
  const read = text === null ? undefined : Option.getOrUndefined(conclusionsIn(text));
  if (read === undefined) {
    const unreadable = `the file the join ${join} kept of it does not read`;
    return none.concat([
      { join, split: record.split, parts: record.parts.map(({ part, run: id }) => ({ part, run: id, ended: 'unread' as const })) },
      ...record.parts.map((p) => ({ run: p.run, unreadable, how: 'joined' as const, succeeded: false })),
    ]);
  }
  return none.concat([
    { join, split: read.split, parts: read.parts.map(({ part, run: id, ended }) => ({ part, run: id, ended })) },
    ...read.parts.map((p) => ({ ...p.concluded, how: 'joined' as const, succeeded: p.ended === 'succeeded' })),
  ]);
}
