/** The document a program declares, and what the builder refuses. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { declarationOf } from '../src/declaration.ts';
import { program } from '../src/index.ts';
import { saidOf } from '../src/program.ts';

const specOf = (made: unknown) => {
  const said = saidOf(made);
  assert.ok(said);
  return declarationOf(said).spec;
};

test('the document says every kind of hook, and the settings read', () => {
  const p = program({ name: 'keeper', description: 'Keeps.', settings: { region: 'string', most: 'number' } });
  p.condition('ci', { states: ['Passed', 'Failed'] }, () => undefined);
  p.condition('turn', () => undefined);
  p.duty('ready', { phase: 'setup', optional: true }, () => undefined);
  p.duty('gone', { phase: 'teardown' }, () => undefined);
  p.on('RunFailed', () => undefined);
  p.on('StepSignedOff', { workflow: 'build', step: 'review', labels: { team: 'web' } }, () => undefined);
  assert.deepEqual(specOf(p), {
    run: 'node "$WF_CARRIED_FILES/keeper.mjs"',
    writes: ['ci', 'turn', 'ready', 'gone'],
    states: { ci: ['Passed', 'Failed'] },
    listens: [{ event: 'RunFailed' }, { event: 'StepSignedOff', workflow: 'build', step: 'review', labels: { team: 'web' } }],
    duties: [
      { condition: 'ready', phase: 'setup', optional: true },
      { condition: 'gone', phase: 'teardown' },
    ],
    settings: ['region', 'most'],
  });
});

test('a program says it is shared where it was said to be, and nothing of it otherwise', () => {
  assert.equal(specOf(program({ name: 'keeper', description: 'Keeps.', shared: true })).shared, true);
  assert.equal('shared' in specOf(program({ name: 'keeper', description: 'Keeps.', shared: false })), false);
});

test('a program says the variables it is given, a text or a key of a Secret, and none where it names none', () => {
  const env = { LEVEL: 'info', TOKEN: { valueFrom: { secretKeyRef: { name: 'tracker', key: 'token' } } } };
  assert.deepEqual(specOf(program({ name: 'keeper', description: 'Keeps.', env })).env, env);
  assert.equal('env' in specOf(program({ name: 'keeper', description: 'Keeps.', env: {} })), false);
});

test('a program that only listens says no writes', () => {
  const p = program({ name: 'teller', description: 'Tells.' });
  p.on('RunFailed', () => undefined);
  assert.deepEqual(Object.keys(specOf(p)), ['run', 'listens']);
});

test('REFUSED: two hooks for one condition, a condition that is a duty too, and a name Nemia takes for none', () => {
  const p = program({ name: 'keeper', description: 'Keeps.' });
  p.condition('ci', () => undefined);
  assert.throws(() => p.condition('ci', () => undefined), TypeError);
  assert.throws(() => p.duty('ci', { phase: 'setup' }, () => undefined), TypeError);
  assert.throws(() => p.condition('CI', () => undefined), TypeError);
  assert.throws(() => program({ name: '../keeper', description: 'Keeps.' }), TypeError);
});
