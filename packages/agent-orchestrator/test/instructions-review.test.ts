/**
 * The instructions review Nemia ships (`workflows/instructions-review`): the leads its script finds in what a step is told (`told.ts`), on
 * steps written here; its agent's fence, which
 * holds every deny sdlc's agents share; and the workflow as a start loads it. The script itself is driven in
 * `instructions-review.boundary.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from 'test-kit/repo';
import { scratch } from 'test-kit/scratch';
import { BUILTIN_WORKFLOWS } from '../src/folder/folder.store.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { leadsOf, reaches, toldOf, type There, type Told } from '../workflows/instructions-review/told.ts';

const SHIPPED = path.join(BUILTIN_WORKFLOWS, 'instructions-review');

/** A step told `words` by its own file, with what `over` sets. */
const told = (words: string, over: Partial<Told> = {}) =>
  ({
    step: 'dev/build',
    agent: 'implementer',
    texts: [{ from: 'step dev/build', words }],
    mode: 'auto',
    tools: null,
    denied: [],
    skills: [],
    checks: [],
    ...over,
  }) satisfies Told;

/** A repository of `src/a.ts` with the npm script `check`, and the skill `look`. */
const THERE: There = {
  path: (p) => (p === 'src/a.ts' ? true : p.startsWith('src/') ? false : undefined),
  scripts: new Set(['check']),
  skills: new Set(['look']),
};

/** The kinds of the leads found in `steps`, in their order. */
const kinds = (...steps: Told[]) => leadsOf(steps, THERE).map((lead) => lead.kind);

describe('what a deny reaches', () => {
  test.each([
    ['Bash(git push:*)', 'git push', true],
    ['Bash(git push:*)', 'git push origin main', true],
    ['Bash(git push:*)', 'git pushed', false],
    ['Bash(git push)', 'git push origin', false],
    ['Bash(*pkill *)', 'sudo pkill node', true],
    ['Bash(npm run e2e*)', 'npm run e2e -- --pages runs', true],
    ['Bash(a.c)', 'abc', false],
    ['Edit(~/.claude.json)', 'Edit', false],
    ['mcp__github__push_files', 'mcp__github__push_files', true],
  ])('%s on %j: %j', (rule, call, reached) => {
    assert.equal(reaches(rule, call), reached);
  });
});

describe('the leads in what a step is told', () => {
  test('a command or a tool its fence refuses, wrapped onto the next line too', () => {
    assert.deepEqual(kinds(told('Then `git\npush` it.', { denied: ['Bash(git push:*)'] })), ['refused']);
    assert.deepEqual(kinds(told('Change it with `Edit`.', { tools: ['Read'] })), ['refused']);
    assert.deepEqual(kinds(told('Run `git status`.', { denied: ['Bash(git push:*)'] })), []);
  });

  test('a call said to be refused that no deny reaches, but on dontAsk, where what is not allowed is refused', () => {
    const words = 'Your fence refuses `sed -i`.';
    assert.deepEqual(kinds(told(words)), ['not-refused']);
    assert.deepEqual(kinds(told(words, { mode: 'dontAsk' })), []);
    assert.deepEqual(kinds(told(words, { denied: ['Bash(sed -i:*)'] })), ['refused'], 'it is refused, as said');
  });

  test('a file, an npm script and a skill that are not there, in its words or its checks; a path that may be elsewhere is not one', () => {
    assert.deepEqual(kinds(told('Read `src/b.ts`, `src/a.ts` and `other/b.ts`.')), ['missing']);
    assert.deepEqual(kinds(told('Do it.', { checks: ['npm run lint && npm run check'] })), ['missing']);
    assert.deepEqual(kinds(told('Do it.', { skills: ['look', 'gone'] })), ['missing']);
  });

  test('a long sentence two texts say, once, with each step it reaches', () => {
    const rule = 'Never sign off before the whole suite has passed on the tree you are about to hand on to the next step.';
    const texts = [
      { from: 'rules', words: `- ${rule}` },
      { from: 'agent implementer', words: `Work.\n\n${rule}` },
    ];
    const leads = leadsOf([told('', { texts }), told('', { texts, step: 'dev/fix' })], THERE);
    assert.deepEqual(
      leads.map(({ kind, from, steps }) => [kind, from, steps]),
      [['twice', 'agent implementer', ['dev/build', 'dev/fix']]],
    );
  });

  test('a step no agent is told has nothing to read', () => {
    assert.equal(toldOf('dev', { name: 'land', spec: {}, layers: null }, new Map()), undefined);
  });
});

describe('the review a start loads', () => {
  const stepWith = (repository: boolean) =>
    loadWorkflows(
      SHIPPED,
      { home: scratch('instructions-review-home-') },
      { factory: 'acme', workflow: 'instructions-review', agents: {}, repository },
    )[0];

  test('is one gated step of Themis, on the repository where there is one and in a folder of its own where there is none, and a card node applying its changes', () => {
    assert.deepEqual([stepWith(true)?.agent?.name, stepWith(true)?.place, stepWith(true)?.gate], ['themis', 'git', true]);
    assert.equal(stepWith(false)?.place, 'folder');
    const steps = loadWorkflows(
      SHIPPED,
      { home: scratch('instructions-review-home-') },
      { factory: 'acme', workflow: 'instructions-review', agents: {}, repository: true },
    );
    const applying = steps.find((s) => s.name === 'apply-changes');
    assert.deepEqual([applying?.kind, applying?.forEach], ['card', 'review.changes']);
  });

  test('lists its corrections as changes and files no proposal by call', () => {
    const schema = JSON.parse(fs.readFileSync(path.join(BUILTIN_WORKFLOWS, 'agents', 'themis.schema.json'), 'utf8')) as {
      properties: Record<string, Record<string, unknown>>;
    };
    assert.equal(schema.properties.changes?.['x-shape'], 'changes');
    const told = [
      path.join(BUILTIN_WORKFLOWS, 'agents', 'themis.md'),
      path.join(BUILTIN_WORKFLOWS, 'skills', 'judge-the-instructions', 'SKILL.md'),
      path.join(SHIPPED, 'review.md'),
    ]
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n');
    assert.doesNotMatch(told, /nemia propose/);
  });

  test("denies Themis what the template's shared fences deny every agent", () => {
    const denied = new Set(stepWith(true)?.disallowedTools);
    const fences = path.join(REPO, 'packages', 'templates', 'sdlc', 'fences');
    const shared = ['every-agent', 'machine'].flatMap((name) =>
      [...fs.readFileSync(path.join(fences, `${name}.deny.yaml`), 'utf8').matchAll(/^- (.+)$/gm)].map((m) => m[1] ?? ''),
    );
    assert.ok(shared.length > 0);
    assert.deepEqual(
      shared.filter((rule) => !denied.has(rule)),
      [],
    );
  });
});
