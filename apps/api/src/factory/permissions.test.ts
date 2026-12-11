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
  const c = scratch('nemia-api-perm-c-');
  const cn = path.basename(c).toLowerCase();
  addFactory({
    name: 'permitted',
    volumes: [`${a}:rw`, `${c}:rw`, `${b}:ro`],
    template: { source: '/t/team', version: '0.1.0', params: {} },
  });
  const tree = path.join(root, 'factories', 'permitted', 'tree');
  write(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['deliver'], hires: {} }));
  write(
    path.join(tree, 'home', '.claude', 'settings.json'),
    JSON.stringify({ permissions: { allow: ['Bash(ls)'], deny: ['Bash(rm:*)'] } }),
  );
  skillIn(path.join(tree, 'home'), 'homely');
  write(path.join(a, '.claude', 'settings.json'), JSON.stringify({ permissions: { ask: ['Bash(git push:*)'] } }));
  skillIn(a, 'tips');
  write(path.join(c, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash(make)'] } }));
  write(path.join(tree, 'workflows', 'skills', 'ledger', 'SKILL.md'), '---\nname: ledger\ndescription: Does ledger.\n---\nBody.\n');
  write(path.join(tree, 'workflows', 'skills', 'notes', 'SKILL.md'), '---\nname: notes\ndescription: Does notes.\n---\nBody.\n');
  write(path.join(b, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: ['Read(.env)'] } }));
  write(
    path.join(tree, 'workflows', 'agents', 'implementer.md'),
    '---\nharness: claude\nskills: [ledger]\nmcp: [docs]\nclaude:\n  fence:\n    disallowedTools: [Bash(curl:*)]\n---\nYou draft.\n',
  );
  write(
    path.join(tree, 'workflows', 'deliver', 'draft.md'),
    '---\nkind: step\nplace: git\nagent: implementer\nskills: [notes]\n---\nDraft it.\n',
  );
  write(
    path.join(tree, 'workflows', 'deliver', 'verify.md'),
    '---\nkind: step\nplace: git\nharness: codex\nafter: [draft]\n---\nVerify it.\n',
  );
  write(path.join(root, 'workflows', 'skills', 'shared', 'SKILL.md'), '---\nname: shared\ndescription: Does shared.\n---\nBody.\n');
  write(
    path.join(root, 'factories', 'permitted', 'skills.json'),
    JSON.stringify({ skills: { shared: { gets: 'every-run' }, ghost: { gets: 'every-run' }, notes: { gets: 'every-run' } } }),
  );
  try {
    const res = await app.request('/api/factories/permitted/permissions');
    assert.equal(res.status, 200);
    const body = (await res.json()) as FactoryPermissions;
    assert.equal(body.home, true);
    const byText = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
    assert.deepEqual(
      body.rules.map((r) => [r.rule, r.effect, r.heldIn, r.volume].join('|')).sort(byText),
      [
        ['Bash(ls)', 'allow', 'home', null],
        ['Bash(rm:*)', 'deny', 'home', null],
        ['Bash(git push:*)', 'ask', 'repository', an],
        ['Bash(make)', 'allow', 'repository', cn],
        ['Read(.env)', 'deny', 'shared', bn],
      ]
        .map((r) => r.join('|'))
        .sort(byText),
    );
    assert.deepEqual(
      body.sources.map((s) => [s.volume, s.readBy].join('|')).sort(byText),
      [
        [null, 'sessions-in-home'],
        [an, 'sessions-in-repository'],
        [cn, 'sessions-in-repository'],
        [bn, 'no-session'],
      ]
        .map((r) => r.join('|'))
        .sort(byText),
    );
    const drafted = body.steps.find((s) => s.step === 'draft');
    const verified = body.steps.find((s) => s.step === 'verify');
    assert.equal(drafted?.agent, 'implementer');
    assert.equal(drafted?.startsIn, 'home');
    assert.deepEqual(drafted?.rulesFrom, [{ heldIn: 'home', volume: null }]);
    assert.deepEqual(drafted?.mcp, ['docs']);
    assert.deepEqual(drafted?.named, [
      { name: 'ledger', from: 'agent' },
      { name: 'notes', from: 'step' },
    ]);
    assert.deepEqual(drafted?.fence, [{ key: 'disallowedTools', value: 'Bash(curl:*)' }]);
    assert.equal(verified?.startsIn, 'workspace');
    assert.deepEqual(
      verified?.rulesFrom.map((r) => r.volume ?? '').sort(byText),
      [an, cn].sort(byText),
      'a step that starts in the workspace can run under either repository, and never the shared folder',
    );
    assert.ok(body.offered.everyRun.includes('homely'));
    assert.ok(body.offered.everyRun.includes('shared'), 'a library skill set to every run is offered to every run');
    assert.ok(body.offered.everyRun.includes('notes'), "a skill of the factory's own files set to every run is offered to every run");
    assert.ok(!body.offered.everyRun.includes('ghost'), 'a row of a skill found nowhere is offered to no run, as a start gives it to none');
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
