/**
 * `nemia apply -f` against a served store (`served.ts`): a Workflow of yours made, then left alone, then written after an edit; a Card
 * written whole with a new `spec.from`, and a Catalog with a new trust label; and the refusals, each exit 2 naming the command to type: a
 * missing Card (`nemia inbox add`), a changed Run, which the api writes no way (`nemia explain`), an `apiVersion` other than `nemia/v1`,
 * and a list's objects, whole or one cut out of it, which lack their files (`nemia get <resource> <name> -o yaml`).
 */
import { cardText, keepSteps, plantFactory, plantRun } from 'agent-orchestrator/testing';
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-cli-apply-', (root) => {
  plantFactory(
    root,
    'treed',
    JSON.stringify({
      volumes: [{ path: path.join(root, 'treed-repo'), readOnly: false }],
      template: { source: '/t/team', version: '0.1.0', params: {} },
    }),
  );
  const tree = path.join(root, 'factories', 'treed', 'tree');
  write(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  write(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  write(path.join(tree, 'workflows', 'dev', 'plan.md'), '---\nkind: step\nplace: folder\n---\nPlan the change.\n');
  write(path.join(root, 'inbox', 'cache-the-views.md'), '---\nlabels:\n  team: core\n---\nCache the views.\n');
  plantRun(
    root,
    'r-done',
    JSON.stringify({
      id: 'r-done',
      place: { kind: 'folder' },
      workspace: root,
      brief: 'A run to hand on',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-09-12T00:10:00.000Z',
      stepsFiles: keepSteps(root, [{ name: 'build', after: [], body: 'Build it.', workspace: 'folder', harness: 'codex' }]),
      steps: { build: { taskId: null } },
    }),
  );
});
afterAll(() => store.stop());

/** A Workflow of one step working in folders, whose step's note is `body`. */
const workflow = (body: string) =>
  `apiVersion: nemia/v1\nkind: Workflow\nmetadata:\n  name: tidy\nspec:\n  description: Tidy it.\n  nodes:\n    - name: build\n      keys:\n        kind: step\n        place: folder\n      body: ${body}\n`;

test('a Workflow of yours, in default: created, then unchanged, then configured after an edit', async () => {
  const file = path.join(store.home, 'tidy.yaml');
  fs.writeFileSync(file, workflow('Build it.'));
  const made = await store.nemia(['apply', '-f', file]);
  assert.equal(made.code, 0, made.err);
  assert.equal(made.out, 'workflows/tidy created\n');
  const again = await store.nemia(['apply', '-f', file]);
  assert.equal(again.code, 0, again.err);
  assert.equal(again.out, 'workflows/tidy unchanged\n');
  fs.writeFileSync(file, workflow('Build it twice.'));
  const edited = await store.nemia(['apply', '-f', file]);
  assert.equal(edited.code, 0, edited.err);
  assert.equal(edited.out, 'workflows/tidy configured\n');
  const read = await store.nemia(['get', 'workflow', 'tidy', '-o', 'yaml']);
  assert.match(read.out, /body: Build it twice\./, 'the edit was written');
  const back = await store.nemia(['apply', '-f', '-'], read.out);
  assert.equal(back.out, 'workflows/tidy unchanged\n', '`get -o yaml` reads back as unchanged');
});

test("a factory's own Workflow is saved: configured, and the proposal it was recorded as is named", async () => {
  const read = await store.nemia(['get', 'workflow', 'dev', '-n', 'treed', '-o', 'yaml']);
  assert.equal(read.code, 0, read.err);
  const changed = read.out.replace('Plan the change.', 'Plan the change twice.');
  assert.notEqual(changed, read.out);
  const saved = await store.nemia(['apply', '-f', '-', '-n', 'treed'], changed);
  assert.equal(saved.code, 0, saved.err);
  assert.match(saved.out, /^workflows\/dev configured \(proposal [a-z0-9-]+\)\n$/);
  assert.match(fs.readFileSync(path.join(store.root, 'factories', 'treed', 'tree', 'workflows', 'dev', 'plan.md'), 'utf8'), /twice/);
});

test('a Card with a new spec.from is configured: written whole through its update', async () => {
  const read = await store.nemia(['get', 'card', 'cache-the-views', '-n', 'default', '-o', 'yaml']);
  assert.equal(read.code, 0, read.err);
  const changed = read.out.replace(/^spec:\n/m, 'spec:\n  from:\n    - r-done\n');
  assert.notEqual(changed, read.out);
  const applied = await store.nemia(['apply', '-f', '-'], changed);
  assert.equal(applied.code, 0, applied.err);
  assert.equal(applied.out, 'cards/cache-the-views configured\n');
  const after = await store.nemia(['get', 'card', 'cache-the-views', '-n', 'default', '-o', 'json']);
  assert.match(after.out, /"r-done"/);
});

test('REFUSED: a Card whose spec.queued the file changes exits 2 naming `nemia inbox queue`, the card left as it was', async () => {
  const before = cardText(store.root, 'cache-the-views');
  const read = await store.nemia(['get', 'card', 'cache-the-views', '-n', 'default', '-o', 'yaml']);
  assert.equal(read.code, 0, read.err);
  const queued = read.out.replace(/^spec:\n/m, 'spec:\n  queued: 2026-11-01T10:00:00.000Z\n');
  assert.notEqual(queued, read.out);
  const refused = await store.nemia(['apply', '-f', '-'], queued);
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /nemia inbox queue/);
  assert.equal(cardText(store.root, 'cache-the-views'), before);
});

test('REFUSED: a missing Card is refused exit 2 naming `nemia inbox add`, which files one', async () => {
  const refused = await store.nemia(
    ['apply', '-f', '-'],
    'apiVersion: nemia/v1\nkind: Card\nmetadata:\n  name: no-such-card\nspec:\n  body: An idea.\n',
  );
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /nemia inbox add/);
  assert.equal(refused.out, '');
});

test('REFUSED: a Run the file changes is refused exit 2 (no-update), naming `nemia explain`', async () => {
  const refused = await store.nemia(
    ['apply', '-f', '-'],
    'apiVersion: nemia/v1\nkind: Run\nmetadata:\n  name: r-done\nspec:\n  brief: Another brief\n',
  );
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /nemia explain runs/);
});

test('REFUSED: an apiVersion other than nemia/v1 exits 2, naming the one served; the next object of the file is still applied', async () => {
  const refused = await store.nemia(
    ['apply', '-f', '-'],
    `apiVersion: nemia.dev/v1alpha1\nkind: Workflow\nmetadata:\n  name: tidy\nspec: {}\n---\n${workflow('Build it twice.')}`,
  );
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /apiVersion: nemia\/v1/);
  assert.match(refused.out, /^workflows\/tidy (?:created|unchanged|configured)$/m);
});

test('REFUSED: a kind the api does not serve, and a namespace the file says other than -n, each exit 2', async () => {
  const kind = await store.nemia(['apply', '-f', '-'], 'apiVersion: nemia/v1\nkind: Pod\nmetadata:\n  name: p\n');
  assert.equal(kind.code, 2, kind.err);
  assert.match(kind.err, /nemia explain/);
  const namespace = await store.nemia(
    ['apply', '-f', '-', '-n', 'other'],
    workflow('Build it.').replace('  name: tidy\n', '  name: tidy\n  namespace: default\n'),
  );
  assert.equal(namespace.code, 2, namespace.err);
  assert.match(namespace.err, /-n default/);
});

test('`nemia apply --help` is its own; `--local` is refused exit 2 by the route, naming the command without it', async () => {
  const help = await store.nemia(['apply', '--help']);
  assert.equal(help.code, 0, help.err);
  assert.match(help.out, /^nemia apply -f/);
  assert.match(help.out, /--dry-run/);
  const local = await store.nemia(['apply', '-f', '-', '--local']);
  assert.equal(local.code, 2, local.err);
  assert.match(local.err, /`nemia apply -f -`/);
});

test('a hand-written Agent with no instructions is created: a document of its own is whole, whatever optional file key it leaves out', async () => {
  const file = path.join(store.home, 'terse.yaml');
  fs.writeFileSync(file, 'apiVersion: nemia/v1\nkind: Agent\nmetadata:\n  name: terse\nspec:\n  description: Says little.\n');
  const made = await store.nemia(['apply', '-f', file]);
  assert.equal(made.code, 0, made.err);
  assert.equal(made.out, 'agents/terse created\n');
});

test('REFUSED: the List `nemia get workflows -o yaml` prints is applied as nothing, exit 2 naming `nemia get`: its items lack their files', async () => {
  const file = path.join(store.home, 'kept.yaml');
  fs.writeFileSync(file, workflow('Keep it.').replace('name: tidy', 'name: kept'));
  const made = await store.nemia(['apply', '-f', file]);
  assert.equal(made.code, 0, made.err);
  const listed = await store.nemia(['get', 'workflows', '-o', 'yaml']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /^kind: WorkflowList$/m);
  assert.doesNotMatch(listed.out, /Keep it\./, 'a list carries no step note');
  const applied = await store.nemia(['apply', '-f', '-'], listed.out);
  assert.equal(applied.code, 2, applied.err);
  assert.equal(applied.out, '', 'nothing written');
  assert.match(applied.err, /workflows\/kept/);
  assert.match(applied.err, /nemia get workflows kept -o yaml/);
  const read = await store.nemia(['get', 'workflow', 'kept', '-o', 'yaml']);
  assert.match(read.out, /body: Keep it\./, 'the workflow as it was');
});

test('REFUSED: one item cut out of a printed list exits 2 naming `nemia get`, and the workflow keeps its notes', async () => {
  fs.writeFileSync(path.join(store.home, 'cut.yaml'), workflow('Hold it.').replace('name: tidy', 'name: cut'));
  const made = await store.nemia(['apply', '-f', path.join(store.home, 'cut.yaml')]);
  assert.equal(made.code, 0, made.err);
  const listed = await store.nemia(['get', 'workflows', '-o', 'json']);
  const { items } = JSON.parse(listed.out) as { items: { metadata: { name: string } }[] };
  const item = items.find((w) => w.metadata.name === 'cut');
  const refused = await store.nemia(['apply', '-f', '-'], JSON.stringify(item));
  assert.equal(refused.code, 2, refused.err);
  assert.match(refused.err, /nemia get workflows cut -o yaml/);
  assert.match((await store.nemia(['get', 'workflow', 'cut', '-o', 'yaml'])).out, /body: Hold it\./);
});

test("a Catalog's trust label is written: configured, then read back", async () => {
  const repo = path.join(store.home, 'skillbox');
  write(path.join(repo, 'tidy', 'SKILL.md'), '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it.\n');
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  const added = await store.nemia(['catalogs', 'add', repo]);
  assert.equal(added.code, 0, added.err);
  const read = await store.nemia(['get', 'catalog', 'skillbox', '-o', 'yaml']);
  const official = read.out.replace('trust: unreviewed', 'trust: official');
  assert.notEqual(official, read.out);
  const applied = await store.nemia(['apply', '-f', '-'], official);
  assert.equal(applied.code, 0, applied.err);
  assert.equal(applied.out, 'catalogs/skillbox configured\n');
  assert.match((await store.nemia(['get', 'catalog', 'skillbox', '-o', 'yaml'])).out, /trust: official/);
});
