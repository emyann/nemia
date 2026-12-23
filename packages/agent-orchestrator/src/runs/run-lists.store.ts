/**
 * The Run door's reads that ask the `runs` table's columns alone: a run's stamp, every run's stamp, the runs open, the runs finished and
 * every run there is.
 */
import { Effect } from 'effect';
import type { RunDoorShape } from './runs.store.ts';
import { sweepKept } from './kept-runs.store.ts';
import type { Held } from './marks.store.ts';

/**
 * The Run door's reads of the run rows' stamps, which are open, which are finished and which there are, from the keyspace read `held`.
 * @param held The keyspace a read reads, or none.
 */
export function runListsOf(held: Held) {
  const lists: Pick<RunDoorShape['runs'], 'stamp' | 'stamps' | 'opened' | 'finished' | 'ids'> = {
    stamp: (id) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(undefined)
          : Effect.map(
              ks.rows.all<{ readonly stamp: number }>("SELECT stamp_revision AS stamp FROM runs WHERE namespace = '' AND name = ?", [id]),
              (rows) => (rows[0] === undefined ? undefined : String(rows[0].stamp)),
            ),
      ),
    stamps: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed(new Map<string, string>())
          : Effect.map(
              ks.rows.all<{ readonly name: string; readonly stamp: number }>('SELECT name, stamp_revision AS stamp FROM runs'),
              (rows) => {
                sweepKept(
                  ks,
                  rows.map((row) => row.name),
                );
                return new Map(rows.map((row) => [row.name, String(row.stamp)]));
              },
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
    finished: () =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed([] as string[])
          : Effect.map(ks.rows.all<{ readonly name: string }>("SELECT name FROM runs WHERE state = 'finished' ORDER BY name"), (rows) =>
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
