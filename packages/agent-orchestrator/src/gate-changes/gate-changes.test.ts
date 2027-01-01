/**
 * The changes a gate lists (`gate-changes.ts`), read off a workflow of intake's shape: a list signed off before a gated condition, the
 * card node that applies it on the routes after the gate. The wiring that the gate finds the node behind a condition's routes, and the
 * gates that list nothing; which answers are taken is `contracts/change-choice.contract.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Closeout } from '../closeout/closeout.ts';
import type { Run } from '../record/record.ts';
import { parseWorkflow, type StepSpec } from '../workflow.ts';
import { run } from '../../test/assessed.ts';
import { gateLines } from '../brief/index.ts';
import { answersFor, gateChanges, gatesChanges } from './gate-changes.ts';

const SCHEMA = () =>
  JSON.stringify({
    type: 'object',
    properties: { changes: { 'x-shape': 'changes', description: 'd' } },
    required: ['changes'],
    additionalProperties: false,
  });

const part = (name: string, text: string) => parseWorkflow(name, text, SCHEMA);

const intent = part('intent', '---\nkind: step\nplace: git\nproduces: intent\noutput: intent.schema.json\n---\nInterview.\n');
const next = part(
  'next',
  '---\nkind: condition\nplace: git\ngate: true\nroutes: { build: [to-build, file-cards], nothing: file-cards }\nroute:\n  from: intent.handsOver\n  table:\n    design: build\n    nothing: nothing\n---\nRoute.\n',
);
const build = part('to-build', '---\nkind: step\nplace: git\n---\nBuild.\n');
const file = part('file-cards', '---\nkind: card\nplace: git\nforEach: intent.changes\n---\nFile them.\n');
const STEPS: StepSpec[] = [intent, { ...next, after: ['intent'] }, { ...build, after: ['next'] }, { ...file, after: ['next'] }];

const change = (name: string) => ({
  kind: 'Card',
  action: 'create',
  name,
  resourceVersion: null,
  body: `# Do ${name}\n\nMore.`,
  labels: [] as string[],
  files: [] as string[],
});
const said = (changes: unknown[]) => ({ outcome: 'done', summary: 's', artifacts: [], output: { changes } }) satisfies Closeout;
const closeoutOf = (changes: unknown[]) => (step: string) => (step === 'intent' ? said(changes) : undefined);
const at = (approvals?: Run['approvals']) => run({ intent: 'i1', next: 'n1' }, { approvals });

describe('a gate lists the items of the applying nodes behind it, each a yes unless its approval declined it', () => {
  test('a gate on a condition lists the node on its routes, from a list signed off before it', () => {
    const listed = gateChanges(at(), STEPS[1], STEPS, closeoutOf([change('a'), change('b')]));
    assert.deepEqual(
      listed?.map((c) => [c.node, c.name, c.action, c.title, c.declined]),
      [
        ['file-cards', 'a', 'create', 'Do a', false],
        ['file-cards', 'b', 'create', 'Do b', false],
      ],
    );
  });
  test("what the approver should know of a judged item is on its row, and in the gate's printed lines", () => {
    const warnings = ['no undo writes it back'];
    const judged = (_node: string, name: string) => (name === 'gone' ? { widenedBy: [], warnings, message: null, objects: [] } : undefined);
    const gone = { kind: 'Skill', name: 'charts', resourceVersion: 'v1', verb: 'delete', spec: null };
    const item = { kind: 'Proposal', action: 'create', name: 'gone', title: 'Remove it', body: null, applyAt: 'approval', objects: [gone] };
    const signed = (step: string) => (step === 'intent' ? said([item]) : step === 'next' ? said([]) : undefined);
    assert.deepEqual(gateChanges(at(), STEPS[1], STEPS, signed, judged)?.[0]?.warnings, warnings);
    const lines = gateLines(
      STEPS,
      at(),
      () => 'succeeded',
      signed,
      () => true,
      undefined,
      undefined,
      judged,
    );
    assert.match(lines.next ?? '', /to know: no undo writes it back/);
  });
  test("the approval of the gate's try marks the items it declined, and the node reads the same declines", () => {
    const approvals = [{ step: 'next', try: 1, at: '2026-01-01T00:00:00Z', declined: [{ node: 'file-cards', name: 'b' }] }];
    const listed = gateChanges(at(approvals), next, STEPS, closeoutOf([change('a'), change('b')]));
    assert.deepEqual(
      listed?.map((c) => [c.name, c.declined]),
      [
        ['a', false],
        ['b', true],
      ],
    );
    assert.deepEqual(answersFor(at(approvals), 'file-cards', STEPS), { accepted: [], declined: ['b'] });
    assert.deepEqual(answersFor(at(), 'file-cards', STEPS), { accepted: [], declined: [] });
  });
  test('a gate with no applying node behind it, a step with no gate and a list not signed off list none', () => {
    assert.equal(gateChanges(at(), intent, STEPS, closeoutOf([change('a')])), undefined);
    assert.equal(
      gateChanges(
        at(),
        { ...next, after: ['intent'], gate: true },
        [intent, { ...next, after: ['intent'] }, { ...build, after: ['next'] }],
        closeoutOf([change('a')]),
      ),
      undefined,
    );
    assert.equal(
      gateChanges(at(), STEPS[1], STEPS, () => undefined),
      undefined,
    );
    assert.deepEqual(
      gatesChanges(at(), STEPS, () => undefined),
      {},
    );
  });
});
