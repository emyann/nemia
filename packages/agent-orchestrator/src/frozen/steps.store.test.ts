/**
 * The steps frozen under a digest are read once and remembered by it, up to the memo's cap: the content under a digest never changes.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { frozenDir } from '../store-files/paths.store.ts';
import { heldBytes, ownBytes } from './bounded.ts';
import { processTexts } from '../shared-text/shared-text.ts';
import { frozenStepsAt, frozenStepsMemo, STEPS_FILE, stepsFilesOf } from './steps.store.ts';

const HEX = 'f'.repeat(64);

test('the steps under a digest are read once, handed back as the same array, and still answered once the file is gone', () => {
  const home = scratch('wf-steps-store-');
  const dir = frozenDir(home, HEX);
  fs.mkdirSync(dir, { recursive: true });
  const [file] = stepsFilesOf([{ name: 'plan', kind: 'step' as const, after: [], body: 'Plan it.' }]);
  fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
  const first = frozenStepsAt(home, HEX);
  assert.equal(first.length, 1);
  fs.rmSync(path.join(dir, STEPS_FILE), { force: true });
  assert.equal(frozenStepsAt(home, HEX), first, 'the same array, with no second read');
});

test('the long agent texts of a frozen step go through the process table, one string for equal texts under different digests', () => {
  const home = scratch('wf-steps-store-');
  const body = 'frozen-steps-wiring-body '.repeat(80);
  const factoryRules = 'frozen-steps-wiring-rules '.repeat(80);
  const steps = [
    {
      name: 'plan',
      kind: 'step' as const,
      after: [],
      body: 'Plan it.',
      agent: { name: 'planner', keys: [], body, factoryRules, given: { harness: 'claude' } },
    },
  ];
  const other = 'e'.repeat(64);
  for (const hex of [HEX, other]) {
    const dir = frozenDir(home, hex);
    fs.mkdirSync(dir, { recursive: true });
    const [file] = stepsFilesOf(steps);
    fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
  }
  assert.equal(processTexts.holds(body), false);
  frozenStepsAt(home, HEX);
  assert.equal(processTexts.holds(body), true);
  assert.equal(processTexts.holds(factoryRules), true);
  assert.deepEqual(
    frozenStepsAt(home, other).map((s) => s.agent?.body),
    [body],
  );
});

test('a steps file whose keys hold the wrong types is refused, as a record that held them was', () => {
  const home = scratch('wf-steps-store-');
  const dir = frozenDir(home, HEX);
  fs.mkdirSync(dir, { recursive: true });
  const [file] = stepsFilesOf([{ name: 'plan', kind: 'step' as const, after: 'implement', body: 'Plan it.' }]);
  fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
  assert.throws(() => frozenStepsAt(home, HEX));
});

/**
 * The steps of a front door run frozen before the node kinds (the shape of digest 618e6639…), cut to the keys that matter: its
 * condition's routes a list, each follower's `when`, and an agent's keys naming `when` and `input`, keys a node no longer has.
 */
const BEFORE_KINDS = [
  {
    name: 'door',
    after: [],
    place: 'git',
    body: 'Route it.',
    output: { file: 'door.json', schema: { type: 'object', properties: {}, required: [], additionalProperties: false } },
    routes: ['answer', 'build', 'backlog'],
    route: { kind: 'judge' },
    agent: { name: 'door', keys: ['place', 'output', 'routes', 'route'], body: '', given: { harness: 'claude' } },
  },
  {
    name: 'answer',
    after: ['door'],
    place: 'git',
    body: 'Answer it.',
    input: ['door'],
    when: ['answer'],
    agent: {
      name: 'answerer',
      keys: ['after', 'place', 'input', 'when'],
      body: '',
      given: { harness: 'claude', when: 'answer', input: 'door' },
    },
  },
  { name: 'to-build', after: ['door'], place: 'git', body: '', when: ['build'], workflow: 'build', card: 'given' },
  { name: 'backlog', after: ['door'], place: 'git', body: '', when: ['backlog'], card: 'backlog', relabel: ['sdlc/stage=backlog'] },
];

test('steps frozen before the node kinds read as nodes: each its kind, the routes a map, and no retired key left among an agent’s keys', () => {
  const home = scratch('wf-steps-store-');
  const dir = frozenDir(home, HEX);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, STEPS_FILE), JSON.stringify(BEFORE_KINDS));
  const steps = frozenStepsAt(home, HEX);
  const node = (name: string) => steps.find((step) => step.name === name);
  assert.deepEqual(
    steps.map((step) => [step.name, step.kind]),
    [
      ['door', 'condition'],
      ['answer', 'step'],
      ['to-build', 'workflow'],
      ['backlog', 'card'],
    ],
  );
  assert.deepEqual(node('door')?.routes, { answer: ['answer'], build: ['to-build'], backlog: ['backlog'] });
  assert.deepEqual(node('answer')?.agent?.keys, ['after', 'place', 'consumes']);
  assert.deepEqual(node('answer')?.agent?.given, { harness: 'claude', consumes: 'door' });
  assert.deepEqual(node('answer')?.consumes, ['door']);
});

test('a digest nothing was frozen under is not read: the steps file is missing', () => {
  const home = scratch('wf-steps-store-');
  assert.throws(() => frozenStepsAt(home, HEX), { code: 'ENOENT' });
});

test('past its cap the memo lets go of the digest read least recently, and keeps one read again since', () => {
  const home = scratch('wf-steps-store-');
  const hexes = ['a', 'b', 'c'].map((c) => c.repeat(64));
  const files = hexes.map((hex) => {
    const dir = frozenDir(home, hex);
    fs.mkdirSync(dir, { recursive: true });
    const [file] = stepsFilesOf([{ name: 'plan', kind: 'step' as const, after: [], body: 'Plan it.' }]);
    fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
    return path.join(dir, STEPS_FILE);
  });
  const size = fs.statSync(files[0] ?? '').size;
  const read = frozenStepsMemo({ own: size * 2, whole: size * 2 });
  const [a, b, c] = hexes as [string, string, string];
  read(home, a);
  read(home, b);
  read(home, a);
  read(home, c);
  for (const file of files) fs.rmSync(file, { force: true });
  assert.doesNotThrow(() => read(home, a));
  assert.doesNotThrow(() => read(home, c));
  assert.throws(() => read(home, b), { code: 'ENOENT' });
});

test('a text weighs as V8 holds it: a byte a Latin-1 character, two where one is above U+00FF', () => {
  assert.equal(heldBytes('abc'), 3);
  assert.equal(heldBytes('é'), 1);
  assert.equal(heldBytes('a—'), 4);
});

test('digests that weigh under the cap, read round and round, are parsed once each, and one that takes the total over lets go the least recently read', () => {
  const home = scratch('wf-steps-store-');
  const hexes = ['a', 'b', 'c', 'd'].map((c) => c.repeat(64));
  const files = hexes.map((hex, k) => {
    const dir = frozenDir(home, hex);
    fs.mkdirSync(dir, { recursive: true });
    const [file] = stepsFilesOf([{ name: `plan-${k}`, kind: 'step' as const, after: [], body: 'Plan it.' }]);
    fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
    return path.join(dir, STEPS_FILE);
  });
  const size = fs.statSync(files[0] ?? '').size;
  const parsing = vi.spyOn(fs, 'readFileSync');
  const read = frozenStepsMemo({ own: size * 3 + 1, whole: size * 3 + 1 });
  const [a, b, c, d] = hexes as [string, string, string, string];
  for (let round = 0; round < 3; round++) for (const hex of [a, b, c]) read(home, hex);
  const steps = () => parsing.mock.calls.filter(([file]) => files.includes(String(file))).length;
  assert.equal(steps(), 3, 'each digest parsed once');
  read(home, d);
  assert.equal(steps(), 4);
  read(home, a);
  assert.equal(steps(), 5, 'the least recently read was let go and is parsed again');
  read(home, d);
  assert.equal(steps(), 5, 'a recent one stands');
  parsing.mockRestore();
});

test('an entry weighs its own bytes, not the long texts it shares: one with a shared text and its own short ones', () => {
  assert.equal(ownBytes('abcdef', 4), 2);
  assert.equal(ownBytes('a—cdef', 4), 4);
  assert.equal(ownBytes('', 0), 0);
});

test('digests whose long texts are shared are kept by what they hold of their own: read round and round past their whole weight, each is parsed once', () => {
  const home = scratch('wf-steps-store-');
  const body = 'frozen-steps-shared-weight '.repeat(400);
  const hexes = ['1', '2', '3', '4', '5', '6'].map((c) => c.repeat(64));
  const files = hexes.map((hex, k) => {
    const dir = frozenDir(home, hex);
    fs.mkdirSync(dir, { recursive: true });
    const [file] = stepsFilesOf([{ name: `plan-${k}`, kind: 'step' as const, after: [], body }]);
    fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
    return path.join(dir, STEPS_FILE);
  });
  const size = fs.statSync(files[0] ?? '').size;
  const parsing = vi.spyOn(fs, 'readFileSync');
  const read = frozenStepsMemo({ own: size * 2, whole: size * hexes.length });
  for (let round = 0; round < 3; round++) for (const hex of hexes) read(home, hex);
  assert.equal(parsing.mock.calls.filter(([file]) => files.includes(String(file))).length, hexes.length, 'each digest parsed once');
  parsing.mockRestore();
});

test('past its cap on texts weighed whole the memo lets go, however little the entries hold of their own', () => {
  const home = scratch('wf-steps-store-');
  const hexes = ['7', '8', '9'].map((c) => c.repeat(64));
  const files = hexes.map((hex, k) => {
    const dir = frozenDir(home, hex);
    fs.mkdirSync(dir, { recursive: true });
    const body = `frozen-steps-whole-weight-${k} `.repeat(400);
    const [file] = stepsFilesOf([{ name: `plan-${k}`, kind: 'step' as const, after: [], body }]);
    fs.writeFileSync(path.join(dir, STEPS_FILE), file?.bytes ?? '');
    return path.join(dir, STEPS_FILE);
  });
  const size = fs.statSync(files[0] ?? '').size;
  const parsing = vi.spyOn(fs, 'readFileSync');
  const read = frozenStepsMemo({ own: size * hexes.length, whole: size * 2 });
  const [a, b, c] = hexes as [string, string, string];
  read(home, a);
  read(home, b);
  read(home, c);
  read(home, a);
  assert.equal(parsing.mock.calls.filter(([file]) => files.includes(String(file))).length, 4, 'the oldest was let go and is parsed again');
  parsing.mockRestore();
});
