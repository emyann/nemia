/**
 * The approved pictures are the stories' (`.storybook/approved.ts`, `unapprovedOf`): every story Storybook finds has its picture in
 * `test/approved/`, and no picture there is astray: not of a story that is gone, since Vitest writes a reference and never prunes one,
 * nor in a folder below it. The story ids are read off the story files as Storybook makes them (`knownIds`,
 * `e2e/stories/changed.ts`). Needs no browser.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APPROVED, unapprovedOf } from '../.storybook/approved.ts';
import { knownIds } from './e2e/stories/changed.ts';

/** The board's folder. */
const WEB = path.resolve(import.meta.dirname, '..');

/** The ids the pictures under `folder` are named by: each `<id>.png` there, one in a folder below it named with that folder. */
const namedIn = (folder: string) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.png'))
    .map((name) => name.slice(0, -'.png'.length))
    .sort();

test('every story has its approved picture, and no picture is astray, in a folder below included', () => {
  const stories = knownIds(path.resolve(WEB, '..', '..'));
  assert.ok(stories.length > 0, 'the story ids are read off the story files');
  const folder = path.join(WEB, APPROVED);
  const owed = unapprovedOf(stories, namedIn(folder));
  const said = [
    owed.unpictured.length
      ? `no approved picture: ${owed.unpictured.join(', ')} (draw them: npm run stories -- --update <file>.stories.tsx, from apps/web)`
      : '',
    owed.stray.length ? `no story's: ${owed.stray.map((id) => `${APPROVED}/${id}.png`).join(', ')} (git rm them)` : '',
  ].filter(Boolean);
  assert.deepEqual(said, [], said.join('\n'));
});
