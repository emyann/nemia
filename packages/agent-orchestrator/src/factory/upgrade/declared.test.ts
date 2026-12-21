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
import { refusedAbout } from '../../../test/assessed.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { eachTest } from '../../../test/placed.ts';
import { REMOTE_PICKS, millAfter, millBefore, millBuiltins } from '../../../test/starting.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated as programsAt, withBuiltins } from '../../../test/templated.ts';
import { handled } from '../../../test/typed.ts';
import { parseArgv, type Env } from '../../runner.ts';
import { engineOf } from '../../runtime-client.ts';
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

/** A factory `name` made from `mill` before its second major with `sets`, rendered once; the folder of its template. */
async function made(name: string, sets: string[] = [], proofCommand = true) {
  vi.spyOn(console, 'log');
  const repo = scratch('wf-declared-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-declared-template-'), 'mill');
  exportTemplate({ dir, from: repo });
  millBefore(dir, proofCommand);
  await factory('add', name, '--template', dir, '--volume', `${repo}:rw`, ...sets.flatMap((one) => ['--set', one]));
  await reconciled(readFactoryAt(ROOT, name) as never);
  return dir;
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
    await assert.rejects(upgrade('held', '--to', '1.0.0'), refusedAbout('Invalid', { kind: 'Factory', name: 'held' }));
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
  test('a switch onto a template of another name reads no declaration', async () => {
    const dir = await made('switch', ['remote=true']);
    millAfter(dir, REMOTE_PICKS);
    const other = path.join(scratch('wf-declared-other-'), 'other');
    fs.cpSync(dir, other, { recursive: true });
    fs.writeFileSync(
      path.join(other, 'nemia.yaml'),
      fs.readFileSync(path.join(other, 'nemia.yaml'), 'utf8').replace(/^(\s+name:) mill$/m, '$1 other'),
    );
    const plan = (await upgrade('switch', '--to', '1.0.0', '--template', other, '--dry-run')) as Plan;
    assert.ok(plan.switched !== undefined, 'it is a switch');
    assert.equal(plan.addOns, undefined);
    assert.equal(plan.next.removed, undefined);
  });
});

describe('REFUSED: an add-on the declaration picks that does not assemble, naming the declaration and the fix', () => {
  test('a factory that has rival already, and a version that picks proof beside it, is refused Invalid, nothing written', async () => {
    const dir = await made('clash', ['remote=true'], false);
    await filed('clash', '--add-on', 'rival');
    await reconciled(readFactoryAt(ROOT, 'clash') as never);
    millAfter(dir, REMOTE_PICKS);
    await assert.rejects(upgrade('clash', '--to', '1.0.0', '--dry-run'), refusedAbout('Invalid', { kind: 'Factory', name: 'clash' }));
    const plan = (await upgrade('clash', '--to', '1.0.0', '--detach', 'proof', '--dry-run')) as Plan;
    assert.equal(plan.addOns, undefined, 'the fix the refusal names goes without the add-on the declaration picks');
    assert.deepEqual(
      record('clash').template.addOns?.map((one) => one.name),
      ['rival'],
    );
  });
});
