/**
 * The add-ons a template lists as its factory's start (`spec.addOns`), judged where the template is: `nemia template lint` and `pack`
 * and the Template object's problems. On a scratch builtin folder (`withBuiltins`) holding `mill`, `proof` and `rival`
 * (`test/starting.ts`), never the package's own. What the contract proves (`contracts/starting-add-on.contract.ts`) is not held here;
 * the wiring is: that each origin is judged, that the builtin add-ons are read, that assembly's own refusals reach the listing.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { scratch } from 'test-kit/scratch';
import { describe, test } from 'vitest';
import { refusedFor } from '../../test/assessed.ts';
import { listing, millBuiltins } from '../../test/starting.ts';
import { templated, withBuiltins } from '../../test/templated.ts';
import { StoreRoot } from '../config/root.store.ts';
import { templateObject } from './object/template.verb.ts';
import { lintedTemplate, packedTemplate } from './template.verb.ts';

const ROOT = scratch('wf-starting-');
const { exportTemplate } = templated(ROOT);
const builtins = millBuiltins((dir, from) => exportTemplate({ dir, from }));
const MILL = path.join(builtins, 'mill');

/** What `program` answers at the store and the scratch builtins, or a throw of what it failed with. */
const run = <A, E>(program: Effect.Effect<A, E, StoreRoot>) => {
  const exit = Effect.runSyncExit(Effect.provideService(withBuiltins(program, builtins), StoreRoot, ROOT));
  if (Exit.isSuccess(exit)) return exit.value;
  throw Cause.squash(exit.cause);
};

/** The lint of `mill` as listed: what it answers, or a throw. */
const lint = (entries: readonly Record<string, unknown>[] | undefined) => {
  listing(builtins, entries);
  return run(lintedTemplate(MILL, undefined));
};

/** The problem lines `mill` as listed is served with, once its lint is seen to refuse it. */
const refusals = (entries: readonly Record<string, unknown>[]) => {
  listing(builtins, entries);
  assert.throws(() => run(lintedTemplate(MILL, undefined)), refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'mill' }));
  return run(templateObject('mill')).status.problems ?? [];
};

describe('the add-ons a template lists as its start are judged with the template, on each origin a factory could be made on', () => {
  test('a template listing a shipped add-on with a setting it declares passes the lint, and so does one listing none', () => {
    assert.equal(lint([{ name: 'proof', settings: { proofCommand: 'make proof' } }]).folder, MILL);
    assert.equal(lint(undefined).folder, MILL);
  });
  test('two add-ons that exclude each other by origin are never attached together, so they pass', () => {
    lint([
      { name: 'proof', whenOrigin: 'github.com' },
      { name: 'rival', unlessOrigin: 'github.com' },
    ]);
  });
  test('REFUSED: an add-on Nemia ships none of, at its entry of the manifest, naming those it ships', () => {
    const lines = refusals([{ name: 'gone' }]);
    assert.ok(
      lines.some((line) => line.startsWith('nemia.yaml:') && line.includes('proof') && line.includes('rival')),
      lines.join('\n'),
    );
  });
  test('REFUSED: two add-ons that clash, with no condition, and one with a condition beside one that holds wherever it does', () => {
    const both = refusals([{ name: 'proof' }, { name: 'rival' }]);
    assert.ok(
      both.some((line) => line.startsWith('rival/nemia.yaml')),
      both.join('\n'),
    );
    const onHost = refusals([{ name: 'proof', whenOrigin: 'github.com' }, { name: 'rival' }]);
    assert.ok(
      onHost.some((line) => line.includes('github.com') && line.includes('rival/nemia.yaml')),
      onHost.join('\n'),
    );
  });
  test('a clash on a host two entries name is said once, not once for each entry that names it', () => {
    const lines = refusals([
      { name: 'proof', whenOrigin: 'github.com' },
      { name: 'rival', whenOrigin: 'github.com' },
    ]);
    assert.ok(
      lines.some((line) => line.includes('rival/nemia.yaml')),
      lines.join('\n'),
    );
    assert.ok(!lines.some((line) => line.includes('github.com or github.com')), lines.join('\n'));
  });
  test('REFUSED: a setting the add-on does not declare, and one of another type, each at its entry', () => {
    const undeclared = refusals([{ name: 'proof', settings: { nothing: 'x' } }]);
    assert.ok(
      undeclared.some((line) => line.includes('nothing')),
      undeclared.join('\n'),
    );
    const mistyped = refusals([{ name: 'proof', settings: { proofCommand: 3 } }]);
    assert.ok(
      mistyped.some((line) => line.includes('proofCommand')),
      mistyped.join('\n'),
    );
  });
  test('REFUSED: a template that lists a missing add-on is not packed, and is served with the problem and its listing', () => {
    listing(builtins, [{ name: 'gone' }]);
    const out = path.join(scratch('wf-starting-pack-'), 'mill.tgz');
    assert.throws(
      () => run(packedTemplate(MILL, out, process.cwd())),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'mill' }),
    );
    assert.equal(fs.existsSync(out), false, 'nothing is written');
    const served = run(templateObject('mill'));
    assert.deepEqual(served.spec.addOns, [{ name: 'gone' }]);
    assert.ok(served.status.problems?.some((line) => line.startsWith('nemia.yaml:')));
    listing(builtins, [{ name: 'proof' }]);
    assert.equal(run(templateObject('mill')).status.problems, undefined);
  });
});
