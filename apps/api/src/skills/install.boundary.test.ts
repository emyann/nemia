/**
 * A skill installed over the api, from a scratch repository on git for real: `POST /api/skills/install` answers the Skill with where it
 * came from and the commit it is pinned to; the Skill read says it is edited once a file of it changes in the library; an install of the
 * name again is a conflict; and the skill removed from the library takes its pin with it, so nothing is left for an update to find.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { app } from '../app.ts';

const json = { 'content-type': 'application/json' };
const repo = scratch('nemia-api-install-repo-');
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' }).trim();
git('init', '-q', '-b', 'main');
fs.mkdirSync(path.join(repo, 'skills', 'tidy'), { recursive: true });
fs.writeFileSync(path.join(repo, 'skills', 'tidy', 'SKILL.md'), '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it.\n');
git('add', '-A');
git('commit', '-q', '-m', 'first');
const commit = git('rev-parse', 'HEAD');

const LOCK = path.join(root, 'workflows', 'skills-lock.json');
const pinned = () => Object.keys((JSON.parse(fs.readFileSync(LOCK, 'utf8')) as { skills: Record<string, unknown> }).skills);
type Answered = { metadata: { resourceVersion?: string }; status: { installed?: { commit: string; source: string; edited: boolean } } };
const read = async () => {
  const res = await app.request('/api/skills/tidy', { headers: json });
  assert.equal(res.status, 200);
  return (await res.json()) as Answered;
};

test('an install over the api answers where the skill came from, which is edited once changed, refused again, and forgotten when removed', async () => {
  const made = await app.request('/api/skills/install', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ source: repo, skill: 'tidy' }),
  });
  assert.ok(made.ok, String(made.status));
  const installed = ((await made.json()) as Answered).status.installed;
  assert.equal(installed?.commit, commit);
  assert.equal(installed?.edited, false);
  assert.deepEqual(pinned(), ['tidy']);

  assert.equal((await read()).status.installed?.edited, false);
  fs.appendFileSync(path.join(root, 'workflows', 'skills', 'tidy', 'SKILL.md'), 'My line.\n');
  const edited = await read();
  assert.equal(edited.status.installed?.edited, true);

  const again = await app.request('/api/skills/install', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ source: repo, skill: 'tidy' }),
  });
  assert.equal(again.status, 409);

  const removed = await app.request(`/api/skills/tidy?resourceVersion=${encodeURIComponent(edited.metadata.resourceVersion ?? '')}`, {
    method: 'DELETE',
    headers: json,
  });
  assert.ok(removed.ok, String(removed.status));
  assert.deepEqual(pinned(), []);
});
