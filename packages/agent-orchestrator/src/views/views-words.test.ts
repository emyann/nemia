/**
 * What a session's memory record says in the orchestrator's words: which attempt of a task's current turn was killed at its limit
 * (`killedMemoryOf`), why one never started (`startErrorOf`), a byte count as a quantity a person types back into `memory:`
 * (`memoryBytesWord`), and the words a step's note carries (`outOfMemoryWords`), checked by the facts they name, never their sentence.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { doneWith, killedMemoryOf, startErrorOf, type AttemptMemory, type WordAttempt, type WordView } from './views-words.ts';
import { memoryBytesWord, outOfMemory, outOfMemoryWords } from '../out-of-memory/index.ts';
import { memoryBytesWord as objectsBytesWord } from 'objects';

const GI = 1024 ** 3;
const KILLED: AttemptMemory = { limitBytes: 4 * GI, peakBytes: 4 * GI, oomKills: 1 };

/** An ended attempt of turn `turn`, carrying `memory` where given. */
const attempt = (memory?: AttemptMemory, turn = 0) =>
  ({
    spawnedAt: '2026-01-01T00:00:00Z',
    endedAt: '2026-01-01T00:01:00Z',
    ended: 'failed',
    turn,
    ...(memory ? { memory } : {}),
  }) as WordAttempt;

/** A task's view over `attempts`, held open with `inputs` answers where given. */
const view = (attempts: WordAttempt[], inputs?: number) =>
  ({
    phase: 'failed',
    state: {
      brief: 'b',
      settled: 'failed',
      attempts,
      ...(inputs === undefined ? {} : { holdOpen: true, inputs: Array.from({ length: inputs }, () => 'answer') }),
    },
  }) as unknown as WordView;

describe('killedMemoryOf reads the kill off the current turn’s attempts', () => {
  test('no view: none', () => assert.equal(killedMemoryOf(undefined), undefined));
  test('attempts with no record, a former journal: none', () => assert.equal(killedMemoryOf(view([attempt()])), undefined));
  test('a record with no kill: none', () =>
    assert.equal(killedMemoryOf(view([attempt({ limitBytes: GI, peakBytes: GI / 2, oomKills: 0 })])), undefined));
  test('killed, then a clean continuation in the same turn: the killed record', () =>
    assert.deepEqual(killedMemoryOf(view([attempt(KILLED), attempt({ limitBytes: 4 * GI, oomKills: 0 })])), KILLED));
  test('a held task killed in an earlier turn, clean in the one it is on: none', () =>
    assert.equal(killedMemoryOf(view([attempt(KILLED, 0), attempt({ limitBytes: 4 * GI, oomKills: 0 }, 1)], 1)), undefined));
});

describe('startErrorOf reads why a session never started off the current turn’s last attempt', () => {
  const refused = (error: string, over: Partial<WordAttempt> = {}) => ({ ...attempt(), nativeId: null, error, ...over }) as WordAttempt;
  const rows: [string, WordView | undefined, string | undefined][] = [
    ['no view: none', undefined, undefined],
    ['failed with no session named: its words, on one line', view([refused('no path\n  /a/next')]), 'no path /a/next'],
    ['failed with nothing said: none', view([attempt()]), undefined],
    ['a session was named, so it started: none', view([refused('no answer', { nativeId: 's-1' })]), undefined],
    ['refused, then an attempt that succeeded: none', view([refused('no path'), { ...attempt(), ended: 'succeeded' }]), undefined],
    ['refused in an earlier turn: none', view([refused('no path'), attempt(undefined, 1)], 1), undefined],
  ];
  for (const [name, given, said] of rows) test(name, () => assert.equal(startErrorOf(given), said));
});

describe('doneWith says whether a task of a run still owes anything', () => {
  const task = (state: object) => ({ phase: 'x', state: { attempts: [], ...state } }) as unknown as WordView;
  test('settled: done, whether or not the run is over', () => {
    assert.equal(doneWith(view([attempt()]), false), true);
    assert.equal(doneWith(view([attempt()]), true), true);
  });
  test('never filed: done once the run is over, and owed until then', () => {
    assert.equal(doneWith(task({}), true), true);
    assert.equal(doneWith(task({}), false), false);
  });
  test('REFUSED: filed or at work and not settled is owed, the run over or not', () => {
    assert.equal(doneWith(task({ brief: 'b' }), true), false);
    assert.equal(doneWith(task({ brief: 'b', attempts: [attempt()] }), true), false);
  });
});

describe('memoryBytesWord prints a quantity memory: takes back', () => {
  test('a whole number of Gi', () => assert.equal(memoryBytesWord(4 * GI), '4Gi'));
  test('4G as memory.max reads it, one decimal of Gi', () => assert.equal(memoryBytesWord(3999997952), '3.7Gi'));
  test('whole Mi below 1Gi', () => assert.equal(memoryBytesWord(512 * 1024 ** 2), '512Mi'));
  test('whole Ki below 1Mi, rounded up', () => assert.equal(memoryBytesWord(1000), '1Ki'));
  test("the same spelling as objects' own, which the cli and the board say a peak in", () => {
    const sizes = [
      0,
      1,
      1000,
      1024,
      1024 ** 2 - 1,
      1024 ** 2,
      812 * 1024 ** 2,
      GI - 1,
      GI,
      3999997952,
      1.25 * GI,
      4 * GI,
      5.8 * GI,
      64 * GI,
    ];
    assert.deepEqual(sizes.map(objectsBytesWord), sizes.map(memoryBytesWord));
  });
});

describe('outOfMemoryWords says the kill, the limit, the peak and what to raise', () => {
  const said = (m: AttemptMemory, own: string | undefined, of?: 'session' | 'check') => {
    const k = outOfMemory(m, own);
    assert.ok(k, 'a kill is said');
    return outOfMemoryWords(k, own, of);
  };
  test('a step naming its own memory: is told to raise it, not the default', () => {
    const words = said(KILLED, '4Gi', 'session');
    for (const fact of ['out of memory', '4Gi', 'peak', 'memory:', '1 process ']) assert.ok(words.includes(fact), fact);
    assert.ok(!words.includes('WF_MEMORY_LIMIT'));
  });
  test('a step naming none is told of memory: and WF_MEMORY_LIMIT', () => {
    const words = said(KILLED, undefined);
    for (const fact of ['memory:', 'WF_MEMORY_LIMIT']) assert.ok(words.includes(fact), fact);
  });
  test('no peak kept: no peak said; two kills: processes', () => {
    const words = said({ limitBytes: 4 * GI, oomKills: 2 }, undefined);
    assert.ok(!words.includes('peak'));
    assert.ok(words.includes('2 processes'));
  });
  test('a check names WF_MEMORY_LIMIT alone, and says it is the check', () => {
    const words = said(KILLED, undefined, 'check');
    for (const fact of ['check', 'WF_MEMORY_LIMIT']) assert.ok(words.includes(fact), fact);
    assert.ok(!words.includes('step'));
  });
  test('a kill under the limit the cgroup never reached is the machine’s, of a session and of a check: no limit knob', () => {
    for (const task of ['session', 'check'] as const) {
      const words = said({ limitBytes: 8 * GI, peakBytes: 3 * GI, oomKills: 1, oom: 0 }, '8Gi', task);
      for (const fact of ['machine', '3Gi', '8Gi', 'WF_MAX_CONCURRENT', `this ${task}`])
        assert.ok(words.includes(fact), `${task}: ${fact}`);
      for (const knob of ['WF_MEMORY_LIMIT', "step's memory:", 'a memory:']) assert.ok(!words.includes(knob), `${task} names no ${knob}`);
    }
  });
  test('a kill at the limit the cgroup reached, and a former record with no oom, keep the limit’s words', () => {
    for (const m of [{ ...KILLED, oom: 1 }, KILLED]) {
      const words = said(m, undefined);
      for (const fact of ['WF_MEMORY_LIMIT', 'memory:', '4Gi limit']) assert.ok(words.includes(fact), fact);
      assert.ok(!words.includes('machine'));
    }
  });
});
