/**
 * A step's page says whose each rule, skill and server is, and where each skill is found, over a factory made from a builtin template
 * (`mill`, written here: a product test reads none of the shipped team's files). Its step's agent's share is apart from its own, each
 * rule has its tool, a tree's skill reads `factory`, and a key the template writes by a setting reads `template`. The split itself is
 * proved (`shareOf`), so this holds the wiring: the resolved step, the harness's grouping and the template's copy.
 */
import { root } from '../../test/harness.ts';
import { beforeAll, expect, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { BuiltinTemplates, testPlace } from 'agent-orchestrator/testing';
import { reconcileOnce, StoreRoot } from 'agent-orchestrator';
import { scratch } from 'test-kit/scratch';
import type { WorkflowStepPage } from 'objects';
import { appOver, eachTest } from '../../test/placed.ts';

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/**
 * A builtin template, `mill`: its step `press/draft` is filled by `drafter`, which denies a push and a server's tool and gives a skill,
 * and a setting writes the step's memory request.
 */
const builtins = scratch('nemia-api-shares-builtins-');
const mill = path.join(builtins, 'mill');
write(
  path.join(mill, 'nemia.yaml'),
  [
    'apiVersion: nemia.dev/v1alpha1',
    'kind: FactoryTemplate',
    'metadata:',
    '  name: mill',
    '  description: A mill that presses drafts.',
    'spec:',
    '  version: 0.1.0',
    '  hires:',
    '    press/draft: drafter',
    '',
  ].join('\n'),
);
write(
  path.join(mill, 'workflows', 'press', 'WORKFLOW.md'),
  '---\ndescription: Press a draft.\nsettings:\n  mem:\n    type: string\n    description: The memory a draft asks for.\n    default: 2Gi\n---\nPress a draft.\n',
);
write(
  path.join(mill, 'workflows', 'press', 'draft.md'),
  '---\nkind: step\nplace: git\nmemoryRequest: ${{ settings.mem }}\ncontext: 400k\n---\nDraft the page.\n',
);
write(
  path.join(mill, 'agents', 'drafter', 'agent.yaml'),
  [
    'apiVersion: nemia.dev/v1alpha1',
    'kind: Agent',
    'metadata:',
    '  name: drafter',
    'spec:',
    '  role: Drafter',
    '  description: Drafts a page.',
    '  skills:',
    '    - take-notes',
    '  overridable:',
    '    - fence',
    '    - skills',
    '  harness: claude',
    '  claude:',
    '    effort: medium',
    '    context: 200k',
    '    fence:',
    '      permissionMode: dontAsk',
    '      disallowedTools:',
    '        - Bash(git push:*)',
    '        - mcp__github__merge_pull_request',
    '',
  ].join('\n'),
);
write(path.join(mill, 'agents', 'drafter', 'instructions.md'), 'You draft the page the step names, and say what you drafted.\n');
write(
  path.join(mill, 'skills', 'take-notes', 'SKILL.md'),
  '---\nname: take-notes\ndescription: Writes down what was decided.\n---\nWrite it.\n',
);
const repo = scratch('nemia-api-shares-repo-');

const stand = eachTest(() => {
  const place = testPlace();
  place.world.repository(repo, {});
  return place;
});
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand(), Layer.succeed(BuiltinTemplates)(builtins)));

let page: WorkflowStepPage;

beforeAll(async () => {
  const made = await app().request('/api/factories', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'shipped', template: { name: 'mill' }, volumes: [`${repo}:rw`], noTrust: true }),
  });
  assert.equal(made.status, 200, await made.clone().text());
  await Effect.runPromise(reconcileOnce().pipe(Effect.provideService(StoreRoot, root), Effect.provideService(BuiltinTemplates, builtins)));
  const tree = path.join(root, 'factories', 'shipped', 'tree');
  const skill = path.join(tree, 'workflows', 'skills', 'planted');
  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\nname: planted\ndescription: Is planted by a test.\n---\nDo it.\n');
  const step = path.join(tree, 'workflows', 'press', 'draft.md');
  fs.writeFileSync(
    step,
    fs.readFileSync(step, 'utf8').replace('kind: step\n', 'kind: step\nskills: planted\ndisallowedTools: Bash(npm test*)\n'),
  );
  const res = await app().request('/api/namespaces/shipped/workflows/press/steps/draft');
  assert.equal(res.status, 200, await res.clone().text());
  page = (await res.json()) as WorkflowStepPage;
});

test("the agent's rules are its own, each under its tool, and the step's share holds only the one it writes", () => {
  const agent = page.shares.agent;
  assert.notEqual(agent, null);
  assert.ok(agent !== null && agent.rules.some((r) => r.verdict === 'deny' && r.kind === 'scoped' && r.tool === 'Bash'));
  assert.ok(agent !== null && agent.rules.some((r) => r.verdict === 'deny' && r.kind === 'server' && r.tool === 'github'));
  assert.deepEqual(
    page.shares.step.rules.map(({ rule, verdict, tool, kind }) => ({ rule, verdict, tool, kind })),
    [{ rule: 'Bash(npm test*)', verdict: 'deny', tool: 'Bash', kind: 'scoped' }],
  );
  expect(agent?.rules.map((r) => r.rule)).not.toContain('Bash(npm test*)');
});

test('each skill says where it is found, a tree skill reading factory', () => {
  const skills = [...(page.shares.agent?.skills ?? []), ...page.shares.step.skills];
  assert.ok(skills.length > 1);
  for (const skill of skills) assert.ok(skill.from !== null || skill.foundIn !== null, skill.name);
  assert.deepEqual(
    page.shares.step.skills.map(({ name, from }) => ({ name, from })),
    [{ name: 'planted', from: 'factory' }],
  );
});

test("each key every harness takes says where it came from: the template's setting, the step, or the agent", () => {
  const origin = (key: string) => page.settings.find((s) => s.key === key);
  assert.equal(origin('memoryRequest')?.from, 'template');
  assert.equal(origin('context')?.from, 'step');
  assert.equal(origin('context')?.agentValue, '200k');
  assert.equal(origin('effort')?.from, 'agent');
});

test("each layer says its size in words, the folder's files none", () => {
  assert.deepEqual(
    page.layerWords.map((l) => l.layer),
    ['instructions', 'custom', 'folder', 'factory', 'policy'],
  );
  assert.equal(page.layerWords.find((l) => l.layer === 'folder')?.words, null);
  assert.ok((page.layerWords.find((l) => l.layer === 'instructions')?.words ?? 0) > 0);
});
