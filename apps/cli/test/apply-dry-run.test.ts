/**
 * `nemia apply -f <file> --dry-run` against a served store (`served.ts`): each write is sent as a dry run, so a good file prints what it
 * would make and writes nothing, and a broken one is refused as its real write is, with the store as it was. What the api answers for each
 * kind is the api parts' own tests'; this holds the client's wiring of the query for each kind below, and its printing. A fixture is one the
 * client's own decode accepts and only the api refuses, so the refusal comes from the dry run's request.
 */
import { plantFactory } from 'agent-orchestrator/testing';
import { afterAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-cli-apply-dry-', (root) => {
  plantFactory(root, 'treed', JSON.stringify({ volumes: [{ path: path.join(root, 'treed-repo'), readOnly: false }] }));
  const tree = path.join(root, 'factories', 'treed', 'tree');
  write(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  write(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  write(path.join(tree, 'workflows', 'dev', 'plan.md'), '---\nkind: step\nplace: folder\n---\nPlan the change.\n');
});
afterAll(() => store.stop());

/** An object as a file says it: its kind, its name, where it is, and its spec as YAML-flow JSON. */
const object = (kind: string, name: string, spec: unknown, namespace?: string) =>
  JSON.stringify({ apiVersion: 'nemia/v1', kind, metadata: { name, ...(namespace === undefined ? {} : { namespace }) }, spec });

/** The file `name` holding `text`, in the store's home. */
const filed = (name: string, text: string) => {
  const file = path.join(store.home, name);
  fs.writeFileSync(file, text);
  return file;
};

/** What a read of `resource/name` answers: its exit code and its text, which a write of it changes. */
const readOf = async (resource: string, name: string, namespace?: string) => {
  const read = await store.nemia(['get', resource, name, '-o', 'yaml', ...(namespace === undefined ? [] : ['-n', namespace])]);
  return [read.code, read.out] as const;
};

/** One kind apply writes: a file the api refuses, a file it takes (or none where the served store cannot hold its write), and how each is read. */
type Case = {
  readonly resource: string;
  readonly name: string;
  readonly namespace?: string;
  readonly broken: unknown;
  readonly good?: unknown;
  readonly kind: string;
};

const CASES: readonly Case[] = [
  {
    kind: 'Skill',
    resource: 'skills',
    name: 'dry-skill',
    broken: { description: 'S.', body: 'Use.', files: [{ path: '../out.md', text: 'x' }] },
    good: { description: 'S.', body: 'Use.' },
  },
  {
    kind: 'McpServer',
    resource: 'mcpservers',
    name: 'dry-server',
    broken: { type: 'http', url: 'ftp://nowhere' },
    good: { type: 'http', url: 'https://example.com/mcp' },
  },
  {
    kind: 'Agent',
    resource: 'agents',
    name: 'dry-agent',
    broken: { description: 'A.', instructions: 'Do.', keys: { output: 'other.json' }, output: { file: 'mine.json', text: '{}' } },
    good: { description: 'A.', instructions: 'Do.' },
  },
  { kind: 'Hire', resource: 'hires', name: 'dev~plan', namespace: 'treed', broken: { agent: 'nobody' } },
];

describe.each(CASES)('$kind under --dry-run', ({ kind, resource, name, namespace, broken, good }) => {
  const ns = namespace === undefined ? [] : ['-n', namespace];

  test('a broken file is refused as its real write is, and the store is as it was', async () => {
    const file = filed(`${resource}-broken.json`, object(kind, name, broken, namespace));
    const before = await readOf(resource, name, namespace);
    const dry = await store.nemia(['apply', '-f', file, '--dry-run', ...ns]);
    assert.notEqual(dry.code, 0, dry.out);
    assert.ok(!dry.out.includes('(dry run)'), 'a refusal prints no success');
    assert.deepEqual(await readOf(resource, name, namespace), before, 'the dry run wrote nothing');
    const real = await store.nemia(['apply', '-f', file, ...ns]);
    assert.equal(dry.code, real.code);
    assert.equal(dry.err, real.err, 'the same refusal');
    assert.deepEqual(await readOf(resource, name, namespace), before, 'a refused write writes nothing');
  });

  if (good !== undefined)
    test('a good file prints what it would make, and writes nothing', async () => {
      const file = filed(`${resource}-good.json`, object(kind, name, good, namespace));
      const before = await readOf(resource, name, namespace);
      const dry = await store.nemia(['apply', '-f', file, '--dry-run', ...ns]);
      assert.equal(dry.code, 0, dry.err);
      assert.equal(dry.out, `${resource}/${name} created (dry run)\n`);
      assert.deepEqual(await readOf(resource, name, namespace), before, 'nothing was made');
    });
});

test('a new library Workflow prints created, and an edit of one made prints configured; neither writes', async () => {
  const workflow = (body: string) =>
    object('Workflow', 'tidy', { description: 'Tidy it.', nodes: [{ name: 'build', keys: { kind: 'step', place: 'folder' }, body }] });
  const dry = await store.nemia(['apply', '-f', filed('tidy.json', workflow('Build it.')), '--dry-run']);
  assert.equal(dry.code, 0, dry.err);
  assert.equal(dry.out, 'workflows/tidy created (dry run)\n');
  assert.notEqual((await store.nemia(['get', 'workflows', 'tidy'])).code, 0, 'nothing was made');
  const file = filed('tidy.json', workflow('Build it.'));
  assert.equal((await store.nemia(['apply', '-f', file])).out, 'workflows/tidy created\n');
  assert.equal((await store.nemia(['apply', '-f', file, '--dry-run'])).out, 'workflows/tidy unchanged (dry run)\n');
  const before = await readOf('workflows', 'tidy');
  const edited = await store.nemia(['apply', '-f', filed('tidy-edit.json', workflow('Build it twice.')), '--dry-run']);
  assert.equal(edited.out, 'workflows/tidy configured (dry run)\n');
  assert.deepEqual(await readOf('workflows', 'tidy'), before, 'the old one stands');
});
