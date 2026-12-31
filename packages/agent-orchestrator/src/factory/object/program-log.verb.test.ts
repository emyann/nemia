/**
 * What a program printed, a page at a time (`programLog`), over the engine's stand-in, under a factory whose tree declares one program,
 * filed by a beat of the programs' controller. How a page is cut is the runtime's (`outputPageCut`), and which attempt and how many lines a
 * read is of is proved (`contracts/program-log-asked.contract.ts`): here, that a read reaches the attempt it names, and each refusal.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { engineOf } from '../../runtime-client.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { addFactoryAt, programsBeatAt } from '../../../testing.ts';
import { factoriesDirAt } from '../factory.store.ts';
import { Invalid, NotFound } from '../../refusal/refusal.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { PROGRAM_LOG_BYTES } from '../../program/index.ts';
import { programLog, type ProgramLogQuery } from './program-log.verb.ts';

/**
 * A store whose factory `mill` declares the program `writer`, another where it is told so, its engine's stand-in, a beat of the
 * controller, and a read of a log.
 */
const world = async () => {
  const root = scratch('wf-program-log-');
  const stand = testEngine();
  const place = testPlace();
  const e = engineOf(stand.layer);
  const declare = (run: string, factory = 'mill', shared = false) => {
    const tree = path.join(factoriesDirAt(root), factory, 'tree');
    if (!fs.existsSync(tree)) addFactoryAt(root, { name: factory, volumes: [], template: { source: 'press', version: '1.0.0' } });
    fs.mkdirSync(path.join(tree, 'workflows/carried'), { recursive: true });
    fs.writeFileSync(
      path.join(tree, 'factory.json'),
      JSON.stringify({ workflows: [], hires: {}, programs: { writer: { run, writes: ['ci'], ...(shared ? { shared } : {}) } } }),
    );
  };
  declare('node writer.ts');
  const beat = async () => {
    await programsBeatAt(root, e);
    return stand.specs.at(-1)?.id ?? assert.fail('the beat filed its task');
  };
  const asking = (name: string, query: ProgramLogQuery, factory = 'mill') =>
    programLog(e, root, factory, name, query).pipe(Effect.provideService(StoreRoot, root), Effect.provide(place.layer));
  const read = (query: ProgramLogQuery = {}, factory = 'mill') => Effect.runPromise(asking('writer', query, factory));
  const refused = (query: ProgramLogQuery, name = 'writer') => Effect.runPromise(Effect.flip(asking(name, query)));
  return { stand, declare, beat, read, refused };
};

/** The query keys a refusal names. */
const fieldsOf = (err: unknown) => (err instanceof Invalid ? err.details?.causes?.map((cause) => cause.field) : undefined);

test('a program not started yet has printed no line, and names no start', async () => {
  const { beat, read } = await world();
  await beat();
  assert.deepEqual(await read(), { attempt: null, running: false, lines: [] });
});

test('the last lines of the latest start by default, those before them by their position, and an earlier start by its number', async () => {
  const { stand, beat, read } = await world();
  const id = await beat();
  stand.settle(id, 'working', { printed: { stdout: 'first start\n' } });
  stand.restart(id);
  stand.settle(id, 'working', { printed: { stdout: 'one\ntwo\nthree\n' } });
  const last = await read({ limit: '2' });
  assert.deepEqual([last.attempt, last.running, last.lines], [2, true, ['two', 'three']]);
  const earlier = await read({ limit: '2', before: last.before });
  assert.deepEqual([earlier.lines, earlier.before], [['one'], undefined]);
  const first = await read({ attempt: '1' });
  assert.deepEqual([first.attempt, first.running, first.lines], [1, false, ['first start']]);
});

test('a position kept across a restart reads on in the start it was given in', async () => {
  const { stand, beat, read } = await world();
  const id = await beat();
  stand.settle(id, 'working', { printed: { stdout: 'one\n' } });
  const { next } = await read();
  stand.settle(id, 'working', { printed: { stdout: 'one\ntwo\n' } });
  stand.restart(id);
  stand.settle(id, 'working', { printed: { stdout: 'again\n' } });
  const on = await read({ from: next });
  assert.deepEqual([on.attempt, on.lines], [1, ['two']]);
});

test('a position whose lines are no longer kept answers the first lines kept, and says so; the page after them does not', async () => {
  const { stand, beat, read } = await world();
  const id = await beat();
  stand.settle(id, 'working', { printed: { stdout: 'one\n' } });
  const { next } = await read();
  stand.settle(id, 'working', { printed: { stdout: 'one\ntwo\nthree\nfour\n', lost: 8 } });
  const lost = await read({ from: next, limit: '1' });
  assert.deepEqual([lost.lines, lost.gone, lost.before], [['three'], true, undefined]);
  const on = await read({ from: lost.next });
  assert.deepEqual([on.lines, on.gone], [['four'], undefined]);
  const back = await read({ before: next });
  assert.deepEqual([back.lines, back.gone, back.before], [[], true, undefined]);
});

test('a start too old to be kept answers no line, says so, and gives no position to read on from', async () => {
  const { stand, beat, read } = await world();
  const id = await beat();
  stand.settle(id, 'working', { printed: { stdout: 'first start\n' } });
  for (let started = 1; started <= 5; started++) stand.restart(id);
  assert.deepEqual(await read({ attempt: '1' }), { attempt: 1, running: false, lines: [], gone: true });
});

test('of a program factories share, each reads its own lines and those about none, and a line cut by its page is nobody else’s to read', async () => {
  const { stand, declare, beat, read } = await world();
  for (const factory of ['mill', 'press']) declare('node writer.ts', factory, true);
  const id = await beat();
  assert.equal(stand.specs.length, 1, 'one task serves both');
  const long = `[factory/press] ${'x'.repeat(PROGRAM_LOG_BYTES)}`;
  stand.settle(id, 'working', { printed: { stdout: `${long}\n[factory/mill] landed\nstarting\n[factory/press] waits\n` } });
  const mine = await read();
  assert.deepEqual(mine.lines, ['[factory/mill] landed', 'starting']);
  assert.deepEqual((await read({ before: mine.before })).lines, []);
  assert.deepEqual((await read({}, 'press')).lines, ['starting', '[factory/press] waits']);
});

describe('REFUSED', () => {
  test('a position of what the program printed before it was filed again', async () => {
    const { stand, declare, beat, read, refused } = await world();
    const first = await beat();
    stand.settle(first, 'working', { printed: { stdout: 'one\n' } });
    const { next } = await read();
    declare('node other.ts');
    await beat();
    stand.settle(first, 'stopped');
    stand.settle(await beat(), 'working', { printed: { stdout: 'two\n' } });
    assert.deepEqual(fieldsOf(await refused({ from: next })), ['query.from']);
  });

  test('a start it has not, a count that is none, a text that is no position, and two places at once, each by its key', async () => {
    const { stand, beat, read, refused } = await world();
    stand.settle(await beat(), 'working', { printed: { stdout: 'one\n' } });
    const { next } = await read();
    assert.deepEqual(fieldsOf(await refused({ attempt: '2' })), ['query.attempt']);
    assert.deepEqual(fieldsOf(await refused({ limit: 'all' })), ['query.limit']);
    assert.deepEqual(fieldsOf(await refused({ before: 'latest' })), ['query.before']);
    assert.deepEqual(fieldsOf(await refused({ attempt: '1', from: next })), ['query.from']);
  });

  test('a program the factory does not declare', async () => {
    const { refused } = await world();
    assert.ok((await refused({}, 'reader')) instanceof NotFound);
  });
});
