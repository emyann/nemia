/**
 * A templated factory's upgrade whose conflicts a person resolves (`nemia factory resolve`) finishes once each proposal it wrote is
 * approved, with no edit of the factory's tree by hand: a workflow the template removes goes (and the removal widens nothing), and a
 * conflict on one file of a workflow whose page moves in the same release, declaring a setting a step now reads, is written whole; and an
 * agent's conflict is judged against the files the upgrade merges, so a result schema the release moves to a shape the tree's no longer
 * reads takes the template's, while a choice that names a schema the merge does not hold is refused.
 */
import { proposalHeld } from '../../../test/proposal-walks.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import type { StatusDetails } from 'objects';
import fs from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { teamCopy } from '../../../test/team.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { eachTest, runOver } from '../../../test/placed.ts';
import { heldUnasked } from '../../../test/unasked.ts';
import { templated as programsAt } from '../../../test/templated.ts';
import { setKey } from '../../../test/step-key.ts';
import { runWith as runEngine } from '../../runner.ts';
import { readFactoryAt } from '../../../testing.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { appliedDir, resolutionsFile, treeDir } from '../applied/applied.store.ts';
import { engineOf } from '../../runtime-client.ts';
import { approveProgram } from '../../approval/approve.verb.ts';
import { OWNER } from '../../caller/caller.ts';
import type { Env } from '../../config/config.store.ts';

const ROOT = scratch('wf-resolve-applies-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { exportTemplate, reconciled } = programsAt(ROOT);
const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const main = (argv: string[]) => factoryTyped(argv, engineOf(stood().layer), undefined, stand().place, ENV);
const stood = eachTest(testEngine);
heldUnasked(stood);

/** The factory `name`, read as the controller reads it. */
const templated = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

/** The text of `file` under `dir`. */
const textIn = (dir: string, file: string) => fs.readFileSync(path.join(dir, file), 'utf8');

/** The tests' team as a template at 0.1.0, applied as `name`: the template's folder. */
async function applied(name: string) {
  const repo = scratch('wf-resolve-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-resolve-template-'), 'team');
  exportTemplate({ dir, from: repo });
  await main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`]);
  await reconciled(templated(name));
  return dir;
}

/** The template `dir` moved to 0.2.0, with the hires of each workflow `without` names dropped. */
function released(dir: string, without?: string) {
  const file = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8'));
  doc.spec.version = '0.2.0';
  for (const hire of Object.keys(doc.spec.hires ?? {}))
    if (without !== undefined && hire.startsWith(`${without}/`)) delete doc.spec.hires[hire];
  fs.writeFileSync(file, stringify(doc, { lineWidth: 0 }));
}

/** Upgrade `name` to 0.2.0, resolve each conflict it waits on with `--theirs`, approve each proposal that wrote, and read them after. */
async function resolvedAndApproved(name: string) {
  await main(['factory', 'upgrade', name, '--to', '0.2.0']);
  const waiting = await reconciled(templated(name));
  const conflicts = waiting.upgrade?.conflicts.map((c) => c.at) ?? [];
  assert.ok(conflicts.length > 0, 'the upgrade waits on a conflict');
  for (const at of conflicts) await main(['factory', 'resolve', name, at, '--theirs']);
  const proposals: string[] = Object.values(JSON.parse(fs.readFileSync(resolutionsFile(ROOT, name), 'utf8')).proposals ?? {});
  assert.ok(proposals.length > 0, 'the resolutions are proposed');
  for (const proposal of proposals) await runWith(engineOf(stood().layer), approveProgram(OWNER, name, proposal, { home: ROOT }));
  return Promise.all(proposals.map((proposal) => proposalHeld(ROOT, name, proposal)));
}

test('a workflow the template removes, which the factory overlaid, goes when its resolution is approved, and the removal widens nothing', async () => {
  vi.spyOn(console, 'log');
  const dir = await applied('gone');
  const tree = treeDir(ROOT, 'gone');
  const notes = 'workflows/triage/notes.md';
  setKey(tree, notes, 'disallowedTools', 'Bash(git push)');
  released(dir, 'triage');
  fs.rmSync(path.join(dir, 'workflows/triage'), { recursive: true });
  const decided = await resolvedAndApproved('gone');
  for (const proposal of decided) {
    assert.equal(proposal.status.phase, 'applied', proposal.status.message);
    assert.equal(proposal.status.widens, false, 'removing a workflow widens nothing');
    assert.ok(proposal.status.changes.every((c) => c.access !== 'widens' && c.widenedBy === undefined));
  }
  const removal = decided.flatMap((p) => p.status.changes).find((c) => c.resource === 'workflows' && c.name === 'triage');
  assert.equal(removal?.access, 'narrows', 'the removal narrows what the workflow reached');
  assert.ok(
    decided.some((p) => p.spec.objects.some((o) => o.kind === 'Workflow' && o.metadata.name === 'triage' && o.verb === 'delete')),
    'the workflow is proposed removed',
  );
  const merged = await reconciled(templated('gone'));
  assert.equal(merged.version, '0.2.0', JSON.stringify([merged.conditions, merged.upgrade]));
  assert.equal(merged.conditions[0].reason, 'Upgraded');
  assert.equal(fs.existsSync(path.join(tree, 'workflows/triage')), false, 'the tree loses what the template removed');
  assert.ok(fs.existsSync(path.join(tree, 'workflows/dev/WORKFLOW.md')), 'and nothing the template kept');
});

test('one file of a workflow conflicts while its page moves in the release to declare a setting a step now reads: the resolution writes the page whole', async () => {
  vi.spyOn(console, 'log');
  const dir = await applied('moved');
  const tree = treeDir(ROOT, 'moved');
  const review = 'workflows/dev/review.md';
  setKey(tree, review, 'memoryRequest', '4Gi');
  released(dir);
  setKey(dir, review, 'memoryRequest', '8Gi');
  setKey(
    dir,
    'workflows/dev/WORKFLOW.md',
    'settings',
    '{ lightMemory: { type: string, description: memory of a light step, default: 1Gi, group: Memory } }',
  );
  setKey(dir, 'workflows/dev/ship.md', 'memoryRequest', '${{ settings.lightMemory }}');
  const decided = await resolvedAndApproved('moved');
  for (const proposal of decided) assert.equal(proposal.status.phase, 'applied', proposal.status.message);
  const merged = await reconciled(templated('moved'));
  assert.equal(merged.version, '0.2.0', JSON.stringify([merged.conditions, merged.upgrade]));
  assert.equal(merged.conditions[0].reason, 'Upgraded');
  const page = textIn(tree, 'workflows/dev/WORKFLOW.md');
  assert.match(page, /lightMemory/);
  assert.match(page, /group: Memory/);
  assert.match(textIn(tree, 'workflows/dev/ship.md'), /settings\.lightMemory/);
  assert.match(textIn(tree, review), /memoryRequest: 8Gi/);
});

test('a workflow whose step holds `run: true`, a boolean, resolves: proposed as the word the loader reads', async () => {
  vi.spyOn(console, 'log');
  const dir = await applied('worded-run');
  const tree = treeDir(ROOT, 'worded-run');
  const accept = 'workflows/dev/accept.md';
  fs.writeFileSync(path.join(tree, accept), '---\nkind: command\nafter: review\nplace: git\nagent: shipper\nrun: true\n---\n');
  setKey(tree, 'workflows/dev/review.md', 'memoryRequest', '4Gi');
  released(dir);
  setKey(dir, 'workflows/dev/review.md', 'memoryRequest', '8Gi');
  const decided = await resolvedAndApproved('worded-run');
  for (const proposal of decided) assert.equal(proposal.status.phase, 'applied', proposal.status.message);
  const merged = await reconciled(templated('worded-run'));
  assert.equal(merged.version, '0.2.0', JSON.stringify([merged.conditions, merged.upgrade]));
  const [run] = decided.flatMap((p) =>
    p.spec.objects.flatMap((o) =>
      (o.spec as { nodes: { name: string; keys: { run?: unknown } }[] }).nodes.filter((n) => n.name === 'accept'),
    ),
  );
  assert.equal(run?.keys.run, 'true');
});

/** The reviewer's result schema `at` under `dir` with a field that asks for the shape `shape`, written where the file is read-only too. */
const shapedSchema = (dir: string, at: string, shape: string) => {
  const file = path.join(dir, at);
  const schema = JSON.parse(fs.readFileSync(file, 'utf8'));
  schema.properties.asked = { 'x-shape': shape };
  schema.required = [...schema.required, 'asked'];
  const mode = fs.statSync(file).mode;
  fs.chmodSync(file, 0o644);
  fs.writeFileSync(file, `${JSON.stringify(schema, null, 2)}\n`);
  fs.chmodSync(file, mode);
};

/** `file` under `dir` with `from` written as `to`. */
const replaced = (dir: string, file: string, from: string, to: string) => {
  const at = path.join(dir, file);
  const text = fs.readFileSync(at, 'utf8');
  assert.ok(text.includes(from), `${file} holds ${from}`);
  fs.writeFileSync(at, text.replace(from, to));
};

const REVIEWER = 'workflows/agents/reviewer.md';
const SHIPPER = 'workflows/agents/shipper.md';
const REVIEWER_SCHEMA = 'workflows/agents/reviewer.schema.json';
const REVIEWER_LINE = 'Review the change in this workspace. Write nothing into it.';

/** The conflict of `name`'s upgrade on an agent's file at an address that starts `from`, once the controller has merged it. */
async function agentConflict(name: string, from = `${REVIEWER}:`) {
  await main(['factory', 'upgrade', name, '--to', '0.2.0']);
  const waiting = await reconciled(templated(name));
  const conflicts = waiting.upgrade?.conflicts.map((c) => c.at) ?? [];
  const at = conflicts.find((c) => c.startsWith(from));
  assert.ok(at !== undefined, JSON.stringify(conflicts));
  return at;
}

/**
 * The factory `name` at 0.1.0 whose reviewer's result schema asks for a shape this code no longer knows, as a release before it read
 * it, in its tree and in what was applied; the template moved to 0.2.0 asking for a shape there is, and the reviewer's instructions
 * edited in the tree and in the template on the same line: the reviewer's conflict and the tree.
 */
async function shapeRenamed(name: string) {
  const dir = await applied(name);
  const tree = treeDir(ROOT, name);
  for (const held of [tree, appliedDir(ROOT, name)]) shapedSchema(held, REVIEWER_SCHEMA, 'retired-shape');
  replaced(tree, REVIEWER, REVIEWER_LINE, `${REVIEWER_LINE} Ours.`);
  released(dir);
  shapedSchema(dir, 'agents/reviewer/output.schema.json', 'questions');
  replaced(dir, 'agents/reviewer/instructions.md', REVIEWER_LINE, `${REVIEWER_LINE} Theirs.`);
  return { at: await agentConflict(name), tree };
}

/** Approve each proposal the resolutions of `name` wrote, each then applied, and read the factory once merged. */
async function approvedAndMerged(name: string) {
  const proposals: string[] = Object.values(JSON.parse(fs.readFileSync(resolutionsFile(ROOT, name), 'utf8')).proposals ?? {});
  assert.ok(proposals.length > 0, 'the resolution is proposed');
  for (const proposal of proposals) await runWith(engineOf(stood().layer), approveProgram(OWNER, name, proposal, { home: ROOT }));
  for (const proposal of proposals) {
    const held = await proposalHeld(ROOT, name, proposal);
    assert.equal(held.status.phase, 'applied', held.status.message);
  }
  return reconciled(templated(name));
}

test('an agent whose result schema the release moves to a shape the tree no longer reads resolves with --theirs, against the merged schema', async () => {
  vi.spyOn(console, 'log');
  const { at, tree } = await shapeRenamed('renamed');
  await main(['factory', 'resolve', 'renamed', at, '--theirs']);
  const merged = await approvedAndMerged('renamed');
  assert.equal(merged.version, '0.2.0', JSON.stringify([merged.conditions, merged.upgrade]));
  assert.match(textIn(tree, REVIEWER_SCHEMA), /"x-shape": "questions"/);
  assert.match(textIn(tree, REVIEWER), /Theirs\./);
});

test("the same conflict resolved with words of the person's own is judged against the merged schema too", async () => {
  vi.spyOn(console, 'log');
  const { at, tree } = await shapeRenamed('worded');
  const chosen = path.join(scratch('wf-resolve-text-'), 'line.md');
  fs.writeFileSync(chosen, `${REVIEWER_LINE} Both.\n`);
  await main(['factory', 'resolve', 'worded', at, '--file', chosen]);
  const merged = await approvedAndMerged('worded');
  assert.equal(merged.version, '0.2.0', JSON.stringify([merged.conditions, merged.upgrade]));
  assert.match(textIn(tree, REVIEWER_SCHEMA), /"x-shape": "questions"/);
  assert.match(textIn(tree, REVIEWER), /Both\./);
});

test('a choice that names a result schema the merged files do not hold is refused, and nothing is proposed', async () => {
  vi.spyOn(console, 'log');
  const dir = await applied('unnamed');
  const tree = treeDir(ROOT, 'unnamed');
  replaced(tree, SHIPPER, 'output: shipper.schema.json', 'output: mine.schema.json');
  fs.copyFileSync(path.join(tree, 'workflows/agents/shipper.schema.json'), path.join(tree, 'workflows/agents/mine.schema.json'));
  released(dir);
  replaced(dir, 'agents/shipper/agent.yaml', '  output:\n    path: agents/shipper/output.schema.json\n', '');
  fs.rmSync(path.join(dir, 'agents/shipper/output.schema.json'));
  const at = await agentConflict('unnamed', `${SHIPPER}#`);
  const chosen = path.join(scratch('wf-resolve-text-'), 'output.txt');
  fs.writeFileSync(chosen, 'output: nowhere.schema.json\n');
  await assert.rejects(main(['factory', 'resolve', 'unnamed', at, '--file', chosen]), (err: unknown) => {
    assert.equal((err as { _tag?: string })._tag, 'Invalid');
    const { remedies, ...named } = (err as { details?: StatusDetails }).details ?? {};
    assert.deepEqual(named, { kind: 'Factory', name: 'unnamed', causes: [{ reason: 'FieldValueInvalid', field: 'Agent/shipper' }] });
    assert.ok(remedies?.some((one) => one.name === 'Give the text'));
    return true;
  });
  assert.equal(fs.existsSync(resolutionsFile(ROOT, 'unnamed')), false, 'nothing is proposed, and no choice is recorded');
});
