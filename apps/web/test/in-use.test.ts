/**
 * What a run's sessions hold of the machine, as the board says it (lib/inUse.ts): the run's figure, when it is close to a limit, and the
 * CPU rate between two reads of the api's running total.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { followed } from '../src/lib/api/followed.ts';
import { memoryBreakdown, memoryOf, runMemoryOf, type Holding } from '../src/lib/inUse.ts';
import { openAfter, type OpenRuns } from '../src/lib/api/runs.ts';

const MI = 2 ** 20;
const GI = 2 ** 30;
const at = (second: number) => new Date(Date.UTC(2026, 11, 23, 10, 0, second)).toISOString();
const read = (second: number, cpuSeconds: number | null = second, memoryBytes: number | null = GI) => ({
  memoryBytes,
  cpuSeconds,
  at: at(second),
  tasks: ['one'],
});
const filed = (limit: string | null, more = {}) =>
  ({
    memory: { request: '4Gi', limit, askedBytes: 4 * GI, peakBytes: null, peakLimitBytes: null, inUsePeakBytes: null, ...more },
  }) as Holding['filed'];

/** A step whose session, `task`, was read as `inUse`. */
const step = (inUse: ReturnType<typeof read> | undefined, task = 'one') => ({
  name: 'implement',
  taskId: task,
  attempts: { count: 1, latest: null },
  filed: filed('10Gi'),
  ...(inUse ? { inUse } : {}),
});
/** The steps after each read in turn, as the board follows them. */
const reads = (...taken: ReturnType<typeof step>[]) =>
  taken.reduce<Array<ReturnType<typeof step> & Pick<Holding, 'inUseBefore'>>>((was, now) => followed([now], was), []);

describe('memoryOf: what a step holds, against its limit', () => {
  const rows: Array<[string, Holding, { live: boolean; near: boolean; limit: number | null } | null]> = [
    [
      'just under 90% of its limit',
      { name: 'a', taskId: 'one', filed: filed('100Mi'), inUse: read(0, 0, 90 * MI - 1) },
      { live: true, near: false, limit: 100 * MI },
    ],
    [
      'at 90% of its limit',
      { name: 'a', taskId: 'one', filed: filed('100Mi'), inUse: read(0, 0, 90 * MI) },
      { live: true, near: true, limit: 100 * MI },
    ],
    ['a decimal limit', { name: 'a', taskId: 'one', filed: filed('1.5Gi'), inUse: read(0) }, { live: true, near: false, limit: 1.5 * GI }],
    [
      'a limit in plain bytes',
      { name: 'a', taskId: 'one', filed: filed('1000'), inUse: read(0, 0, 10) },
      { live: true, near: false, limit: 1000 },
    ],
    ['no limit', { name: 'a', taskId: 'one', filed: filed(null), inUse: read(0) }, { live: true, near: false, limit: null }],
    [
      'ended at its limit: a peak is never near',
      { name: 'a', taskId: 'one', filed: filed('1Gi', { peakLimitBytes: 2 * GI, inUsePeakBytes: 2 * GI }) },
      { live: false, near: false, limit: 2 * GI },
    ],
    [
      "a check's command alone, over what its session was given: no limit is its own",
      { name: 'a', taskId: 'one', filed: filed('100Mi'), inUse: { ...read(0, 0, 200 * MI), tasks: ['one-check'] } },
      { live: true, near: false, limit: null },
    ],
    [
      "a session and a check's command together: the limit is of the session alone",
      { name: 'a', taskId: 'one', filed: filed('100Mi'), inUse: { ...read(0, 0, 200 * MI), tasks: ['one', 'one-check'] } },
      { live: true, near: false, limit: null },
    ],
    ['never measured', { name: 'a', taskId: 'one', filed: filed('1Gi') }, null],
    ['not told by the kernel', { name: 'a', taskId: 'one', filed: null, inUse: read(0, 0, null) }, null],
  ];
  for (const [name, holding, expected] of rows)
    test(name, () => {
      const memory = memoryOf(holding);
      assert.deepEqual(memory && { live: memory.live, near: memory.near, limit: memory.limit }, expected);
    });
});

describe('runMemoryOf: the figure a run says', () => {
  const holding = (name: string, bytes: number, limit = '10Gi') =>
    ({ name, taskId: 'one', filed: filed(limit), inUse: read(0, 0, bytes) }) satisfies Holding;
  test('two sessions are said together, each under it', () => {
    const memory = runMemoryOf([holding('a', GI), holding('b', 2 * GI)])!;
    assert.equal(memory.said, '3Gi');
    assert.deepEqual(
      memoryBreakdown(memory).rows.map((row) => `${row.what} ${row.said}`),
      ['a 1Gi', 'b 2Gi'],
    );
  });
  test('one of two near its limit is the one said, with its limit', () =>
    assert.equal(runMemoryOf([holding('a', GI), holding('b', 2 * GI, '2Gi')])!.said, '2Gi of 2Gi'));
  test('an ended step holds nothing', () =>
    assert.equal(runMemoryOf([{ name: 'a', taskId: 'one', filed: filed('1Gi', { inUsePeakBytes: GI }) }]), null));
});

describe('followed: the CPU rate between two reads', () => {
  const rows: Array<[string, ReturnType<typeof step>[], number | null]> = [
    ['the first read says none', [step(read(0, 0))], null],
    ['two reads ten seconds apart', [step(read(0, 0)), step(read(10, 20))], 2],
    ['the last two reads alone', [step(read(0, 0)), step(read(10, 20)), step(read(20, 30))], 1],
    ['reads too close wait for the older one', [step(read(0, 0)), step(read(2, 100)), step(read(6, 12))], 2],
    ['a burst alone says none', [step(read(0, 0)), step(read(1, 9))], null],
    ['another session starts over', [step(read(0, 0)), step(read(10, 20), 'two')], null],
    ['other tasks than the read before starts over', [step(read(0, 0)), step({ ...read(10, 20), tasks: ['one-check'] })], null],
    ['a gap in the reads starts over', [step(read(0, 0)), step(undefined), step(read(10, 20))], null],
    ['a total the kernel did not tell', [step(read(0, 0)), step(read(10, null))], null],
  ];
  for (const [name, taken, cores] of rows) test(name, () => assert.equal(memoryOf(reads(...taken)[0])?.cores ?? null, cores));
});

test('openAfter: a run is followed as it moves from waiting to in flight, and one not judged is left as it is', () => {
  const frame = (part: 'waiting' | 'inFlight', inUse: ReturnType<typeof read>) =>
    ({
      asOf: at(0),
      counts: { waiting: 0, inFlight: 0, onParts: 0, finished: 0 },
      waiting: [],
      inFlight: [],
      onParts: [],
      [part]: [
        { id: 'r', steps: [step(inUse)] },
        { id: 'u', factory: null, unjudged: 'no' },
      ],
    }) as unknown as OpenRuns;
  const [run, unjudged] = openAfter(frame('inFlight', read(10, 20)), frame('waiting', read(0, 0))).inFlight;
  assert.ok(run && 'steps' in run);
  assert.equal(memoryOf(run.steps[0])?.cores, 2);
  assert.deepEqual(unjudged, { id: 'u', factory: null, unjudged: 'no' });
});
