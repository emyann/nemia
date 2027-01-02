/**
 * The cards of research's report as a factory files them: a report that names a workflow the factory does not attach goes back to the
 * researcher, told those it attaches; once its person approves, a card that names a workflow is filed for it, and one that names none for
 * `front-door`, which routes it. What a card node does with each item, and what sign-off refuses of it, is the orchestrator's
 * (`card-node.test.ts`, `cards-refused.test.ts`); research's wiring is `research.test.ts`'s.
 */
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { APPROVE } from 'agent-orchestrator';
import { cardNames, cardText } from 'agent-orchestrator/testing';
import { commit, drivenRun } from './driven.ts';
import { copyOf, rendered, SDLC } from './template.ts';

const TREES = await rendered([{ name: 'ask', template: copyOf(SDLC) }]);
const { store } = TREES.ask ?? assert.fail('the factory was rendered');
commit(path.join(store, '..', 'repos', 'ask'), { 'src.ts': 's\n' });

const SAID = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', body: null, artifacts: [], needs: null, workedOut: [] };
const EVIDENCE = { ...SAID, question: 'One queue or two?', evidence: [], leaning: null, unchecked: [] };

/** A card of the report, for `workflow`. */
const card = (name: string, workflow: string | null) => ({
  kind: 'Card',
  action: 'create',
  name,
  resourceVersion: null,
  body: `docs: Say ${name}`,
  labels: [],
  files: [],
  workflow,
});

/** The report, listing `cards`. */
const report = (cards: readonly object[]) => ({
  ...SAID,
  status: 'proposed',
  title: 'Keep one queue',
  question: 'One queue or two?',
  evidence: [],
  disagreements: [],
  unchecked: [],
  context: 'Two teams write.',
  options: [],
  decision: 'We will keep one queue.',
  consequences: [],
  cards,
});

test('a card of the report is filed for the workflow it names, one that names none for front-door, and one not attached is refused', async () => {
  const angles = Object.fromEntries(['own-code', 'prior-art', 'measure', 'case-against'].map((angle) => [angle, [EVIDENCE]]));
  const driven = await drivenRun(store, 'ask', {
    workflow: 'research',
    said: {
      'frame-question': [{ ...SAID, question: 'One queue or two?', leadingOption: null, criteria: [], angles: [] }],
      ...angles,
      reduce: [report([card('settled', 'deploy')]), report([card('settled', 'quick'), card('open', 'build'), card('unsaid', null)])],
    },
  });
  await driven.settled();
  assert.equal(driven.signed('reduce'), 2, 'the report naming a workflow not attached went back to the researcher');
  const told = driven.told('reduce');
  for (const word of ['deploy', 'build', 'front-door', 'intake', 'quick', 'research']) assert.ok(told.includes(word), `${word}: ${told}`);
  const filed = () => cardNames(store).filter((name) => name.startsWith(`${driven.id}-file-cards-`));
  assert.deepEqual(filed(), [], 'nothing is filed before a person answers');

  await driven.run(APPROVE.handler({ runId: driven.id, step: 'reduce' }));
  await driven.settled();
  const workflowOf = (name: string) => /^workflow: (.+)$/m.exec(cardText(store, `${driven.id}-file-cards-${name}`) ?? '')?.[1];
  assert.deepEqual(
    ['settled', 'open', 'unsaid'].map((name) => workflowOf(name)),
    ['quick', 'build', 'front-door'],
  );
});
