/**
 * A proposal of before titles made new (`rewrite.ts`): each old shape of a record mapped to the new one, and a record that has a title
 * left alone.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { proposalRewritten } from './rewrite.ts';

const objects = [
  { kind: 'Workflow', metadata: { name: 'dev' } },
  { kind: 'Agent', metadata: { name: 'critic', resourceVersion: '4' } },
];

/** A stored proposal whose spec is `spec`, with a status to keep. */
const recordWith = (spec: object) => ({ kind: 'Proposal', metadata: { name: 'p-1' }, spec, status: { phase: 'waiting', widens: false } });

/** The spec `proposalRewritten` makes of a record whose spec is `spec`. */
const specOf = (spec: object) => {
  const made = proposalRewritten(recordWith(spec));
  assert.ok(made !== undefined);
  return made.spec as Record<string, unknown>;
};

test('a reason of two sentences is a title and a body, and the reason is gone', () => {
  const made = proposalRewritten(recordWith({ objects, why: 'The owner noticed (2026-12-06) that X. The rules Y.' }));
  assert.deepEqual(made?.spec, { objects, title: 'The owner noticed (2026-12-06) that X.', body: 'The rules Y.' });
  assert.deepEqual((made as { status?: unknown } | undefined)?.status, { phase: 'waiting', widens: false });
});

test('a version number is no stop: a reason of one sentence is its title whole, with no body', () => {
  const why = "the resolution of acme's upgrade to 8.13.1: the Agent critic as the choices for its conflicts compose it";
  assert.deepEqual(specOf({ objects, why }), { objects, title: why });
});

test('a first line with no stop is the title, the paragraph after it the body', () => {
  assert.deepEqual(specOf({ objects, why: 'Plan at length\n\nMore words here' }), {
    objects,
    title: 'Plan at length',
    body: 'More words here',
  });
});

test('a long reason with no stop is its title whole: titles made here are held to no most', () => {
  const why = 'x'.repeat(250);
  assert.equal((specOf({ objects, why }).title as string).length, 250);
});

test('a reason of spaces, or none, is titled by what the proposal changes', () => {
  assert.equal(specOf({ objects, why: '   ' }).title, 'Add Workflow dev, change Agent critic');
  assert.equal(specOf({ objects }).title, 'Add Workflow dev, change Agent critic');
  assert.equal(specOf({ objects: [{ kind: 'Hire', verb: 'delete', metadata: { name: 'a.b' } }] }).title, 'Remove Hire a.b');
});

test('a record that has a title is left alone, and so is a value that is no proposal', () => {
  assert.equal(proposalRewritten(recordWith({ objects, title: 'Kept' })), undefined);
  assert.equal(proposalRewritten('nothing'), undefined);
  assert.equal(proposalRewritten({ spec: 3 }), undefined);
});

/** The spec of a proposal as the release before titles (v1.64.0) read it: `why` optional, no title and no body. */
const OldSpec = Schema.Struct({
  objects: Schema.Array(Schema.Struct({ kind: Schema.String, metadata: Schema.Struct({ name: Schema.String }) })),
  applyAt: Schema.optionalKey(Schema.Literals(['approval', 'run-end'])),
  why: Schema.optionalKey(Schema.String),
});

test('the release before titles still reads a rewritten record: its spec decodes with the old shape, so the store can be opened by it again', () => {
  for (const why of ['The owner noticed X. The rules Y.', undefined, '   ']) {
    const made = proposalRewritten(recordWith({ objects, applyAt: 'run-end', ...(why === undefined ? {} : { why }) }));
    const read = Schema.decodeUnknownResult(OldSpec)(made?.spec);
    assert.equal(read._tag, 'Success');
  }
});
