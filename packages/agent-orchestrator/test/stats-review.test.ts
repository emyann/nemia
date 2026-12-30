/**
 * A workflow Nemia ships, `stats-review` (`workflows/`, a workflow root of its own): found last by a start, whatever a factory's tree,
 * repository and library hold; loaded in a factory with a repository as git steps and in one with none as folder steps; its agent
 * Argus and its skills resolved from the shipped root; and a factory that does not list it refused a start. The review's scripts are held
 * in `stats-review-cards*.test.ts`, `stats-review-groom*.test.ts` and `stats-review-skill-cards.test.ts`, in a served world.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { BUILTIN_WORKFLOWS, BUILTIN_WORKFLOW_NAMES, workflowFolder } from '../src/folder/folder.store.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { unattachedRefusal } from '../src/factory/factory.ts';
import { refusedFor } from './assessed.ts';

const SHIPPED = path.join(BUILTIN_WORKFLOWS, 'stats-review');

/** A root with a workflow folder `name` holding one step, so a lookup that finds it is told from one that finds the shipped one. */
function rootWith(name: string) {
  const root = scratch('stats-review-lookup-');
  fs.mkdirSync(path.join(root, 'workflows', name), { recursive: true });
  fs.writeFileSync(path.join(root, 'workflows', name, 'one.md'), '---\nkind: step\nplace: folder\n---\nDo it.\n');
  return root;
}

test('its checks, heavier than one that only reads a folder, each ask an amount of their own, never the small default', () => {
  const [argus] = loadWorkflows(SHIPPED);
  assert.deepEqual(
    argus?.checks?.map((check) => [check.name, check.memoryRequest]),
    [
      ['cards', '512Mi'],
      ['groom', '512Mi'],
    ],
  );
});

describe('the shipped workflow is found last', () => {
  test('Nemia ships stats-review and instructions-review and nothing else, with their agents and skills in the same root', () => {
    assert.deepEqual(BUILTIN_WORKFLOW_NAMES, ['instructions-review', 'stats-review']);
    for (const agent of ['argus.md', 'themis.md']) assert.ok(fs.existsSync(path.join(BUILTIN_WORKFLOWS, 'agents', agent)), agent);
    for (const skill of ['read-the-stats', 'groom-the-inbox', 'judge-the-instructions', 'leave-out-the-declined'])
      assert.ok(fs.existsSync(path.join(BUILTIN_WORKFLOWS, 'skills', skill, 'SKILL.md')), skill);
  });

  test('a name is found with no repository, no tree and no library', () => {
    assert.equal(workflowFolder('stats-review', process.cwd(), undefined), SHIPPED);
  });

  test("the factory's tree, then its repository, then the person's library, each hold the name before Nemia's", () => {
    const [tree, repo, home] = [rootWith('stats-review'), rootWith('stats-review'), rootWith('stats-review')] as const;
    const from = scratch('stats-review-from-');
    assert.equal(workflowFolder('stats-review', from, repo, tree, home), path.join(tree, 'workflows', 'stats-review'));
    assert.equal(workflowFolder('stats-review', from, repo, undefined, home), path.join(repo, 'workflows', 'stats-review'));
    assert.equal(workflowFolder('stats-review', from, undefined, undefined, home), path.join(home, 'workflows', 'stats-review'));
    assert.equal(workflowFolder('stats-review', from, rootWith('other'), rootWith('other'), rootWith('other')), SHIPPED);
  });

  test('REFUSED: a name nobody has, naming the workflows Nemia ships', () => {
    assert.throws(() => workflowFolder('nope', process.cwd(), undefined), refusedFor('Invalid', 'FieldValueNotFound'));
  });
});

describe('a factory lists it, and one that does not is refused a start', () => {
  test('REFUSED: a factory that took it off', () => {
    assert.notEqual(unattachedRefusal({ name: 'acme', workflows: ['build'] }, 'stats-review'), undefined);
    assert.equal(unattachedRefusal({ name: 'acme', workflows: ['build', 'stats-review'] }, 'stats-review'), undefined);
  });
});

describe('the review loads where a start loads it', () => {
  const loadedWith = (repository: boolean) =>
    loadWorkflows(SHIPPED, { home: scratch('stats-review-home-') }, { factory: 'acme', workflow: 'stats-review', agents: {}, repository });
  const placesOf = (repository: boolean) => loadedWith(repository).map((step) => [step.name, step.place]);

  test('with a repository, its steps are git steps', () => {
    for (const [name, place] of placesOf(true)) assert.equal(place, 'git', String(name));
  });

  test('with none, its steps are folder steps: a run of one kind', () => {
    const placed = placesOf(false);
    assert.ok(placed.length > 0);
    for (const [name, place] of placed) assert.equal(place, 'folder', String(name));
  });

  test('Argus fills its step, from the shipped root, as the stats reviewer', () => {
    const argus = loadedWith(true).find((step) => step.name === 'argus');
    assert.equal(argus?.agent?.name, 'argus');
    assert.match(fs.readFileSync(path.join(BUILTIN_WORKFLOWS, 'agents', 'argus.md'), 'utf8'), /^role: Stats reviewer$/m);
  });
});
