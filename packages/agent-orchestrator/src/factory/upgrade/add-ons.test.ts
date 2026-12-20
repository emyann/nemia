/**
 * A factory's add-ons told as one person's story, over a scratch store: an add-on attached by its preview's plan, its step in the tree
 * beside the person's edit and the lock file naming what was assembled; the add-on moved to a new version and the template to one of its
 * own, each alone; a file of the add-on the person changed asked about at its detach; and the tree the template's again. Then what is
 * refused, nothing written. How a template and an add-on are assembled is `src/template/assemble.test.ts`.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { describe, test, vi } from 'vitest';
import { parse, stringify } from 'yaml';
import { factoryText, readFactoryAt, recordText } from '../../../testing.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { refusedAbout } from '../../../test/assessed.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { eachTest } from '../../../test/placed.ts';
import { setKey } from '../../../test/step-key.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated as programsAt } from '../../../test/templated.ts';
import type { Env } from '../../config/config.store.ts';
import { engineOf } from '../../runtime-client.ts';
import { appliedDir, treeDir } from '../applied/applied.store.ts';
import { appliedKey } from '../door/index.ts';

const ROOT = scratch('wf-add-ons-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { exportTemplate, reconciled } = programsAt(ROOT);
const stand = eachTest(testPlace);
const stood = eachTest(testEngine);

/** `nemia factory <argv>` typed, over a fresh engine and place. */
const factory = (...argv: string[]) => factoryTyped(['factory', ...argv], engineOf(stood().layer), undefined, stand().place, ENV);

/** The factory `name`, as the controller reads it. */
const templated = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

/** One pass of the controller over the factory `name`. */
const pass = (name: string) => reconciled(templated(name));

/** The text of `file` in the factory `name`'s tree, or undefined where it holds none. */
const inTree = (name: string, file: string) => {
  const at = path.join(treeDir(ROOT, name), file);
  return fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : undefined;
};

/** The spec of the manifest of the package `dir` changed by `change`. */
function released(dir: string, change: Readonly<Record<string, unknown>>) {
  const file = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8')) as { spec: Record<string, unknown> };
  fs.writeFileSync(file, stringify({ ...doc, spec: { ...doc.spec, ...change } }, { lineWidth: 0 }));
}

/** A factory `name` made from the tests' team and rendered, and its template's folder. */
async function made(name: string) {
  vi.spyOn(console, 'log');
  const repo = scratch('wf-add-ons-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-add-ons-template-'), 'team');
  exportTemplate({ dir, from: repo });
  await factory('add', name, '--template', dir, '--volume', `${repo}:rw`);
  await pass(name);
  return dir;
}

const STEP = 'workflows/dev/audit.md';

/** An add-on `audit`, in a folder of its own: a step before the team's ship, and a section at the end of its review. */
function audit() {
  const dir = path.join(scratch('wf-add-ons-own-'), 'audit');
  const files = {
    'nemia.yaml': stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'AddOn',
      metadata: { name: 'audit', description: 'Audits a change before it ships.' },
      spec: {
        version: '1.0.0',
        needs: { template: { name: 'team', version: '>=0.1' } },
        hires: { 'dev/audit': 'auditor' },
        insert: [{ workflow: ['dev'], node: 'audit', before: 'ship' }],
        extend: { 'dev/review': { instructions: 'Name what the audit must read.' } },
      },
    }),
    'steps/audit.md': '---\nkind: step\nplace: git\nbudget: 2\n---\n\nAudit the change.\n',
    'agents/auditor/agent.yaml': stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'Agent',
      metadata: { name: 'auditor' },
      spec: { role: 'Auditor', description: 'Audits changes.' },
    }),
    'agents/auditor/instructions.md': 'You audit changes.\n',
    'agents/auditor/output.schema.json':
      '{ "type": "object", "additionalProperties": false, "required": ["verdict"], "properties": { "verdict": { "type": "string" } } }\n',
  };
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

type Plan = { next: { line: string; digest: string }; addOns?: unknown; merge: { conflicts: { at: string }[] } };

/** The upgrade `words` of `name` previewed, then filed with the plan it printed: the preview. */
async function filed(name: string, ...words: string[]) {
  const plan = (await factory('upgrade', name, ...words, '--dry-run')) as Plan;
  await factory('upgrade', name, ...words, '--plan', plan.next.digest);
  return plan;
}

describe('an add-on attached, moved and detached: the packages assembled again and merged with the tree', () => {
  test('its step joins the tree beside an edit of yours, pinned in the record and named by the lock file', async () => {
    await made('attached');
    const page = path.join(treeDir(ROOT, 'attached'), 'workflows/dev/WORKFLOW.md');
    fs.appendFileSync(page, '\nA line of mine.\n');
    const dir = audit();
    const plan = await filed('attached', '--add-on', dir);
    assert.deepEqual([plan.addOns, plan.merge.conflicts], [[{ name: 'audit', to: '1.0.0' }], []]);
    const [pin] = templated('attached').template.addOns ?? [];
    assert.deepEqual([pin?.name, pin?.source, pin?.version], ['audit', dir, '1.0.0']);
    assert.equal((await pass('attached')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('attached', STEP) ?? '', /Audit the change/);
    assert.match(inTree('attached', 'workflows/dev/ship.md') ?? '', /after: audit/);
    assert.match(inTree('attached', 'workflows/dev/review.md') ?? '', /Name what the audit must read/);
    assert.match(inTree('attached', 'workflows/dev/WORKFLOW.md') ?? '', /A line of mine/);
    const lock = parse(inTree('attached', 'nemia.lock.yaml') ?? '') as { template: { name: string }; addOns: unknown[] };
    assert.deepEqual([lock.template.name, lock.addOns], ['team', [pin]]);
    const before = recordText(ROOT, appliedKey('attached'));
    await pass('attached');
    assert.equal(recordText(ROOT, appliedKey('attached')), before, 'a second pass changes nothing');
  });
  test('the add-on moves to its new version though its old one is gone, and the template to its own with the add-on kept', async () => {
    const template = await made('moved');
    const dir = audit();
    await filed('moved', '--add-on', dir);
    await pass('moved');
    released(dir, { version: '1.1.0' });
    fs.appendFileSync(path.join(dir, 'steps/audit.md'), 'Read its tests too.\n');
    assert.equal((await pass('moved')).conditions[0]?.reason, 'TemplateInvalid', 'nothing moves by itself');
    assert.deepEqual((await filed('moved', '--add-on', dir)).addOns, [{ name: 'audit', from: '1.0.0', to: '1.1.0' }]);
    assert.equal((await pass('moved')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('moved', STEP) ?? '', /Read its tests too/);
    released(template, { version: '0.2.0' });
    setKey(template, 'workflows/dev/review.md', 'rounds', '5');
    await factory('upgrade', 'moved', '--to', '0.2.0');
    assert.deepEqual([(await pass('moved')).version, templated('moved').template.addOns?.length], ['0.2.0', 1]);
    assert.match(inTree('moved', 'workflows/dev/review.md') ?? '', /rounds: 5[\s\S]*Name what the audit must read/);
  });
  test('detached, a file of its own you changed is asked about, and the rest is the template alone again', async () => {
    const template = await made('detached');
    const dir = audit();
    await filed('detached', '--add-on', dir);
    await pass('detached');
    fs.rmSync(dir, { recursive: true });
    const instructions = path.join(treeDir(ROOT, 'detached'), 'workflows/dev/audit.md');
    fs.appendFileSync(instructions, 'And the docs.\n');
    const asked = (await factory('upgrade', 'detached', '--detach', 'audit', '--dry-run')) as Plan;
    assert.deepEqual([asked.addOns, asked.merge.conflicts.length > 0], [[{ name: 'audit', from: '1.0.0' }], true]);
    fs.writeFileSync(instructions, fs.readFileSync(path.join(appliedDir(ROOT, 'detached'), STEP), 'utf8'));
    assert.deepEqual((await filed('detached', '--detach', 'audit')).merge.conflicts, []);
    assert.equal((await pass('detached')).conditions[0]?.reason, 'Upgraded');
    assert.deepEqual([inTree('detached', STEP), inTree('detached', 'nemia.lock.yaml')], [undefined, undefined]);
    assert.deepEqual(templated('detached').template, { source: template, version: '0.1.0' });
  });
});

test('REFUSED, nothing written: no plan, no add-on, other files under its version, a place the template lacks, and a detach of none', async () => {
  const template = await made('refusing');
  const dir = audit();
  const before = factoryText(ROOT, 'refusing');
  const about = { kind: 'Factory', name: 'refusing' };
  await assert.rejects(factory('upgrade', 'refusing', '--add-on', dir), refusedAbout('Invalid', about), 'no plan');
  await assert.rejects(factory('upgrade', 'refusing', '--add-on', template), (err: { details?: unknown }) => {
    assert.deepEqual(err.details, { kind: 'Template', name: 'team', causes: [{ reason: 'FieldValueInvalid', field: 'addOns' }] });
    return true;
  });
  await assert.rejects(factory('upgrade', 'refusing', '--detach', 'audit'), refusedAbout('NotFound', about));
  released(dir, { insert: [{ workflow: ['dev'], node: 'audit', before: 'deploy' }] });
  await assert.rejects(factory('upgrade', 'refusing', '--add-on', dir, '--dry-run'), refusedAbout('Invalid', about));
  assert.equal(factoryText(ROOT, 'refusing'), before);
  released(dir, { insert: [{ workflow: ['dev'], node: 'audit', before: 'ship' }] });
  await filed('refusing', '--add-on', dir);
  fs.appendFileSync(path.join(dir, 'steps/audit.md'), 'Changed under its version.\n');
  await assert.rejects(factory('upgrade', 'refusing', '--add-on', dir, '--dry-run'), refusedAbout('Conflict', about));
});
