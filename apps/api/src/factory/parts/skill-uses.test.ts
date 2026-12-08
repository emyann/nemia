/**
 * A factory's skill list (`/api/namespaces/<factory>/skilluses/<skill>`, factory/parts/skill-uses.ts): a skill of the factory's folders is
 * a row by itself with its starting value of who gets it, a library skill is a row once it is put, who gets a skill is written to the
 * factory's own list, a row put for a skill found nowhere or without the repository it needs is refused, a skill gone from the library
 * reads `missing` with the fix, and a row taken off forgets the choice — in a scratch store whose factory is filed with the package's
 * own verb.
 */
import { root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { addFactory } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../../app.ts';

type SkillUse = import('objects').SkillUse;
type SkillUseList = import('objects').SkillUseList;
type Skill = import('objects').Skill;
type SkillList = import('objects').SkillList;

const REPO = scratch('nemia-api-uses-repo-');
addFactory({ name: 'shop', volumes: [`${REPO}:rw`] });

const USES = '/api/namespaces/shop/skilluses';
const LIST = path.join(root, 'factories', 'shop', 'skills.json');
const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body?: unknown) => app.request(url, { method, headers: json, body: JSON.stringify(body ?? {}) });

/** The body `res` answered, which must be `status`. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

const tidy = { title: 'Tidy notes', description: 'Rewrites notes.', tags: ['notes'], examples: ['tidy my notes'], body: 'Tidy.' };

describe('a person reads and changes who gets each skill of a factory: folder skills by themselves, a library skill once put, a missing one with its fix, a row taken off forgetting the choice', () => {
  const s = story(test);
  s.test('a skill of the factory repository is a row by itself, given to the runs in that repository by its starting value', async () => {
    const skill = path.join(REPO, '.claude', 'skills', 'repo-tips');
    fs.mkdirSync(skill, { recursive: true });
    fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\nname: repo-tips\ndescription: Tips.\n---\nTip.\n');
    const row = await answered<SkillUse>(app.request(`${USES}/repo-tips`));
    assert.deepEqual(
      [row.status.state, row.status.storedIn, row.status.gets, row.status.chosen],
      ['listed', 'repository', 'one-repository', false],
    );
    assert.ok(row.status.volume !== null, 'it says which volume stores it');
  });
  s.test('who gets it set to every run is written to the factory list, served back, and taken off returns the starting value', async () => {
    const set = await answered<SkillUse>(send('PUT', `${USES}/repo-tips`, { gets: 'every-run' }));
    assert.deepEqual([set.status.gets, set.status.chosen], ['every-run', true]);
    assert.deepEqual((JSON.parse(fs.readFileSync(LIST, 'utf8')) as { skills: Record<string, unknown> }).skills['repo-tips'], {
      gets: 'every-run',
    });
    const forgotten = await answered<SkillUse>(send('DELETE', `${USES}/repo-tips`));
    assert.equal(forgotten.status.gets, 'every-run', 'the row as it was read before it went');
    const again = await answered<SkillUse>(app.request(`${USES}/repo-tips`));
    assert.deepEqual([again.status.gets, again.status.chosen], ['one-repository', false]);
  });
  s.test(
    'a skill made in the library is no row until put, then it is stored in the library and named only, and the library says the factory uses it',
    async () => {
      await answered<Skill>(send('PUT', '/api/skills/tidy', { metadata: { name: 'tidy' }, spec: tidy }));
      const before = await answered<SkillUseList>(app.request(USES));
      assert.ok(!before.items.some((one) => one.metadata.name === 'tidy'));
      const row = await answered<SkillUse>(send('PUT', `${USES}/tidy`, { gets: 'named' }));
      assert.deepEqual([row.status.storedIn, row.status.gets, row.status.state], ['library', 'named', 'listed']);
      const skill = await answered<Skill>(app.request('/api/skills/tidy'));
      assert.deepEqual(skill.status.factories, ['shop']);
      const served = await answered<SkillList>(app.request('/api/namespaces/shop/skills'));
      assert.ok(served.items.some((one) => one.metadata.name === 'tidy'));
    },
  );
  s.test('REFUSED: the removal of a skill a factory uses is a 409 naming each factory, and the skill is kept', async () => {
    const skill = await answered<Skill>(app.request('/api/skills/tidy'));
    const res = await app.request(`/api/skills/tidy?resourceVersion=${skill.metadata.resourceVersion}`, {
      method: 'DELETE',
      headers: json,
    });
    assert.equal(res.status, 409);
    assert.deepEqual(((await res.json()) as { users?: string[] }).users, ['shop']);
    assert.ok(fs.existsSync(path.join(root, 'workflows', 'skills', 'tidy', 'SKILL.md')));
  });
  s.test('REFUSED: a row for a skill found nowhere is a 404, and one given to a repository with none named is a 422', async () => {
    assert.equal((await send('PUT', `${USES}/nowhere`, { gets: 'named' })).status, 404);
    assert.equal((await send('PUT', `${USES}/tidy`, { gets: 'one-repository' })).status, 422);
    assert.equal((await send('PUT', `${USES}/tidy`, { gets: 'sometimes' })).status, 400);
  });
  s.test('the skill gone from the library by hand, its row reads missing, with the fix', async () => {
    const kept = path.join(scratch('nemia-api-uses-kept-'), 'tidy');
    fs.renameSync(path.join(root, 'workflows', 'skills', 'tidy'), kept);
    const row = await answered<SkillUse>(app.request(`${USES}/tidy`));
    assert.equal(row.status.state, 'missing');
    assert.ok(row.status.message, 'a missing row says what to do');
    fs.renameSync(kept, path.join(root, 'workflows', 'skills', 'tidy'));
  });
  s.test('the row taken off, the skill is no row, and the library lets it go', async () => {
    await answered<SkillUse>(send('DELETE', `${USES}/tidy`));
    assert.equal((await app.request(`${USES}/tidy`)).status, 404, 'no row of that name now');
    const skill = await answered<Skill>(app.request('/api/skills/tidy'));
    const res = await app.request(`/api/skills/tidy?resourceVersion=${skill.metadata.resourceVersion}`, {
      method: 'DELETE',
      headers: json,
    });
    assert.equal(res.status, 200, await res.clone().text());
  });
});
