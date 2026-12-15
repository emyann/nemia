/**
 * What a workflow node starts: the brief of the run a `workflow:` node starts (`childBrief`) — by default the producer's title with why it
 * was started, with `brief: card` the run's own card as it was given and the producer's reason — and the files of the given card it
 * leaves off (`filesLeftOff`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Run } from '../record/record.ts';
import { parseWorkflow } from '../workflow/step-file.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { childBrief, filesLeftOff, handsRefusal, handsWhatIsTaken } from './send.verb.ts';

const RUN: Run = {
  id: 'r-door',
  repo: '/repo',
  workspace: '/wt',
  baseRef: 'abc123',
  branch: 'main',
  isolate: true,
  brief: 'The brief the run was started on.',
  workflowDir: '/wf',
  steps: {},
  createdAt: '2026-11-19T00:00:00Z',
  factory: 'mill',
};
const WHY = { condition: 'door', route: 'quick', reason: 'It settles its change.' };
const GIVEN = { body: 'Make the list sort by name.', labels: { ready: 'yes', area: 'board' } };

/** The node `name` after the condition, its frontmatter `keys`. */
const nodeOf = (name: string, keys: string) => parseWorkflow(name, `---\nkind: workflow\nplace: git\nafter: door\n${keys}\n---\nfile it\n`);

describe('the brief of the run a workflow node starts, by its brief:', () => {
  test("title, the default: the producer's title, then why it was started, with no reason", () => {
    const brief = childBrief(RUN, nodeOf('to', 'workflow: quick'), WHY, 'A title', GIVEN);
    assert.ok(brief.startsWith('A title'));
    assert.ok(brief.includes('## From run r-door'));
    assert.ok(!brief.includes(WHY.reason));
    assert.ok(!brief.includes(GIVEN.body));
  });
  test("card: the run's own card, its body, then why it was started and the producer's reason", () => {
    const brief = childBrief(RUN, nodeOf('to', 'workflow: quick\nbrief: card'), WHY, 'A title', GIVEN);
    assert.ok(brief.startsWith(GIVEN.body));
    assert.ok(brief.includes(WHY.reason));
  });
  test("card, with no card the run was started from: the run's brief", () => {
    const brief = childBrief(RUN, nodeOf('to', 'workflow: quick\nbrief: card'), WHY, 'A title', undefined);
    assert.ok(brief.startsWith(RUN.brief));
  });
});

describe("the given card's files, on what a node carries on", () => {
  const files = [
    { name: 'shot.png', file: `file_${'a'.repeat(32)}` },
    { name: 'run.log', file: `file_${'b'.repeat(32)}` },
  ];
  const rows: [string, string, string, string[]][] = [
    ["brief: card, the card of the run's factory: none left off", 'workflow: quick\nbrief: card', 'mill', []],
    ['the default brief carries none, so leaves none off', 'workflow: quick', 'other', []],
    ['brief: card, the card of another factory: each named as left off', 'workflow: quick\nbrief: card', 'other', ['shot.png', 'run.log']],
  ];
  for (const [what, keys, namespace, leftOff] of rows)
    test(what, () => {
      assert.deepEqual(filesLeftOff(RUN, nodeOf('to', keys), { ...GIVEN, files, namespace }), leftOff);
    });
});

describe('what a node hands the workflow it starts, judged against the page of that workflow', () => {
  const page = (takes: string) => `---\ndescription: A workflow.\ntakes:\n${takes}---\n`;
  test('a required take the node does not hand is refused, naming the take', () => {
    assert.ok(handsRefusal(nodeOf('to', 'workflow: quick'), page('  y: {}\n'))?.includes('y'));
  });
  test('a thing the node hands that the page does not take is refused, naming it', () => {
    assert.ok(handsRefusal(nodeOf('to', 'workflow: quick\nconsumes: [z]'), page('  y:\n    optional: true\n'))?.includes('z'));
  });
  test('what is taken, handed, or optional and left out, is not refused', () => {
    assert.equal(handsRefusal(nodeOf('to', 'workflow: quick\nconsumes: [y]'), page('  y: {}\n')), undefined);
    assert.equal(handsRefusal(nodeOf('to', 'workflow: quick'), page('  y:\n    optional: true\n')), undefined);
  });
});

describe('the refusal of a start that hands the workflow too little or too much', () => {
  test("is an Invalid naming the run and the node's consumes, or the workflow's takes where its page does not read", async () => {
    const dir = scratch('wf-hands-');
    const page = (text: string) => fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), text);
    page('---\ndescription: A workflow.\ntakes:\n  y: {}\n---\n');
    const unhanded = await Effect.runPromise(Effect.flip(handsWhatIsTaken(RUN, nodeOf('to', 'workflow: quick'), dir)));
    assert.equal(unhanded._tag, 'Invalid');
    assert.deepEqual(unhanded.details, {
      kind: 'Run',
      name: RUN.id,
      causes: [{ reason: 'FieldValueInvalid', field: 'steps[to].consumes' }],
    });
    page('---\ntakes: [a]\n---\n');
    const unread = await Effect.runPromise(Effect.flip(handsWhatIsTaken(RUN, nodeOf('to', 'workflow: quick'), dir)));
    assert.equal(unread._tag, 'Invalid');
    assert.deepEqual(unread.details, { kind: 'Workflow', name: 'quick', causes: [{ reason: 'FieldValueInvalid', field: 'takes' }] });
  });
});
