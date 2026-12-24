/**
 * The add-ons this workspace ships, as a factory made from sdlc gets them: each passes `nemia template lint` alone and in sdlc, and both
 * attached by `nemia factory upgrade --add-on`, one after the other, give build and quick the security review before the review and the
 * approve-candidates step after it, each handed what it consumes and filled by its agent, with the landing after them and the factory's
 * own command in the approval's, the landing being the one a factory starts with. Detached, the tree is a plain factory's, file for
 * file. What sdlc is by itself is `sdlc.test.ts`, and what
 * the approval does in a repository `approve.boundary.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { inputGraphOf, loadWorkflows } from 'agent-orchestrator';
import { factoryText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { ADD_ONS, copyOf, filesUnder, nemia, rendered, SDLC, storeEnv } from './template.ts';

const NAMES = fs.readdirSync(ADD_ONS).sort();

const COPY = copyOf(SDLC);
const OTHERS = NAMES.filter((name) => !name.endsWith('-landing'));
const ATTACHED = OTHERS.map((name) => copyOf(path.join(ADD_ONS, name)));
const attach = ATTACHED.map((dir) => ['--add-on', dir]);
const SETS = ['approveCommand=node x/approve.ts', 'approveCommandMemoryRequest=300Mi', 'lightMemoryRequest=768Mi'];
const SET = SETS.flatMap((one) => ['--set', one]);
const TREES = await rendered([
  { name: 'plain', template: COPY },
  { name: 'both', template: COPY, upgrades: attach.map((words, i) => (i === 0 ? [...words, ...SET] : words)) },
  { name: 'back', template: COPY, upgrades: [attach.flat(), OTHERS.flatMap((name) => ['--detach', name])] },
]);

/** The tree of the factory `name`, which the controller rendered, and its store. */
const factoryOf = (name: string) => {
  const { tree, store, conditions } = TREES[name] ?? assert.fail(name);
  assert.ok(tree, `${name} was rendered: ${JSON.stringify(conditions)}`);
  return { tree, store };
};

/** The steps of `workflow` in the factory `name`, loaded as a start loads them. */
const loaded = (name: string, workflow: string) => {
  const { tree, store } = factoryOf(name);
  const { settings } = JSON.parse(factoryText(store, name) ?? '{}') as { settings?: Record<string, string | number | boolean> };
  const { hires } = JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as { hires: Record<string, string> };
  const agents = Object.fromEntries(
    Object.entries(hires).flatMap(([at, agent]) => (at.startsWith(`${workflow}/`) ? [[at.slice(workflow.length + 1), agent]] : [])),
  );
  return loadWorkflows(path.join(tree, 'workflows', workflow), { home: store }, { factory: name, workflow, agents, settings });
};

test('each add-on passes the lint alone, and in sdlc where a landing is not left to it', () => {
  const env = storeEnv(scratch('nemia-add-ons-lint-'));
  for (const name of NAMES)
    for (const words of [[], ['--template', SDLC]]) {
      const linted = nemia(env, 'template', 'lint', path.join(ADD_ONS, name), ...words);
      if (name === 'approve-candidates' && words.length) {
        assert.notEqual(linted.code, 0, 'the approval goes before the landing, and sdlc alone has none');
        assert.match(linted.err, /no step land/);
      } else assert.equal(linted.code, 0, `${name} ${words.join(' ')}: ${linted.err}`);
    }
});

test('attached together, build and quick are read for security before the review and have their candidates approved after it, then land', () => {
  for (const workflow of ['build', 'quick']) {
    const steps = loaded('both', workflow);
    const step = (name: string) => steps.find((one) => one.name === name) ?? assert.fail(`${workflow} has ${name}`);
    const after = (name: string) => step(name).after;
    assert.deepEqual(
      [after('security-review'), after('approve-candidates'), after('land')],
      [['implement'], ['review'], ['approve-candidates']],
      workflow,
    );
    assert.ok(after('review').includes('security-review'), `${workflow}: the review waits for the risks`);
    const handed = inputGraphOf(steps).edges.filter((edge) => edge.kind === 'consumes');
    const hands = (from: string, to: string) => handed.find((edge) => edge.from === from && edge.to === to)?.thing;
    assert.deepEqual(
      [hands('implement', 'security-review'), hands('security-review', 'review'), hands('review', 'approve-candidates')],
      ['change', 'risks', 'findings'],
      workflow,
    );
    const agentOf = (name: string) => {
      const { agent } = step(name);
      return typeof agent === 'object' ? agent.name : agent;
    };
    assert.deepEqual([agentOf('security-review'), agentOf('approve-candidates')], ['security-reviewer', 'grace'], workflow);
    assert.match(step('approve-candidates').run ?? '', /approve\.ts" --command "node x\/approve\.ts"/);
    const review = fs.readFileSync(path.join(factoryOf('both').tree, 'workflows', workflow, 'review.md'), 'utf8');
    for (const said of ['**Risks:', '**Candidates:']) assert.ok(review.includes(said), `${workflow}: the review is told ${said}`);
  }
});

test("the approval asks its own setting's memory, and attaching it changes no other step's ask", () => {
  for (const workflow of ['build', 'quick']) {
    const asks = (name: string) => new Map(loaded(name, workflow).map((step) => [step.name, step.memoryRequest]));
    const [plain, both] = [asks('plain'), asks('both')];
    assert.equal(both.get('approve-candidates'), '300Mi', `${workflow}: approveCommandMemoryRequest, not lightMemoryRequest`);
    for (const [step, asked] of plain) assert.equal(both.get(step), asked, `${workflow}/${step}`);
  }
});

test("detached again, the tree is a plain factory's, file for file", () => {
  const read = (name: string) => {
    const { tree } = factoryOf(name);
    return new Map(filesUnder(tree).map((file) => [file, fs.readFileSync(path.join(tree, file), 'utf8')]));
  };
  assert.deepEqual(read('back'), read('plain'));
});
