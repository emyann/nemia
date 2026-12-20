/**
 * The Template door's files layer: the door's walks (`test/template-walks.ts`) on a fresh scratch folder each, and what only the files
 * can be asked — a folder made empty by hand taken as a new one's place, no staged file left beside a write, and the default door's
 * root. What a read of a folder finds that is no file of a template (a link, a pipe) is `template.store.test.ts`'s and, for the
 * pipe, `test/template-tar.boundary.test.ts`'s, through the lint.
 */
import { describe, test } from 'vitest';
import { refusedAbout } from '../../../test/assessed.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { act, done, doorFrom, walksOn } from '../../../test/door-walks.ts';
import { aTree, TEMPLATE_WALKS } from '../../../test/template-walks.ts';
import { BuiltinTemplates, builtinTemplatesIn, TemplateDoor, templateDoorFiles, templatePlace } from './templates.store.ts';
import { builtinPlace, sourceGiven } from './templates.ts';
import { TemplateSource } from './templates.model.ts';
import { StoreRoot } from '../../config/root.store.ts';

for (const [name, body] of walksOn(TEMPLATE_WALKS, () => {
  const root = scratch('wf-template-door-');
  return { door: doorFrom(TemplateDoor, templateDoorFiles()), root, layer: 'files' };
}))
  test(name, body);

/** A fresh scratch folder, and the Template door over the files. */
const place = () => ({ root: scratch('wf-template-door-'), door: doorFrom(TemplateDoor, templateDoorFiles()) });

test('a folder there and empty is written into, and a write leaves nothing staged beside it', () => {
  const { root, door } = place();
  fs.mkdirSync(path.join(root, 'shop'));
  done(door.templates.create(TemplateSource.read(path.join(root, 'shop')), aTree('shop')));
  done(door.templates.pack(TemplateSource.read(path.join(root, 'shop.tgz')), aTree('shop')));
  assert.deepEqual(fs.readdirSync(root).sort(), ['shop', 'shop.tgz']);
  assert.equal(fs.statSync(path.join(root, 'shop', 'workflows', 'dev', 'run.sh')).mode & 0o777, 0o755);
});

test('an add-on is read with the blocks it lists from beside its add-ons folder, which its digest holds, and with none where it is kept elsewhere', () => {
  const { root, door } = place();
  const repository = path.join(root, 'shared');
  const lay = (at: string, text: string) => {
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, text);
  };
  const addOn = path.join(repository, 'add-ons', 'reports');
  lay(path.join(addOn, 'nemia.yaml'), 'kind: AddOn\nspec:\n  version: 1.0.0\n  blocks:\n    agents: [writer, missing]\n');
  const read = () => done(door.templates.read(TemplateSource.read(addOn)));
  lay(path.join(repository, 'agents', 'writer', 'agent.yaml'), 'one');
  lay(path.join(repository, 'agents', 'other', 'agent.yaml'), 'not listed');
  const before = read();
  assert.deepEqual(before.files.map((file) => file.path).sort(), ['agents/writer/agent.yaml', 'nemia.yaml']);
  lay(path.join(repository, 'agents', 'writer', 'agent.yaml'), 'two');
  assert.notEqual(read().digest, before.digest);
  const elsewhere = path.join(repository, 'mine', 'reports');
  fs.cpSync(addOn, elsewhere, { recursive: true });
  assert.equal(done(door.templates.read(TemplateSource.read(elsewhere))).files.length, 1);
});

/** The refusal an effect fails with, as its tag, exit and details. */
const refusedBy = (effect: Effect.Effect<unknown, { readonly _tag: string; readonly exitCode?: number; readonly details?: unknown }>) => {
  const result = Effect.runSync(Effect.result(effect));
  assert.ok(result._tag === 'Failure', 'it is refused');
  return { tag: result.failure._tag, exitCode: result.failure.exitCode, details: result.failure.details };
};

test('REFUSED: a taken folder or archive is AlreadyExists, a misnamed folder Invalid, each naming its Template', () => {
  const { root, door } = place();
  done(door.templates.create(TemplateSource.read(path.join(root, 'shop')), aTree('shop')));
  fs.writeFileSync(path.join(root, 'plain'), 'x');
  const taken = (at: string, name: string) =>
    assert.deepEqual(refusedBy(door.templates.create(TemplateSource.read(path.join(root, at)), aTree(name))), {
      tag: 'AlreadyExists',
      exitCode: 2,
      details: { kind: 'Template', name: at },
    });
  taken('shop', 'shop');
  taken('plain', 'plain');
  done(door.templates.pack(TemplateSource.read(path.join(root, 'shop.tgz')), aTree('shop')));
  assert.deepEqual(refusedBy(door.templates.pack(TemplateSource.read(path.join(root, 'shop.tgz')), aTree('shop'))), {
    tag: 'AlreadyExists',
    exitCode: 2,
    details: {
      kind: 'Template',
      causes: [{ reason: 'FieldValueDuplicate', field: 'out', message: `${path.join(root, 'shop.tgz')} is there already` }],
    },
  });
  const misnamed = refusedBy(door.templates.create(TemplateSource.read(path.join(root, 'other')), aTree('shop')));
  assert.deepEqual(
    [misnamed.tag, misnamed.details],
    [
      'Invalid',
      {
        kind: 'Template',
        name: 'shop',
        causes: [{ reason: 'FieldValueInvalid', field: 'dir', message: `${path.join(root, 'other')} is not named shop` }],
      },
    ],
  );
});

test('REFUSED: a place that is neither a folder nor a file, and a builtin that is not there, are NotFound naming the Template', () => {
  const { root, door } = place();
  const at = path.join(root, 'nothing');
  assert.deepEqual(refusedBy(door.templates.read(TemplateSource.read(at))), {
    tag: 'NotFound',
    exitCode: 2,
    details: {
      kind: 'Template',
      name: 'nothing',
      causes: [{ reason: 'FieldValueNotFound', field: 'source', message: `${at} is neither a folder nor a file` }],
    },
  });
  const gone = Effect.runSync(Effect.result(templatePlace('nope').pipe(Effect.provideService(BuiltinTemplates, path.join(root, 'gone')))));
  assert.ok(gone._tag === 'Failure');
  assert.deepEqual(gone.failure.details, { kind: 'Template', name: 'nope' });
});

test('the default door reads the files where the program was given a store root, and refuses Invalid where it was given none', () => {
  const { root, door } = place();
  const at = TemplateSource.read(path.join(root, 'shop'));
  done(door.templates.create(at, aTree('shop')));
  const read = Effect.gen(function* () {
    return (yield* (yield* TemplateDoor).templates.read(at)).name;
  });
  assert.equal(act(Effect.provideService(read, StoreRoot, scratch('wf-store-'))), 'shop');
  assert.deepEqual(act(read), { refused: 'Invalid' });
});

describe('a --template is a builtin template where it is a name, and a folder or archive by its whole path where it is not', () => {
  for (const name of ['team', 'my-team-2']) test(`${name}, a name, is kept as given`, () => assert.equal(sourceGiven(name), name));
  for (const given of ['./team', '../x/team', '/abs/team', 'team.tgz', 'Team', 'a/b', 'team_x'])
    test(`${given}, no name, is a path resolved from here`, () => assert.equal(sourceGiven(given), path.resolve(given)));
  test("a name's folder is the name in the builtin folder, and a path is itself", () => {
    assert.equal(builtinPlace('team', '/f'), '/f/team');
    assert.equal(builtinPlace('/abs/x', '/f'), '/abs/x');
  });
});

/** A folder of builtin templates: `team` and `other` and `link` (whose nemia.yaml is a file), `test` with none, and a file. */
function builtins() {
  const dir = scratch('wf-builtin-templates-');
  for (const name of ['team', 'other', 'link']) {
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, 'nemia.yaml'), 'kind: FactoryTemplate\n');
  }
  fs.mkdirSync(path.join(dir, 'test'));
  fs.writeFileSync(path.join(dir, 'notes.md'), 'notes\n');
  return dir;
}

/** `templatePlace(source)` with the builtin folder `builtins`: the place, or the refusal it failed with. */
const placed = (source: string, builtins: string) =>
  Effect.runSync(Effect.result(templatePlace(source).pipe(Effect.provideService(BuiltinTemplates, builtins))));

test('the builtin templates in a folder are its folders that hold a nemia.yaml, sorted, and none where it is not there', () => {
  const dir = builtins();
  assert.deepEqual(builtinTemplatesIn(dir), ['link', 'other', 'team']);
  assert.deepEqual(builtinTemplatesIn(path.join(dir, 'gone')), []);
});

test("a template's name is read at its folder among the builtin templates, a path where it is, and REFUSED NotFound where none is", () => {
  const dir = builtins();
  const at = placed('team', dir);
  assert.ok(at._tag === 'Success' && at.success === path.join(dir, 'team'));
  const gone = path.join(dir, 'gone');
  const whole = placed('/abs/x', gone);
  assert.ok(whole._tag === 'Success' && whole.success === '/abs/x', 'a path is not looked for among the builtins');
  for (const builtins of [dir, gone]) {
    const refused = placed('nope', builtins);
    assert.ok(refused._tag === 'Failure', `nope is refused at ${builtins}`);
    assert.ok(refusedAbout('NotFound', { kind: 'Template', name: 'nope' })(refused.failure));
  }
});
