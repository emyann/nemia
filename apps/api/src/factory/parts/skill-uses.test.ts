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
import { addFactory, attachWorkflow } from 'agent-orchestrator/testing';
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
    assert.deepEqual(
      ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.users,
      ['shop'],
    );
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

test("a skill's row says which agent and which step name it, the step as <workflow>/<step>, a skill of a volume named bare", async () => {
  const repo = scratch('nemia-api-uses-named-');
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  put(path.join(repo, 'workflows', 'agents', 'writer.md'), '---\nharness: claude\nskills: [by-agent, by-both@docs]\n---\nWrite.\n');
  put(
    path.join(repo, 'workflows', 'dev', 'draft.md'),
    '---\nkind: step\nplace: git\nagent: writer\nskills: [by-step, by-both]\n---\nDraft it.\n',
  );
  addFactory({ name: 'crew', volumes: [`${repo}:rw`] });
  attachWorkflow({ factory: 'crew', workflow: 'dev' });
  const list = await answered<SkillUseList>(app.request('/api/namespaces/crew/skilluses'));
  const namedBy = (name: string) => list.items.find((one) => one.metadata.name === name)?.status.namedBy;
  assert.deepEqual(namedBy('by-agent'), [{ by: 'agent', name: 'writer' }]);
  assert.deepEqual(namedBy('by-step'), [{ by: 'step', name: 'dev/draft' }]);
  assert.deepEqual(namedBy('by-both'), [
    { by: 'agent', name: 'writer' },
    { by: 'step', name: 'dev/draft' },
  ]);
});

test('a skill a step or an agent names with its folder is a row with that folder and has a page, one nothing names is not listed, one its folder lacks is missing', async () => {
  const repo = scratch('nemia-api-uses-folder-');
  const put = (at: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(repo, at)), { recursive: true });
    fs.writeFileSync(path.join(repo, at), text);
  };
  for (const name of ['lay-out', 'set-type', 'trim', 'unnamed'])
    put(`apps/site/.claude/skills/${name}/SKILL.md`, `---\nname: ${name}\ndescription: Does ${name}.\n---\nDo it.\n`);
  put('workflows/agents/writer.md', '---\nharness: claude\nskills: apps/site:lay-out\n---\nWrite.\n');
  put(
    'workflows/dev/draft.md',
    '---\nkind: step\nplace: git\nagent: writer\nskills: [apps/site:set-type, apps/site:gone]\n---\nDraft it.\n',
  );
  put('workflows/agents/binder.md', '---\nharness: claude\nskills: [apps/site:trim, by-its-name]\n---\nFills no step.\n');
  addFactory({ name: 'nested', volumes: [`${repo}:rw`] });
  attachWorkflow({ factory: 'nested', workflow: 'dev' });
  const uses = '/api/namespaces/nested/skilluses';
  const skills = '/api/namespaces/nested/skills';
  const folder = 'apps/site/.claude/skills';
  const rows = (await answered<SkillUseList>(app.request(uses))).items.filter((one) => one.metadata.name.includes(':'));
  assert.deepEqual(
    rows.map(({ metadata, status }) => [metadata.name, status.state, status.storedIn, status.folder, status.gets, status.namedBy]),
    [
      ['apps/site:gone', 'missing', null, folder, 'named', [{ by: 'step', name: 'dev/draft' }]],
      ['apps/site:lay-out', 'listed', 'repository', folder, 'named', [{ by: 'agent', name: 'writer' }]],
      ['apps/site:set-type', 'listed', 'repository', folder, 'named', [{ by: 'step', name: 'dev/draft' }]],
      ['apps/site:trim', 'listed', 'repository', folder, 'named', [{ by: 'agent', name: 'binder' }]],
    ],
  );
  const listed = (await answered<SkillList>(app.request(skills))).items.map((one) => one.metadata.name);
  assert.deepEqual(
    listed.filter((name) => name.includes(':') || name === 'unnamed'),
    ['apps/site:lay-out', 'apps/site:set-type', 'apps/site:trim'],
  );
  const page = () => answered<Skill>(app.request(`${skills}/${encodeURIComponent('apps/site:lay-out')}?origin=repo`));
  const read = await page();
  assert.deepEqual(
    [read.metadata.name, read.spec.description, read.status.origin, read.status.heldIn, read.status.usedBy],
    ['apps/site:lay-out', 'Does lay-out.', 'repo', 'repository', [{ from: 'repo', name: 'writer' }]],
  );
  put('apps/site/.claude/skills/lay-out/SKILL.md', '---\nname: lay-out\ndescription: Lays it out again.\n---\nDo it.\n');
  assert.equal((await page()).spec.description, 'Lays it out again.');
  const row = `${uses}/${encodeURIComponent('apps/site:lay-out')}`;
  assert.equal((await send('PUT', row, { gets: 'every-run' })).status, 422, 'only what names it gets it');
  put('apps/site/.claude/skills/gone/SKILL.md', '---\nname: gone\ndescription: Back.\n---\nDo it.\n');
  const found = await answered<SkillUse>(app.request(`${uses}/${encodeURIComponent('apps/site:gone')}`));
  assert.equal(found.status.state, 'listed', 'the skill written where its name says is found');
});

test("a skill a built-in workflow holds, named by its agent, reads found and built in, even beside the library's copy of it", async () => {
  addFactory({ name: 'counted', volumes: [`${scratch('nemia-api-uses-builtin-')}:rw`] });
  attachWorkflow({ factory: 'counted', workflow: 'stats-review' });
  const named = () => answered<SkillUse>(app.request('/api/namespaces/counted/skilluses/read-the-stats'));
  const found = ({ status }: SkillUse) => [status.state, status.storedIn, status.message, status.workflowOnly, status.namedBy];
  const listed = ['listed', 'builtin', undefined, true, [{ by: 'agent', name: 'argus' }]];
  assert.deepEqual(found(await named()), listed);
  assert.equal((await send('POST', '/api/skills/read-the-stats/copy')).ok, true, 'copied into the library');
  assert.deepEqual(found(await named()), listed);
});

test("a built-in workflow's skill a factory's own agent names reads missing, a row or not, until the library holds a copy of it", async () => {
  const repo = scratch('nemia-api-uses-elsewhere-');
  const put = (at: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(repo, at)), { recursive: true });
    fs.writeFileSync(path.join(repo, at), text);
  };
  put('workflows/agents/reviewer.md', '---\nharness: claude\nskills: groom-the-inbox\n---\nReview.\n');
  put('workflows/check/review.md', '---\nkind: step\nplace: git\nagent: reviewer\n---\nReview it.\n');
  addFactory({ name: 'elsewhere', volumes: [`${repo}:rw`] });
  attachWorkflow({ factory: 'elsewhere', workflow: 'check' });
  const row = '/api/namespaces/elsewhere/skilluses/groom-the-inbox';
  const found = ({ status }: SkillUse) => [status.state, status.storedIn, status.workflowOnly, status.message !== undefined];
  const missing = ['missing', 'builtin', true, true];
  assert.deepEqual(found(await answered<SkillUse>(app.request(row))), missing);
  assert.deepEqual(found(await answered<SkillUse>(send('PUT', row, { gets: 'named' }))), missing, 'no row takes it to the agent');
  attachWorkflow({ factory: 'elsewhere', workflow: 'stats-review' });
  assert.deepEqual(found(await answered<SkillUse>(app.request(row))), missing, 'its own agent naming it too changes nothing');
  assert.equal((await send('POST', '/api/skills/groom-the-inbox/copy')).ok, true, 'copied into the library');
  assert.deepEqual(found(await answered<SkillUse>(app.request(row))), ['listed', 'library', false, false]);
});

test('a library skill a step names with no row is used by that factory and kept, but not where the repository holds the name itself', async () => {
  const repo = scratch('nemia-api-uses-kept-');
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  const said = (name: string) => `---\nname: ${name}\ndescription: Says ${name}.\n---\nSay it.\n`;
  for (const name of ['by-hand', 'held-here']) put(path.join(root, 'workflows', 'skills', name, 'SKILL.md'), said(name));
  put(path.join(repo, '.claude', 'skills', 'held-here', 'SKILL.md'), said('held-here'));
  put(path.join(repo, 'workflows', 'agents', 'writer.md'), '---\nharness: claude\n---\nWrite.\n');
  put(
    path.join(repo, 'workflows', 'dev', 'draft.md'),
    '---\nkind: step\nplace: git\nagent: writer\nskills: [by-hand, held-here]\n---\nDraft it.\n',
  );
  addFactory({ name: 'keeps', volumes: [`${repo}:rw`] });
  attachWorkflow({ factory: 'keeps', workflow: 'dev' });
  const read = (name: string) => answered<Skill>(app.request(`/api/skills/${name}`));
  const remove = async (name: string) =>
    (await send('DELETE', `/api/skills/${name}?resourceVersion=${(await read(name)).metadata.resourceVersion}`)).status;
  assert.deepEqual((await read('by-hand')).status.factories, ['keeps']);
  assert.equal(await remove('by-hand'), 409);
  assert.equal(fs.existsSync(path.join(root, 'workflows', 'skills', 'by-hand', 'SKILL.md')), true, 'its folder stays');
  assert.deepEqual((await read('held-here')).status.factories, []);
  assert.equal(await remove('held-here'), 200);
});

test('the default namespace serves the whole library of skills, whatever list the daemon wrote for it', async () => {
  const file = path.join(root, 'factories', 'default', 'skills.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{"skills":{}}\n');
  try {
    await answered<Skill>(send('PUT', '/api/skills/kept-open', { metadata: { name: 'kept-open' }, spec: tidy }));
    const mine = await answered<SkillList>(app.request('/api/namespaces/default/skills?origin=user'));
    assert.ok(
      mine.items.some((one) => one.metadata.name === 'kept-open'),
      'a skill of the library is listed',
    );
    const builtin = await answered<SkillList>(app.request('/api/namespaces/default/skills?origin=builtin'));
    assert.ok(builtin.items.length > 0, "Nemia's own skills are listed");
  } finally {
    fs.rmSync(file, { force: true });
  }
});
