/**
 * What the board reads and decides of a factory's proposals, pure: a proposal's board address read back (`proposalLinkOf`), the order the
 * factory page lists them in (`proposalsInOrder`) and a word for every phase
 * (`PROPOSAL_WORDS`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { PROPOSAL_PHASES, type ProposalPhase } from 'objects';
import { proposalLinkOf } from '../src/lib/proposalLink.ts';
import {
  choiceHeld,
  filterCounts,
  proposalBefore,
  proposalDays,
  proposalFactsOf,
  proposalsInOrder,
  proposalsSearch,
  widensHue,
  type ListedFacts,
  type ProposalListed,
} from '../src/lib/proposals.ts';
import { PROPOSAL_WORDS } from '../src/lib/words.ts';

/** A proposal named `name` in `phase`, made at `at`. */
const proposal = (name: string, phase: ProposalPhase, at: string) => ({
  name,
  status: { phase },
  metadata: { creationTimestamp: at },
});

test('a proposal link is read as its factory and its name, each decoded', () => {
  assert.deepEqual(proposalLinkOf('/factories/acme/proposals/nemia-ab12c'), { factory: 'acme', name: 'nemia-ab12c' });
  assert.deepEqual(proposalLinkOf('/factories/acme/proposals/nemia%2Dab12c'), { factory: 'acme', name: 'nemia-ab12c' });
});

test('every near miss of a proposal link is no link', () => {
  for (const href of [
    '/factories/acme/proposals',
    '/factories/acme/proposals/x/y',
    '/factories/acme/proposals/x?y=1',
    '/factories//proposals/x',
    '/factories/acme/proposals/%E0%A4%A',
    '/proposals/x',
  ])
    assert.equal(proposalLinkOf(href), undefined, href);
});

test('the factory lists what waits first, the newer of each kind first', () => {
  const list = [
    proposal('old-applied', 'applied', '2026-11-01T00:00:00Z'),
    proposal('old-waiting', 'waiting', '2026-11-02T00:00:00Z'),
    proposal('new-applied', 'applied', '2026-11-05T00:00:00Z'),
    proposal('new-waiting', 'waiting', '2026-11-04T00:00:00Z'),
  ];
  assert.deepEqual(
    proposalsInOrder(list).map((p) => p.name),
    ['new-waiting', 'old-waiting', 'new-applied', 'old-applied'],
  );
});

test('the comparator puts what waits on the person before what does not, and keeps two alike even', () => {
  assert.ok(proposalBefore({ waiting: true, at: 1 }, { waiting: false, at: 2 }) < 0);
  assert.ok(proposalBefore({ waiting: false, at: 2 }, { waiting: true, at: 1 }) > 0);
  assert.equal(proposalBefore({ waiting: false, at: 3 }, { waiting: false, at: 3 }), 0);
});

test('every phase of a proposal has its word', () => {
  for (const phase of PROPOSAL_PHASES) assert.ok(PROPOSAL_WORDS[phase].word, phase);
});

test('a widening proposal is drawn in the colour of what waits on you while it waits, and grey once judged', () => {
  assert.equal(widensHue('waiting'), 'yours');
  for (const phase of PROPOSAL_PHASES.filter((p) => p !== 'waiting')) assert.equal(widensHue(phase), 'grey', phase);
});

/** The facts of a proposal that `phase` holds, proposed by `proposer`, changing the workflows `workflows` and the agents `agents`. */
const facts = (phase: ProposalPhase, proposer: string, workflows: string[], agents: string[] = [], widens = false) =>
  ({ phase, widens, proposer, workflows, agents, factories: [] }) satisfies ListedFacts;

const FOUR = [
  facts('applied', 'owner', ['build']),
  facts('applied', 'owner', ['build']),
  facts('declined', 'owner', [], ['reviewer']),
  { ...facts('waiting', 'implementer', ['build', 'quick'], [], true), proposerIsAgent: true },
];

test('an address is read into its choices, and what a group does not take is dropped', () => {
  const whole = { status: 'applied', proposer: 'owner', workflow: 'build', agent: 'reviewer', factory: 'nemia' };
  assert.deepEqual(proposalsSearch(whole), whole);
  assert.deepEqual(proposalsSearch({ status: 'widens' }), { status: 'widens' });
  assert.deepEqual(proposalsSearch({ status: 'pending', proposer: '', workflow: 3 }), {});
  assert.deepEqual(proposalsSearch({}), {});
});

test('each choice counts the proposals shown if it were picked, a group ignoring its own choice', () => {
  const none = filterCounts(FOUR, {});
  assert.deepEqual(none.status, [
    { value: 'waiting', count: 1 },
    { value: 'applied', count: 2 },
    { value: 'declined', count: 1 },
    { value: 'widens', count: 1 },
  ]);
  assert.deepEqual(none.workflow, [
    { value: 'build', count: 3 },
    { value: 'quick', count: 1 },
  ]);
  assert.deepEqual(none.proposer, [
    { value: 'owner', count: 3, agent: false },
    { value: 'implementer', count: 1, agent: true },
  ]);
  const quick = filterCounts(FOUR, { workflow: 'quick' });
  assert.deepEqual(
    quick.status.map((c) => c.count),
    [1, 0, 0, 1],
  );
  assert.deepEqual(
    quick.workflow.map((c) => c.count),
    [3, 1],
  );
});

test('a choice no proposal holds is no choice: the whole group shows, never an empty list', () => {
  assert.deepEqual(choiceHeld(FOUR, { status: 'failed', workflow: 'quick', agent: 'nobody', proposer: 'ghost' }), { workflow: 'quick' });
  assert.deepEqual(choiceHeld(FOUR, { status: 'widens', factory: 'acme' }), { status: 'widens' });
});

test("the day groups hold the proposals that do not wait, newest day first, in the reader's zone", () => {
  const at = (iso: string) => proposal(iso, 'applied', iso);
  const days = proposalDays(
    [
      at('2025-11-30T10:00:00Z'),
      at('2026-12-06T01:12:00Z'),
      at('2026-12-05T23:30:00Z'),
      at('2026-12-05T19:35:00Z'),
      proposal('waits', 'waiting', '2026-12-06T02:00:00Z'),
    ],
    new Date('2026-12-06T12:00:00Z'),
    'Europe/Paris',
  );
  assert.deepEqual(
    days.map((d) => [d.label, d.proposals.length]),
    [
      ['TODAY · SUN 6 DEC', 2],
      ['SAT 5 DEC', 1],
      ['SUN 30 NOV 2025', 1],
    ],
  );
  assert.ok(days.every((d) => d.proposals.every((p) => p.status.phase !== 'waiting')));
});

/** A proposal as the list serves it, proposed by `by`, changing `objects`. */
const listed = (by: ProposalListed['status']['proposedBy'], objects: { kind: 'Workflow' | 'Agent' | 'Factory' | 'Hire'; name: string }[]) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name: 'p', namespace: 'acme', creationTimestamp: '2026-11-01T00:00:00Z', resourceVersion: '1' },
    spec: { title: 't', objects: objects.map((o) => ({ kind: o.kind, verb: 'update', metadata: { name: o.name, namespace: 'acme' } })) },
    status: { phase: 'applied', proposedBy: by, changes: [], widens: false },
  }) satisfies ProposalListed;

test('the facts read who proposed and which objects a proposal changes, by kind', () => {
  assert.equal(proposalFactsOf(listed({}, [])).proposer, 'owner');
  const agent = proposalFactsOf(listed({ agent: 'implementer', run: 'r', step: 'implement' }, []));
  assert.equal(agent.proposer, 'implementer');
  assert.equal(agent.proposerIsAgent, true);
  const kinds = proposalFactsOf(
    listed({ user: 'sam' }, [
      { kind: 'Workflow', name: 'build' },
      { kind: 'Agent', name: 'reviewer' },
      { kind: 'Factory', name: 'acme' },
      { kind: 'Hire', name: 'build.plan' },
    ]),
  );
  assert.deepEqual([kinds.proposer, kinds.workflows, kinds.agents, kinds.factories], ['sam', ['build'], ['reviewer'], ['acme']]);
});
