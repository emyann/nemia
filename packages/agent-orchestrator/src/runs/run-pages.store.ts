/**
 * The Run door's reads of many runs, a page at a time (`repositoryOf`, `src/door/repository.store.ts`): a page of runs whole, a page of
 * their columns alone (`RunRef`), and how many there are, each narrowed by the `runs` table's filters. None reads every run whole.
 */
import { Effect } from 'effect';
import type { RunPhase } from '../phase/phase.ts';
import type { Answered } from '../door/asked.ts';
import type { RunRef } from './run-asked.ts';
import { holds, repositoryOf } from '../door/repository.store.ts';
import type { Held } from './marks.store.ts';
import type { RunDoorShape } from './runs.store.ts';

/** A condition that binds nothing, asked by naming it. */
const says = (sql: string) => (_: true) => ({ sql, params: [] });

/** The runs table's filters. `inPlay` keeps a run a write has opened again, or none has judged yet, beside those not finished. */
const FILTERS = {
  card: holds('card'),
  parent: holds('parent'),
  fromCard: says('card IS NOT NULL'),
  inWork: says('card IS NOT NULL OR parent IS NOT NULL'),
  inPlay: says("open = 1 OR state IS NULL OR state <> 'finished'"),
  uncancelled: says('cancelled IS NULL'),
  /** The runs of these ids. */
  among: (ids: readonly string[]) => ({ sql: 'name IN (SELECT value FROM json_each(?))', params: [JSON.stringify(ids)] }),
  unpruned: says('pruned IS NULL'),
  /** The runs the run controller has observed. */
  observed: says('status IS NOT NULL'),
  waiting: says("status IS NOT NULL AND state = 'waiting'"),
  /** The runs whose record or hold names the text: a coarse net, whose catch the caller reads. */
  naming: (text: string) => ({ sql: 'instr(doc, ?) > 0 OR instr(hold, ?) > 0', params: [text, text] }),
};

/** The `runs` table, asked a page at a time. */
export const RUNS = repositoryOf('runs', FILTERS);

type RefRow = {
  readonly name: string;
  readonly card: string | null;
  readonly parent: string | null;
  readonly node: string | null;
  readonly part: string | null;
  readonly created_at: string | null;
  readonly phase: string | null;
};

/** The columns a reference is read off, the step that started a run from the parent's own row of its children. */
const REF_COLUMNS = `name, card, created_at, phase, parent,
  (SELECT node FROM run_children AS c WHERE c.parent = runs.parent AND c.child = runs.name) AS node,
  (SELECT part FROM run_children AS c WHERE c.parent = runs.parent AND c.child = runs.name) AS part`;

const refOf = (row: RefRow) =>
  ({
    id: row.name,
    ...(row.card === null ? {} : { from: { inbox: row.card } }),
    ...(row.parent === null
      ? {}
      : { startedBy: { run: row.parent, node: row.node ?? '', ...(row.part === null || row.part === '' ? {} : { part: row.part }) } }),
    createdAt: row.created_at ?? '',
    ...(row.phase === null ? {} : { phase: row.phase as RunPhase }),
  }) satisfies RunRef;

/**
 * The Run door's reads of the columns: a page of runs by reference, and a count.
 * @param held The keyspace a read reads, or none.
 */
export function runPagesOf(held: Held) {
  const pages: Pick<RunDoorShape['runs'], 'refs' | 'count'> = {
    refs: (asked) =>
      Effect.flatMap(held, (ks) =>
        ks === undefined
          ? Effect.succeed({ items: [] } satisfies Answered<RunRef> as Answered<RunRef>)
          : Effect.map(
              RUNS.page<RefRow>(ks, REF_COLUMNS, asked),
              ({ items, next }) =>
                ({ items: items.map(refOf), ...(next === undefined ? {} : { next }) }) satisfies Answered<RunRef> as Answered<RunRef>,
            ),
      ),
    count: (where) => Effect.flatMap(held, (ks) => (ks === undefined ? Effect.succeed(0) : RUNS.count(ks, where))),
  };
  return pages;
}
