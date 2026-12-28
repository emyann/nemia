/**
 * The add-ons a template version declares for an upgrade (`spec.upgrade`), judged with the template where it is written: `nemia template
 * lint` and `pack` and the Template object, on the scratch builtins of `test/starting.ts`. What the contract proves
 * (`contracts/upgrade-add-on.contract.ts`) is not held here; the wiring is: that each case of the settings is judged, that the builtin
 * add-ons are read, that the version's declared and removed settings are what a condition may read, and that assembly's refusals reach it.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { scratch } from 'test-kit/scratch';
import { describe, test } from 'vitest';
import { refusedFor } from '../../test/assessed.ts';
import { REMOTE_PICKS, millAfter, millBefore, millBuiltins, respecified } from '../../test/starting.ts';
import { STEP_OUTPUT_SCHEMA } from '../../test/team.ts';
import { templated, withBuiltins } from '../../test/templated.ts';
import { StoreRoot } from '../config/root.store.ts';
import { templateObject } from './object/template.verb.ts';
import { lintedTemplate, packedTemplate } from './template.verb.ts';

const ROOT = scratch('wf-upgrade-add-ons-');
const { exportTemplate } = templated(ROOT);
const builtins = millBuiltins((dir, from) => exportTemplate({ dir, from }));
const MILL = path.join(builtins, 'mill');

/** What `program` answers at the store and the scratch builtins, or a throw of what it failed with. */
const run = <A, E>(program: Effect.Effect<A, E, StoreRoot>) => {
  const exit = Effect.runSyncExit(Effect.provideService(withBuiltins(program, builtins), StoreRoot, ROOT));
  if (Exit.isSuccess(exit)) return exit.value;
  throw Cause.squash(exit.cause);
};

/** The lint of `mill` at its second major declaring `upgrade`: what it answers, or a throw. */
const lint = (upgrade: Record<string, unknown> | undefined) => {
  millAfter(MILL, upgrade);
  return run(lintedTemplate(MILL, undefined));
};

/** The problem lines `mill` declaring `upgrade` is served with, once its lint is seen to refuse it. */
const refusals = (upgrade: Record<string, unknown>) => {
  millAfter(MILL, upgrade);
  assert.throws(() => run(lintedTemplate(MILL, undefined)), refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'mill' }));
  return run(templateObject('mill')).status.problems ?? [];
};

describe('the add-ons a version declares for an upgrade are judged with the template, on each case of the settings a factory held', () => {
  test('entries that exclude each other by a setting pass, and so does a template that declares none', () => {
    assert.equal(lint(REMOTE_PICKS).folder, MILL);
    assert.equal(lint(undefined).folder, MILL);
  });
  test('a declaration with a condition on no setting, beside none, passes while the add-ons it picks do not clash', () => {
    lint({ addOns: [{ name: 'proof' }], removedSettings: ['remote'] });
  });
  test('REFUSED: an add-on Nemia ships none of, at its entry of the manifest, naming those it ships', () => {
    const lines = refusals({ addOns: [{ name: 'gone' }], removedSettings: [] });
    assert.ok(
      lines.some((line) => line.startsWith('nemia.yaml:') && line.includes('proof') && line.includes('rival')),
      lines.join('\n'),
    );
  });
  test('REFUSED: a condition on a setting the version neither declares nor lists as removed, at its entry', () => {
    const lines = refusals({ addOns: [{ name: 'proof', whenSetting: { nothing: true } }], removedSettings: [] });
    assert.ok(
      lines.some((line) => line.includes('nothing') && line.includes('removedSettings')),
      lines.join('\n'),
    );
  });
  test('REFUSED: two add-ons that clash where both are picked, with no condition, and one that holds wherever the other does', () => {
    const both = refusals({ addOns: [{ name: 'proof' }, { name: 'rival' }], removedSettings: ['remote'] });
    assert.ok(
      both.some((line) => line.includes('rival/nemia.yaml')),
      both.join('\n'),
    );
    const beside = refusals({ addOns: [{ name: 'proof', whenSetting: { remote: true } }, { name: 'rival' }], removedSettings: ['remote'] });
    assert.ok(
      beside.some((line) => line.includes('remote=true') && line.includes('rival/nemia.yaml')),
      beside.join('\n'),
    );
  });
  test('REFUSED: a setting listed removed that the version still declares', () => {
    millBefore(MILL);
    respecified(MILL, (spec) => {
      spec.upgrade = { addOns: [], removedSettings: ['remote'] };
    });
    assert.throws(
      () => run(lintedTemplate(MILL, undefined)),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'mill' }),
    );
    assert.ok(run(templateObject('mill')).status.problems?.some((line) => line.includes('remote') && line.includes('removedSettings')));
  });
  test('REFUSED: a closeout field listed removed that its step still declares, or not written as one, each at its entry', () => {
    const at = path.join(MILL, 'workflows/dev');
    const step = fs.readFileSync(path.join(at, 'implement.md'), 'utf8');
    fs.writeFileSync(path.join(at, 'implement.md'), step.replace('---\n', '---\noutput: implement.schema.json\n'));
    fs.writeFileSync(path.join(at, 'implement.schema.json'), STEP_OUTPUT_SCHEMA);
    const entries = ['dev/implement.tests', 'tests', 'dev/implement.gone', 'dev/absent.tests'];
    const lines = refusals({ removedOutputs: entries }).filter((line) => line.includes('removedOutputs') || line.includes('<field>'));
    assert.equal(lines.length, 2, lines.join('\n'));
    assert.ok(lines[0]?.includes(entries[0] ?? ''), lines[0]);
    fs.writeFileSync(path.join(at, 'implement.md'), step);
    fs.rmSync(path.join(at, 'implement.schema.json'));
  });
  test('REFUSED: a template that declares a missing add-on is not packed, and is served with the problem and its declaration', () => {
    const declared = { addOns: [{ name: 'gone' }], removedSettings: [] };
    millAfter(MILL, declared);
    const out = path.join(scratch('wf-upgrade-add-ons-pack-'), 'mill.tgz');
    assert.throws(
      () => run(packedTemplate(MILL, out, process.cwd())),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'mill' }),
    );
    assert.equal(fs.existsSync(out), false, 'nothing is written');
    const served = run(templateObject('mill'));
    assert.deepEqual(served.spec.upgrade, declared);
    assert.ok(served.status.problems?.some((line) => line.startsWith('nemia.yaml:')));
    millAfter(MILL, REMOTE_PICKS);
    assert.equal(run(templateObject('mill')).status.problems, undefined);
  });
});
