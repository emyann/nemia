/**
 * Which rows a whole list kept as rows writes (agent-orchestrator, src/keyspace/rows-moved.ts): where the branches stand
 * (`standing_places`) and the programs' tasks (`program_tasks`), each worked out whole by the daemon and mostly the same as the last time.
 * Pure: `rowsMoved` says what to write over the rows held so that they say the list as it is now, and nothing else. A list that did not
 * move writes nothing, so a pass over a store at rest writes no row of it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A row by its key in the table, with what it holds as text. */
export type KeptRow = { readonly key: string; readonly text: string };

/** What is written over the rows held: the rows put, whether new or changed, and the keys of those removed. */
export type RowsMove = { readonly put: readonly KeptRow[]; readonly drop: readonly string[] };

/** Whether `rows` holds `row` as it is, under its key and with its text. */
const holds = (rows: readonly KeptRow[], row: KeptRow) => rows.some((one) => one.key === row.key && one.text === row.text);

/** Whether `rows` holds a row under `key`. */
const names = (rows: readonly KeptRow[], key: string) => rows.some((one) => one.key === key);

/** Whether no two of `rows` share a key. */
const distinctKeys = (rows: readonly KeptRow[]) => rows.every((row, i) => rows.slice(0, i).every((other) => other.key !== row.key));

const rowsMovedSpec = spec<(held: readonly KeptRow[], now: readonly KeptRow[]) => RowsMove>({
  requires: ({ input: [held, now] }) => distinctKeys(held) && distinctKeys(now),
  ensures: {
    movedIsPut: {
      description: 'A row of the list that is not held as it is now is written',
      condition: ({ input: [held, now], output }) => now.every((row) => holds(held, row) || holds(output.put, row)),
    },
    unmovedIsNotPut: {
      description: 'A row held as it is now is not written again',
      condition: ({ input: [held], output }) => output.put.every((row) => !holds(held, row)),
    },
    onlyTheListIsPut: {
      description: 'Only a row of the list is written, as the list says it',
      condition: ({ input: [, now], output }) => output.put.every((row) => holds(now, row)),
    },
    goneIsDropped: {
      description: 'A row held that the list no longer names is removed',
      condition: ({ input: [held, now], output }) => held.every((row) => names(now, row.key) || output.drop.includes(row.key)),
    },
    onlyGoneIsDropped: {
      description: 'Only a row held that the list no longer names is removed',
      condition: ({ input: [held, now], output }) => output.drop.every((key) => names(held, key) && !names(now, key)),
    },
  },
});

/** `rowsMoved`'s type, which `src/keyspace/rows-moved.ts` takes: asked in the transaction that writes the list. */
export type RowsMoved = Implementation<typeof rowsMovedSpec>;
