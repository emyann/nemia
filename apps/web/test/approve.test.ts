/**
 * The approval of candidate pictures (`e2e/stories/approve.ts`) on a scratch board folder with a planted approved picture and a
 * planted candidate of other bytes: a candidate named moves over its approved picture and the folder empties; one not named, or a name
 * no candidate answers to, moves nothing. The rule itself is proved by `contracts/approve-candidates.contract.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { approveIn } from './e2e/stories/approve.ts';

/** A scratch board folder with an approved and a candidate picture of one story, and a second candidate. */
const board = () => {
  const web = scratch('approve-');
  for (const [file, text] of Object.entries({
    'test/approved/look-tag--plain.png': 'old',
    'test/candidates/look-tag--plain.png': 'new',
    'test/approved/look-tag--other.png': 'kept',
    'test/candidates/look-tag--other.png': 'draft',
  })) {
    fs.mkdirSync(path.dirname(path.join(web, file)), { recursive: true });
    fs.writeFileSync(path.join(web, file), text);
  }
  return web;
};

/** The text of `file` under `web`. */
const read = (web: string, file: string) => fs.readFileSync(path.join(web, file), 'utf8');

const BOTH = ['apps/web/test/candidates/look-tag--plain.png', 'test/candidates/look-tag--other.png'];

test('every candidate named moves over its approved picture and the folder is gone', () => {
  const web = board();
  assert.equal(approveIn(web, BOTH).code, 0);
  assert.equal(read(web, 'test/approved/look-tag--plain.png'), 'new');
  assert.equal(read(web, 'test/approved/look-tag--other.png'), 'draft');
  assert.equal(fs.existsSync(path.join(web, 'test/candidates')), false);
});

test('a candidate not named refuses the approval and moves nothing', () => {
  const web = board();
  assert.equal(approveIn(web, [BOTH[0] ?? '']).code, 1);
  assert.equal(approveIn(web, []).code, 1);
  assert.equal(read(web, 'test/approved/look-tag--plain.png'), 'old');
  assert.equal(read(web, 'test/candidates/look-tag--plain.png'), 'new');
});

test('a name no candidate answers to refuses the approval and moves nothing', () => {
  const web = board();
  assert.equal(approveIn(web, [...BOTH, 'apps/web/test/candidates/look-tag--gone.png']).code, 1);
  assert.equal(read(web, 'test/approved/look-tag--plain.png'), 'old');
});

test('no candidate and no name approves nothing, exit 0', () => {
  assert.equal(approveIn(scratch('approve-'), []).code, 0);
});
