/**
 * The approved pictures are the stories' (`.storybook/approved.ts`, `unapprovedOf`): every story Storybook finds has its dark picture in
 * `test/approved/`, every light canary its light one in `test/approved/light/`, every canary names a story, and no picture is of a
 * story that is gone or of a story that is no canary, since Vitest writes a reference and never prunes one. The story ids are read off
 * the story files as Storybook makes them (`knownIds`, `e2e/stories/changed.ts`). Needs no browser.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APPROVED, CANDIDATES, LIGHT, LIGHT_CANARIES, unapprovedOf } from '../.storybook/approved.ts';
import { scratch } from 'test-kit/scratch';
import { knownIds } from './e2e/stories/changed.ts';

/** The board's folder. */
const WEB = path.resolve(import.meta.dirname, '..');

/** The ids the pictures of `folder` are named by: each `<id>.png` there, no folder below it. */
const namedIn = (folder: string) =>
  fs.existsSync(folder)
    ? fs
        .readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.png'))
        .map((entry) => entry.name.slice(0, -'.png'.length))
        .sort()
    : [];

/**
 * What `stories` still owe a board rooted at `web`. A story is pictured by its approved picture, or by its candidate until the
 * approve step moves it (`e2e-look` compares against a candidate where one is held); a stray or an unnamed picture is judged by the
 * approved folder alone, the candidates' own strays by the test below.
 */
const owedPictures = (web: string, stories: string[]) => {
  const folder = path.join(web, APPROVED);
  const held = path.join(web, CANDIDATES);
  const approved = unapprovedOf(stories, namedIn(folder), namedIn(path.join(folder, LIGHT)), LIGHT_CANARIES);
  const pictured = unapprovedOf(
    stories,
    [...namedIn(folder), ...namedIn(held)],
    [...namedIn(path.join(folder, LIGHT)), ...namedIn(path.join(held, LIGHT))],
    LIGHT_CANARIES,
  );
  return { ...approved, unpictured: pictured.unpictured, lightUnpictured: pictured.lightUnpictured };
};

/** A board's root in a scratch folder holding each of `files` (a path from that root) as an empty picture. */
const boardWith = (files: string[]) => {
  const root = scratch('approved-');
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), '');
  }
  return root;
};

test('a story with no approved picture is pictured by its candidate, and a story with neither is still refused', () => {
  const web = boardWith([`${APPROVED}/a.png`, `${CANDIDATES}/b.png`]);
  assert.deepEqual(owedPictures(web, ['a', 'b']).unpictured, []);
  assert.deepEqual(owedPictures(web, ['a', 'b', 'c']).unpictured, ['c']);
});

test('a candidate does not make a stray approved picture, and a picture of no story stays refused', () => {
  const web = boardWith([`${APPROVED}/gone.png`, `${CANDIDATES}/b.png`]);
  assert.deepEqual(owedPictures(web, ['b']).stray, ['gone']);
});

test('every story has its approved picture, each canary its light one, and no picture is astray', () => {
  const stories = knownIds(path.resolve(WEB, '..', '..'));
  assert.ok(stories.length > 0, 'the story ids are read off the story files');
  const owed = owedPictures(WEB, stories);
  const said = [
    owed.unpictured.length
      ? `no approved picture: ${owed.unpictured.join(', ')} (draw them: npm run stories -- --candidates, from apps/web, then node test/e2e/stories/approve.ts)`
      : '',
    owed.stray.length ? `no story's: ${owed.stray.map((id) => `${APPROVED}/${id}.png`).join(', ')} (git rm them)` : '',
    owed.lightUnpictured.length
      ? `no light picture: ${owed.lightUnpictured.join(', ')} (draw them: npm run stories -- --candidates, from apps/web, then node test/e2e/stories/approve.ts)`
      : '',
    owed.lightStray.length ? `no canary's: ${owed.lightStray.map((id) => `${APPROVED}/${LIGHT}/${id}.png`).join(', ')} (git rm them)` : '',
    owed.notAStory.length ? `canaries naming no story: ${owed.notAStory.join(', ')} (LIGHT_CANARIES, .storybook/approved.ts)` : '',
  ].filter(Boolean);
  assert.deepEqual(said, [], said.join('\n'));
});

test('no candidate is astray: each is of a story, a light one of a canary', () => {
  const stories = knownIds(path.resolve(WEB, '..', '..'));
  const folder = path.join(WEB, CANDIDATES);
  const owed = unapprovedOf(stories, namedIn(folder), namedIn(path.join(folder, LIGHT)), LIGHT_CANARIES);
  const said = [
    owed.stray.length ? `no story's: ${owed.stray.map((id) => `${CANDIDATES}/${id}.png`).join(', ')} (git rm them)` : '',
    owed.lightStray.length
      ? `no canary's: ${owed.lightStray.map((id) => `${CANDIDATES}/${LIGHT}/${id}.png`).join(', ')} (git rm them)`
      : '',
  ].filter(Boolean);
  assert.deepEqual(said, [], said.join('\n'));
});
