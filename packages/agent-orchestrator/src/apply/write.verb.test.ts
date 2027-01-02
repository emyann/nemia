/**
 * A LibraryAdd proposal applied (`objectWritten`, `write.verb.ts`): the factory's record of its adds written as the proposal says, and the
 * proposal's read of what is there now (`currentOf`) agreeing with it, an add made and then taken off. A Workflow proposal applied writes
 * its page, WORKFLOW.md, as the api's write does: the spec read (`currentOf`, the api's GET) proposed back writes it byte for byte, each
 * of its `description`, `needs` and `body` given is written as given and each left out is kept; the spec it will hold once written
 * (`mergedSpec`) shows each so, beside what is there now; and an undo, which proposes the spec read before, writes the page back byte
 * for byte. An Agent proposal applied writes the view its spec carries.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { AgentSpec, ProposedObject } from 'objects';
import { scratch } from 'test-kit/scratch';
import { TEAM } from '../../test/team.ts';
import { objectWritten } from './write.verb.ts';
import { asSent, currentOf } from '../propose/current.verb.ts';
import { mergedSpec } from '../propose/propose.verb.ts';
import { workflowBody, workflowDescription, workflowNeeds } from '../folder/folder.store.ts';
import { plantFactory } from '../../testing.ts';
import { readLibraryAdds } from '../library/library.store.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { StoreRoot } from '../config/root.store.ts';

/** `program` run with what a LibraryAdd's write and read reach alone: the store's root, which they are given. */
const ran = <A>(program: Effect.Effect<A, Refusal, unknown>) =>
  Effect.runPromise(program as Effect.Effect<A, Refusal>) satisfies Promise<A>;

test('a LibraryAdd proposal applied writes the add, then its removal takes it off, each read back as the proposal reads it', async () => {
  const home = scratch('wf-apply-adds-');
  fs.cpSync(TEAM, path.join(home, 'workflows'), { recursive: true });
  fs.copyFileSync(path.join(TEAM, 'agents', 'implementer.md'), path.join(home, 'workflows', 'agents', 'scribe.md'));
  const place = { home };
  const add: ProposedObject = {
    kind: 'LibraryAdd',
    metadata: { name: 'Agent.scribe' },
    verb: 'create',
    spec: { kind: 'Agent', name: 'scribe' },
  };
  assert.equal((await ran(currentOf(place, 'default', 'LibraryAdd', add.metadata.name))).version, null, 'not added yet');
  await ran(objectWritten(place, 'default', add));
  assert.ok(
    readLibraryAdds(home, 'default')?.some((a) => a.kind === 'Agent' && a.name === 'scribe'),
    'the record holds it',
  );
  assert.notEqual((await ran(currentOf(place, 'default', 'LibraryAdd', add.metadata.name))).version, null, 'read as there now');
  await ran(objectWritten(place, 'default', { kind: 'LibraryAdd', metadata: { name: add.metadata.name }, verb: 'delete' }));
  assert.equal(
    readLibraryAdds(home, 'default')?.some((a) => a.kind === 'Agent' && a.name === 'scribe'),
    false,
    'a removal named alone, with no spec, takes it off by its name',
  );
});

test('REFUSED: a LibraryAdd whose name is no add, and one of an item the library does not hold, each by its kind', async () => {
  const home = scratch('wf-apply-adds-refused-');
  const refused = (object: ProposedObject) =>
    ran(objectWritten({ home }, FACTORY, object)).then(
      () => assert.fail('written'),
      (e: { _tag?: string }) => e._tag,
    );
  assert.equal(await refused({ kind: 'LibraryAdd', metadata: { name: 'nothing' }, verb: 'create' }), 'Invalid');
  assert.equal(
    await refused({ kind: 'LibraryAdd', metadata: { name: 'Agent.nowhere' }, verb: 'create', spec: { kind: 'Agent', name: 'nowhere' } }),
    'NotFound',
  );
});

/** The needs a planted page declares: two, each a name, a message and a check. */
const NEEDS = [
  { name: 'gh', message: 'GitHub CLI', check: 'gh --version' },
  { name: 'browser', message: 'a browser', check: 'which chromium' },
];

/** The setting the planted page declares, as a spec lists it. */
const SETTING = { name: 'budget', type: 'number', description: 'dollars for a review', default: 7, group: 'Spending' };

/** The page planted: a frontmatter with its description, another key and the needs, then the body. */
const PAGE = `---\ndescription: Plan and ship.\nneeds:\n${NEEDS.map((n) => `  - name: ${n.name}\n    message: ${n.message}\n    check: ${n.check}\n`).join('')}settings:\n  budget:\n    type: number\n    description: dollars for a review\n    default: 7\n    group: Spending\nowner: team\n---\n# dev\n\nBuild it.\n`;

/** The factory made from a template whose tree the Workflow proposals write. */
const FACTORY = 'acme';

/**
 * A store with `FACTORY`, made from a template, its tree the tests' team rendered by hand, its `dev` page declaring `NEEDS`: the store's
 * root and the page's path.
 */
function plantedNeeds(prefix: string) {
  const home = scratch(prefix);
  const factories = path.join(home, 'factories');
  fs.mkdirSync(factories, { recursive: true });
  plantFactory(
    home,
    FACTORY,
    JSON.stringify({
      volumes: [{ path: scratch(`${prefix}repo-`), readOnly: false }],
      template: { source: '/t/team', version: '0.1.0', params: {} },
    }),
  );
  const tree = path.join(factories, FACTORY, 'tree');
  fs.cpSync(TEAM, path.join(tree, 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  const page = path.join(tree, 'workflows', 'dev', 'WORKFLOW.md');
  fs.writeFileSync(page, PAGE);
  return { home, page } satisfies { home: string; page: string };
}

/** What there is now of `name`'s `kind` in `FACTORY`, read at the store's root `home`, which the Workflow door reads at. */
const nowIn = (home: string, kind: 'Workflow' = 'Workflow', name = 'dev') =>
  ran(Effect.provideService(currentOf({ home }, FACTORY, kind, name), StoreRoot, home));

/** `dev` as the api serves it, read now: its spec as its files hold it, at the version it was read. */
async function servedDev(home: string) {
  const now = await nowIn(home);
  return { version: now.version ?? '', spec: now.spec as Record<string, unknown> } satisfies {
    version: string;
    spec: Record<string, unknown>;
  };
}

/** `dev` proposed back as an update at `version` with `spec`. */
const devProposed = (version: string, spec: ProposedObject['spec']) =>
  ({
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: version },
    verb: 'update',
    spec,
  }) satisfies ProposedObject;

/** The spec `object` will hold once written over `now` (`mergedSpec`), its page's parts read. */
const previewOf = (object: ProposedObject, now: unknown) =>
  mergedSpec(object, now) as {
    description?: string;
    needs?: unknown[];
    settings?: unknown[];
    body?: string;
    files?: { path: string; text: string }[];
  };

describe('a Workflow read as the api serves it and proposed back leaves its page byte for byte, the preview showing it unchanged', () => {
  for (const [label, line] of [
    ['line ends of LF', (text: string) => text],
    ['line ends of CRLF', (text: string) => text.replace(/\n/g, '\r\n')],
  ] as const) {
    test(label, async () => {
      const { home, page } = plantedNeeds('wf-apply-read-back-');
      fs.writeFileSync(page, line(PAGE));
      const { version, spec } = await servedDev(home);
      assert.equal(spec.description, 'Plan and ship.', 'the read serves the description');
      assert.deepEqual(spec.needs, NEEDS, 'and the needs');
      assert.deepEqual(spec.settings, [SETTING], 'and the setting it declares, with its group');
      assert.equal(spec.body, '# dev\n\nBuild it.\n', 'and the body');
      const object = devProposed(version, spec);
      const preview = previewOf(object, spec);
      assert.deepEqual(
        [preview.description, preview.needs, preview.body],
        [spec.description, NEEDS, spec.body],
        'the preview shows them unchanged',
      );
      await ran(objectWritten({ home }, FACTORY, object));
      assert.equal(fs.readFileSync(page, 'utf8'), line(PAGE));
    });
  }
});

test("a Workflow given its body alone writes it under the page's own frontmatter, its description, needs, other keys and files kept", async () => {
  const { home, page } = plantedNeeds('wf-apply-body-');
  const script = path.join(path.dirname(page), 'check.ts');
  fs.writeFileSync(script, 'export {};\n');
  const { version, spec } = await servedDev(home);
  const { nodes } = spec;
  const object = devProposed(version, { nodes, body: '# dev\n\nBuild it again.\n' });
  assert.deepEqual(previewOf(object, spec).files, [{ path: 'check.ts', text: 'export {};\n' }], 'the preview keeps the script');
  assert.equal(previewOf(devProposed(version, { nodes, files: [] }), spec).files, undefined, 'and an empty list takes it away');
  assert.deepEqual(previewOf(object, spec).needs, NEEDS, 'and the needs');
  assert.deepEqual(previewOf(object, spec).settings, [SETTING], 'and the settings');
  assert.equal(previewOf(object, spec).description, 'Plan and ship.', 'and the description');
  await ran(objectWritten({ home }, FACTORY, object));
  assert.equal(fs.readFileSync(script, 'utf8'), 'export {};\n');
  assert.deepEqual(workflowNeeds(path.dirname(page)), NEEDS);
  assert.equal(workflowDescription(path.dirname(page)), 'Plan and ship.');
  assert.match(fs.readFileSync(page, 'utf8'), /^---\ndescription: Plan and ship\.\nneeds:/, 'the description leads');
  assert.match(fs.readFileSync(page, 'utf8'), /owner: team\n---\n/, "the frontmatter's other key is kept");
  assert.equal(workflowBody(path.dirname(page)), '# dev\n\nBuild it again.\n');
});

test('a Workflow given a description and needs writes both, its body kept', async () => {
  const { home, page } = plantedNeeds('wf-apply-needs-composed-');
  const { version, spec } = await servedDev(home);
  const needs = [{ name: 'git-identity', message: 'a git identity', check: 'git config user.name' }];
  const object = devProposed(version, { ...spec, description: 'Composed.', needs });
  assert.equal(previewOf(object, spec).body, '# dev\n\nBuild it.\n', 'the preview keeps the body');
  await ran(objectWritten({ home }, FACTORY, object));
  assert.deepEqual(workflowNeeds(path.dirname(page)), needs);
  assert.equal(workflowDescription(path.dirname(page)), 'Composed.');
  assert.equal(workflowBody(path.dirname(page)), '# dev\n\nBuild it.\n');
});

test("a Workflow given settings writes them, one left out keeps the page's own, and an empty list takes them away", async () => {
  const { home, page } = plantedNeeds('wf-apply-settings-');
  const { version, spec } = await servedDev(home);
  const { settings: _settings, ...without } = spec;
  await ran(objectWritten({ home }, FACTORY, devProposed(version, { ...without, body: '# dev\n\nAgain.\n' })));
  assert.match(fs.readFileSync(page, 'utf8'), /group: Spending/, 'left out, the setting stays with its group');
  const oneOf = ['high', 'low'].map((word) => ({ const: word, description: `a ${word} limit` }));
  const next = [SETTING, { name: 'limit', type: 'string', description: 'a limit', default: 'high', oneOf, group: 'Spending' }];
  const again = await servedDev(home);
  await ran(objectWritten({ home }, FACTORY, devProposed(again.version, { ...again.spec, settings: next })));
  assert.deepEqual((await servedDev(home)).spec.settings, next, 'given, they are the whole list');
  const last = await servedDev(home);
  await ran(objectWritten({ home }, FACTORY, devProposed(last.version, { ...last.spec, settings: [] })));
  assert.equal((await servedDev(home)).spec.settings, undefined, 'an empty list takes them away');
  assert.doesNotMatch(fs.readFileSync(page, 'utf8'), /settings:/);
});

test('REFUSED: a Workflow whose description runs over two lines is not written', async () => {
  const { home, page } = plantedNeeds('wf-apply-two-lines-');
  const { version, spec } = await servedDev(home);
  const refused = await ran(objectWritten({ home }, FACTORY, devProposed(version, { ...spec, description: 'one\ntwo' }))).then(
    () => undefined,
    (e: { _tag?: string }) => e._tag,
  );
  assert.equal(refused, 'Invalid');
  assert.equal(fs.readFileSync(page, 'utf8'), PAGE, 'nothing was written');
});

test('a step sent as its whole file is written byte for byte, and read as sent (asSent) the step now is the file as it stands', async () => {
  const { home, page } = plantedNeeds('wf-apply-file-');
  const { version, spec } = await servedDev(home);
  const nodes = spec.nodes as { name: string }[];
  const name = nodes[0]?.name ?? '';
  const file = path.join(path.dirname(page), `${name}.md`);
  const was = fs.readFileSync(file, 'utf8');
  const sent = `${was}\n# a comment the keys and body would lose\n`;
  const object = devProposed(version, { ...spec, nodes: nodes.map((n) => (n.name === name ? { name, file: sent } : n)) });
  const before = await ran(Effect.provideService(asSent({ home }, FACTORY, 'Workflow', 'dev', spec, object.spec), StoreRoot, home));
  assert.deepEqual((before as { nodes: unknown[] }).nodes[0], { name, file: was }, 'the step as it stood, as its file');
  await ran(objectWritten({ home }, FACTORY, object));
  assert.equal(fs.readFileSync(file, 'utf8'), sent);
});

test("an Agent proposed with a view writes it beside the agent in the factory's tree, and is read back with it", async () => {
  const { home, page } = plantedNeeds('wf-apply-agent-view-');
  const agents = path.join(path.dirname(path.dirname(page)), 'agents');
  const read = () => ran(Effect.provideService(currentOf({ home }, FACTORY, 'Agent', 'reviewer'), StoreRoot, home));
  const now = await read();
  const spec = now.spec as AgentSpec;
  const view = { file: 'reviewer.view.json', text: '{"root":"all","elements":{"all":{"type":"Stack","props":{},"children":[]}}}' };
  const proposed = { ...spec, keys: { ...spec.keys, view: view.file }, view };
  const metadata = { name: 'reviewer', resourceVersion: now.version ?? '' };
  await ran(objectWritten({ home }, FACTORY, { kind: 'Agent', metadata, verb: 'update', spec: proposed }));
  assert.equal(fs.readFileSync(path.join(agents, view.file), 'utf8'), view.text);
  assert.deepEqual((await read()).spec, proposed);
});
