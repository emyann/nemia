/**
 * A copy of a builtin skill into the user library (`POST /api/skills/<name>/copy`, skills/handlers.ts): the builtin's digest recorded at
 * the copy in the library's lock (`skills-lock.json`, `sourceType: builtin`), the copy served `builtinChanged: false` while the builtin is
 * as copied, and `true` once the two differ. The builtin's folder is the package's own, so its change is stood in for by the digest the
 * copy recorded, which is what the comparison reads. A digest left in `copies.json`, which the lock replaced, is taken into the lock once.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { app } from '../app.ts';

type Skill = import('objects').Skill;

const LOCK = path.join(root, 'workflows', 'skills-lock.json');
const COPIES = path.join(root, 'workflows', 'copies.json');
const json = { 'content-type': 'application/json' };

type Lock = { skills: Record<string, { sourceType: string; computedHash: string }> };
const lock = () => JSON.parse(fs.readFileSync(LOCK, 'utf8')) as Lock;

/** The library's skill `name`, read at the store's level. */
const read = async (name: string) => {
  const res = await app.request(`/api/skills/${name}`);
  assert.equal(res.status, 200, await res.clone().text());
  return (await res.json()) as Skill;
};

/** The builtin skill `name` copied into the user library. */
const copy = async (name: string) => {
  const res = await app.request(`/api/skills/${name}/copy`, { method: 'POST', headers: json, body: '{}' });
  assert.ok(res.status < 300, await res.clone().text());
};

test("a builtin skill copied to the user library records the builtin's digest in the lock, and is flagged once the builtin differs", async () => {
  await copy('grilling');
  const entry = lock().skills['grilling'];
  assert.equal(entry.sourceType, 'builtin', 'the copy is recorded in the lock as a builtin');
  assert.equal(fs.existsSync(COPIES), false, 'copies.json is not written');
  const now = await read('grilling');
  assert.deepEqual([now.status.origin, now.status.builtinChanged, now.status.installed], ['user', false, undefined], 'as copied');
  fs.writeFileSync(
    LOCK,
    `${JSON.stringify({ version: 2, skills: { grilling: { ...entry, computedHash: 'v-before-the-builtin-moved' } } })}\n`,
  );
  assert.equal((await read('grilling')).status.builtinChanged, true, 'the builtin differs from what was copied');
});

test('a builtin copy recorded in copies.json reads back from the lock with the same digest, and copies.json goes', async () => {
  await copy('grill-me');
  const { ['grill-me']: copied, ...others } = lock().skills;
  assert.equal(copied.sourceType, 'builtin');
  fs.writeFileSync(LOCK, `${JSON.stringify({ version: 2, skills: others })}\n`);
  fs.writeFileSync(COPIES, `${JSON.stringify({ copies: { 'Skill/grill-me': copied.computedHash } })}\n`);
  assert.equal((await read('grill-me')).status.builtinChanged, false, 'the digest imported is the one copied');
  assert.deepEqual(lock().skills['grill-me'], copied, 'the lock holds the copy as the copy wrote it');
  assert.equal(fs.existsSync(COPIES), false, 'copies.json was read once, and removed');

  fs.writeFileSync(LOCK, `${JSON.stringify({ version: 2, skills: others })}\n`);
  fs.writeFileSync(COPIES, `${JSON.stringify({ copies: { 'Skill/grill-me': 'v-before-the-builtin-moved' } })}\n`);
  assert.equal((await read('grill-me')).status.builtinChanged, true, 'a builtin moved since the imported copy is flagged');
  assert.equal(lock().skills['grill-me'].computedHash, 'v-before-the-builtin-moved');
});

test("a skill of one of Nemia's builtin workflows is copied as any builtin is, from its own folder", async () => {
  await copy('read-the-stats');
  assert.equal(lock().skills['read-the-stats']?.sourceType, 'builtin', 'the copy is recorded in the lock as a builtin');
  const now = await read('read-the-stats');
  assert.deepEqual([now.status.origin, now.status.builtinChanged], ['user', false], 'as copied, its builtin read where it is');
});
