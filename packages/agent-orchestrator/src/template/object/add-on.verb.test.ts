/**
 * The builtin add-ons as objects, on a scratch builtin folder (`withBuiltins`), never the package's own: listed and read by name from
 * `add-ons/` beside the builtin templates, each decoding as an `AddOn`, its spec as its manifest writes it and its status naming the
 * blocks it brings; one whose manifest does not read, one that is no add-on and one whose spec has a key that does not read listed all
 * the same with their problems; an unknown name `NotFound`. On a store of its own at `ROOT`.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit, Schema } from 'effect';
import { AddOn, AddOnList } from 'objects';
import { scratch } from 'test-kit/scratch';
import { withBuiltins } from '../../../test/templated.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { addOnBlocksOf, addOnIcon, addOnList, addOnObject } from './add-on.verb.ts';

const ROOT = scratch('wf-add-on-object-');

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** The manifest of the add-on `name`, with `spec` the YAML lines under its `spec`, and of kind `kind`. */
const manifest = (name: string, spec: readonly string[], kind = 'AddOn') =>
  [
    'apiVersion: nemia.dev/v1alpha1',
    `kind: ${kind}`,
    'metadata:',
    `  name: ${name}`,
    '  description: A second reader of each draft.',
    'spec:',
    ...spec,
    '',
  ].join('\n');

/** An agent of the add-on, `proofer`. */
const AGENT = [
  'apiVersion: nemia.dev/v1alpha1',
  'kind: Agent',
  'metadata:',
  '  name: proofer',
  'spec:',
  '  role: Proofer',
  '  description: Proofs a draft.',
  '  harness: claude',
  '',
].join('\n');

/** A picture an add-on names as its icon. */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>';

/**
 * A builtin folder of two add-ons that name a picture: `drawn`, whose is taken, and `misdrawn`, whose is a page under an SVG's name.
 */
function pictured() {
  const folder = scratch('wf-add-on-pictured-');
  for (const [name, picture] of [
    ['drawn', SVG],
    ['misdrawn', '<html></html>'],
  ] as const) {
    const at = path.join(folder, 'add-ons', name);
    write(path.join(at, 'nemia.yaml'), manifest(name, ['  version: 1.0.0', '  icon: { path: icon.svg }']));
    write(path.join(at, 'icon.svg'), picture);
  }
  return folder;
}

/**
 * A builtin folder whose `add-ons/` holds `proof`, an add-on that brings the agent `proofer` and inserts one step; `wrong`, the same
 * whose `needs` is no map; `plain`, whose manifest is of another kind; and `torn`, whose manifest does not parse.
 */
function builtins() {
  const folder = scratch('wf-add-on-builtins-');
  const addOns = path.join(folder, 'add-ons');
  const proof = [
    '  version: 1.2.0',
    '  needs: { template: { name: mill, version: ">=1 <2" } }',
    '  hires: { press/proof: proofer }',
    '  settings:',
    '    strict: { type: boolean, description: Whether a proof blocks the press., default: false }',
    '  insert:',
    '    - { workflow: [press], node: proof, after: draft }',
    '  upgrade:',
    '    renames:',
    '      - { version: 1.0.0, addOn: galley }',
  ];
  for (const name of ['proof', 'wrong']) {
    const at = path.join(addOns, name);
    write(
      path.join(at, 'nemia.yaml'),
      manifest(name, name === 'wrong' ? [...proof.filter((l) => !l.includes('needs')), '  needs: 5'] : proof),
    );
    write(path.join(at, 'steps', 'proof.md'), '---\nkind: step\nplace: git\n---\nProof the draft.\n');
    write(path.join(at, 'agents', 'proofer', 'agent.yaml'), AGENT);
    write(path.join(at, 'agents', 'proofer', 'instructions.md'), 'You proof.\n');
  }
  write(path.join(addOns, 'plain', 'nemia.yaml'), manifest('plain', ['  version: 0.1.0'], 'FactoryTemplate'));
  write(path.join(addOns, 'torn', 'nemia.yaml'), 'apiVersion: [unclosed\n');
  return folder;
}

/** `program` run with the store's root and the builtin folder `folder`: its exit. */
const exitOf = <A, E>(program: Effect.Effect<A, E, StoreRoot>, folder: string) =>
  Effect.runSyncExit(Effect.provideService(withBuiltins(program, folder), StoreRoot, ROOT));

/** What `program` answers, or a throw of what it failed with. */
const run = <A, E>(program: Effect.Effect<A, E, StoreRoot>, folder: string) => {
  const exit = exitOf(program, folder);
  if (Exit.isSuccess(exit)) return exit.value;
  throw Cause.squash(exit.cause);
};

describe('the builtin add-ons as objects', () => {
  let folder!: string;
  beforeAll(() => {
    folder = builtins();
  });
  test('the list holds each builtin add-on by name, each decoding as an AddOn', () => {
    const list = Schema.decodeUnknownSync(AddOnList)(run(addOnList({}), folder));
    assert.deepEqual(
      list.items.map((o) => o.metadata.name),
      ['plain', 'proof', 'torn', 'wrong'],
    );
    const page = run(addOnList({ limit: 1 }), folder);
    assert.deepEqual(
      page.items.map((o) => o.metadata.name),
      ['plain'],
    );
    assert.equal(page.metadata.remainingItemCount, 3);
  });
  test("an add-on read by name: its manifest's spec as written, and the blocks it brings", () => {
    const proof = Schema.decodeUnknownSync(AddOn)(run(addOnObject('proof'), folder));
    assert.equal(proof.kind, 'AddOn');
    assert.equal(proof.metadata.namespace, undefined, 'an add-on is in no namespace');
    assert.deepEqual(proof.spec, {
      version: '1.2.0',
      description: 'A second reader of each draft.',
      needs: { template: { name: 'mill', version: '>=1 <2' } },
      settings: { strict: { type: 'boolean', description: 'Whether a proof blocks the press.', default: false } },
      hires: { 'press/proof': 'proofer' },
      insert: [{ workflow: ['press'], node: 'proof', after: 'draft' }],
      upgrade: { renames: [{ version: '1.0.0', addOn: 'galley' }] },
    });
    assert.equal(proof.status.source, path.join(folder, 'add-ons', 'proof'));
    assert.deepEqual(proof.status.agents, ['proofer']);
    assert.deepEqual(proof.status.workflows, []);
    assert.deepEqual(proof.status.skills, []);
    assert.deepEqual(proof.status.programs, []);
    assert.equal(proof.status.problems, undefined, 'the scratch add-on passes its check');
    assert.equal(typeof proof.status.digest, 'string');
    assert.equal(proof.metadata.resourceVersion, proof.status.digest, 'no record is made of it: its version is its content');
  });
  test('an add-on that does not read, or is no add-on, is served with its problems', () => {
    const wrong = Schema.decodeUnknownSync(AddOn)(run(addOnObject('wrong'), folder));
    assert.equal(wrong.spec.needs, undefined, 'a key that does not read is left out of the spec');
    assert.equal(wrong.spec.version, '1.2.0', 'and the rest kept');
    assert.ok(wrong.status.problems?.some((p) => p.includes('spec.needs does not read')));
    const plain = Schema.decodeUnknownSync(AddOn)(run(addOnObject('plain'), folder));
    assert.ok(plain.status.problems?.some((p) => p.includes('not AddOn')));
    const torn = Schema.decodeUnknownSync(AddOn)(run(addOnObject('torn'), folder));
    assert.ok(torn.status.problems && torn.status.problems.length > 0);
    assert.deepEqual(torn.spec, {});
  });
  test('an unknown name is refused NotFound, naming the add-ons there are', () => {
    const exit = exitOf(addOnObject('none'), folder);
    assert.ok(Exit.isFailure(exit));
    const failure = Cause.squash(exit.cause) as { _tag?: string; message?: string; details?: unknown };
    assert.equal(failure._tag, 'NotFound');
    assert.deepEqual(failure.details, { kind: 'AddOn', name: 'none' });
    assert.match(failure.message ?? '', /plain, proof, torn, wrong/);
  });
  test('a folder with no add-ons lists none', () => {
    assert.deepEqual(run(addOnList({}), scratch('wf-add-on-none-')).items, []);
  });
});

test("an add-on's picture is said and read where it is taken, and is a problem and NotFound where it is refused or there is none", () => {
  const folder = pictured();
  const drawn = Schema.decodeUnknownSync(AddOn)(run(addOnObject('drawn'), folder));
  assert.deepEqual(drawn.spec.icon, { path: 'icon.svg' });
  assert.deepEqual(drawn.status.icon, { mediaType: 'image/svg+xml', size: SVG.length });
  assert.equal(drawn.status.problems, undefined);
  const read = run(addOnIcon('drawn'), folder);
  assert.deepEqual([read.file, Buffer.from(read.bytes).toString()], ['icon.svg', SVG]);
  const misdrawn = Schema.decodeUnknownSync(AddOn)(run(addOnObject('misdrawn'), folder));
  assert.equal(misdrawn.status.icon, undefined);
  assert.equal(misdrawn.status.problems?.length, 1);
  const tagOf = (name: string, within: string) => {
    const exit = exitOf(addOnIcon(name), within);
    assert.ok(Exit.isFailure(exit));
    return (Cause.squash(exit.cause) as { _tag?: string })._tag;
  };
  assert.equal(tagOf('misdrawn', folder), 'NotFound');
  assert.equal(tagOf('proof', builtins()), 'NotFound');
  assert.equal(tagOf('torn', builtins()), 'NotFound');
});

test('the blocks an add-on brings are the folders directly under each holder, sorted, each once', () => {
  assert.deepEqual(
    addOnBlocksOf([
      'nemia.yaml',
      'agents/b/agent.yaml',
      'agents/a/agent.yaml',
      'agents/a/instructions.md',
      'skills/ink/SKILL.md',
      'programs/watch/program.yaml',
      'workflows/press/WORKFLOW.md',
      'workflows/stray.md',
    ]),
    { workflows: ['press'], agents: ['a', 'b'], skills: ['ink'], programs: ['watch'] },
  );
});
