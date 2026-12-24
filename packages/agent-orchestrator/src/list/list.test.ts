/**
 * A parked step in `nemia get runs`: the word `paused`, with the call it stopped after or the call it cut, reason `Paused`, read through
 * the listing's `parkedOf`; the feed's word for it names the same reason (`test/assessed.ts`'s `listing`). And a step whose session or
 * check the kernel killed at its memory limit, said in its note off the listing's `memoryOf`, with nothing else of its row changed; and
 * so a queued step the runtime holds back, off the listing's `admissionWaitOf`: the memory it needs and the room, or its pool's slots.
 * So a step whose session or check never started, with why, off the listing's `startErrorOf`.
 * And an `unsigned` command node whose answer the runtime cut at its cap, said in its note off the listing's `answerOf`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { listing, phases, run, step, STEPS } from '../../test/assessed.ts';
import type { AttemptMemory } from '../views/views-words.ts';
import { queuedForOf, type HeldBack } from './list.ts';
import { TERMINATION_MESSAGE_BYTES } from 'agent-runtime/vocabulary';

/** The implement row of a run whose implement is at work as `t1`, parked as `parked` says. */
const implementRow = (parked: { after?: string; cut?: string } | undefined) => {
  const listed = listing({
    steps: STEPS,
    run: run({ implement: 't1', review: null }),
    phaseOf: phases({ t1: 'running' }),
    closeoutOf: () => undefined,
    parkedOf: (id) => (id === 't1' ? parked : undefined),
  });
  const row = listed.steps.find((s) => s.name === 'implement');
  assert.ok(row, 'the implement row is listed');
  return row;
};

describe('a parked step says paused, with the call it stopped after or the call it cut, reason Paused', () => {
  test('held after its call to Read: paused after its call to Read', () => {
    const row = implementRow({ after: 'Read' });
    assert.deepEqual([row.message, row.reason, row.phase], ['paused after its call to Read', 'Paused', 'running']);
  });
  test('held between two calls with no call kept: paused', () => {
    const row = implementRow({});
    assert.deepEqual([row.message, row.reason], ['paused', 'Paused']);
  });
  test('parked with its call to Bash cut: paused, its call to Bash cut', () => {
    const row = implementRow({ cut: 'Bash' });
    assert.deepEqual([row.message, row.reason], ['paused, its call to Bash cut', 'Paused']);
  });
  test('a step not parked says the engine’s word, as before', () => {
    const row = implementRow(undefined);
    assert.deepEqual([row.message, row.reason], ['running', 'Running']);
  });
});

const GI = 1024 ** 3;
const KILLED: AttemptMemory = { limitBytes: 4 * GI, peakBytes: 4 * GI, oomKills: 1 };

describe('a step killed at its memory limit says so in its note, and one with no kill reads unchanged', () => {
  const listed = (memoryOf?: (id: string) => AttemptMemory | undefined, own?: string) =>
    listing({
      steps: [{ ...step('implement'), ...(own ? { memory: own } : {}) }, STEPS[1]],
      run: run(
        { implement: 't1', review: null },
        { steps: { implement: { taskId: 't1', check: { taskId: 'c1' } }, review: { taskId: null } } },
      ),
      phaseOf: phases({ t1: 'failed', c1: 'failed' }),
      closeoutOf: () => undefined,
      ...(memoryOf ? { memoryOf } : {}),
    });
  const implement = (l: ReturnType<typeof listed>) => {
    const row = l.steps.find((s) => s.name === 'implement');
    assert.ok(row, 'the implement row is listed');
    return row;
  };
  test('its session killed: the note says out of memory and the limit, and nothing else of the row moves', () => {
    const before = implement(listed());
    const after = implement(listed((id) => (id === 't1' ? KILLED : undefined)));
    for (const fact of ['out of memory', '4Gi', 'WF_MEMORY_LIMIT']) assert.ok(after.note?.includes(fact), fact);
    assert.deepEqual([after.message, after.reason, after.phase], [before.message, before.reason, before.phase]);
  });
  test('a step naming its own memory: is told to raise it, not WF_MEMORY_LIMIT', () => {
    const note = implement(listed((id) => (id === 't1' ? KILLED : undefined), '4Gi')).note ?? '';
    assert.ok(note.includes("step's memory:"));
    assert.ok(!note.includes('WF_MEMORY_LIMIT'));
  });
  test('its check killed: the note says the check, naming WF_MEMORY_LIMIT', () => {
    const note = implement(listed((id) => (id === 'c1' ? KILLED : undefined))).note ?? '';
    assert.ok(note.includes('check out of memory'));
    assert.ok(note.includes('WF_MEMORY_LIMIT'));
  });
  test('its check killed by the machine, under its own limit: the note says the machine, naming no WF_MEMORY_LIMIT', () => {
    const note = implement(listed((id) => (id === 'c1' ? { ...KILLED, oom: 0 } : undefined))).note ?? '';
    assert.ok(note.includes('check out of memory') && note.includes('machine'));
    assert.ok(!note.includes('WF_MEMORY_LIMIT'));
  });
  test('no record, or a record with no kill: the listing is the one built without memoryOf', () => {
    assert.deepEqual(
      listed(() => undefined),
      listed(),
    );
    assert.deepEqual(
      listed(() => ({ limitBytes: 4 * GI, peakBytes: GI, oomKills: 0 })),
      listed(),
    );
  });
});

describe('a step whose session or check never started says why in its note, and nothing else of its row moves', () => {
  const listed = (startErrorOf?: (id: string) => string | undefined, tasks?: Record<string, string>) =>
    listing({
      steps: STEPS,
      run: run(
        { implement: 't1', review: null },
        { steps: { implement: { taskId: 't1', check: { taskId: 'c1', ...(tasks ? { tasks } : {}) } }, review: { taskId: null } } },
      ),
      phaseOf: phases({ t1: 'failed', c1: 'failed', c2: 'failed' }),
      closeoutOf: () => undefined,
      ...(startErrorOf ? { startErrorOf } : {}),
    });
  const checks = { types: 'c1', own: 'c2' };
  for (const [name, taskId, tasks, says] of [
    ['its session', 't1', undefined, ''],
    ['its check', 'c1', undefined, 'check'],
    ['the first of its named checks', 'c1', checks, 'types'],
    ['a later one of its named checks', 'c2', checks, 'own'],
  ] as const)
    test(`${name} refused: the words are in the note`, () => {
      const refused = (id: string) => (id === taskId ? 'no path /a/next' : undefined);
      const [before, after] = [listed(undefined, tasks), listed(refused, tasks)].map((l) => l.steps[0]);
      assert.ok(after?.note?.includes('no path /a/next') && after.note.includes(says), after?.note);
      assert.deepEqual({ ...after, note: before?.note }, { ...before, note: before?.note });
    });
  test('nothing refused: the listing is the one built without startErrorOf', () =>
    assert.deepEqual(
      listed(() => undefined),
      listed(),
    ));
});

describe('an unsigned command node whose answer filled the runtime cap says the cap and the bytes kept in its note', () => {
  const listed = (answer: string | undefined, command = true) =>
    listing({
      steps: [{ ...step('implement'), ...(command ? { run: 'node approve.ts' } : {}) }, STEPS[1]],
      run: run({ implement: 't1', review: null }),
      phaseOf: phases({ t1: 'succeeded' }),
      closeoutOf: () => undefined,
      answerOf: (id) => (id === 't1' ? answer : undefined),
    });
  const implement = (l: ReturnType<typeof listed>) => {
    const row = l.steps.find((s) => s.name === 'implement');
    assert.ok(row, 'the implement row is listed');
    return row;
  };
  const CUT = `{"approved":["${'a'.repeat(TERMINATION_MESSAGE_BYTES)}`.slice(0, TERMINATION_MESSAGE_BYTES);
  test('its answer cut at the cap: unsigned, the note naming the cap and the bytes kept', () => {
    const row = implement(listed(CUT));
    assert.equal(row.message, 'unsigned');
    for (const fact of [`${TERMINATION_MESSAGE_BYTES}-byte cap`, `${TERMINATION_MESSAGE_BYTES} bytes kept`])
      assert.ok(row.note?.includes(fact), fact);
  });
  test('an answer under the cap, none, or a session step: the listing is the one built with no answer', () => {
    assert.deepEqual(implement(listed('[1, 2]')), implement(listed(undefined)));
    assert.equal(implement(listed(undefined)).note, undefined);
    assert.equal(implement(listed(CUT, false)).note, implement(listed(undefined, false)).note);
  });
});

describe('a queued step the runtime holds says why in its note: the memory it needs and the room, or the pool, its ceiling and WF_MAX_CONCURRENT', () => {
  const listed = (admissionWaitOf?: (id: string) => HeldBack | undefined) =>
    listing({
      steps: STEPS,
      run: run(
        { implement: 't1', review: null },
        { steps: { implement: { taskId: 't1', check: { taskId: 'c1' } }, review: { taskId: null } } },
      ),
      phaseOf: phases({ t1: 'pending', c1: 'pending' }),
      closeoutOf: () => undefined,
      ...(admissionWaitOf ? { admissionWaitOf } : {}),
    });
  const implement = (l: ReturnType<typeof listed>) => {
    const row = l.steps.find((s) => s.name === 'implement');
    assert.ok(row, 'the implement row is listed');
    return row;
  };
  test('a memory wait: the note names memory, the need and the room, and nothing else of the row moves', () => {
    const before = implement(listed());
    const after = implement(listed((id) => (id === 't1' ? { for: 'memory', needBytes: 2.5 * GI, roomBytes: GI } : undefined)));
    for (const fact of ['memory', '2.5Gi', '1Gi']) assert.ok(after.note?.includes(fact), fact);
    assert.deepEqual([after.message, after.reason, after.phase], [before.message, before.reason, before.phase]);
  });
  test('a room under 1Gi is said in Mi', () => {
    const note = implement(
      listed((id) => (id === 't1' ? { for: 'memory', needBytes: 2 * GI, roomBytes: 512 * 1024 ** 2 } : undefined)),
    ).note;
    for (const fact of ['2Gi', '512Mi']) assert.ok(note?.includes(fact), fact);
  });
  test('a slot wait: the note names the pool, its ceiling and WF_MAX_CONCURRENT', () => {
    const note = implement(listed((id) => (id === 't1' ? { for: 'slot', pool: 'claude', ceiling: 4 } : undefined))).note;
    for (const fact of ['claude', '4', 'WF_MAX_CONCURRENT']) assert.ok(note?.includes(fact), fact);
  });
  test("a memory wait with memory kept: the note names what is kept for a person's turn and WF_KEPT_TURNS", () => {
    const note = implement(
      listed((id) => (id === 't1' ? { for: 'memory', needBytes: 2 * GI, roomBytes: 1.5 * GI, keptBytes: 2.5 * GI } : undefined)),
    ).note;
    for (const fact of ['memory', '2Gi', '1.5Gi', '2.5Gi', 'WF_KEPT_TURNS']) assert.ok(note?.includes(fact), fact);
  });
  test('the engine unschedulable: the note says the store is paused and names nemia resume', () => {
    const note = implement(listed((id) => (id === 't1' ? { for: 'unschedulable' } : undefined))).note;
    for (const fact of ['paused', 'nemia resume']) assert.ok(note?.includes(fact), fact);
  });
  test('its check held: the note says the check', () => {
    const note = implement(listed((id) => (id === 'c1' ? { for: 'memory', needBytes: 2 * GI, roomBytes: 0 } : undefined))).note;
    for (const fact of ['check', 'memory', '2Gi']) assert.ok(note?.includes(fact), fact);
  });
  test('a step with named checks: each one that waits for memory is said by its name', () => {
    const named = listing({
      steps: STEPS,
      run: run(
        { implement: 't1', review: null },
        { steps: { implement: { taskId: 't1', check: { taskId: 'c1', tasks: { types: 'c1', lint: 'c2' } } }, review: { taskId: null } } },
      ),
      phaseOf: phases({ t1: 'succeeded', c1: 'pending', c2: 'pending' }),
      closeoutOf: () => undefined,
      admissionWaitOf: (id) => (id === 'c2' ? { for: 'memory', needBytes: 3 * GI, roomBytes: 0 } : undefined),
    });
    const note = implement(named).note ?? '';
    assert.ok(note.includes('check lint waits for memory'));
    assert.ok(!note.includes('check types'));
  });
  test('no wait: the listing is the one built without admissionWaitOf', () =>
    assert.deepEqual(
      listed(() => undefined),
      listed(),
    ));
});

describe('a held run waits on no one and lists no try due, though a step signed off blocked and a person asked to try it', () => {
  const HOLD = { hold: { at: '2026-11-09T00:00:00.000Z', until: ['r-0'] } };
  const listed = (marks: object) =>
    listing({
      steps: STEPS,
      run: run({ implement: 't1', review: null }, marks),
      phaseOf: phases({ t1: 'failed' }),
      closeoutOf: () => undefined,
      asks: [{ step: 'implement', try: 2, mode: 'fresh', at: '2026-11-09T00:00:00.000Z' }],
    });
  const blocked = (marks: object) =>
    listing({
      steps: STEPS,
      run: run({ implement: 't1', review: null }, marks),
      phaseOf: phases({ t1: 'succeeded' }),
      closeoutOf: (name) =>
        name === 'implement'
          ? { outcome: 'blocked', summary: 's', artifacts: [], needs: 'which flag', questions: ['which flag?'] }
          : undefined,
    });
  const note = (l: ReturnType<typeof listing>) => l.steps.find((s) => s.name === 'implement')?.note ?? '';
  test('unmarked: the try is due, and the blocked step waits on you', () => {
    assert.match(note(listed({})), /try 2/);
    assert.deepEqual(blocked({}).waitingOnYou, ['implement']);
  });
  test('held: no try due, nobody waited on, no question counted on the row', () => {
    assert.doesNotMatch(note(listed(HOLD)), /try 2/);
    const held = blocked(HOLD);
    assert.deepEqual(held.waitingOnYou, []);
    assert.equal(held.steps.find((s) => s.name === 'implement')?.asks, undefined);
  });
});

describe("queuedForOf: the runtime's wait served as `QueuedFor`, the engine unschedulable as the store paused", () => {
  const rows: Array<[string, HeldBack | undefined, unknown]> = [
    ['no wait', undefined, null],
    ['paused', { for: 'unschedulable' }, { for: 'paused' }],
    ['a slot', { for: 'slot', pool: 'claude', ceiling: 2 }, { for: 'slot', pool: 'claude', ceiling: 2 }],
    ['memory, none kept', { for: 'memory', needBytes: 2, roomBytes: 1 }, { for: 'memory', needBytes: 2, roomBytes: 1, keptBytes: null }],
    [
      'memory, some kept',
      { for: 'memory', needBytes: 2, roomBytes: 1, keptBytes: 3 },
      { for: 'memory', needBytes: 2, roomBytes: 1, keptBytes: 3 },
    ],
  ];
  for (const [name, wait, served] of rows) test(name, () => assert.deepEqual(queuedForOf(wait), served));
});
