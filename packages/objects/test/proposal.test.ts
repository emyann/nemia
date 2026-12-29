/**
 * The Proposal (`src/proposal.ts`): it and a page of them as the Api's endpoints answer them,
 * every key kept, one missing every optional key read, and its write as the Api takes it; and a phase, a verb or a kind outside
 * its closed words refused at decode.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { API_VERSION, DECLINE_WORDS_MOST, PROPOSAL_TITLE_MOST, Proposal, ProposalCreate, ProposalDecline, LISTED_WITHOUT } from 'objects';
import { answered, listedPage, taken } from './served.ts';

const meta = { name: 'p-7f3a', namespace: 'mill', creationTimestamp: '2026-11-05T00:00:00.000Z', resourceVersion: 'r1' };

const applied = {
  apiVersion: API_VERSION,
  kind: 'Proposal',
  metadata: meta,
  spec: {
    objects: [
      {
        apiVersion: API_VERSION,
        kind: 'Agent',
        metadata: { name: 'reviewer', namespace: 'mill', resourceVersion: 'a4' },
        spec: { allowedTools: ['Read', 'Bash(nemia propose *)'] },
      },
      { kind: 'Workflow', metadata: { name: 'old' }, verb: 'delete' },
    ],
    applyAt: 'run-end',
    title: 'Let review propose',
    body: 'Review needs to propose.',
  },
  status: {
    phase: 'applied',
    proposedBy: { agent: 'designer', run: 'build-x-1abc', step: 'design' },
    approvedBy: { by: 'person', at: '2026-11-05T01:00:00.000Z' },
    changes: [
      { resource: 'agents', name: 'reviewer', verb: 'update', access: 'widens' },
      { resource: 'workflows', name: 'old', verb: 'delete', access: 'narrows' },
    ],
    widens: true,
    before: [{ kind: 'Agent', metadata: { name: 'reviewer', resourceVersion: 'a4' }, spec: { allowedTools: ['Read'] } }],
    revisions: ['agent reviewer 5'],
    message: 'applied',
  },
} as const;

/** The person's proposal, waiting: no run, no approval, nothing before. */
const waiting = {
  apiVersion: API_VERSION,
  kind: 'Proposal',
  metadata: meta,
  spec: { objects: [{ kind: 'Hire', metadata: { name: 'build.review' }, spec: { agent: 'reviewer' } }], title: 'Hire the reviewer' },
  status: { phase: 'waiting', proposedBy: {}, changes: [], widens: false },
} as const;

test("the Api's get answers a proposal, its list a page of them, its create takes the spec; another kind refused", () => {
  assert.deepEqual(answered('proposals', 'get', applied), applied);
  assert.deepEqual(answered('proposals', 'get', waiting), waiting);
  const page = { apiVersion: API_VERSION, kind: 'ProposalList', metadata: {}, items: [applied, waiting] };
  assert.deepEqual(answered('proposals', 'list', page), listedPage(LISTED_WITHOUT.Proposal, page));
  assert.deepEqual(taken('proposals', 'create', applied.spec), applied.spec);
});

test('a phase, a verb or a kind outside their closed words is refused at decode', () => {
  const decode = Schema.decodeUnknownSync(Proposal);
  assert.throws(() => decode({ ...waiting, status: { ...waiting.status, phase: 'merged' } }));
  assert.throws(() => decode({ ...applied, spec: { objects: [{ kind: 'Agent', metadata: { name: 'a' }, verb: 'patch' }] } }));
  assert.throws(() => decode({ ...applied, spec: { objects: [{ kind: 'Volume', metadata: { name: 'v' } }] } }));
});

test('a proposal with no title, a blank one or one of two lines is refused, at spec.title', () => {
  const decode = Schema.decodeUnknownSync(Proposal);
  const refused = (spec: object) => {
    try {
      decode({ ...waiting, spec });
    } catch (e) {
      return String(e);
    }
    return undefined;
  };
  const objects = waiting.spec.objects;
  for (const spec of [{ objects }, { objects, title: '   ' }, { objects, title: 'a\nb' }, { objects, title: 'a\rb' }]) {
    assert.match(refused(spec) ?? '', /title/);
  }
  assert.match(refused({ objects, why: 'old' }) ?? '', /title/);
});

test('a title made is held to the most, and one stored is not', () => {
  const objects = waiting.spec.objects;
  const made = Schema.decodeUnknownSync(ProposalCreate);
  assert.equal(made({ objects, title: 'x'.repeat(PROPOSAL_TITLE_MOST) }).title.length, PROPOSAL_TITLE_MOST);
  assert.throws(() => made({ objects, title: 'x'.repeat(PROPOSAL_TITLE_MOST + 1) }));
  const stored = Schema.decodeUnknownSync(Proposal)({ ...waiting, spec: { objects, title: 'x'.repeat(300) } });
  assert.equal(stored.spec.title.length, 300);
});

test('a declined proposal names who declined it and when', () => {
  const declinedBy = { user: 'owner', at: '2026-11-05T02:00:00.000Z' };
  const read = Schema.decodeUnknownSync(Proposal)({ ...waiting, status: { ...waiting.status, phase: 'declined', declinedBy } });
  assert.deepEqual(read.status.declinedBy, declinedBy);
});

test("a decline's words are held to the refusal as they are sent, and to no most as they are stored", () => {
  const sent = Schema.decodeUnknownSync(ProposalDecline);
  assert.deepEqual(sent({}), {});
  assert.deepEqual(sent({ message: 'Not now.' }), { message: 'Not now.' });
  assert.throws(() => sent({ message: ' \n ' }));
  const declinedBy = { user: 'owner', at: '2026-11-05T02:00:00.000Z', message: 'x'.repeat(DECLINE_WORDS_MOST + 1) };
  const read = Schema.decodeUnknownSync(Proposal)({ ...waiting, status: { ...waiting.status, phase: 'declined', declinedBy } });
  assert.deepEqual(read.status.declinedBy, declinedBy);
});
