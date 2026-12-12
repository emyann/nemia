/**
 * A factory's template read at the version it applied, on the api: `GET /api/factories/<name>/template` and its sub-reads. A builtin
 * template `mill` at 0.1.0 is applied to a factory and kept by one pass of the controller; the builtin is then rewritten at 0.2.0, and
 * the factory's read still answers 0.1.0 — its description, its parameter's default, its hires, its workflows and its files — while
 * `GET /api/templates/mill` answers 0.2.0. A factory whose kept source is gone is kept again by the next pass where the template has
 * not moved, and refused `404` where it has; a factory not made from a template and an unknown one are `404`.
 *
 * Over the stand-ins (`appOver`), a scratch builtin folder given to the app.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { BuiltinTemplates, addFactory, testPlace } from 'agent-orchestrator/testing';
import { reconcileOnce, StoreRoot } from 'agent-orchestrator';
import { ProgramList, Template, TemplateFiles, WorkflowList } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** The template `mill` in `folder` at `version`: its description, its `budget` default, its hire and its one workflow differ by version. */
function mill(folder: string, version: '0.1.0' | '0.2.0') {
  const old = version === '0.1.0';
  const at = path.join(folder, 'mill');
  fs.rmSync(at, { recursive: true, force: true });
  write(
    path.join(at, 'nemia.yaml'),
    [
      'apiVersion: nemia.dev/v1alpha1',
      'kind: FactoryTemplate',
      'metadata:',
      '  name: mill',
      `  description: ${old ? 'A mill that presses drafts.' : 'A mill that stamps.'}`,
      'spec:',
      `  version: ${version}`,
      '  rules:',
      '    path: RULES.md',
      '  settings:',
      '    budget:',
      '      type: number',
      '      description: dollars for a draft',
      `      default: ${old ? 5 : 9}`,
      '  hires:',
      `    ${old ? 'press/draft: drafter' : 'stamp/draft: stamper'}`,
      '',
    ].join('\n'),
  );
  write(path.join(at, 'RULES.md'), `Rules of the mill at ${version}.\n`);
  const flow = old ? 'press' : 'stamp';
  write(path.join(at, 'workflows', flow, 'WORKFLOW.md'), '---\ndescription: Work a draft.\n---\nWork a draft.\n');
  write(path.join(at, 'workflows', flow, 'draft.md'), '---\nkind: step\nplace: git\n---\nDraft the page.\n');
  const agent = old ? 'drafter' : 'stamper';
  write(
    path.join(at, 'agents', agent, 'agent.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: Agent\nmetadata:\n  name: ${agent}\nspec:\n  role: Worker\n  description: Works a page.\n  harness: claude\n`,
  );
  write(path.join(at, 'agents', agent, 'instructions.md'), 'You work.\n');
  write(
    path.join(at, 'programs', 'proofing', 'program.yaml'),
    'apiVersion: nemia.dev/v1alpha1\nkind: Program\nmetadata:\n  name: proofing\nspec:\n  run: node proof.ts\n  writes: [proofed]\n',
  );
}

const builtins = scratch('nemia-api-applied-builtins-');
mill(builtins, '0.1.0');
const repo = scratch('nemia-api-applied-repo-');
addFactory({ name: 'plain', volumes: [`${repo}:rw`] });

const stand = eachTest(() => {
  const place = testPlace();
  place.world.repository(repo, {});
  return place;
});
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand(), Layer.succeed(BuiltinTemplates)(builtins)));

const json = { 'content-type': 'application/json' };
const get = async (url: string) => {
  const res = await app().request(url);
  return { status: res.status, body: (await res.json()) as unknown };
};

const reconciled = () =>
  Effect.runPromise(reconcileOnce().pipe(Effect.provideService(StoreRoot, root), Effect.provideService(BuiltinTemplates, builtins)));

const filed = async (name: string) => {
  const res = await app().request('/api/factories', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ name, template: { name: 'mill' }, volumes: [`${repo}:rw`], noTrust: true }),
  });
  assert.equal(res.status, 200, await res.text());
  await reconciled();
};

test("a factory's template is read at the version it applied, not the one Nemia ships now", async () => {
  await filed('works');
  mill(builtins, '0.2.0');
  try {
    const one = await get('/api/factories/works/template');
    assert.equal(one.status, 200, JSON.stringify(one.body));
    const template = Schema.decodeUnknownSync(Template)(one.body);
    assert.equal(template.spec.version, '0.1.0');
    assert.equal(template.spec.description, 'A mill that presses drafts.');
    assert.equal(template.spec.parameters.budget?.default, 5);
    assert.deepEqual(template.spec.hires, { 'press/draft': 'drafter' });
    assert.deepEqual(template.status.workflows, ['press']);
    assert.deepEqual(template.status.programs, ['proofing']);

    const flows = await get('/api/factories/works/template/workflows');
    assert.equal(flows.status, 200, JSON.stringify(flows.body));
    assert.deepEqual(
      Schema.decodeUnknownSync(WorkflowList)(flows.body).items.map((w) => w.metadata.name),
      ['press'],
    );
    assert.match(JSON.stringify(flows.body), /drafter/, 'the step `draft` is filled by the hire of the version applied');
    const programs = await get('/api/factories/works/template/programs');
    assert.deepEqual(
      Schema.decodeUnknownSync(ProgramList)(programs.body).items.map((p) => p.metadata.name),
      ['proofing'],
    );

    const files = Schema.decodeUnknownSync(TemplateFiles)((await get('/api/factories/works/template/files')).body);
    assert.equal(files.version, '0.1.0');
    const manifest = files.files.find((f) => f.path === 'nemia.yaml');
    assert.match(Buffer.from(manifest?.content ?? '', 'base64').toString('utf8'), /version: 0\.1\.0/);
    assert.match(files.rules ?? '', /Rules of the mill/);

    const now = Schema.decodeUnknownSync(Template)((await get('/api/templates/mill')).body);
    assert.equal(now.spec.version, '0.2.0');
  } finally {
    mill(builtins, '0.1.0');
  }
});

test('a factory whose kept source is gone is kept again where the template has not moved, and refused where it has', async () => {
  await filed('lost');
  const kept = path.join(root, 'factories', 'lost', 'applied-source');
  fs.rmSync(kept, { recursive: true, force: true });
  assert.equal((await get('/api/factories/lost/template')).status, 404);
  await reconciled();
  assert.equal((await get('/api/factories/lost/template')).status, 200);
  fs.rmSync(kept, { recursive: true, force: true });
  mill(builtins, '0.2.0');
  try {
    await reconciled();
    const refused = await get('/api/factories/lost/template');
    assert.equal(refused.status, 404);
  } finally {
    mill(builtins, '0.1.0');
  }
});

test('a kept source at another version than the base is a 409 on every read of it, the files among them', async () => {
  await filed('torn');
  const kept = path.join(root, 'factories', 'torn', 'applied-source');
  const manifest = path.join(kept, 'mill', 'nemia.yaml');
  fs.chmodSync(manifest, 0o644);
  fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('version: 0.1.0', 'version: 0.2.0'));
  for (const url of ['/api/factories/torn/template', '/api/factories/torn/template/files', '/api/factories/torn/template/workflows'])
    assert.equal((await get(url)).status, 409, url);
});

test('a factory not made from a template, and one that is not there, are 404', async () => {
  assert.equal((await get('/api/factories/plain/template')).status, 404);
  assert.equal((await get('/api/factories/nowhere/template')).status, 404);
});
