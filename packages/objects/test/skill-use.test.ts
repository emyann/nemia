/**
 * The SkillUse (`src/skill-use.ts`): a row of a factory's skill list and a page of them as the Api's endpoints answer them, every key kept;
 * who gets the skill one of three words; and the write the Api takes, who gets it and the repository where it is given to one.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { API_VERSION, SkillUse, SkillUseSpec, LISTED_WITHOUT } from 'objects';
import { answered, listedPage, taken } from './served.ts';

const row = {
  apiVersion: API_VERSION,
  kind: 'SkillUse',
  metadata: { name: 'tidy', namespace: 'mill', creationTimestamp: '2026-12-01T00:00:00.000Z', resourceVersion: '4' },
  spec: { gets: 'one-repository', repository: 'api' },
  status: {
    state: 'listed',
    storedIn: 'library',
    volume: null,
    folder: null,
    gets: 'one-repository',
    chosen: true,
    workflowOnly: false,
    homeOff: false,
    namedBy: [{ by: 'agent', name: 'implementer' }],
  },
} as const;

const missing = {
  ...row,
  metadata: { ...row.metadata, name: 'gone' },
  spec: { gets: 'named' },
  status: { ...row.status, state: 'missing', storedIn: null, gets: 'named', namedBy: [], message: 'gone is found nowhere: put it back.' },
};

test("the Api's get answers a row and its list a page of them, every key kept; another kind refused", () => {
  assert.deepEqual(answered('skilluses', 'get', row), row);
  assert.deepEqual(answered('skilluses', 'get', missing), missing);
  const page = { apiVersion: API_VERSION, kind: 'SkillUseList', metadata: {}, items: [row, missing] };
  assert.deepEqual(answered('skilluses', 'list', page), listedPage(LISTED_WITHOUT.SkillUse, page));
  assert.equal(answered('skilluses', 'get', { ...row, kind: 'Skill' }), undefined);
});

test('REFUSED: a word for who gets a skill that is none of the three, and a state that is none of two', () => {
  assert.throws(() => Schema.decodeUnknownSync(SkillUseSpec)({ gets: 'sometimes' }));
  assert.throws(() => Schema.decodeUnknownSync(SkillUse)({ ...row, status: { ...row.status, state: 'gone' } }));
});

test('the write takes who gets the skill, and the repository where it is given to one', () => {
  assert.deepEqual(taken('skilluses', 'put', { gets: 'every-run' }), { gets: 'every-run' });
  assert.deepEqual(taken('skilluses', 'put', { gets: 'one-repository', repository: 'api' }), { gets: 'one-repository', repository: 'api' });
});
