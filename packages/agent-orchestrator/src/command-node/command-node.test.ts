/**
 * A command node signs off with the closeout the run writes for it off its current try's last attempt (`commandCloseout`): `done` on exit
 * 0, its output the JSON object its script answered; nothing on another exit, on an end with none, on an answer that is not one JSON
 * object, or on a task of an earlier try.
 */
import { describe, test } from 'vitest';
import { Result, Schema } from 'effect';
import assert from 'node:assert/strict';
import { answerCut, commandCloseout } from './command-node.ts';
import { TERMINATION_MESSAGE_BYTES } from 'agent-runtime/vocabulary';
import type { StepSpec } from '../step/step.ts';
import { run } from '../../test/assessed.ts';

const NODE = {
  name: 'file-notes',
  kind: 'step' as const,
  after: ['implementer'],
  body: '',
  run: 'node notes.ts file',
} as unknown as StepSpec & { run: string };

/** An answer read as the pass reads one (`script.store.ts`): its fields where it is one JSON object, else none. */
const answerOf = (text: string) =>
  Result.getOrUndefined(Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)))(text));

/** The closeout the node signs off with where its task's last attempt is `attempt`. */
const closeoutOn = (attempt: { exitCode?: number | null; reason?: string | null; terminationMessage?: string } | undefined) =>
  commandCloseout(NODE, run({ 'file-notes': 'r-1-file-notes' }), (id) => (id === 'r-1-file-notes' ? attempt : undefined), answerOf);

describe('a command node signs off by its exit', () => {
  test('exit 0 with no answer: done, with no output', () => {
    const said = closeoutOn({ exitCode: 0 });
    assert.equal(said?.outcome, 'done');
    assert.equal(said?.output, undefined);
  });

  test('exit 0 with an answer that gives its summary: done, that its summary, kept in its output', () => {
    const said = closeoutOn({ exitCode: 0, terminationMessage: '{"summary":"Approved 3 candidates","approved":3}' });
    assert.deepEqual([said?.outcome, said?.summary], ['done', 'Approved 3 candidates']);
    assert.deepEqual(said?.output, { summary: 'Approved 3 candidates', approved: 3 });
  });

  test('exit 0 with no answer: its summary is its exit', () => {
    assert.equal(closeoutOn({ exitCode: 0 })?.summary, 'exit 0');
  });

  test('exit 0 with an answer: done, its output the answer', () => {
    assert.deepEqual(closeoutOn({ exitCode: 0, terminationMessage: '{"filed":2}' })?.output, { filed: 2 });
  });

  const unsigned: [string, Parameters<typeof closeoutOn>[0]][] = [
    ['a non-zero exit', { exitCode: 1 }],
    ['an end with no exit', { exitCode: null, reason: 'deadline' }],
    ['exit 0 with an answer that is no JSON object', { exitCode: 0, terminationMessage: '[1, 2]' }],
    ['exit 0 with an answer that is no JSON', { exitCode: 0, terminationMessage: 'filed' }],
    ['no attempt yet', undefined],
  ];
  for (const [what, attempt] of unsigned)
    test(`REFUSED: ${what} signs nothing`, () => {
      assert.equal(closeoutOn(attempt), undefined);
    });

  test('an answer the runtime cut at its cap signs nothing, and is told as cut', () => {
    const whole = JSON.stringify({ approved: Array.from({ length: 200 }, (_, i) => `apps/web/test/candidates/story-${i}.png`) });
    const kept = Buffer.from(whole).subarray(0, TERMINATION_MESSAGE_BYTES).toString('utf8');
    assert.equal(closeoutOn({ exitCode: 0, terminationMessage: kept }), undefined);
    assert.equal(answerCut(kept), TERMINATION_MESSAGE_BYTES);
    assert.equal(answerCut('{"approved":127,"commit":null}'), undefined);
    assert.equal(answerCut(undefined), undefined);
  });

  test("REFUSED: a task of an earlier try is not the node's current closeout", () => {
    const r = run({ 'file-notes': 'r-1-file-notes' });
    r.steps['file-notes'] = { ...r.steps['file-notes'], tries: [{ taskId: 'r-1-file-notes' }] } as never;
    assert.equal(
      commandCloseout(NODE, r, () => ({ exitCode: 0 }), answerOf),
      undefined,
    );
  });
});
