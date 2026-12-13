/**
 * A templated factory's upgrade whose conflicts a person resolves (`nemia factory resolve`) finishes once each proposal it wrote is
 * approved, with no edit of the factory's tree by hand: a workflow the template removes goes (and the removal widens nothing), and a
 * conflict on one file of a workflow whose page moves in the same release, declaring a setting a step now reads, is written whole.
 */
import { proposalHeld } from '../../../test/proposal-walks.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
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
import { resolutionsFile, treeDir } from '../applied/applied.store.ts';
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
