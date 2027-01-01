/**
 * The add-ons a template version declares for an upgrade into its major (`spec.upgrade`), over a scratch store and the scratch builtins
 * of `test/starting.ts` (`mill`, `proof`, `rival`): one upgrade for each value of the setting that picks, the settings the add-on
 * declares carried over, the removal said apart from a drop, and the wiring the contract's laws do not reach
 * (`contracts/upgrade-add-on.contract.ts`): where the declaration is read at all, and that a person's `--detach` is heard.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { describe, test, vi } from 'vitest';
import { readFactoryAt } from '../../../testing.ts';
import { testPlace } from '../../../place/memory/index.ts';
import type { StatusDetails } from 'objects';
import { refusedAbout } from '../../../test/assessed.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { eachTest } from '../../../test/placed.ts';
import { REMOTE_PICKS, millAfter, millBefore, millBuiltins } from '../../../test/starting.ts';
import { plantStepOutput, teamCopy } from '../../../test/team.ts';
import { templated as programsAt, withBuiltins } from '../../../test/templated.ts';
import { handled } from '../../../test/typed.ts';
import { parseArgv, type Env } from '../../runner.ts';
import { engineOf } from '../../runtime-client.ts';
import { treeDir } from '../applied/applied.store.ts';
import { FACTORY_UPGRADE } from './upgrade.verb.ts';

const ROOT = scratch('wf-declared-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { exportTemplate, reconciled } = programsAt(ROOT);
const builtins = millBuiltins((dir, from) => exportTemplate({ dir, from }));
const stand = eachTest(testPlace);
const stood = eachTest(testEngine);

/** `nemia factory <argv>` typed, over a fresh engine and place. */
const factory = (...argv: string[]) => factoryTyped(['factory', ...argv], engineOf(stood().layer), undefined, stand().place, ENV);

/** `nemia factory upgrade <words>`, the scratch builtins the add-ons it names are found in. */
const upgrade = (...words: string[]) =>
  handled(
    { handler: (input: Parameters<typeof FACTORY_UPGRADE.handler>[0]) => withBuiltins(FACTORY_UPGRADE.handler(input), builtins) },
    parseArgv(FACTORY_UPGRADE.spec, ['upgrade', ...words].slice(1)) as Parameters<typeof FACTORY_UPGRADE.handler>[0],
    { e: engineOf(stood().layer), place: stand().place, env: ENV },
  );

/** What the dry run of an upgrade answers, as these tests read it. */
type Plan = {
  addOns?: readonly { name: string; to?: string; when?: string }[];
  switched?: unknown;
  breaks?: readonly string[];
  unwalled?: { message: string; fixes: readonly { message: string; command: string }[] };
  next: { digest: string; dropped: readonly string[]; removed?: readonly string[] };
};

/** The preview of `words`, then the upgrade filed with the plan it printed. */
async function filed(name: string, ...words: string[]) {
  const plan = (await upgrade(name, ...words, '--dry-run')) as Plan;
  await upgrade(name, ...words, '--plan', plan.next.digest);
  return plan;
}

/** The factory `name`, as the controller reads it. */
const record = (name: string) =>
  readFactoryAt(ROOT, name) as { template: { addOns?: { name: string }[] }; settings: Record<string, unknown> };

/**
 * A factory `name` made from `mill` before its second major with `sets`, rendered once, its team changed by `plant` before it was
 * exported; the folder of its template.
 */
async function made(name: string, sets: string[] = [], proofCommand = true, plant: (workflows: string) => void = () => {}) {
  vi.spyOn(console, 'log');
  const repo = scratch('wf-declared-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  plant(path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-declared-template-'), 'mill');
  exportTemplate({ dir, from: repo });
  millBefore(dir, proofCommand);
  await factory('add', name, '--template', dir, '--volume', `${repo}:rw`, ...sets.flatMap((one) => ['--set', one]));
  await reconciled(readFactoryAt(ROOT, name) as never);
  return dir;
}

/** The template in `dir` copied under the name `other`; the copy's folder. */
function renamed(dir: string) {
  const other = path.join(scratch('wf-declared-other-'), 'other');
  fs.cpSync(dir, other, { recursive: true });
  fs.writeFileSync(
    path.join(other, 'nemia.yaml'),
    fs.readFileSync(path.join(other, 'nemia.yaml'), 'utf8').replace(/^(\s+name:) mill$/m, '$1 other'),
  );
  return other;
}

describe('an upgrade into a major attaches the add-ons the version declares, picked by the settings the factory held', () => {
  test('remote on: proof is attached, with the words that picked it, remote said removed, and proofCommand carried into the add-on', async () => {
    const dir = await made('on', ['remote=true', 'proofCommand=x']);
    millAfter(dir, REMOTE_PICKS);
    const plan = await filed('on', '--to', '1.0.0');
    assert.deepEqual(plan.addOns, [{ name: 'proof', to: '1.0.0', when: 'remote=true' }]);
    assert.deepEqual(plan.next.removed, ['remote']);
    assert.ok(!plan.next.dropped.includes('remote'), 'a declared removal is not said dropped');
    assert.deepEqual(
      record('on').template.addOns?.map((one) => one.name),
      ['proof'],
    );
    assert.equal(record('on').settings.proofCommand, 'x');
    assert.equal(record('on').settings.remote, undefined);
  });
  test('remote off: rival is attached, its proofCommand carried', async () => {
    const dir = await made('off', ['remote=false', 'proofCommand=y']);
    millAfter(dir, REMOTE_PICKS);
    const plan = await filed('off', '--to', '1.0.0');
    assert.deepEqual(plan.addOns, [{ name: 'rival', to: '1.0.0', when: 'remote=false' }]);
    assert.deepEqual(
      record('off').template.addOns?.map((one) => one.name),
      ['rival'],
    );
    assert.equal(record('off').settings.proofCommand, 'y');
  });
  test('a factory that never set the setting is picked at the default the version it leaves declared', async () => {
    const dir = await made('unset');
    millAfter(dir, REMOTE_PICKS);
    const plan = await filed('unset', '--to', '1.0.0');
    assert.deepEqual(plan.addOns, [{ name: 'rival', to: '1.0.0', when: 'remote=false' }]);
    assert.deepEqual(
      record('unset').template.addOns?.map((one) => one.name),
      ['rival'],
    );
  });
  test('the add-ons the declaration picks come before those the factory has', async () => {
    const dir = await made('first', ['remote=true'], false);
    const extra = path.join(builtins, 'add-ons', 'extra');
    if (!fs.existsSync(extra)) {
      fs.cpSync(path.join(builtins, 'add-ons', 'proof'), extra, { recursive: true });
      fs.renameSync(path.join(extra, 'steps/proof.md'), path.join(extra, 'steps/extra.md'));
      fs.renameSync(path.join(extra, 'agents/proof-agent'), path.join(extra, 'agents/extra-agent'));
      for (const file of ['nemia.yaml', 'agents/extra-agent/agent.yaml'])
        fs.writeFileSync(
          path.join(extra, file),
          fs
            .readFileSync(path.join(extra, file), 'utf8')
            .replaceAll('proof-agent', 'extra-agent')
            .replace(/name: proof/, 'name: extra')
            .replace('dev/proof', 'dev/extra')
            .replace('node: proof', 'node: extra')
            .replace(/  settings:\n.*\n/, ''),
        );
    }
    await filed('first', '--add-on', 'extra');
    await reconciled(readFactoryAt(ROOT, 'first') as never);
    millAfter(dir, { addOns: [{ name: 'proof' }], removedSettings: ['remote'] });
    await filed('first', '--to', '1.0.0');
    assert.deepEqual(
      record('first').template.addOns?.map((one) => one.name),
      ['proof', 'extra'],
    );
  });
  test('the declaration is held to the preview: filing it without the plan is refused, nothing written', async () => {
    const dir = await made('held', ['remote=true']);
    millAfter(dir, REMOTE_PICKS);
    await assert.rejects(upgrade('held', '--to', '1.0.0'), refusedAbout('Invalid', { kind: 'Factory', name: 'held' }, ['Preview it']));
    assert.equal(record('held').template.addOns, undefined);
  });
  test('a setting held that the version neither declares nor lists as removed stays dropped, not removed', async () => {
    const dir = await made('stale', ['remote=true', 'proofCommand=x']);
    millAfter(dir, { addOns: REMOTE_PICKS.addOns, removedSettings: [] });
    const plan = (await upgrade('stale', '--to', '1.0.0', '--dry-run')) as Plan;
    assert.ok(plan.next.dropped.includes('remote'));
    assert.equal(plan.next.removed, undefined);
  });
});

describe('the declaration is read only where an upgrade crosses into a higher major, and a person may go without it', () => {
  test('a same-major upgrade of a factory made at 1.0.0 attaches nothing, whatever the version declares', async () => {
    const dir = await made('same', ['remote=true']);
    millAfter(dir, undefined);
    await filed('same', '--to', '1.0.0');
    await reconciled(readFactoryAt(ROOT, 'same') as never);
    millAfter(dir, REMOTE_PICKS, '1.1.0');
    const plan = (await upgrade('same', '--to', '1.1.0', '--dry-run')) as Plan;
    assert.equal(plan.addOns, undefined);
  });
  test('an entry with no condition is attached on every factory, its move carrying an empty when', async () => {
    const dir = await made('always', ['remote=false']);
    millAfter(dir, { addOns: [{ name: 'proof' }], removedSettings: ['remote'] });
    const plan = (await upgrade('always', '--to', '1.0.0', '--dry-run')) as Plan;
    assert.deepEqual(plan.addOns, [{ name: 'proof', to: '1.0.0', when: '' }]);
  });
  test('an add-on the factory has already is not attached again', async () => {
    const dir = await made('has', ['remote=true'], false);
    await filed('has', '--add-on', 'proof');
    await reconciled(readFactoryAt(ROOT, 'has') as never);
    millAfter(dir, REMOTE_PICKS);
    const plan = (await upgrade('has', '--to', '1.0.0', '--dry-run')) as Plan;
    assert.equal(plan.addOns, undefined);
  });
  test('--detach of the add-on the declaration would pick goes without it, the factory never having had it', async () => {
    const dir = await made('detached', ['remote=true']);
    millAfter(dir, REMOTE_PICKS);
    const plan = (await upgrade('detached', '--to', '1.0.0', '--detach', 'proof', '--dry-run')) as Plan;
    assert.equal(plan.addOns, undefined);
  });
  test('a switch onto a template of another name attaches and removes nothing the version declares', async () => {
    const dir = await made('switch', ['remote=true']);
    millAfter(dir, REMOTE_PICKS);
    const other = renamed(dir);
    const plan = (await upgrade('switch', '--to', '1.0.0', '--template', other, '--dry-run')) as Plan;
    assert.ok(plan.switched !== undefined, 'it is a switch');
    assert.equal(plan.addOns, undefined);
    assert.equal(plan.next.removed, undefined);
  });
});

describe('a version that counts on the wall warns on a machine that cannot make one, and refuses nothing', () => {
  const fix = { message: 'install the wall', command: 'install-the-wall' };
  const noWall = () => stood().plantWall({ kind: 'missing', why: 'no wall here', words: 'no wall here', fixes: [fix] });
  const unwalled = { message: 'no wall here', fixes: [fix] };
  const COUNTS = { countsOnWall: true };

  test('the plan and the upgrade filed both carry what the machine lacks and what to install', async () => {
    millAfter(await made('unwalled'), COUNTS);
    noWall();
    const plan = (await upgrade('unwalled', '--to', '1.0.0', '--dry-run')) as Plan;
    assert.deepEqual(plan.unwalled, unwalled);
    const answer = (await upgrade('unwalled', '--to', '1.0.0', '--plan', plan.next.digest)) as Pick<Plan, 'unwalled'>;
    assert.deepEqual(answer.unwalled, unwalled);
  });
  test('nothing is said where the machine walls', async () => {
    millAfter(await made('walled'), COUNTS);
    stood().plantWall({ kind: 'walls', program: '/usr/bin/bwrap' });
    assert.equal(((await upgrade('walled', '--to', '1.0.0', '--dry-run')) as Plan).unwalled, undefined);
  });
  test('nothing is said where the version declares nothing, or declares that it does not', async () => {
    const dir = await made('silent');
    noWall();
    for (const declared of [undefined, { countsOnWall: false }]) {
      millAfter(dir, declared);
      assert.equal(((await upgrade('silent', '--to', '1.0.0', '--dry-run')) as Plan).unwalled, undefined);
    }
  });
  test('nothing is said of an upgrade inside the major, which the factory crossed into before', async () => {
    const dir = await made('inside');
    millAfter(dir, undefined);
    await filed('inside', '--to', '1.0.0');
    await reconciled(readFactoryAt(ROOT, 'inside') as never);
    millAfter(dir, COUNTS, '1.1.0');
    noWall();
    assert.equal(((await upgrade('inside', '--to', '1.1.0', '--dry-run')) as Plan).unwalled, undefined);
  });
  test('a switch onto another template that counts on the wall warns, whatever the two versions', async () => {
    const dir = await made('switched');
    millAfter(dir, undefined);
    await filed('switched', '--to', '1.0.0');
    await reconciled(readFactoryAt(ROOT, 'switched') as never);
    noWall();
    for (const version of ['0.9.0', '1.0.0', '2.0.0']) {
      millAfter(dir, COUNTS, version);
      const plan = (await upgrade('switched', '--to', version, '--template', renamed(dir), '--dry-run')) as Plan;
      assert.ok(plan.switched !== undefined, 'it is a switch');
      assert.deepEqual(plan.unwalled, unwalled, version);
    }
  });
});

/** Implement's closeout schema and the note of review, by their paths in a tree. */
const SCHEMA = 'workflows/dev/implement.schema.json';
const REVIEW = 'workflows/dev/review.md';

/** The JSON Schema at `file` with `field` declared, or taken out. */
const fielded = (file: string, field: string, declared: boolean) => {
  const schema = JSON.parse(fs.readFileSync(file, 'utf8')) as { properties: Record<string, unknown>; required: string[] };
  schema.required = schema.required.filter((one) => one !== field);
  delete schema.properties[field];
  if (declared) {
    schema.properties[field] = { type: 'string' };
    schema.required.push(field);
  }
  fs.writeFileSync(file, `${JSON.stringify(schema, null, 2)}\n`);
};

/** A factory `name` whose implement declares `address`, its template then at the major that removes it; its tree. */
const removing = async (name: string) => {
  const dir = await made(name, [], true, (workflows) => {
    plantStepOutput(workflows);
    fielded(path.join(workflows, 'dev/implement.schema.json'), 'address', true);
  });
  millAfter(dir, { removedOutputs: ['dev/implement.address'] });
  fielded(path.join(dir, SCHEMA), 'address', false);
  return treeDir(ROOT, name);
};

/** The preview of the upgrade of `name` to the major. */
const preview = async (name: string) => (await upgrade(name, '--to', '1.0.0', '--dry-run')) as Plan;

/** One pass over `name`: the reason its first condition gives. */
const pass = async (name: string) =>
  ((await reconciled(readFactoryAt(ROOT, name) as never)) as { conditions: readonly { reason: string }[] }).conditions[0]?.reason;

describe('a closeout field the version removes holds the upgrade while the factory still names it', () => {
  test('REFUSED: a note of the factory that names it is said in the preview and holds the pass, until it is corrected', async () => {
    const tree = await removing('names');
    const note = path.join(tree, REVIEW);
    const before = fs.readFileSync(note, 'utf8');
    fs.appendFileSync(note, '\nRead the `address` implement gave.\n');
    const { breaks } = await preview('names');
    assert.equal(breaks?.length, 1, breaks?.join('\n'));
    assert.ok(breaks?.[0]?.startsWith(`${REVIEW}:`) && breaks[0].includes('address'), breaks?.[0]);
    await filed('names', '--to', '1.0.0');
    assert.equal(await pass('names'), 'MergeBreaks');
    assert.ok(fs.readFileSync(path.join(tree, SCHEMA), 'utf8').includes('address'), 'the tree is left as it is');
    fs.writeFileSync(note, before);
    assert.equal(await pass('names'), 'Upgraded');
  });
  test('REFUSED: a gate view of the factory that reads it, until the view is corrected, and nothing is written', async () => {
    const tree = await removing('gated');
    const step = path.join(tree, 'workflows/dev/implement.md');
    const view = path.join(tree, 'workflows/dev/implement.gate-view.json');
    const reads = (child: string, elements: object = {}) =>
      fs.writeFileSync(
        view,
        JSON.stringify({ root: 'root', elements: { root: { type: 'Stack', props: {}, children: [child] }, ...elements } }),
      );
    reads('said', { said: { type: 'Prose', props: { text: { $state: '/output/address' } }, children: [] } });
    fs.writeFileSync(
      step,
      fs.readFileSync(step, 'utf8').replace('output: implement', 'gateView: implement.gate-view.json\noutput: implement'),
    );
    const [refused] = (await preview('gated')).breaks ?? [];
    for (const named of ['implement', 'implement.gate-view.json', 'said'])
      assert.ok(refused?.includes(`${named}\``) || refused?.includes(`${named}:`), refused);
    await filed('gated', '--to', '1.0.0');
    assert.equal(await pass('gated'), 'MergeBreaks');
    assert.ok(fs.readFileSync(path.join(tree, SCHEMA), 'utf8').includes('address'), 'the tree is left as it is');
    reads('field:tests');
    assert.equal(await pass('gated'), 'Upgraded');
  });
  test('a factory that never names it is not held, nor is one whose note holds it inside a longer word', async () => {
    const tree = await removing('longer');
    assert.equal((await preview('longer')).breaks, undefined);
    fs.appendFileSync(path.join(tree, REVIEW), '\nThe addresses, the addressBook and the return-address stay.\n');
    assert.equal((await preview('longer')).breaks, undefined);
  });
  test('a factory whose own schema still declares the field may go on naming it', async () => {
    const tree = await removing('declares');
    const step = path.join(tree, 'workflows/dev/implement.md');
    fs.copyFileSync(path.join(tree, SCHEMA), path.join(tree, 'workflows/dev/own.schema.json'));
    fs.writeFileSync(step, fs.readFileSync(step, 'utf8').replace('implement.schema.json', 'own.schema.json'));
    fs.appendFileSync(path.join(tree, REVIEW), '\nRead the `address` implement gave.\n');
    assert.equal((await preview('declares')).breaks, undefined);
  });
});

describe('REFUSED: an add-on the declaration picks that does not assemble, naming the declaration and the fix', () => {
  test('a factory that has rival already, and a version that picks proof beside it, is refused Invalid, nothing written', async () => {
    const dir = await made('clash', ['remote=true'], false);
    await filed('clash', '--add-on', 'rival');
    await reconciled(readFactoryAt(ROOT, 'clash') as never);
    millAfter(dir, REMOTE_PICKS);
    await assert.rejects(upgrade('clash', '--to', '1.0.0', '--dry-run'), (err: { _tag?: string; details?: StatusDetails }) => {
      const causes = err.details?.causes?.map(({ reason, field }) => [reason, field]);
      assert.deepEqual([err._tag, causes], ['Invalid', [['FieldValueInvalid', 'addOns[rival]']]]);
      return true;
    });
    const plan = (await upgrade('clash', '--to', '1.0.0', '--detach', 'proof', '--dry-run')) as Plan;
    assert.equal(plan.addOns, undefined, 'the fix the refusal names goes without the add-on the declaration picks');
    assert.deepEqual(
      record('clash').template.addOns?.map((one) => one.name),
      ['rival'],
    );
  });
});
