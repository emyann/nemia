/**
 * A factory's permissions read whole (`GET /api/factories/:name/permissions`): a factory with a home and two volumes — `a` a repository,
 * `b` shared read-only — each with settings rules, and a workflow of two steps. Every rule is listed with its origin and the sessions that
 * read its file; a rule of `b` is `b`'s and read by no session; each step has its agent, its MCP servers, the skills it names and where
 * its session starts, with the settings it runs under; the skills offered to the runs of `a` are told apart.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { app } from '../app.ts';
import { addFactory, removeFactory } from 'agent-orchestrator/testing';
import type { FactoryPermissions } from 'objects';

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** A skill folder `name` under the `.claude/skills` of `at`. */
const skillIn = (at: string, name: string) =>
  write(path.join(at, '.claude', 'skills', name, 'SKILL.md'), `---\nname: ${name}\ndescription: Does ${name}.\n---\nBody.\n`);

test("a factory's permissions list every rule with its origin and each step's reach", async () => {
  const a = scratch('nemia-api-perm-a-');
  const b = scratch('nemia-api-perm-b-');
  const an = path.basename(a).toLowerCase();
  const bn = path.basename(b).toLowerCase();
  addFactory({ name: 'permitted', volumes: [`${a}:rw`, `${b}:ro`], template: { source: '/t/team', version: '0.1.0', params: {} } });
  const tree = path.join(root, 'factories', 'permitted', 'tree');
  write(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['deliver'], hires: {} }));
  write(
    path.join(tree, 'home', '.claude', 'settings.json'),
    JSON.stringify({ permissions: { allow: ['Bash(ls)'], deny: ['Bash(rm:*)'] } }),
  );
  skillIn(path.join(tree, 'home'), 'homely');
  write(path.join(a, '.claude', 'settings.json'), JSON.stringify({ permissions: { ask: ['Bash(git push:*)'] } }));
  skillIn(a, 'tips');
  write(path.join(tree, 'workflows', 'skills', 'ledger', 'SKILL.md'), '---\nname: ledger\ndescription: Does ledger.\n---\nBody.\n');
  write(path.join(b, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: ['Read(.env)'] } }));
  write(path.join(tree, 'workflows', 'agents', 'implementer.md'), '---\nharness: claude\nskills: [tips]\nmcp: [docs]\n---\nYou draft.\n');
  write(path.join(tree, 'workflows', 'deliver', 'draft.md'), '---\nplace: git\nagent: implementer\nskills: [ledger]\n---\nDraft it.\n');
  write(path.join(tree, 'workflows', 'deliver', 'verify.md'), '---\nplace: git\nharness: codex\nafter: [draft]\n---\nVerify it.\n');
  try {
    const res = await app.request('/api/factories/permitted/permissions');
    assert.equal(res.status, 200);
    const body = (await res.json()) as FactoryPermissions;
    assert.equal(body.home, true);
    assert.deepEqual(
      body.rules.map((r) => [r.rule, r.effect, r.heldIn, r.volume]),
      [
        ['Bash(ls)', 'allow', 'home', null],
        ['Bash(rm:*)', 'deny', 'home', null],
        ['Bash(git push:*)', 'ask', 'repository', an],
        ['Read(.env)', 'deny', 'shared', bn],
      ],
    );
    assert.deepEqual(
      body.sources.map((s) => [s.volume, s.readBy]),
      [
        [null, 'sessions-in-home'],
        [an, 'sessions-in-repository'],
        [bn, 'no-session'],
      ],
    );
    const drafted = body.steps.find((s) => s.step === 'draft');
    const verified = body.steps.find((s) => s.step === 'verify');
    assert.equal(drafted?.agent, 'implementer');
    assert.equal(drafted?.startsIn, 'home');
    assert.deepEqual(drafted?.rulesFrom, [{ heldIn: 'home', volume: null }]);
    assert.deepEqual(drafted?.mcp, ['docs']);
    assert.deepEqual(drafted?.named, [
      { name: 'tips', from: 'agent' },
      { name: 'ledger', from: 'step' },
    ]);
    assert.equal(verified?.startsIn, 'workspace');
    assert.deepEqual(verified?.rulesFrom, [{ heldIn: 'repository', volume: an }]);
    assert.ok(body.offered.everyRun.includes('homely'));
    assert.deepEqual(body.offered.byRepository, [{ volume: an, names: ['tips'] }]);
    assert.deepEqual(body.unloaded, []);
  } finally {
    removeFactory('permitted');
  }
});

test('a factory no store holds is a 404, and the default factory is refused', async () => {
  assert.equal((await app.request('/api/factories/nobody/permissions')).status, 404);
  assert.ok((await app.request('/api/factories/default/permissions')).status >= 400);
});
