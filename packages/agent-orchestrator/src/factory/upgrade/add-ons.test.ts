/**
 * A factory's add-ons told as one person's story, over a scratch store: an add-on attached by its preview's plan, its step in the tree
 * beside the person's edit and the lock file naming what was assembled; the add-on moved to a new version and the template to one of its
 * own, each alone; a file of the add-on the person changed asked about at its detach; and the tree the template's again. Then what is
 * refused, nothing written. How a template and an add-on are assembled is `src/template/assemble.test.ts`.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { Effect } from 'effect';
import { describe, test, vi } from 'vitest';
import type { StatusDetails } from 'objects';
import { parse, stringify } from 'yaml';
import { factoryText, readFactoryAt, recordText, writeFactoryServers } from '../../../testing.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { refusedAbout, refusedFor } from '../../../test/assessed.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { eachTest } from '../../../test/placed.ts';
import { setKey } from '../../../test/step-key.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated as programsAt } from '../../../test/templated.ts';
import type { Env } from '../../config/config.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { FactoryDoor } from '../door/factories.store.ts';
import { FactoryName } from '../factory.model.ts';
import { engineOf } from '../../runtime-client.ts';
import { schedulesListed } from '../schedule/listed.store.ts';
import { FACTORY_UNSCHEDULE } from '../schedule/schedule.verb.ts';
import { appliedDir, schedulesOf, treeDir } from '../applied/applied.store.ts';
import { cardTriggersOf } from '../trigger/card-triggers.store.ts';
import { appliedKey } from '../door/index.ts';
import { CATALOGS_ADD, CATALOGS_UPDATE, catalogRemove } from '../../skills/catalog.verb.ts';
import { handled } from '../../../test/typed.ts';
import type { Args } from '../../command/command.ts';
import { FACTORY_UPGRADE } from './upgrade.verb.ts';
import { withRequestCaller } from '../../token/request-caller.verb.ts';

const ROOT = scratch('wf-add-ons-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { exportTemplate, reconciled } = programsAt(ROOT);
const stand = eachTest(testPlace);
const stood = eachTest(testEngine);

/** `nemia factory <argv>` typed, over a fresh engine and place. */
const factory = (...argv: string[]) => factoryTyped(['factory', ...argv], engineOf(stood().layer), undefined, stand().place, ENV);

/** The factory `name`, as the controller reads it. */
const templated = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

/** One pass of the controller over the factory `name`. */
const pass = (name: string) => reconciled(templated(name));

/** The text of `file` in the factory `name`'s tree, or undefined where it holds none. */
const inTree = (name: string, file: string) => {
  const at = path.join(treeDir(ROOT, name), file);
  return fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : undefined;
};

/** The spec of the manifest of the package `dir` changed by `change`. */
function released(dir: string, change: Readonly<Record<string, unknown>>) {
  const file = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8')) as { spec: Record<string, unknown> };
  fs.writeFileSync(file, stringify({ ...doc, spec: { ...doc.spec, ...change } }, { lineWidth: 0 }));
}

/** A factory `name` made from the tests' team and rendered, and its template's folder. */
async function made(name: string, change: (repo: string) => void = () => {}) {
  vi.spyOn(console, 'log');
  const repo = scratch('wf-add-ons-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  change(repo);
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-add-ons-template-'), 'team');
  exportTemplate({ dir, from: repo });
  await factory('add', name, '--template', dir, '--volume', `${repo}:rw`);
  await pass(name);
  return dir;
}

const STEP = 'workflows/dev/audit.md';

/** A server a factory records. */
const DOCS = { type: 'http', url: 'https://docs.example.test/mcp' } as const;

/** Where the agent `writer` is rendered in a factory's tree. */
const WRITER = 'workflows/agents/writer.md';

/** An add-on `audit`, in a folder of its own: a step before the team's ship, and a section at the end of its review. */
function audit() {
  const dir = path.join(scratch('wf-add-ons-own-'), 'audit');
  const files = {
    'nemia.yaml': stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'AddOn',
      metadata: { name: 'audit', description: 'Audits a change before it ships.' },
      spec: {
        version: '1.0.0',
        needs: { template: { name: 'team', version: '>=0.1' } },
        hires: { 'dev/audit': 'auditor' },
        insert: [{ workflow: ['dev'], node: 'audit', before: 'ship' }],
        extend: { 'dev/review': { instructions: 'Name what the audit must read.' } },
      },
    }),
    'steps/audit.md': '---\nkind: step\nplace: git\nbudget: 2\n---\n\nAudit the change.\n',
    'agents/auditor/agent.yaml': stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'Agent',
      metadata: { name: 'auditor' },
      spec: { role: 'Auditor', description: 'Audits changes.' },
    }),
    'agents/auditor/instructions.md': 'You audit changes.\n',
    'agents/auditor/output.schema.json':
      '{ "type": "object", "additionalProperties": false, "required": ["verdict"], "properties": { "verdict": { "type": "string" } } }\n',
  };
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

type Plan = {
  next: { line: string; digest: string };
  addOns?: unknown;
  merge: { conflicts: { at: string }[] };
  installs?: Readonly<Record<'runs' | 'roles' | 'servers' | 'steps' | 'reads' | 'settings', readonly string[]>>;
  breaks?: readonly string[];
};

/** The upgrade `words` of `name` previewed, then filed with the plan it printed: the preview. */
async function filed(name: string, ...words: string[]) {
  const plan = (await factory('upgrade', name, ...words, '--dry-run')) as Plan;
  await factory('upgrade', name, ...words, '--plan', plan.next.digest);
  return plan;
}

/** An add-on `lint`, in a folder of its own: `audit` under names of its own, so a factory holds both. */
function lint() {
  const from = audit();
  const dir = path.join(scratch('wf-add-ons-own-'), 'lint');
  const named = (text: string) => text.replaceAll('auditor', 'linter').replaceAll('audit', 'lint');
  for (const file of fs.readdirSync(from, { recursive: true, encoding: 'utf8' })) {
    if (fs.statSync(path.join(from, file)).isDirectory()) continue;
    const at = path.join(dir, named(file));
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, named(fs.readFileSync(path.join(from, file), 'utf8')));
  }
  return dir;
}

type Refused = Error & { _tag?: string; details?: StatusDetails };

/** What `nemia factory <argv>` is refused with. */
const refusalOf = (...argv: string[]) =>
  factory(...argv).then(
    () => assert.fail('it was not refused'),
    (err: Refused) => err,
  );

/** The causes of a refusal, each its code and its field. */
const causesOf = (err: Refused) => (err.details?.causes ?? []).map((cause) => `${cause.reason} ${cause.field}`);

/** The lines of the ways out a refusal says, each under its name: a call made again's own line, or its acts'. */
const fixesOf = (err: Refused) =>
  (err.details?.remedies ?? []).map((one) => [
    one.name,
    'hint' in one ? undefined : (one.again?.line ?? one.acts.map((act) => act.line).join(' && ')),
  ]);

/** The words of the one line in `message`, a condition's, that previews an upgrade, as a person types them after `nemia`. */
const lineIn = (message: string) => {
  const lines = [...message.matchAll(/nemia (factory upgrade [^-\s].* --dry-run)/g)].map(([, words]) => words ?? '');
  assert.equal(lines.length, 1, message);
  return lines[0]?.split(' ').slice(1) ?? [];
};

/** A factory `name` that holds the add-ons `audit` and `lint`, with the folders of its template and of each. */
async function holding(name: string) {
  const template = await made(name);
  const dirs = [audit(), lint()] as const;
  await filed(name, '--add-on', dirs[0], '--add-on', dirs[1]);
  await pass(name);
  return { template, dirs };
}

describe('an upgrade to a version while the add-ons have other versions than the factory has', () => {
  test('is refused with one fix that moves them all, and the one line its condition says previews them all', async () => {
    const { template, dirs } = await holding('behind');
    released(template, { version: '0.2.0' });
    for (const dir of dirs) released(dir, { version: '1.1.0' });
    const before = factoryText(ROOT, 'behind');
    const tree = inTree('behind', STEP);
    const [drift] = (await pass('behind')).conditions;
    assert.equal(drift?.reason, 'VersionDrift');
    assert.doesNotMatch(drift?.message ?? '', /settings/);
    assert.equal(inTree('behind', STEP), tree);
    const err = await refusalOf('upgrade', 'behind', '--to', '0.2.0', '--dry-run');
    assert.deepEqual([err._tag, causesOf(err)], ['Invalid', ['AddOnMoved addOns[audit]', 'AddOnMoved addOns[lint]']]);
    assert.deepEqual(fixesOf(err), [
      ['Move the add-ons too', `nemia factory upgrade behind --to 0.2.0 --add-on ${dirs[0]} --add-on ${dirs[1]} --dry-run`],
    ]);
    const line = lineIn(drift?.message ?? '');
    assert.equal(line.includes('--set'), false, 'no setting is at fault');
    const plan = (await factory(...line)) as Plan;
    const moves = ['audit', 'lint'].map((name) => ({ name, from: '1.0.0', to: '1.1.0' }));
    assert.deepEqual(plan.addOns, moves);
    assert.equal(factoryText(ROOT, 'behind'), before, 'nothing is moved before it is filed');
    await filed('behind', '--to', '0.2.0', '--add-on', dirs[0], '--add-on', dirs[1]);
    const { template: held } = templated('behind');
    assert.deepEqual([held.version, held.addOns?.map((one) => one.version)], ['0.2.0', ['1.1.0', '1.1.0']]);
    assert.equal((await pass('behind')).conditions[0]?.reason, 'Upgraded');
  });
  test('REFUSED: one no move settles is named first, and no move is offered beside it', async () => {
    const { template, dirs } = await holding('stuck');
    released(dirs[0], { version: '1.1.0' });
    const words = fs.readFileSync(path.join(dirs[1], 'steps/lint.md'), 'utf8');
    fs.appendFileSync(path.join(dirs[1], 'steps/lint.md'), 'Changed under its version.\n');
    const changed = await refusalOf('upgrade', 'stuck', '--to', '0.1.0', '--dry-run');
    assert.deepEqual(causesOf(changed), ['FieldValueInvalid addOns[lint]', 'AddOnMoved addOns[audit]']);
    assert.deepEqual(fixesOf(changed), [
      ['Give lint a new version', undefined],
      ['Go without lint', 'nemia factory upgrade stuck --to 0.1.0 --detach lint --dry-run'],
    ]);
    fs.writeFileSync(path.join(dirs[1], 'steps/lint.md'), words);
    fs.rmSync(dirs[1], { recursive: true });
    const gone = await refusalOf('upgrade', 'stuck', '--to', '0.1.0', '--dry-run');
    assert.deepEqual(causesOf(gone), ['FieldValueNotFound addOns[lint]', 'AddOnMoved addOns[audit]']);
    assert.deepEqual(fixesOf(gone)[1], ['Go without lint', 'nemia factory upgrade stuck --to 0.1.0 --detach lint --dry-run']);
    assert.equal((await pass('stuck')).conditions[0]?.reason, 'TemplateInvalid');
    const without = (await factory('upgrade', 'stuck', '--add-on', dirs[0], '--detach', 'lint', '--dry-run')) as Plan;
    assert.deepEqual(
      without.addOns,
      [
        { name: 'audit', from: '1.0.0', to: '1.1.0' },
        { name: 'lint', from: '1.0.0' },
      ],
      'the fix it names goes without the one that is gone',
    );
    released(template, { version: '0.2.0' });
    const [drift] = (await pass('stuck')).conditions;
    assert.equal(drift?.reason, 'VersionDrift');
    assert.match(drift?.message ?? '', /--detach lint/, 'a newer template hides no add-on at fault');
  });
  test('REFUSED: one that, once moved, does not fit the version is named, with the way to go without it', async () => {
    const { template, dirs } = await holding('unfit');
    released(template, { version: '0.2.0' });
    released(dirs[0], { version: '1.1.0', needs: { template: { name: 'team', version: '>=0.3' } } });
    const err = await refusalOf('upgrade', 'unfit', '--to', '0.2.0', '--add-on', dirs[0], '--dry-run');
    assert.deepEqual(
      [causesOf(err), fixesOf(err)],
      [
        ['FieldValueInvalid addOns[audit]'],
        [
          ['Take another version of audit', undefined],
          ['Leave audit out', undefined],
        ],
      ],
    );
    const without = (await factory('upgrade', 'unfit', '--to', '0.2.0', '--detach', 'audit', '--dry-run')) as Plan;
    assert.deepEqual(without.addOns, [{ name: 'audit', from: '1.0.0' }], 'the fix it names goes without it');
  });
  test('REFUSED: a setting the version adds with no default is said as the settings at fault, and one --set of it previews', async () => {
    const template = await made('unset');
    released(template, { version: '0.2.0', settings: { tone: { type: 'string', description: 'How it writes.' } } });
    const err = await refusalOf('upgrade', 'unset', '--to', '0.2.0', '--dry-run');
    assert.deepEqual(causesOf(err), ['FieldValueInvalid settings']);
    const plan = (await factory('upgrade', 'unset', '--to', '0.2.0', '--set', 'tone=plain', '--dry-run')) as Plan;
    assert.deepEqual(plan.merge.conflicts, []);
  });
});

describe('an add-on attached, moved and detached: the packages assembled again and merged with the tree', () => {
  test('its step joins the tree beside an edit of yours, pinned in the record and named by the lock file', async () => {
    await made('attached');
    const page = path.join(treeDir(ROOT, 'attached'), 'workflows/dev/WORKFLOW.md');
    fs.appendFileSync(page, '\nA line of mine.\n');
    const dir = audit();
    const plan = await filed('attached', '--add-on', dir);
    assert.deepEqual([plan.addOns, plan.merge.conflicts], [[{ name: 'audit', to: '1.0.0' }], []]);
    assert.deepEqual(plan.installs?.steps, ['adds dev/audit', 'changes dev/review', 'changes dev/ship'], 'what it changes, from the files');
    assert.ok(plan.installs?.reads.includes('auditor'), 'the agent it brings reads new text');
    assert.deepEqual(plan.installs?.runs, [], 'nothing of it runs on the machine');
    const [pin] = templated('attached').template.addOns ?? [];
    assert.deepEqual([pin?.name, pin?.source, pin?.version], ['audit', dir, '1.0.0']);
    assert.equal((await pass('attached')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('attached', STEP) ?? '', /Audit the change/);
    assert.match(inTree('attached', 'workflows/dev/ship.md') ?? '', /after: audit/);
    assert.match(inTree('attached', 'workflows/dev/review.md') ?? '', /Name what the audit must read/);
    assert.match(inTree('attached', 'workflows/dev/WORKFLOW.md') ?? '', /A line of mine/);
    const lock = parse(inTree('attached', 'nemia.lock.yaml') ?? '') as { template: { name: string }; addOns: unknown[] };
    assert.deepEqual([lock.template.name, lock.addOns], ['team', [pin]]);
    const before = recordText(ROOT, appliedKey('attached'));
    await pass('attached');
    assert.equal(recordText(ROOT, appliedKey('attached')), before, 'a second pass changes nothing');
  });
  test('the add-on moves to its new version though its old one is gone, and the template to its own with the add-on kept', async () => {
    const template = await made('moved');
    const dir = audit();
    await filed('moved', '--add-on', dir);
    await pass('moved');
    released(dir, { version: '1.1.0' });
    fs.appendFileSync(path.join(dir, 'steps/audit.md'), 'Read its tests too.\n');
    setKey(dir, 'steps/audit.md', 'check', 'npm test');
    const [behind] = (await pass('moved')).conditions;
    assert.equal(behind?.reason, 'AddOnDrift', 'nothing moves by itself, and nothing is broken');
    assert.match(behind?.message ?? '', /settings/, 'the board previews the move there');
    assert.deepEqual(
      fixesOf(await refusalOf('resolve', 'moved', STEP, '--ours')),
      [['Move the add-on too', `nemia factory upgrade moved --add-on ${dir} --dry-run`]],
      'a resolve says the same move',
    );
    const moved = await filed('moved', '--add-on', dir);
    assert.deepEqual(moved.addOns, [{ name: 'audit', from: '1.0.0', to: '1.1.0' }]);
    assert.deepEqual(
      [moved.installs?.steps, moved.installs?.runs],
      [['changes dev/audit'], ['a command of dev/audit']],
      'an update says only what it asks for beyond the version held: the command it now runs',
    );
    assert.equal((await pass('moved')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('moved', STEP) ?? '', /Read its tests too/);
    released(template, { version: '0.2.0' });
    setKey(template, 'workflows/dev/review.md', 'rounds', '5');
    await factory('upgrade', 'moved', '--to', '0.2.0');
    assert.deepEqual([(await pass('moved')).version, templated('moved').template.addOns?.length], ['0.2.0', 1]);
    assert.match(inTree('moved', 'workflows/dev/review.md') ?? '', /rounds: 5[\s\S]*Name what the audit must read/);
  });
  test('one a catalog lists is attached as <name>@<catalog>, pinned to its commit, and read again once the catalog is gone', async () => {
    await made('listed');
    const shelf = scratch('wf-add-ons-shelf-');
    stand().world.repository(shelf, {});
    fs.cpSync(audit(), path.join(shelf, 'kit/add-ons/audit'), { recursive: true });
    const commit = stand().world.commit(shelf, 'the audit add-on');
    await handled(CATALOGS_ADD, { source: shelf, name: 'shelf' }, { place: stand().place, env: ENV });
    assert.deepEqual((await filed('listed', '--add-on', 'audit@shelf')).addOns, [
      { name: 'audit', to: `1.0.0 at ${commit.slice(0, 7)}`, trust: 'unreviewed' },
    ]);
    const [pin] = templated('listed').template.addOns ?? [];
    assert.deepEqual([pin?.source, pin?.from], ['audit@shelf', { repository: shelf, path: 'kit/add-ons/audit', commit }]);
    await handled({ handler: () => catalogRemove('shelf') }, undefined, { place: stand().place, env: ENV });
    fs.appendFileSync(path.join(shelf, 'kit/add-ons/audit/steps/audit.md'), 'A line the commit does not hold.\n');
    assert.equal((await pass('listed')).conditions[0]?.reason, 'Upgraded');
    assert.doesNotMatch(inTree('listed', STEP) ?? '', /A line the commit does not hold/);
    assert.match(inTree('listed', STEP) ?? '', /Audit the change/);
    const lock = parse(inTree('listed', 'nemia.lock.yaml') ?? '') as { addOns: unknown[] };
    assert.deepEqual(lock.addOns, [pin]);
  });
  test('a block taken alone is kept once beside an add-on that lists it, and stays when that add-on is detached', async () => {
    await made('blocks');
    const shelf = scratch('wf-add-ons-shelf-');
    stand().world.repository(shelf, {});
    const writer = {
      'agents/writer/agent.yaml': stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'Agent',
        metadata: { name: 'writer' },
        spec: { role: 'Writer', description: 'Writes plainly.' },
      }),
      'agents/writer/instructions.md': 'You write plainly.\n',
    };
    for (const [file, text] of Object.entries(writer)) {
      fs.mkdirSync(path.dirname(path.join(shelf, 'kit', file)), { recursive: true });
      fs.writeFileSync(path.join(shelf, 'kit', file), text);
    }
    const notes = path.join(shelf, 'kit/add-ons/notes');
    fs.mkdirSync(notes, { recursive: true });
    fs.writeFileSync(
      path.join(notes, 'nemia.yaml'),
      stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'AddOn',
        metadata: { name: 'notes', description: 'Brings the writer.' },
        spec: { version: '1.0.0', blocks: { agents: ['writer'] } },
      }),
    );
    const clashing = path.join(shelf, 'kit/add-ons/agent-writer');
    fs.mkdirSync(clashing, { recursive: true });
    fs.writeFileSync(
      path.join(clashing, 'nemia.yaml'),
      stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'AddOn',
        metadata: { name: 'agent-writer', description: 'An add-on named as the block taken alone is.' },
        spec: { version: '1.0.0', blocks: { agents: ['writer'] } },
      }),
    );
    const commit = stand().world.commit(shelf, 'the writer and notes');
    await handled(CATALOGS_ADD, { source: shelf, name: 'shelf' }, { place: stand().place, env: ENV });
    const at = `0.0.0 at ${commit.slice(0, 7)}`;
    assert.deepEqual((await filed('blocks', '--block', 'agent/writer@shelf')).addOns, [
      { name: 'agent-writer', to: at, trust: 'unreviewed' },
    ]);
    assert.equal((await pass('blocks')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('blocks', WRITER) ?? '', /You write plainly/);
    const clash = { kind: 'Factory', name: 'blocks', causes: [{ reason: 'FieldValueDuplicate', field: 'addOns' }] };
    await assert.rejects(
      factory('upgrade', 'blocks', '--add-on', 'agent-writer@shelf', '--dry-run'),
      refusedAbout('Conflict', clash, ['Replace agent-writer', 'Leave the add-on out']),
      'an add-on named as the block taken alone would replace it unasked, so it is refused',
    );
    const both = await filed('blocks', '--add-on', 'notes@shelf');
    assert.deepEqual(
      [both.addOns, both.merge.conflicts],
      [[{ name: 'notes', to: `1.0.0 at ${commit.slice(0, 7)}`, trust: 'unreviewed' }], []],
    );
    assert.equal((await pass('blocks')).conditions[0]?.reason, 'Upgraded');
    await filed('blocks', '--detach', 'notes');
    assert.equal((await pass('blocks')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('blocks', WRITER) ?? '', /You write plainly/, 'the block taken alone stays');
    await filed('blocks', '--detach', 'agent-writer');
    assert.equal((await pass('blocks')).conditions[0]?.reason, 'Upgraded');
    assert.equal(inTree('blocks', WRITER), undefined);
  });
  test('a workflow block taken alone takes another name, and keeps the identity that detaches it', async () => {
    await made('renamed');
    const bench = scratch('wf-add-ons-bench-');
    stand().world.repository(bench, {});
    const at = path.join(bench, 'kit/workflows/notes');
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, 'WORKFLOW.md'), '---\ndescription: Writes the notes.\n---\n\nNotes.\n');
    fs.writeFileSync(path.join(at, 'write.md'), '---\nkind: step\nplace: git\nbudget: 2\n---\n\nWrite the notes.\n');
    const bundle = path.join(bench, 'kit/add-ons/bundle');
    fs.mkdirSync(bundle, { recursive: true });
    fs.writeFileSync(
      path.join(bundle, 'nemia.yaml'),
      stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'AddOn',
        metadata: { name: 'bundle', description: 'Brings the notes workflow.' },
        spec: { version: '1.0.0', blocks: { workflows: ['notes'] } },
      }),
    );
    fs.cpSync(at, path.join(bundle, 'workflows/notes'), { recursive: true });
    const commit = stand().world.commit(bench, 'the notes workflow');
    await handled(CATALOGS_ADD, { source: bench, name: 'bench' }, { place: stand().place, env: ENV });
    const block = 'workflow/notes@bench';
    const words = ['--block', block, '--rename', `${block}=weekly`];
    const plan = await filed('renamed', ...words);
    assert.deepEqual(plan.addOns, [{ name: 'workflow-notes', to: `0.0.0 at ${commit.slice(0, 7)}`, as: 'weekly', trust: 'unreviewed' }]);
    const [pin] = templated('renamed').template.addOns ?? [];
    assert.deepEqual([pin?.name, pin?.source, pin?.as], ['workflow-notes', block, 'weekly']);
    assert.equal((await pass('renamed')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('renamed', 'workflows/weekly/WORKFLOW.md') ?? '', /Notes/);
    assert.equal(inTree('renamed', 'workflows/notes/WORKFLOW.md'), undefined);
    const read = await handled(CATALOGS_UPDATE, { name: 'bench' }, { place: stand().place, env: ENV });
    const users = Object.fromEntries(read.status.items.map((item) => [`${item.kind}/${item.name}`, item.factories]));
    assert.deepEqual(
      [users['workflow/notes'], users['add-on/bundle']],
      [['renamed'], []],
      'a block taken alone, whatever its name there, is used',
    );
    await filed('renamed', '--detach', 'workflow-notes');
    assert.equal((await pass('renamed')).conditions[0]?.reason, 'Upgraded');
    assert.equal(
      inTree('renamed', 'workflows/weekly/WORKFLOW.md'),
      undefined,
      'detached by the add-on name, whatever name its workflow took',
    );
  });
  test('an agent a package brings is used by the factory that took the package, whoever it took', async () => {
    await made('brought');
    const shelf = scratch('wf-add-ons-brought-');
    stand().world.repository(shelf, {});
    const files = {
      'kit/agents/writer/agent.yaml': stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'Agent',
        metadata: { name: 'writer' },
        spec: { role: 'Writer', description: 'Writes plainly.' },
      }),
      'kit/agents/writer/instructions.md': 'You write plainly.\n',
      'kit/add-ons/notes/nemia.yaml': stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'AddOn',
        metadata: { name: 'notes', description: 'Brings the writer.' },
        spec: { version: '1.0.0', blocks: { agents: ['writer'] } },
      }),
    };
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(shelf, file)), { recursive: true });
      fs.writeFileSync(path.join(shelf, file), text);
    }
    stand().world.commit(shelf, 'the writer and notes');
    await handled(CATALOGS_ADD, { source: shelf, name: 'brought-shelf' }, { place: stand().place, env: ENV });
    await filed('brought', '--add-on', 'notes@brought-shelf');
    assert.equal((await pass('brought')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('brought', WRITER) ?? '', /You write plainly/);
    const read = await handled(CATALOGS_UPDATE, { name: 'brought-shelf' }, { place: stand().place, env: ENV });
    const users = Object.fromEntries(read.status.items.map((item) => [`${item.kind}/${item.name}`, item.factories]));
    assert.deepEqual([users['agent/writer'], users['add-on/notes']], [['brought'], ['brought']]);
  });
  test('REFUSED, nothing written: a name for a workflow that is no folder name, and a rename of a block this filing does not attach', async () => {
    await made('badname');
    const bad = await Promise.all(
      ['../../x', '', 'Weekly', 'a/b'].map((name) =>
        factory('upgrade', 'badname', '--block', 'workflow/notes@shelf', '--rename', `workflow/notes@shelf=${name}`, '--dry-run').then(
          () => undefined,
          (err: { _tag?: string; details?: { causes?: { field: string }[] } }) => [err._tag, err.details?.causes?.[0]?.field],
        ),
      ),
    );
    assert.deepEqual(
      bad,
      [0, 1, 2, 3].map(() => ['Invalid', 'renames']),
    );
  });
  test('REFUSED, nothing written: a rename of a block this filing does not attach', async () => {
    await made('unattached');
    const before = factoryText(ROOT, 'unattached');
    const cause = await factory('upgrade', 'unattached', '--rename', 'workflow/notes@shelf=weekly', '--to', '0.1.0', '--dry-run').then(
      () => undefined,
      (err: { _tag?: string; details?: { causes?: { field: string }[] } }) => [err._tag, err.details?.causes?.[0]?.field],
    );
    assert.deepEqual(cause, ['Invalid', 'renames']);
    assert.equal(factoryText(ROOT, 'unattached'), before);
  });
  test('an add-on of one repository plugs into a workflow shared from another, which stays while it plugs in', async () => {
    await made('plugged');
    const shelf = scratch('wf-add-ons-shelf-');
    stand().world.repository(shelf, {});
    const shared = {
      'kit/workflows/release-notes/WORKFLOW.md': '---\ndescription: Writes the release notes.\n---\n# release-notes\n\nWrites them.\n',
      'kit/workflows/release-notes/write.md': '---\nkind: step\nplace: git\nbudget: 2\n---\nWrite the notes.\n',
      'kit/add-ons/notes/nemia.yaml': stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'AddOn',
        metadata: { name: 'notes', description: 'Lists the workflow.' },
        spec: { version: '1.0.0', blocks: { workflows: ['release-notes'] } },
      }),
    };
    const others = scratch('wf-add-ons-others-');
    stand().world.repository(others, {});
    const translate = {
      'add-ons/translate/nemia.yaml': stringify({
        apiVersion: 'nemia.dev/v1alpha1',
        kind: 'AddOn',
        metadata: { name: 'translate', description: 'Translates the notes.' },
        spec: {
          version: '1.0.0',
          needs: { workflow: { name: 'release-notes', source: shelf } },
          insert: [{ workflow: ['release-notes'], node: 'translate', after: 'write' }],
        },
      }),
      'add-ons/translate/steps/translate.md': '---\nkind: step\nplace: git\nbudget: 2\n---\nTranslate the notes.\n',
    };
    for (const [root, files] of [
      [shelf, shared],
      [others, translate],
    ] as const)
      for (const [file, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), text);
      }
    stand().world.commit(shelf, 'the release notes');
    stand().world.commit(others, 'the translation');
    for (const [source, name] of [
      [shelf, 'release-shelf'],
      [others, 'others'],
    ])
      await handled(CATALOGS_ADD, { source, name }, { place: stand().place, env: ENV });
    const about = { kind: 'Factory', name: 'plugged' };
    const before = factoryText(ROOT, 'plugged');
    assert.deepEqual(causesOf(await refusalOf('upgrade', 'plugged', '--add-on', 'translate@others', '--dry-run')), [
      'FieldValueInvalid addOns[translate]',
    ]);
    assert.equal(factoryText(ROOT, 'plugged'), before, 'the workflow is never added for it');
    const block = 'workflow/release-notes@release-shelf';
    const lost = { ...about, causes: [{ reason: 'FieldValueInvalid', field: 'renames' }] };
    await assert.rejects(
      factory('upgrade', 'plugged', '--block', block, '--rename', `${block}=news`, '--add-on', 'translate@others', '--dry-run'),
      refusedAbout('Conflict', lost, ['Keep the name release-notes']),
      'an add-on that plugs into the workflow by its own name would lose it',
    );
    assert.equal(factoryText(ROOT, 'plugged'), before);
    await filed('plugged', '--block', block);
    await filed('plugged', '--add-on', 'translate@others');
    assert.equal((await pass('plugged')).conditions[0]?.reason, 'Upgraded');
    assert.match(inTree('plugged', 'workflows/release-notes/translate.md') ?? '', /after: write[\s\S]*Translate the notes/);
    assert.deepEqual(
      causesOf(await refusalOf('upgrade', 'plugged', '--detach', 'workflow-release-notes', '--dry-run')),
      ['FieldValueInvalid addOns[translate]'],
      'the workflow stays while translate plugs into it',
    );
    await filed('plugged', '--add-on', 'notes@release-shelf', '--detach', 'workflow-release-notes');
    assert.equal((await pass('plugged')).conditions[0]?.reason, 'Upgraded', 'the same workflow from the same source, by another add-on');
    assert.match(inTree('plugged', 'workflows/release-notes/translate.md') ?? '', /Translate the notes/);
  });
  test('a name no catalog lists is refused, naming what the catalog lists', async () => {
    await made('unlisted');
    const shelf = scratch('wf-add-ons-shelf-');
    stand().world.repository(shelf, {});
    fs.cpSync(audit(), path.join(shelf, 'add-ons/audit'), { recursive: true });
    stand().world.commit(shelf, 'the audit add-on');
    await handled(CATALOGS_ADD, { source: shelf, name: 'other-shelf' }, { place: stand().place, env: ENV });
    await assert.rejects(
      factory('upgrade', 'unlisted', '--add-on', 'lint@other-shelf', '--dry-run'),
      refusedAbout('NotFound', { kind: 'Catalog', name: 'other-shelf' }, ['Read the catalog again']),
    );
    await assert.rejects(
      factory('upgrade', 'unlisted', '--add-on', 'lint@nowhere', '--dry-run'),
      refusedAbout('NotFound', { kind: 'Catalog', name: 'nowhere' }),
    );
  });
  test('detached, a file of its own you changed is asked about, and the rest is the template alone again', async () => {
    const template = await made('detached');
    const dir = audit();
    await filed('detached', '--add-on', dir);
    await pass('detached');
    fs.rmSync(dir, { recursive: true });
    const instructions = path.join(treeDir(ROOT, 'detached'), 'workflows/dev/audit.md');
    fs.appendFileSync(instructions, 'And the docs.\n');
    const asked = (await factory('upgrade', 'detached', '--detach', 'audit', '--dry-run')) as Plan;
    assert.deepEqual([asked.addOns, asked.merge.conflicts.length > 0], [[{ name: 'audit', from: '1.0.0' }], true]);
    fs.writeFileSync(instructions, fs.readFileSync(path.join(appliedDir(ROOT, 'detached'), STEP), 'utf8'));
    assert.deepEqual((await filed('detached', '--detach', 'audit')).merge.conflicts, []);
    assert.equal((await pass('detached')).conditions[0]?.reason, 'Upgraded');
    assert.deepEqual([inTree('detached', STEP), inTree('detached', 'nemia.lock.yaml')], [undefined, undefined]);
    assert.deepEqual(templated('detached').template, { source: template, version: '0.1.0' });
  });
});

test("an upgrade that would break a workflow once merged with the person's edits leaves the tree as it is, and says which", async () => {
  const template = await made('breaking');
  const own = path.join(treeDir(ROOT, 'breaking'), 'workflows/dev/notes.md');
  fs.writeFileSync(own, '---\nkind: step\nafter: review\nplace: git\nbudget: 2\n---\nWrite notes of the review.\n');
  assert.equal((await pass('breaking')).conditions[0]?.reason, 'Rendered');
  const hires = (parse(fs.readFileSync(path.join(template, 'nemia.yaml'), 'utf8')) as { spec: { hires: Record<string, string> } }).spec
    .hires;
  released(template, { version: '0.2.0', hires: Object.fromEntries(Object.entries(hires).filter(([at]) => at !== 'dev/review')) });
  fs.rmSync(path.join(template, 'workflows/dev/review.md'));
  setKey(template, 'workflows/dev/ship.md', 'after', 'implement');
  const before = fs.readFileSync(path.join(treeDir(ROOT, 'breaking'), 'workflows/dev/ship.md'), 'utf8');
  const preview = (await factory('upgrade', 'breaking', '--to', '0.2.0', '--dry-run')) as Plan;
  assert.equal(preview.breaks?.length, 1, 'the preview says the one workflow the merge would break, before anything is filed');
  await factory('upgrade', 'breaking', '--to', '0.2.0');
  const applied = (await pass('breaking')).conditions[0];
  assert.equal(applied?.reason, 'MergeBreaks', applied?.message);
  assert.equal(fs.readFileSync(path.join(treeDir(ROOT, 'breaking'), 'workflows/dev/ship.md'), 'utf8'), before, 'the tree is left as it is');
  fs.rmSync(own);
  const fixed = (await factory('upgrade', 'breaking', '--to', '0.2.0', '--dry-run')) as Plan;
  assert.equal(fixed.breaks, undefined, 'once the tree loads merged, the preview says nothing breaks');
  assert.equal((await pass('breaking')).conditions[0]?.reason, 'Upgraded', 'once the tree loads merged, the upgrade goes in');
});

test('REFUSED, nothing written: no plan, no add-on, other files under its version, a place the template lacks, and a detach of none', async () => {
  const template = await made('refusing');
  const dir = audit();
  const before = factoryText(ROOT, 'refusing');
  const about = { kind: 'Factory', name: 'refusing' };
  await assert.rejects(factory('upgrade', 'refusing', '--add-on', dir), refusedAbout('Invalid', about, ['Preview it']), 'no plan');
  await assert.rejects(factory('upgrade', 'refusing', '--add-on', template), (err: { details?: unknown }) => {
    assert.deepEqual(err.details, { kind: 'Template', name: 'team', causes: [{ reason: 'FieldValueInvalid', field: 'addOns' }] });
    return true;
  });
  await assert.rejects(factory('upgrade', 'refusing', '--detach', 'audit'), refusedAbout('NotFound', about, ['Leave audit out']));
  released(dir, { insert: [{ workflow: ['dev'], node: 'audit', before: 'deploy' }] });
  const unfit = await refusalOf('upgrade', 'refusing', '--add-on', dir, '--dry-run');
  assert.deepEqual([unfit._tag, causesOf(unfit)], ['Invalid', ['FieldValueInvalid addOns[audit]']]);
  assert.equal(factoryText(ROOT, 'refusing'), before);
  released(dir, { insert: [{ workflow: ['dev'], node: 'audit', before: 'ship' }] });
  await filed('refusing', '--add-on', dir);
  fs.appendFileSync(path.join(dir, 'steps/audit.md'), 'Changed under its version.\n');
  await assert.rejects(
    factory('upgrade', 'refusing', '--add-on', dir, '--dry-run'),
    refusedAbout('Conflict', about, ['Give audit a new version']),
  );
});

/** A factory `name` made from no template, with the workflow `mine` of its repository attached, an agent hired, and rules. */
async function plain(name: string) {
  vi.spyOn(console, 'log');
  const repo = scratch('wf-add-ons-plain-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  await factory('add', name, '--volume', `${repo}:rw`);
  const door = <A>(program: Effect.Effect<A, unknown, StoreRoot>) => Effect.runSync(Effect.provideService(program, StoreRoot, ROOT));
  door(
    Effect.gen(function* () {
      const at = yield* FactoryDoor;
      const now = readFactoryAt(ROOT, name);
      yield* at.factories.rewrite({
        ...now,
        workflows: ['dev'],
        hires: { 'dev/review': 'reviewer' },
        requiredLabels: ['area'],
        instruction: { store: true },
      });
      yield* at.rules.write(FactoryName.read(name), 'Say it plainly.');
      yield* at.instruction.write(FactoryName.read(name), 'This factory writes the notes.\n');
    }),
  );
}

/** An add-on that needs no template: the workflow `notes`, its step filled by the add-on's own agent. */
function notes(workflow = 'notes', suggests = '') {
  const dir = path.join(scratch('wf-add-ons-notes-'), 'notes');
  const own = audit();
  fs.cpSync(path.join(own, 'agents'), path.join(dir, 'agents'), { recursive: true });
  const at = path.join(dir, 'workflows', workflow);
  fs.mkdirSync(at, { recursive: true });
  fs.writeFileSync(path.join(at, 'WORKFLOW.md'), `---\ndescription: Writes the notes.\n${suggests}---\n\nNotes.\n`);
  fs.writeFileSync(path.join(at, 'write.md'), '---\nkind: step\nplace: git\nbudget: 2\n---\n\nWrite the notes.\n');
  fs.writeFileSync(
    path.join(dir, 'nemia.yaml'),
    stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'AddOn',
      metadata: { name: 'notes', description: 'Writes the notes.' },
      spec: { version: '1.0.0', hires: { [`${workflow}/write`]: 'auditor' } },
    }),
  );
  return dir;
}

describe('a factory made from no template takes an add-on, and keeps what it had', () => {
  test('its own workflow, hire, labels, rules and instruction stay; the add-on joins, and is taken off again', async () => {
    await plain('plain');
    const dir = notes();
    const before = factoryText(ROOT, 'plain');
    const plan = (await factory('upgrade', 'plain', '--add-on', dir, '--dry-run')) as Plan & { first?: boolean };
    assert.deepEqual([plan.first, plan.addOns, plan.merge.conflicts], [true, [{ name: 'notes', to: '1.0.0' }], []]);
    assert.equal(factoryText(ROOT, 'plain'), before, 'a preview writes nothing');
    await factory('upgrade', 'plain', '--add-on', dir, '--plan', plan.next.digest);
    const has = () => {
      const { workflows, hires, requiredLabels, template } = templated('plain');
      return { workflows, hires, requiredLabels, addOns: template.addOns?.map((one) => one.name) };
    };
    const mine = { 'dev/review': 'reviewer' };
    const joined = {
      workflows: ['dev', 'notes'],
      hires: { ...mine, 'notes/write': 'auditor' },
      requiredLabels: ['area'],
      addOns: ['notes'],
    };
    assert.deepEqual(has(), joined, 'before the daemon passes');
    assert.deepEqual([(await pass('plain')).conditions[0]?.status, has()], ['True', joined]);
    assert.deepEqual([inTree('plain', 'RULES.md'), inTree('plain', 'NEMIA.md')], ['Say it plainly.\n', 'This factory writes the notes.\n']);
    await filed('plain', '--detach', 'notes');
    assert.equal((await pass('plain')).conditions[0]?.reason, 'Upgraded');
    assert.deepEqual(has(), { workflows: ['dev'], hires: mine, requiredLabels: ['area'], addOns: undefined });
    assert.equal(inTree('plain', 'RULES.md'), 'Say it plainly.\n');
  });
  test('REFUSED, nothing written: no plan, another plan, a name it has already, and a step of a template it is not made from', async () => {
    await plain('apart');
    const before = factoryText(ROOT, 'apart');
    const about = { kind: 'Factory', name: 'apart' };
    const dir = notes();
    await assert.rejects(factory('upgrade', 'apart', '--add-on', dir), refusedAbout('Invalid', about, ['Preview it']));
    const voiced = notes(
      'notes',
      'settings:\n  voice: { type: string, description: How it speaks., default: Soft, oneOf: [{ const: Soft, description: Softly. }] }\n',
    );
    const unlisted = await refusalOf('upgrade', 'apart', '--add-on', voiced, '--set', 'voice=Loud', '--dry-run');
    assert.deepEqual([unlisted._tag, causesOf(unlisted)], ['Invalid', ['FieldValueNotSupported settings.voice']]);
    await assert.rejects(
      factory('upgrade', 'apart', '--add-on', dir, '--plan', 'sha256:0'),
      refusedAbout('Conflict', about, ['Preview it']),
    );
    await assert.rejects(
      factory('upgrade', 'apart', '--add-on', notes('dev'), '--dry-run'),
      refusedAbout('Conflict', about, ['Detach your workflow', 'Leave the add-on out']),
    );
    await assert.rejects(
      factory('upgrade', 'apart', '--add-on', audit(), '--dry-run'),
      refusedAbout('Invalid', about, ['Leave the add-on out']),
    );
    assert.deepEqual([factoryText(ROOT, 'apart'), fs.existsSync(treeDir(ROOT, 'apart'))], [before, false]);
  });
  test('what its workflow suggests starts nothing until it is accepted; accepted in the same filing, it starts with the workflow', async () => {
    await plain('suggested');
    const time = { kind: 'time', cron: '0 16 * * 5', brief: 'Write the notes of the week.' };
    const cards = { kind: 'cards', labelSelector: 'kind=release' };
    const dir = notes('notes', stringify({ suggests: [time, cards] }));
    const suggests = [
      { name: 'notes', spec: { when: time, target: { kind: 'Workflow', name: 'notes' } } },
      { name: 'notes-cards', spec: { when: cards, target: { kind: 'Workflow', name: 'notes' } } },
    ];
    const plan = (await factory('upgrade', 'suggested', '--add-on', dir, '--dry-run')) as Plan & { suggests?: unknown };
    assert.deepEqual(plan.suggests, suggests);
    const taken = (await factory('upgrade', 'suggested', '--add-on', dir, '--plan', plan.next.digest)) as { suggests?: unknown };
    assert.deepEqual(taken.suggests, suggests);
    await pass('suggested');
    const { schedules, triggers } = templated('suggested');
    assert.deepEqual([schedules, triggers, templated('suggested').template.accepts], [{}, undefined, undefined]);
    assert.deepEqual([schedulesOf(ROOT, templated('suggested')), cardTriggersOf(ROOT, templated('suggested'))], [{}, []]);
    const wiring = JSON.parse(inTree('suggested', 'factory.json') ?? '{}') as Record<string, unknown>;
    assert.deepEqual([wiring.schedules, wiring.triggers], [undefined, undefined], 'a factory that accepts nothing renders as it did');
    assert.doesNotMatch(inTree('suggested', 'nemia.lock.yaml') ?? '', /\bas:|accepts/, 'the lock says nothing of the new fields');
  });
  test('accepted with the workflow, a start lands in the same merge, is kept by the factory and is taken back by declining it', async () => {
    await plain('accepting');
    const time = { kind: 'time', cron: '0 16 * * 5', brief: 'Write the notes of the week.' };
    const cards = { kind: 'cards', labelSelector: 'kind=release' };
    const dir = notes('notes', stringify({ suggests: [time, cards] }));
    const words = ['--add-on', dir, '--accept', 'notes', '--accept', 'notes-cards'];
    const plan = (await factory('upgrade', 'accepting', ...words, '--dry-run')) as Plan & { suggests?: { accepted?: true }[] };
    assert.deepEqual(
      plan.suggests?.map((one) => one.accepted),
      [true, true],
    );
    assert.ok(plan.next.line.includes('--accept'), 'the line that files it carries what was accepted');
    await factory('upgrade', 'accepting', ...words, '--plan', plan.next.digest);
    assert.deepEqual(templated('accepting').template.accepts, ['notes', 'notes-cards']);
    await pass('accepting');
    const now = templated('accepting');
    const [card] = cardTriggersOf(ROOT, now);
    assert.deepEqual([card?.name, card?.from, card?.selector, card?.target.name], ['notes-cards', 'template', 'kind=release', 'notes']);
    const held = schedulesOf(ROOT, now).notes;
    assert.deepEqual([held?.cron, held?.brief], [time.cron, time.brief]);
    assert.deepEqual(now.schedules, {}, 'its own file holds none of it');
    const listed = await Effect.runPromise(schedulesListed(ROOT, []));
    assert.deepEqual(
      listed.map((s) => [s.factory, s.workflow, s.cron]),
      [['accepting', 'notes', time.cron]],
      'a start the tree holds is listed, and fires',
    );
    await assert.rejects(
      handled(FACTORY_UNSCHEDULE, { factory: 'accepting', workflow: 'notes' }, { place: stand().place, env: ENV }),
      refusedAbout('Invalid', { kind: 'Schedule', name: 'notes' }),
      'a start the factory accepted is taken back by declining it, not unscheduled',
    );
    const before = recordText(ROOT, appliedKey('accepting'));
    await pass('accepting');
    assert.equal(recordText(ROOT, appliedKey('accepting')), before, 'a second pass changes nothing');
    await filed('accepting', '--decline', 'notes-cards');
    assert.equal((await pass('accepting')).conditions[0]?.reason, 'Upgraded');
    const later = templated('accepting');
    assert.deepEqual(
      [cardTriggersOf(ROOT, later).length, schedulesOf(ROOT, later).notes?.since],
      [0, held?.since],
      'a later write keeps when it began',
    );
    await filed('accepting', '--decline', 'notes');
    assert.equal((await pass('accepting')).conditions[0]?.reason, 'Upgraded');
    const left = templated('accepting');
    assert.deepEqual([left.template.accepts, Object.keys(schedulesOf(ROOT, left)), cardTriggersOf(ROOT, left).length], [undefined, [], 0]);
  });
  test('REFUSED, nothing written: a start no workflow suggests is accepted', async () => {
    await plain('unknown');
    const dir = notes('notes', stringify({ suggests: [{ kind: 'time', cron: '0 16 * * 5', brief: 'Write.' }] }));
    const before = factoryText(ROOT, 'unknown');
    const cause = await factory('upgrade', 'unknown', '--add-on', dir, '--accept', 'nothing', '--dry-run').then(
      () => undefined,
      (err: { _tag?: string; details?: { causes?: { field: string }[] } }) => [err._tag, err.details?.causes?.[0]?.field],
    );
    assert.deepEqual(cause, ['Invalid', 'accept']);
    assert.equal(factoryText(ROOT, 'unknown'), before);
  });
  test('REFUSED: an add-on whose workflow suggests a start that does not read', async () => {
    await plain('unread');
    const dir = notes('notes', stringify({ suggests: [{ kind: 'time', cron: 'friday', brief: 'Write.' }] }));
    await assert.rejects(
      factory('upgrade', 'unread', '--add-on', dir, '--dry-run'),
      refusedAbout('Invalid', { kind: 'Factory', name: 'unread' }, ['Leave the add-on out']),
    );
  });
  test('what its workflow relies on is said before it is added, with what the factory has of it', async () => {
    const need = { name: 'gh', message: 'the GitHub CLI', check: 'command -v gh' };
    const dir = notes('notes', stringify({ needs: [need] }));
    const step = path.join(dir, 'workflows', 'notes', 'write.md');
    fs.writeFileSync(step, fs.readFileSync(step, 'utf8').replace('place: git', 'place: git\nmcp: docs, wiki'));
    await plain('relying');
    writeFactoryServers(ROOT, 'relying', { docs: DOCS });
    const plan = (await factory('upgrade', 'relying', '--add-on', dir, '--dry-run')) as Plan & { relies?: unknown };
    const workflows = ['notes'];
    assert.deepEqual(plan.relies, [
      { kind: 'repository', name: 'repository', workflows, has: true },
      { kind: 'server', name: 'docs', workflows, has: true },
      { kind: 'server', name: 'wiki', workflows, has: false },
      { kind: 'need', name: 'gh', workflows, message: 'the GitHub CLI' },
    ]);
  });
  test('REFUSED until it is recorded: an add-on that brings a step naming a server the factory lacks', async () => {
    const dir = notes();
    const step = path.join(dir, 'workflows', 'notes', 'write.md');
    fs.writeFileSync(step, fs.readFileSync(step, 'utf8').replace('place: git', 'place: git\nmcp: docs'));
    await plain('lacking');
    await lacksThenHolds('lacking', dir);
  });
  test('REFUSED until it is recorded: an add-on that adds a server to a step the base already had, the preview saying it', async () => {
    await made('extended', (repo) => {
      const reviewer = path.join(repo, 'workflows/agents/reviewer.md');
      const text = fs.readFileSync(reviewer, 'utf8');
      fs.writeFileSync(reviewer, text.replace('overridable: output, skills', 'overridable: output, skills, mcp'));
    });
    const dir = audit();
    const { spec } = parse(fs.readFileSync(path.join(dir, 'nemia.yaml'), 'utf8')) as { spec: { extend: Record<string, object> } };
    released(dir, { extend: { 'dev/review': { ...spec.extend['dev/review'], mcp: ['docs'] } } });
    const { relies } = (await factory('upgrade', 'extended', '--add-on', dir, '--dry-run')) as Plan & {
      relies?: readonly { kind: string }[];
    };
    assert.deepEqual(
      relies?.filter(({ kind }) => kind === 'server'),
      [{ kind: 'server', name: 'docs', workflows: ['dev'], has: false }],
    );
    await lacksThenHolds('extended', dir);
  });
});

/** The add-on `dir` refused for the factory `name`, nothing written, while it lacks the server `docs`, and filed once it records it. */
async function lacksThenHolds(name: string, dir: string) {
  const before = factoryText(ROOT, name);
  const about = { kind: 'Factory', name, field: 'mcpservers/docs' };
  await assert.rejects(filed(name, '--add-on', dir), refusedFor('Invalid', 'FieldValueNotFound', about));
  assert.equal(factoryText(ROOT, name), before);
  writeFactoryServers(ROOT, name, { docs: DOCS });
  await filed(name, '--add-on', dir);
}

/** The add-on in `dir` made to run a command at `step`. */
function checked(dir: string, step: string) {
  setKey(dir, step, 'check', 'npm test');
  return dir;
}

/** An add-on, which runs a command, listed by a catalog `name` the person gave the trust `trust`. */
async function vaulted(name: string, trust: 'unreviewed' | 'trusted', dir = checked(audit(), 'steps/audit.md')) {
  const vault = scratch('wf-add-ons-vault-');
  stand().world.repository(vault, {});
  fs.cpSync(dir, path.join(vault, 'kit/add-ons', path.basename(dir)), { recursive: true });
  stand().world.commit(vault, 'the audit add-on');
  await handled(CATALOGS_ADD, { source: vault, name, trust }, { place: stand().place, env: ENV });
}

/** What a refusal of a filing only a person makes says: its class and its cause, never its sentence. */
function personOnly(err: Error & { _tag?: string; details?: { causes?: { reason?: string }[] } }) {
  assert.equal(err._tag, 'Forbidden', err.message);
  assert.equal(err.details?.causes?.[0]?.reason, 'PersonOnly', err.message);
  return true;
}

/** The upgrade `args` as a store-wide agent's session files it. */
const asAgent = (args: Args) =>
  handled(
    { handler: (given: Args) => withRequestCaller({ kind: 'agent', agent: 'worker', factory: null })(FACTORY_UPGRADE.handler(given)) },
    args,
    { e: engineOf(stood().layer), place: stand().place, env: ENV },
  );

/** The package in `dir` with a program that sets the one Secret its role names. */
const settingSecrets = (dir: string) => {
  const put = (kind: string, at: string, name: string, spec: unknown) => {
    fs.mkdirSync(path.join(dir, path.dirname(at)), { recursive: true });
    fs.writeFileSync(path.join(dir, at), stringify({ apiVersion: 'nemia.dev/v1alpha1', kind, metadata: { name }, spec }));
  };
  put('Program', 'programs/sync/program.yaml', 'sync', { run: 'node sync.mjs' });
  put('Role', 'roles/sync/role.yaml', 'sync', { rules: [{ resources: ['secrets/keys'], resourceNames: ['github'], verbs: ['update'] }] });
  put('RoleBinding', 'rolebindings/sync/rolebinding.yaml', 'sync', {
    roleRef: { kind: 'Role', name: 'sync' },
    subjects: [{ kind: 'Program', name: 'sync' }],
  });
  return dir;
};

describe("a role that sets the factory's Secrets", () => {
  test("REFUSED: a template's upgrade that brings one, and no plan: a person sees what sets them, then files it", async () => {
    const dir = await made('grown');
    released(settingSecrets(dir), { version: '2.0.0' });
    await assert.rejects(
      factory('upgrade', 'grown', '--to', '2.0.0'),
      refusedFor('Invalid', undefined, { kind: 'Factory', name: 'grown' }),
    );
    assert.equal(templated('grown').template.version, '0.1.0');
    const plan = (await factory('upgrade', 'grown', '--to', '2.0.0', '--dry-run')) as Plan & {
      next: { line: string };
      installs?: { roles: string[] };
    };
    assert.deepEqual(plan.installs?.roles, ['rolebinding sync: sets Secrets', 'role sync: sets Secrets']);
    assert.ok(plan.next.line.includes(plan.next.digest), 'the line that files it carries its plan');
    await factory('upgrade', 'grown', '--to', '2.0.0', '--plan', plan.next.digest);
    assert.equal(templated('grown').template.version, '2.0.0');
  });
  test("REFUSED: a factory made from a template of the person's own that brings one, and no plan", async () => {
    const dir = settingSecrets(await made('first'));
    const repo = scratch('wf-add-ons-repo-');
    stand().world.repository(repo, {});
    stand().world.commit(repo, 'base');
    const add = ['add', 'second', '--template', dir, '--volume', `${repo}:rw`];
    await assert.rejects(factory(...add), refusedFor('Invalid', undefined, { kind: 'Factory', name: 'second' }));
    assert.equal(factoryText(ROOT, 'second'), undefined);
    const plan = (await factory(...add, '--dry-run')) as { digest: string; line: string; installs: { roles: string[] } };
    assert.deepEqual(plan.installs.roles, ['rolebinding sync: sets Secrets', 'role sync: sets Secrets']);
    assert.ok(plan.line.includes(plan.digest), 'the line that makes it carries its plan');
    await factory(...add, '--plan', plan.digest);
    assert.equal(templated('second').template.version, '0.1.0');
  });
  test("is a person's to attach with an add-on, wherever it comes from: the plan says what sets them, and an agent's session is refused", async () => {
    await made('syncing');
    const dir = settingSecrets(audit());
    const plan = (await factory('upgrade', 'syncing', '--add-on', dir, '--dry-run')) as Plan & {
      personOnly?: true;
      installs?: { roles: string[] };
    };
    assert.equal(plan.personOnly, true);
    assert.deepEqual(plan.installs?.roles, ['rolebinding sync: sets Secrets', 'role sync: sets Secrets']);
    await assert.rejects(asAgent({ factory: 'syncing', addOns: [dir], plan: plan.next.digest }), personOnly);
    assert.equal(templated('syncing').template.addOns, undefined, 'an agent attaches nothing');
    await factory('upgrade', 'syncing', '--add-on', dir, '--plan', plan.next.digest);
    assert.equal(templated('syncing').template.addOns?.length, 1);
  });
});

describe('an add-on that runs code from a catalog nobody vouched for', () => {
  test("is a person's to attach: the plan says so, and an agent's session is refused", async () => {
    await made('vaulted');
    await vaulted('vault-a', 'unreviewed');
    const plan = (await factory('upgrade', 'vaulted', '--add-on', 'audit@vault-a', '--dry-run')) as Plan & { personOnly?: true };
    assert.equal(plan.personOnly, true);
    await assert.rejects(asAgent({ factory: 'vaulted', addOns: ['audit@vault-a'], plan: plan.next.digest }), personOnly);
    assert.equal(templated('vaulted').template.addOns, undefined, 'an agent attaches nothing');
    await factory('upgrade', 'vaulted', '--add-on', 'audit@vault-a', '--plan', plan.next.digest);
    assert.equal(templated('vaulted').template.addOns?.length, 1);
  });
  test("is nobody's to hold once the catalog is trusted", async () => {
    await made('vouched');
    await vaulted('vault-b', 'trusted');
    const plan = (await factory('upgrade', 'vouched', '--add-on', 'audit@vault-b', '--dry-run')) as Plan & { personOnly?: true };
    assert.equal(plan.personOnly, undefined);
    await asAgent({ factory: 'vouched', addOns: ['audit@vault-b'], plan: plan.next.digest });
    assert.equal(templated('vouched').template.addOns?.length, 1);
  });
  test("is a person's as a factory's first add-on too", async () => {
    await vaulted('vault-c', 'unreviewed', checked(notes(), 'workflows/notes/write.md'));
    const volume = scratch('wf-add-ons-hand-');
    stand().world.repository(volume, {});
    stand().world.commit(volume, 'base');
    await factory('add', 'handmade', '--volume', `${volume}:rw`);
    const plan = (await factory('upgrade', 'handmade', '--add-on', 'notes@vault-c', '--dry-run')) as Plan & { personOnly?: true };
    assert.equal(plan.personOnly, true);
    await assert.rejects(asAgent({ factory: 'handmade', addOns: ['notes@vault-c'], plan: plan.next.digest }), personOnly);
    assert.equal(readFactoryAt(ROOT, 'handmade').template, undefined, 'an agent attaches nothing');
  });
});
