/**
 * What is written for a step's condition and how it is kept and read: the file a write is kept in (`conditionAsk`), a run's record with
 * the conditions laid on it for the try the step is on (`withConditions`) and without them (`unconditioned`), what a step says while it
 * waits (`conditionWaitWords`). Where a check stands and who may write are the laws of `contracts/condition-standing.contract.ts` and
 * `contracts/condition-write.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  conditionAsk,
  conditionDueAt,
  conditionWaitWords,
  overdueConditions,
  personConditions,
  LINK_FORM,
  REASON_FORM,
  SUBJECT_FORM,
  unconditioned,
  withConditions,
  writtenFor,
} from './condition.ts';
import { CONDITION_LINK_FORM, CONDITION_REASON_FORM, CONDITION_SUBJECT_FORM } from 'objects';
import type { ConditionWritten, Run } from '../record/record.ts';

const written = (over: Partial<ConditionWritten> = {}) =>
  ({
    step: 'merge',
    name: 'ci',
    try: 1,
    status: 'True',
    message: 'green',
    at: '2026-11-26T10:00:00.000Z',
    transitionedAt: '2026-11-26T10:00:00.000Z',
    by: null,
    ...over,
  }) satisfies ConditionWritten;

const run = (tries: number) =>
  ({ steps: { merge: { tries: Array.from({ length: tries }, () => ({})) } } }) as unknown as Pick<Run, 'steps'>;

describe('the file a condition is kept in', () => {
  test('is read back by personConditions, and a file that is no condition written conditions nothing', () => {
    const files: Record<string, unknown> = {
      [conditionAsk('merge', 1, 'ci')]: written(),
      'condition-merge~1~broken': { step: 'merge' },
      'route-merge': { step: 'merge' },
    };
    const got = personConditions(Object.keys(files), (name) => ({ read: files[name] }));
    assert.deepEqual(got, [written()]);
  });
});

describe('the reason, the subject and the link of a condition', () => {
  const read = (over: Record<string, unknown>) => {
    const files: Record<string, unknown> = { [conditionAsk('merge', 1, 'ci')]: { ...written(), ...over } };
    return personConditions(Object.keys(files), (name) => ({ read: files[name] }));
  };
  test('a reason is read where it has the form, and a condition with any other is read without one', () => {
    assert.equal(read({ reason: 'Queued' })[0]?.reason, 'Queued');
    for (const bad of ['queued', 'Queued!', 3, '']) {
      const [got] = read({ reason: bad });
      assert.ok(got !== undefined);
      assert.equal('reason' in got, false);
    }
    assert.equal('reason' in (read({})[0] ?? {}), false);
  });
  test('a subject and a link are read back, and a condition whose own is off its form is read without it', () => {
    const [got] = read({ subject: '#12', link: 'https://example.com/12' });
    assert.deepEqual([got?.subject, got?.link], ['#12', 'https://example.com/12']);
    for (const bad of [
      { subject: 'two\nlines' },
      { subject: ' #12' },
      { subject: 'x'.repeat(65) },
      { subject: '' },
      { link: 'javascript:alert(1)' },
      { link: 'https://a b' },
    ]) {
      const [one] = read(bad);
      assert.ok(one !== undefined);
      assert.deepEqual(['subject' in one, 'link' in one], [false, false], JSON.stringify(bad));
    }
  });
  test('each is held by a form equal to the one objects serves', () => {
    for (const [here, served] of [
      [REASON_FORM, CONDITION_REASON_FORM],
      [SUBJECT_FORM, CONDITION_SUBJECT_FORM],
      [LINK_FORM, CONDITION_LINK_FORM],
    ])
      assert.deepEqual([here?.source, here?.flags], [served?.source, served?.flags]);
  });
});

describe('a run with its conditions', () => {
  test('lays what was written for the try the step is on, and nothing written for another', () => {
    assert.equal(writtenFor(withConditions(run(0), [written()]), 'merge', 'ci')?.status, 'True');
    assert.equal(writtenFor(withConditions(run(1), [written()]), 'merge', 'ci'), null);
  });

  test('leaves none in the record a rewrite writes', () => {
    const laid = withConditions(run(0), [written()]);
    assert.equal('conditions' in (unconditioned(laid).steps.merge ?? {}), false);
  });
});

describe('conditionWaitWords', () => {
  test('names a condition not written, and one written Unknown with its words, and says what to type', () => {
    const none = conditionWaitWords(run(0), 'run-1', 'merge', ['ci']);
    assert.match(none, /ci/);
    assert.match(none, /nemia condition run-1 merge ci/);
    const unknown = conditionWaitWords(withConditions(run(0), [written({ status: 'Unknown', message: 'queued' })]), 'run-1', 'merge', [
      'ci',
    ]);
    assert.match(unknown, /queued/);
  });

  test('says whether the writer runs, is not started or is down, with what to type, and that no program writes it', () => {
    const words = (writer: Parameters<typeof conditionWaitWords>[4]) => conditionWaitWords(run(0), 'run-1', 'merge', ['ci'], writer);
    assert.match(
      words(() => ({ program: 'ci-writer', phase: 'Running' })),
      /ci-writer.*running/,
    );
    assert.match(
      words(() => ({ program: 'ci-writer', phase: 'Pending' })),
      /not started/,
    );
    assert.match(
      words(() => ({ program: 'ci-writer', phase: 'Down' })),
      /nemia factory upgrade/,
    );
    assert.match(
      words(() => ({ program: 'ci-writer', phase: 'Waiting', message: 'waits for memory' })),
      /waits to start: waits for memory/,
    );
    assert.match(
      words(() => null),
      /no program of its factory writes it/,
    );
    for (const said of [words(() => null), words(() => ({ program: 'ci-writer', phase: 'Down' }))])
      assert.match(said, /nemia condition run-1 merge ci/);
  });

  test('says nothing of a condition that is decided', () => {
    assert.equal(conditionWaitWords(withConditions(run(0), [written()]), 'run-1', 'merge', ['ci']), '');
  });
});

describe('overdueConditions', () => {
  const HOUR = 3_600_000;
  const since = Date.parse('2026-11-26T10:00:00.000Z');
  const unknown = withConditions(run(0), [written({ status: 'Unknown' })]);
  test('names a condition written Unknown for the try, once the patience has stood', () => {
    assert.deepEqual(overdueConditions(unknown, 'merge', ['ci'], since + HOUR - 1), []);
    assert.deepEqual(overdueConditions(unknown, 'merge', ['ci'], since + HOUR), ['ci']);
  });
  test('never a verdict, nothing written, or another try’s word', () => {
    const late = since + 2 * HOUR;
    assert.deepEqual(overdueConditions(withConditions(run(0), [written({ status: 'False' })]), 'merge', ['ci'], late), []);
    assert.deepEqual(overdueConditions(run(0), 'merge', ['ci'], late), []);
    assert.deepEqual(overdueConditions(withConditions(run(1), [written({ status: 'Unknown' })]), 'merge', ['ci'], late), []);
  });
});

describe('conditionDueAt', () => {
  const HOUR = 3_600_000;
  const since = Date.parse('2026-11-26T10:00:00.000Z');
  test('is the Unknown a step’s try was written with, plus the patience, and the earliest of several', () => {
    const unknown = withConditions(run(0), [written({ status: 'Unknown' })]);
    assert.equal(conditionDueAt(unknown, 'merge', ['ci']), since + HOUR);
    const two = withConditions(run(0), [
      written({ status: 'Unknown' }),
      written({ name: 'lint', status: 'Unknown', transitionedAt: '2026-11-26T09:00:00.000Z' }),
    ]);
    assert.equal(conditionDueAt(two, 'merge', ['ci', 'lint']), since + HOUR - HOUR);
  });
  test('is none for a verdict, nothing written, or another try’s word', () => {
    assert.equal(conditionDueAt(withConditions(run(0), [written({ status: 'False' })]), 'merge', ['ci']), null);
    assert.equal(conditionDueAt(run(0), 'merge', ['ci']), null);
    assert.equal(conditionDueAt(withConditions(run(1), [written({ status: 'Unknown' })]), 'merge', ['ci']), null);
  });
});
