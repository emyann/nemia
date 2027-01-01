/**
 * What an add-on's manifest declares it renamed, checked where it is written (`checkAddOn`): each refused entry at its key, and none for
 * one that stands. Which entry is refused, and why, is proved (`contracts/add-on-renames.contract.ts`).
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { addOnRenamesIn } from './add-on-renames.ts';
import { checkAddOn } from './add-on.ts';

/** The add-on `beacon` at 2.1.0, which has the program `beacon` and the settings `settings`, and declares `renames`. */
const declaring = (renames: readonly unknown[], settings: Readonly<Record<string, unknown>> = {}) => {
  const program = 'programs/beacon/program.yaml';
  const manifest = {
    apiVersion: 'nemia.dev/v1alpha1',
    kind: 'AddOn',
    metadata: { name: 'beacon', description: 'Lights.' },
    spec: { version: '2.1.0', settings, upgrade: { renames } },
  };
  const document = {
    apiVersion: 'nemia.dev/v1alpha1',
    kind: 'Program',
    metadata: { name: 'beacon' },
    spec: { run: 'light', writes: ['lit'] },
  };
  return {
    name: 'beacon',
    files: ['nemia.yaml', program],
    documents: new Map<string, unknown>([
      ['nemia.yaml', manifest],
      [program, document],
    ]),
  };
};

/** The problems of the add-on that declares `renames`; no file of it holds words or a picture that is read. */
const problemsOf = (renames: readonly unknown[], settings: Readonly<Record<string, unknown>> = {}) =>
  checkAddOn(
    declaring(renames, settings),
    () => '',
    () => undefined,
  );

/** Where each problem of `renames` is, under `spec.upgrade.renames`. */
const refused = (...renames: unknown[]) => problemsOf(renames).map((one) => one.at.slice(3).join('.'));

test('an entry that stands is taken, and read by the major it was made in', () => {
  const entry = { version: '2.0.0', addOn: 'lantern', programs: { watch: 'beacon', land: 'beacon' } };
  assert.deepEqual(refused(entry), []);
  assert.deepEqual(addOnRenamesIn(declaring([entry])), {
    addOns: [{ major: 2, from: 'lantern' }],
    programs: [
      { major: 2, from: 'watch', to: 'beacon' },
      { major: 2, from: 'land', to: 'beacon' },
    ],
    settings: [],
  });
});

test('a setting that gave way is read with the value it carries, and refused at its key where it does not stand', () => {
  const settings = { glow: { type: 'string', description: 'Where.' }, oil: { type: 'string', description: 'What.' } };
  const stands = { from: 'bright', whenValue: true, to: 'glow', valueOf: 'oil', says: 'It glows where it burns.' };
  const at = (...entries: unknown[]) => [{ version: '2.0.0', settings: entries }];
  assert.deepEqual(problemsOf(at(stands), settings), []);
  assert.deepEqual(addOnRenamesIn(declaring(at(stands), settings)).settings, [{ ...stands, major: 2 }]);
  const wrong = [
    { ...stands, from: 'oil' },
    { ...stands, from: 'dim', to: 'gone' },
    { ...stands, from: 'dark', valueOf: 'gone' },
    stands,
    stands,
  ];
  const found = problemsOf(at(...wrong), settings).map((one) => one.at.slice(3).join('.'));
  assert.deepEqual(found, ['0.settings.0', '0.settings.1', '0.settings.2', '0.settings.4']);
});

test('REFUSED at its key: each entry that does not stand', () => {
  assert.deepEqual(
    refused(
      { version: '2.1.0', addOn: 'lamp', programs: { watch: 'beacon' } },
      { version: '3.0.0', addOn: 'torch' },
      { version: '2', addOn: 'match' },
      { version: '2.0.0' },
      { version: '2.0.0', addOn: 'beacon', programs: { beacon: 'beacon', wick: 'gone' } },
      { version: '1.0.0', addOn: 'candle', programs: { flame: 'beacon' } },
      { version: '2.0.0', addOn: 'candle', programs: { flame: 'beacon' } },
    ),
    ['0.version', '1.version', '2.version', '3', '4.addOn', '4.programs.beacon', '4.programs.wick', '6.addOn', '6.programs.flame'],
  );
});

test('REFUSED: an entry with no version, by its shape', () => {
  assert.equal(problemsOf([{ addOn: 'lantern' }]).length, 1);
});
