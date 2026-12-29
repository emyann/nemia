/**
 * How an upgrade writes the names an add-on's version changed into a factory's files before they are merged (`sidesRenamed`), and which
 * bindings name a program no longer there (`unheldPrograms`): what the contract of the decisions leaves to the files.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { mergeTrees } from './merge.ts';
import { sidesRenamed, unheldPrograms } from './renamed.ts';

const PATH = 'rolebindings/lights/rolebinding.yaml';
const file = (text: string, path = PATH) => ({ path, bytes: Buffer.from(text) });
const DUE = [
  { major: 2, from: 'watch', to: 'beacon' },
  { major: 2, from: 'land', to: 'beacon' },
];
const ONE = [{ major: 2, from: 'watch', to: 'lamp' }];

/** The text of `ours` once `due` is followed, as the factory `f`'s, and whether it was said rewritten. */
const followed = (ours: ReturnType<typeof file>, due = DUE) => {
  const { ours: now, rewrites } = sidesRenamed('f', [], [ours], due);
  return { text: now[0]?.bytes.toString('utf8'), rewrites, now };
};

/** A binding's text with `subjects`, each its lines. */
const bound = (...subjects: string[]) =>
  `# kept\nkind: RoleBinding\nspec:\n  roleRef: { kind: Role, name: r }\n  subjects:\n${subjects.join('')}`;
const program = (name: string, more = '') => `    - kind: Program\n      name: ${name}\n${more}`;

describe('a binding', () => {
  test.each([
    ['two programs become one subject', bound(program('watch'), program('land')), bound(program('beacon'))],
    [
      'a subject that has the new name already is kept, the comment of the one dropped too',
      bound(program('beacon'), '    # ours\n', program('land'), '    - kind: Agent\n      name: land\n'),
      bound(program('beacon'), '    # ours\n', '    - kind: Agent\n      name: land\n'),
    ],
    [
      "quotes and comments stay, and another factory's program keeps its name",
      bound(program('"watch" # first'), program('land', '      namespace: g\n')),
      bound(program('"beacon" # first'), program('land', '      namespace: g\n')),
    ],
    [
      'the layout stays as it is written, items level with their key',
      'spec:\n  subjects:\n  # ours\n  - kind: Program\n    name:   watch\n\n  - {kind: Program, name: land}\n  - kind: Agent\n    name: a\n',
      'spec:\n  subjects:\n  # ours\n  - kind: Program\n    name:   beacon\n\n  - kind: Agent\n    name: a\n',
    ],
    [
      'a list on one line loses the subject with its comma',
      'spec: {subjects: [{kind: Program, name: watch}, {kind: Program, name: land}, {kind: Agent, name: a}]}\n',
      'spec: {subjects: [{kind: Program, name: beacon}, {kind: Agent, name: a}]}\n',
    ],
    [
      'every subject before the new name goes',
      `spec: {subjects: [{kind: Program, name: watch}, {kind: Program, name: land}, {kind: Program, name: 'beacon'}]}\n`,
      `spec: {subjects: [{kind: Program, name: 'beacon'}]}\n`,
    ],
  ])('%s', (_said, was, now) => {
    const { text, rewrites, now: once } = followed(file(was));
    assert.equal(text, now);
    assert.deepEqual(rewrites, [PATH]);
    assert.deepEqual(sidesRenamed('f', [], once, DUE).rewrites, [], 'followed twice is followed once');
  });

  test.each([
    ['names no old name', file(`spec:   {subjects: [ {kind: Program, name: other} ]}\n`)],
    ['does not parse', file('spec: [watch\n')],
    ['is no binding', file('kind: Program\nname: watch\n', 'carried/watch.yaml')],
  ])('one that %s is handed back as it is', (_said, ours) => {
    const { now, rewrites } = followed(ours);
    assert.deepEqual([now[0]?.bytes === ours.bytes, rewrites], [true, []]);
  });
});

describe('the programs of factory.json', () => {
  const wiring = (programs: Record<string, unknown>) => file(`${JSON.stringify({ hires: {}, programs }, null, 2)}\n`, 'factory.json');

  test("one renamed alone keeps its place and the person's edit", () => {
    const { text } = followed(wiring({ watch: { run: 'mine' }, land: { run: 'x' } }), ONE);
    assert.equal(text, wiring({ lamp: { run: 'mine' }, land: { run: 'x' } }).bytes.toString('utf8'));
  });

  test("a program of the person's own under the new name is a conflict, never taken for the add-on's", () => {
    const [was, now] = [wiring({ watch: { run: 'x' } }), wiring({ lamp: { run: 'x' } })];
    const { base, ours } = sidesRenamed('f', [was], [wiring({ watch: { run: 'x' }, lamp: { run: 'mine' } })], ONE);
    assert.equal(mergeTrees(base, ours, [now]).conflicts.length, 1);
  });

  test('two that became one, and a new name there already, are left for the merge', () => {
    assert.deepEqual(followed(wiring({ watch: {}, land: {} })).rewrites, []);
    assert.deepEqual(followed(wiring({ watch: {}, lamp: {} }), ONE).rewrites, []);
  });
});

test('a binding that names a program the factory has not is said by its file', () => {
  const lines = unheldPrograms(
    'f',
    [file(bound(program('watch'), program('beacon'), program('land', '      namespace: g\n')))],
    ['beacon'],
  );
  assert.equal(lines.length, 1);
  assert.match(lines[0] ?? '', /^rolebindings\/lights\/rolebinding\.yaml .*watch/);
});
