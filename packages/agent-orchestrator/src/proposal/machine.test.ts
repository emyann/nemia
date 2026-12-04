/**
 * The Proposal phases as a machine (`machine.ts`): every phase reached from the one a proposal is made in, the diagram drawing each move
 * `proposalMove` answers once, and the tables read of the phases (what a person is offered, what a pass does, what an action makes of
 * an approval) held to the function. That the README's `diagram:proposal` block is what `proposalDiagram` prints is
 * `tools/guards/test/diagrams.test.ts`'s.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { PROPOSAL_OFFERS, PROPOSAL_PHASES } from 'objects';
import {
  EVENT_OF_ACTION,
  PROPOSAL_EVENTS,
  PROPOSAL_INITIAL,
  PROPOSAL_PASS,
  proposalDiagram,
  proposalFinal,
  proposalMove,
} from './machine.ts';

const events = Object.keys(PROPOSAL_EVENTS) as (keyof typeof PROPOSAL_EVENTS)[];
const edge = (from: (typeof PROPOSAL_PHASES)[number], event: (typeof events)[number]) => proposalMove(from, event).kind === 'edge';

test('every phase is reached from waiting, and the phases no move leaves are the ends', () => {
  const reached = new Set<string>([PROPOSAL_INITIAL]);
  for (let grew = true; grew;) {
    grew = false;
    for (const from of reached)
      for (const event of events) {
        const move = proposalMove(from as (typeof PROPOSAL_PHASES)[number], event);
        if (move.kind === 'edge' && !reached.has(move.to)) {
          reached.add(move.to);
          grew = true;
        }
      }
  }
  assert.deepEqual([...reached].sort(), [...PROPOSAL_PHASES].sort());
  assert.deepEqual(proposalFinal().sort(), ['applied', 'declined', 'dropped', 'failed', 'stale']);
});

test('the diagram draws each move the function answers once, from waiting', () => {
  const lines = proposalDiagram().split('\n');
  assert.equal(lines[0], 'stateDiagram-v2');
  assert.ok(lines.includes(`  [*] --> ${PROPOSAL_INITIAL}: proposed`));
  for (const from of PROPOSAL_PHASES)
    for (const event of events) {
      const move = proposalMove(from, event);
      if (move.kind === 'edge') assert.equal(lines.filter((l) => l === `  ${from} --> ${move.to}: ${PROPOSAL_EVENTS[event]}`).length, 1);
    }
});

test('what a person is offered in each phase is what the function allows', () => {
  for (const phase of PROPOSAL_PHASES) {
    assert.equal(PROPOSAL_OFFERS[phase].approve, edge(phase, 'approve'), `approve in ${phase}`);
    assert.equal(PROPOSAL_OFFERS[phase].decline, edge(phase, 'decline'), `decline in ${phase}`);
  }
  const applied = proposalMove('applying', 'apply');
  assert.deepEqual(
    PROPOSAL_PHASES.filter((p) => PROPOSAL_OFFERS[p].undo),
    applied.kind === 'edge' ? [applied.to] : [],
  );
});

test("each move of a pass's action is an edge from approved, and an apply is a claim", () => {
  for (const [action, event] of Object.entries(EVENT_OF_ACTION)) if (event !== null) assert.ok(edge('approved', event), action);
  assert.equal(EVENT_OF_ACTION.apply, 'claim');
});

test('a pass acts where a claim is an edge and settles where an interrupt is', () => {
  for (const phase of PROPOSAL_PHASES) {
    assert.equal(PROPOSAL_PASS[phase] === 'act', edge(phase, 'claim'), phase);
    assert.equal(PROPOSAL_PASS[phase] === 'settle', edge(phase, 'interrupt'), phase);
  }
});
