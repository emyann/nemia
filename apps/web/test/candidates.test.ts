/**
 * The candidate pictures' files (`.storybook/candidates.ts`) on a scratch board folder: a mismatch's actual picture or a missing
 * reference becomes the candidate, a match clears a stale one, a light canary's lands under `light/`, and a run not drawing is compared
 * against the candidate where one is held, else the approved picture.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { candidateOf, referencePath } from '../.storybook/candidates.ts';

const ATTACHMENTS = '.vitest/attachments';

/** A scratch board folder holding `files`, each by its path from it. */
const board = (files: Record<string, string>) => {
  const root = scratch('candidates-');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
};

test('a mismatch, and a missing reference, becomes the candidate', () => {
  const root = board({
    [`${ATTACHMENTS}/approved/look-tag--plain-actual.png`]: 'new',
    [`${ATTACHMENTS}/approved/look-tag--fresh-reference.png`]: 'first',
  });
  assert.equal(candidateOf(root, ATTACHMENTS, 'look-tag/plain', 'differs'), 'drawn');
  assert.equal(fs.readFileSync(path.join(root, 'test/candidates/look-tag--plain.png'), 'utf8'), 'new');
  assert.equal(candidateOf(root, ATTACHMENTS, 'look-tag/fresh', 'differs'), 'drawn');
  assert.equal(fs.readFileSync(path.join(root, 'test/candidates/look-tag--fresh.png'), 'utf8'), 'first');
});

test('a picture with nothing left to draw it from writes nothing', () => {
  const root = board({});
  assert.equal(candidateOf(root, ATTACHMENTS, 'look-tag/plain', 'differs'), 'none');
  assert.equal(fs.existsSync(path.join(root, 'test/candidates')), false);
});

test('a match clears a stale candidate', () => {
  const root = board({ 'test/candidates/look-tag--plain.png': 'old' });
  assert.equal(candidateOf(root, ATTACHMENTS, 'look-tag/plain', 'matched'), 'cleared');
  assert.equal(fs.existsSync(path.join(root, 'test/candidates/look-tag--plain.png')), false);
  assert.equal(candidateOf(root, ATTACHMENTS, 'look-tag/plain', 'matched'), 'none');
});

test('a light canary lands under light', () => {
  const root = board({ [`${ATTACHMENTS}/approved/light/look-tag--plain-actual.png`]: 'lit' });
  assert.equal(candidateOf(root, ATTACHMENTS, 'light/look-tag/plain', 'differs'), 'drawn');
  assert.equal(fs.readFileSync(path.join(root, 'test/candidates/light/look-tag--plain.png'), 'utf8'), 'lit');
});

test('the reference is the candidate where one is held and the run is not drawing, else the approved picture', () => {
  const root = board({ 'test/candidates/look-tag--plain.png': 'c' });
  assert.equal(referencePath(root, 'look-tag/plain', '.png', false), path.join(root, 'test/candidates/look-tag--plain.png'));
  assert.equal(referencePath(root, 'look-tag/plain', '.png', true), path.join(root, 'test/approved/look-tag--plain.png'));
  assert.equal(referencePath(root, 'look-tag/other', '.png', false), path.join(root, 'test/approved/look-tag--other.png'));
});
