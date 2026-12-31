/**
 * The follow-up card of a review as a factory files it: a run of quick whose own labels are those sdlc's front-door trigger selects, its
 * review's check run as the machinery runs it. A sign-off whose card copies those labels comes back to the reviewer, in the same round;
 * the one that leaves them out lets the work land, and once it has landed, and not before, the run files that one card with the labels
 * the review gave it and none of the run's, so the trigger selects it no more. What a trigger selects is the orchestrator's
 * (`src/watch/selector.test.ts`), as is what a card node does with each item (`card-node.test.ts`); what the check refuses is
 * `review-round.boundary.test.ts`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CONDITION, OWNER } from 'agent-orchestrator';
import { cardNames, cardText } from 'agent-orchestrator/testing';
import { commit, drivenRun } from './driven.ts';
import { copyOf, rendered, SDLC } from './template.ts';

const TREES = await rendered([{ name: 'door', template: copyOf(SDLC) }]);
const { store, tree } = TREES.door ?? assert.fail('the factory was rendered');
commit(path.join(store, '..', 'repos', 'door'), { 'src.ts': 's\n' });

/** The labels the factory's front-door trigger selects a card by. */
const STARTING =
  (
    JSON.parse(fs.readFileSync(path.join(tree ?? '', 'factory.json'), 'utf8')) as { triggers: Record<string, { selector: string }> }
  ).triggers['front-door']?.selector.split(',') ?? assert.fail('the front-door trigger');

const SAID = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', body: null, artifacts: [], needs: null, workedOut: [] };
const FINDING = { file: 'src.ts', line: 1, kind: 'other', severity: 'minor', rule: null, what: 'w', by: 'review', missed: false };

/** A review's closeout whose one finding is minor, its follow-up card labelled `labels`; the run's name is written in as it signs off. */
const reviewed = (run: string, labels: readonly string[]) => ({
  ...SAID,
  findings: [FINDING],
  read: { head: 'h', first: 'h', files: [], rules: [] },
  again: false,
  followUp: [
    {
      kind: 'Card',
      action: 'create',
      name: 'follow-up',
      resourceVersion: null,
      body: `cli: Follow up on the change\n\nRun ${run}.\n\n- minor src.ts:1: w\n`,
      labels,
      files: [],
    },
  ],
});

test('a run labelled as the front door takes cards files its follow-up without those labels, once it has landed', async () => {
  const review: object[] = [];
  const driven = await drivenRun(store, 'door', {
    said: { implement: [{ ...SAID, plan: 'p', title: null, description: null, replies: [] }], review },
    label: [...STARTING, 'area=cli'],
    checked: ['review'],
  });
  review.push(reviewed(driven.id, [...STARTING, 'area=cli']), reviewed(driven.id, ['area=cli', 'work=cleanup']));
  driven.change({ 'src.ts': 's2\n' });
  await driven.settled();
  assert.deepEqual([driven.signed('implement'), driven.signed('review')], [1, 2], 'the refusal went to the reviewer, not the engineer');
  const card = `${driven.id}-file-findings-follow-up`;
  assert.ok(!cardNames(store).includes(card), 'nothing is filed before the landing');

  const landed = { runId: driven.id, step: 'land', condition: 'landed', status: 'True', try: 1, message: 'landed', caller: OWNER } as const;
  await driven.run(CONDITION.handler(landed));
  await driven.settled();
  const text = cardText(store, card) ?? assert.fail(`${card} is filed: ${cardNames(store).join(', ')}`);
  assert.ok(text.includes('area: cli') && text.includes('work: cleanup'), text);
  for (const label of STARTING) assert.ok(!text.includes(label.split('=')[0] ?? label), text);
});
