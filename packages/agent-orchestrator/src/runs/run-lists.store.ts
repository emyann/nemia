/**
 * The Run door's reads that ask the `runs` table's columns alone: a run's stamp, every run's stamp, the runs open and every run there is.
 */
import { Effect } from 'effect';
import type { RunId } from '../record/record.model.ts';
import type { DoorOf } from '../door/door.store.ts';
import type { RunStore } from '../record/record.ts';
import type { Held } from './marks.store.ts';

type Shape = DoorOf<RunStore, RunId>;

/**
 * The Run door's reads of the run rows' stamps, which are open and which there are, from the keyspace read `held`.
 * @param held The keyspace a read reads, or none.
 */
export function runListsOf(held: Held) {
  const lists: Pick<Shape['runs'], 'stamp' | 'stamps' | 'opened' | 'ids'> = {
    stamp: (id, options) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(undefined)
          : Effect.map(
              ks.rows.all<{ readonly stamp: number }>(
                `SELECT ${options?.facts === true ? 'facts_revision' : 'stamp_revision'} AS stamp FROM runs WHERE namespace = '' AND name = ?`,
                [id],
              ),
              (rows) => (rows[0] === undefined ? undefined : String(rows[0].stamp)),
            ),
      ),
    stamps: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(new Map<string, string>())
          : Effect.map(
              ks.rows.all<{ readonly name: string; readonly stamp: number }>('SELECT name, stamp_revision AS stamp FROM runs'),
              (rows) => new Map(rows.map((row) => [row.name, String(row.stamp)])),
            ),
      ),
    opened: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>('SELECT name FROM runs WHERE open = 1 ORDER BY name'), (rows) =>
              rows.map((row) => row.name),
            ),
      ),
    ids: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>('SELECT name FROM runs ORDER BY name'), (rows) =>
              rows.map((row) => row.name),
            ),
      ),
  };
  return lists;
}
