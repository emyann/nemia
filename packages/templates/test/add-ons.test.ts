/**
 * The add-ons this workspace ships, as a factory made from sdlc gets them: each passes `nemia template lint` alone and in sdlc, and both
 * attached by `nemia factory upgrade --add-on`, one after the other, give build and quick the security review before the review and the
 * accept-files step after it, its gate asking about the factory's own paths, with the landing after them, the one a factory starts with.
 * The role that gate names comes with the add-on and is bound to nobody. Detached, the tree is a plain factory's, file for file. What
 * sdlc is by itself is `sdlc.test.ts`, and what the gate holds in a run `accept-files.boundary.test.ts`.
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
/** The add-ons that go beside the landing a factory starts with. */
const OTHERS = NAMES.filter((name) => name !== 'github' && name !== 'local-landing');
const ATTACHED = OTHERS.map((name) => copyOf(path.join(ADD_ONS, name)));
const attach = ATTACHED.map((dir) => ['--add-on', dir]);
const SETS = ['acceptPaths=docs/** *.lock', 'acceptAddedPaths=docs/pages/**'];
const SET = SETS.flatMap((one) => ['--set', one]);
/** What the gate asks about under those settings. */
const GATED = { paths: ['docs/**', '*.lock'], changes: ['modified', 'removed'], added: ['docs/pages/**'] };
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
      if (name === 'accept-files' && words.length) {
        assert.notEqual(linted.code, 0, 'the gate goes before the landing, and sdlc alone has none');
        assert.match(linted.err, /no step land/);
      } else assert.equal(linted.code, 0, `${name} ${words.join(' ')}: ${linted.err}`);
    }
});

test('attached together, build and quick are read for security before the review and wait for their files to be accepted after it, then land', () => {
  for (const workflow of ['build', 'quick']) {
    const steps = loaded('both', workflow);
    const step = (name: string) => steps.find((one) => one.name === name) ?? assert.fail(`${workflow} has ${name}`);
    const after = (name: string) => step(name).after;
    assert.deepEqual(
      [after('security-review'), after('accept-files'), after('land')],
      [['implement'], ['review'], ['accept-files']],
      workflow,
    );
    assert.ok(after('review').includes('security-review'), `${workflow}: the review waits for the risks`);
    const handed = inputGraphOf(steps).edges.filter((edge) => edge.kind === 'consumes');
    const hands = (from: string, to: string) => handed.find((edge) => edge.from === from && edge.to === to)?.thing;
    assert.deepEqual([hands('implement', 'security-review'), hands('security-review', 'review')], ['change', 'risks'], workflow);
    const agentOf = (name: string) => {
      const { agent } = step(name);
      return typeof agent === 'object' ? agent.name : agent;
    };
    assert.equal(agentOf('security-review'), 'security-reviewer', workflow);
    const { gate, gateRole, gateFiles } = step('accept-files');
    assert.deepEqual([gate, gateRole, gateFiles], [true, 'file-approver', GATED], workflow);
    const review = fs.readFileSync(path.join(factoryOf('both').tree, 'workflows', workflow, 'review.md'), 'utf8');
    for (const said of ['**Risks:', '**Files a person accepts:'])
      assert.ok(review.includes(said), `${workflow}: the review is told ${said}`);
  }
});

test('the role the gate names comes with the add-on and is bound to nobody', () => {
  const { tree } = factoryOf('both');
  const held = filesUnder(tree).filter((file) => /^(cluster)?roles?(binding)?s?\//.test(file));
  assert.ok(held.includes('roles/file-approver/role.yaml'));
  const naming = held.filter((file) => fs.readFileSync(path.join(tree, file), 'utf8').includes('file-approver'));
  assert.deepEqual(naming, ['roles/file-approver/role.yaml'], 'no binding hands it to anyone');
});

test("detached again, the tree is a plain factory's, file for file", () => {
  const read = (name: string) => {
    const { tree } = factoryOf(name);
    return new Map(filesUnder(tree).map((file) => [file, fs.readFileSync(path.join(tree, file), 'utf8')]));
  };
  assert.deepEqual(read('back'), read('plain'));
});
