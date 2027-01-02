/**
 * The repository layer's rules (`src/door/repository.store.ts`): a list asked with no limit is a page, a walk holds one page at a time,
 * and a store's table is queried only by the door that owns it. The table names a file outside its owner may still query are counted in
 * `NOT_YET`, which only shrinks: each is a read to move behind its door.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { LIST_PAGE } from 'objects';
import { scratch } from 'test-kit/scratch';
import { sourcesUnder } from 'test-kit/debt';
import { walked } from '../src/door/repository.store.ts';
import { RunDoor, runDoorKeyspace, runRefs, runsKept } from '../src/runs/runs.store.ts';
import { doorFrom } from './door-walks.ts';
import { aRun } from './run-walks.ts';

const PKG = path.join(import.meta.dirname, '..');

/** The folders each table's queries belong to; the keyspace, which makes and migrates every table, is no reader of one. */
const OWNERS: Readonly<Record<string, readonly string[]>> = {
  runs: ['runs'],
  run_asks: ['runs'],
  run_duties: ['runs'],
  run_events: ['runs'],
  run_said: ['runs'],
  run_children: ['runs'],
  session_attempts: ['stats'],
  activity_spans: ['stats'],
  card_claims: ['runs'],
  cards: ['cards'],
  proposals: ['proposal'],
  chat_lines: ['chat'],
  chat_reads: ['chat'],
  standing_places: ['standing'],
  standing_read: ['standing'],
  passes: ['meter'],
  pass_cost: ['meter'],
  pass_ceilings: ['daemon'],
  schedule_tries: ['factory'],
  program_tasks: ['program'],
};

/** The queries outside their table's owner, by file. */
const NOT_YET: Readonly<Record<string, number>> = {
  'src/run-list/run-list.verb.ts': 4,
  'src/run-status/run-status.store.ts': 4,
  'src/run-status/run-status.verb.ts': 1,
  'src/store-files/uploads.store.ts': 2,
};

/** How many queries of a table another folder owns each source file makes. */
const strays = () => {
  const found: Record<string, number> = {};
  for (const [at, text] of Object.entries(sourcesUnder(PKG, 'src', []))) {
    const [, folder] = at.split(path.sep);
    if (folder === undefined || folder === 'keyspace') continue;
    for (const [, table] of text.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-z_]+)\b/g))
      if (table !== undefined && OWNERS[table]?.includes(folder) === false) found[at] = (found[at] ?? 0) + 1;
  }
  return found;
};

test('a table is queried by the door that owns it alone, but for the reads still to move', () => {
  assert.deepEqual(
    strays(),
    NOT_YET,
    'ask the table through its door (RunDoor, CardDoor, ProposalDoor), or take a moved read out of NOT_YET',
  );
});

test('no source of this layer asks the engine for every task: a list names its tasks, and a look at what is moving reads the unfinished', () => {
  const whole = Object.entries(sourcesUnder(PKG, 'src', [])).filter(([, text]) => /\b(?:e|engine)\.list\(\s*\)/.test(text));
  assert.deepEqual(
    whole.map(([file]) => file),
    [],
  );
});

test('a list asked with no limit holds the default page, and a walk of the store reads every run, a page at a time', async () => {
  const door = doorFrom(RunDoor, runDoorKeyspace(scratch('wf-repository-')));
  const ids = Array.from({ length: 120 }, (_, i) => `r-${String(i).padStart(3, '0')}`);
  for (const id of ids) Effect.runSync(door.runs.create(aRun(id)));
  const page = Effect.runSync(door.runs.page({}));
  assert.equal(page.items.length, LIST_PAGE.byDefault);
  assert.equal(page.next, ids[LIST_PAGE.byDefault - 1]);
  const sizes: number[] = [];
  const counted = {
    ...door,
    runs: {
      ...door.runs,
      page: (...asked: Parameters<typeof door.runs.page>) => {
        sizes.push(asked[0].limit ?? 0);
        return door.runs.page(...asked);
      },
    },
  };
  assert.deepEqual(
    Effect.runSync(
      Effect.provideService(
        runsKept({}, (run) => [run.id]),
        RunDoor,
        counted,
      ),
    ),
    ids,
  );
  assert.deepEqual(sizes, [50, 50, 50], 'three pages, none of the whole store');
  assert.deepEqual(
    Effect.runSync(Effect.provideService(runRefs({ inPlay: true }), RunDoor, door)).map((ref) => ref.id),
    ids,
  );
});

test('a walk stops at the page that answers', () => {
  let reads = 0;
  const kept = Effect.runSync(
    walked(
      ({ after }) => Effect.sync(() => ({ items: [++reads], next: `${after ?? ''}x` })),
      (items) => Effect.succeed(items),
      { enough: (seen) => seen.length === 2 },
    ),
  );
  assert.deepEqual([kept, reads], [[1, 2], 2]);
});
