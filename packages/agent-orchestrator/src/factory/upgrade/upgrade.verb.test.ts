/**
 * A templated factory's upgrade, on disk, beyond the story of a conflict (`test/upgrade-conflict.test.ts`: the plan, the wait, the
 * choices, the merge, a pass stopped between its writes, a run in flight and the swap only where untouched): what `nemia factory
 * upgrade` refuses with nothing written; an upgrade with no conflict, up or down; a step's own closeout schema; the factory's rules,
 * `RULES.md`, carried as any file of the tree is; choices made for another version; a status lost; and a swap whose rename fails.
 */
import { proposalHeld, proposalsHeld } from '../../../test/proposal-walks.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { StatusDetails } from 'objects';
import { setKey } from '../../../test/step-key.ts';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { STEP_OUTPUT_SCHEMA, teamCopy } from '../../../test/team.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { eachTest, runOver } from '../../../test/placed.ts';
import { heldUnasked } from '../../../test/unasked.ts';
import type { Served } from '../../command/entry.verb.ts';
import type { Args } from '../../command/command.ts';
import { templated as programsAt } from '../../../test/templated.ts';
import { FACTORY_WORDS, factoryRules, runWith as runEngine } from '../../runner.ts';
import { factoryText, keysUnder, readFactoryAt, recordText } from '../../../testing.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { appliedDir, conflictDigest, digestOf, entriesIn, resolutionsFile, swapTree, treeDir } from '../applied/applied.store.ts';
import { dropRecord, factoriesNow, recordRevision } from '../../../testing.ts';
import { appliedKey, factoryKey } from '../door/index.ts';
import { BUILTIN_WORKFLOW_NAMES } from '../../folder/folder.store.ts';
import { engineOf } from '../../runtime-client.ts';
import { factoryInstruction } from '../words.verb.ts';
import { FACTORY_UPGRADE } from './upgrade.verb.ts';
import { withBuiltins } from '../../../test/templated.ts';
import type { Env } from '../../config/config.store.ts';
import { approveProgram, declineProgram } from '../../approval/approve.verb.ts';
import { OWNER } from '../../caller/caller.ts';
import { refusedAbout, refusedFor } from '../../../test/assessed.ts';
import { withRequestCaller } from '../../token/request-caller.verb.ts';

const ROOT = scratch('wf-upgrade-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const FACTORIES = path.join(ROOT, 'factories');
const { exportTemplate, reconciled } = programsAt(ROOT);
const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);
/** `nemia`, as a story of the factories types it (`factoryTyped`), its commands given this test's place. */
const main = (argv: string[], e?: Parameters<typeof factoryTyped>[1]) => factoryTyped(argv, e, undefined, stand().place, ENV);

const stood = eachTest(testEngine);
heldUnasked(stood);

/** The engine of this test: the stand-in, which no command here files on, stops, says to or forgets from (`heldUnasked`). */
const noEngine = () => engineOf(stood().layer);

/** The refusal `tag` of the factory `factory` (its details name the Factory), exit 2. */
const refusedWith =
  (tag: 'NotFound' | 'Conflict' | 'Invalid', factory: string) =>
  (err: Error & { exitCode?: number; _tag?: string; details?: { kind?: string; name?: string } }) =>
    err._tag === tag && err.exitCode === 2 && err.details?.kind === 'Factory' && err.details.name === factory;

/** A repository holding the tests' team as its `workflows/`, in one commit, so a start has a base to record. */
function repoWithTeam() {
  const repo = scratch('wf-upgrade-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  return repo;
}

/** The document `file` of `dir`, its spec changed by `change`. */
function edit(dir: string, file: string, change: (spec: Record<string, any>) => void) {
  const doc = parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  change(doc.spec);
  fs.writeFileSync(path.join(dir, file), stringify(doc, { lineWidth: 0 }));
}

/**
 * The tests' team exported as a template at 0.1.0, `budget` a setting of the review step, applied as `name` and rendered once; with
 * `rules`, the template holds them as its `RULES.md`, and with `instruction`, that as its `NEMIA.md`.
 */
async function applied(name: string, rules?: string, instruction?: string) {
  const repo = repoWithTeam();
  const dir = path.join(scratch('wf-upgrade-template-'), 'team');
  exportTemplate({ dir, from: repo });
  if (rules !== undefined) fs.writeFileSync(path.join(dir, RULES), rules);
  if (instruction !== undefined) fs.writeFileSync(path.join(dir, 'NEMIA.md'), instruction);
  edit(dir, 'nemia.yaml', (spec) => {
    spec.settings = { budget: { type: 'number', description: 'dollars for a review' } };
  });
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', '{ budget: { type: number, description: dollars for a review } }');
  setKey(dir, 'workflows/dev/review.md', 'check', 'go ${{ settings.budget }}');
  edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
    spec.description = 'Reviews within ${{ settings.budget }} dollars.';
  });
  await main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`, '--set', 'budget=7'], noEngine());
  await reconciled(templated(name));
  return { dir, repo };
}

/** The template `dir` moved to `version`, its review step's rounds `rounds`. */
function released(dir: string, version: string, rounds: number) {
  edit(dir, 'nemia.yaml', (spec) => {
    spec.version = version;
  });
  setKey(dir, 'workflows/dev/review.md', 'rounds', String(rounds));
}

/** The template `dir` given an instruction, its first line the setting `voice`, which lists the values it takes. */
function voiced(dir: string) {
  edit(dir, 'nemia.yaml', (spec) => {
    spec.settings.voice = {
      type: 'string',
      description: 'How it speaks.',
      default: 'Soft',
      oneOf: ['Soft', 'Loud', 'Plain'].map((word) => ({ const: word, description: `It speaks ${word}.` })),
    };
  });
  fs.writeFileSync(path.join(dir, 'NEMIA.md'), '# Voice: ${{ settings.voice }}\n\nSpeak so.\n');
}

/** The factory `name`, read as the controller reads it. */
const templated = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

/** Every file under `dir`, by its path in it, with its bytes, so a refusal is seen to have written nothing. */
const bytesUnder = (dir: string) =>
  Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => fs.statSync(path.join(dir, f)).isFile())
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'base64')]),
  );

/** Every file under the factories folder and every factory record with its text, so a refusal is seen to have written nothing. */
const held = () => ({
  ...(fs.existsSync(FACTORIES) ? bytesUnder(FACTORIES) : {}),
  ...Object.fromEntries(
    ['factories', 'servers', 'applied'].flatMap((kind) => keysUnder(ROOT, `/registry/${kind}/`).map((key) => [key, recordText(ROOT, key)])),
  ),
});

/** The text of `file` in the factory `name`'s `folder`, its tree or its base. */
const textIn = (folder: string, file: string) => fs.readFileSync(path.join(folder, file), 'utf8');

/** The review step's file, as a factory's tree or base holds it. */
const REVIEW = 'workflows/dev/review.md';
const AGENT = 'workflows/agents/reviewer.md';
const README = 'workflows/dev/WORKFLOW.md';

/** A factory's rules, as its tree, its base and its template hold them. */
const RULES = 'RULES.md';

/** `file` in `folder` with `from` replaced by `to`. */
const rewrite = (folder: string, file: string, from: string, to: string) => {
  const text = textIn(folder, file);
  assert.ok(text.includes(from), `${file} holds ${from}`);
  fs.writeFileSync(path.join(folder, file), text.replace(from, to));
};

/** What `nemia factory upgrade <args> --dry-run` previews of an upgrade: the versions, the switch, and what files it. */
type Previewed = {
  name: string;
  from?: string;
  to: string;
  next: { line: string; digest: string; dropped: readonly string[] };
  switched?: { from: string; to: string };
};

/** The upgrade `nemia factory upgrade <args> --dry-run` previews. */
const previewOf = async (...args: string[]) => (await main(['factory', 'upgrade', ...args, '--dry-run'], noEngine())) as Previewed;

test('upgrade refuses, writing nothing: no template, no render, a --to that is no version, the template at another, the same, a downgrade; and the dry run no --template on a hand-made one', async () => {
  vi.spyOn(console, 'log');
  const { dir, repo } = await applied('kept');
  await main(['factory', 'add', 'plain', '--volume', `${repo}:rw`], noEngine());
  await main(['factory', 'add', 'unrendered', '--template', dir, '--volume', `${repo}:rw`, '--set', 'budget=7'], noEngine());
  const before = held();
  const upgrade = (name: string, ...rest: string[]) => main(['factory', 'upgrade', name, ...rest], noEngine());
  await assert.rejects(upgrade('plain', '--to', '0.2.0'), refusedWith('Invalid', 'plain'));
  await assert.rejects(upgrade('unrendered', '--to', '0.2.0'), refusedWith('Conflict', 'unrendered'));
  await assert.rejects(upgrade('kept', '--to', '2'), refusedWith('Invalid', 'kept'));
  await assert.rejects(upgrade('kept', '--to', '0.2.0'), refusedWith('Conflict', 'kept'));
  await assert.rejects(upgrade('kept', '--to', '0.1.0'), refusedWith('Conflict', 'kept'));
  setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
  await assert.rejects(upgrade('kept', '--to', '0.1.0'), refusedWith('Conflict', 'kept'));
  released(dir, '0.0.9', 5);
  await assert.rejects(upgrade('kept', '--to', '0.0.9'), refusedWith('Conflict', 'kept'));
  released(dir, '0.2.0', 5);
  const diff = (name: string, ...rest: string[]) => main(['factory', 'upgrade', name, ...rest, '--dry-run'], noEngine());
  await assert.rejects(diff('plain', '--to', '0.2.0'), refusedWith('Invalid', 'plain'));
  edit(dir, 'nemia.yaml', (spec) => {
    spec.settings.gated = { type: 'boolean', description: 'a gate before the ship' };
  });
  await assert.rejects(upgrade('kept', '--to', '0.2.0'), refusedWith('Invalid', 'kept'));
  assert.deepEqual(held(), before, 'every refusal writes nothing');
});

test('REFUSED Invalid, nothing written: an upgrade to a version whose program listens to an event that is none, or to a workflow it removed', async () => {
  const { dir } = await applied('listening');
  const file = path.join(dir, 'programs/keeper/program.yaml');
  const listens = (entry: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      `apiVersion: nemia.dev/v1alpha1\nkind: Program\nmetadata:\n  name: keeper\nspec:\n  run: node keeper.ts\n  listens: [${entry}]\n`,
    );
  };
  released(dir, '0.2.0', 5);
  const before = bytesUnder(ROOT);
  for (const entry of ['{ event: StepDone }', '{ event: RunFailed, workflow: gone }']) {
    listens(entry);
    await assert.rejects(main(['factory', 'upgrade', 'listening', '--to', '0.2.0'], noEngine()), refusedWith('Invalid', 'listening'));
  }
  assert.deepEqual(bytesUnder(ROOT), before);
  listens('{ event: RunFailed, workflow: dev }');
  await main(['factory', 'upgrade', 'listening', '--to', '0.2.0'], noEngine());
  assert.equal((await reconciled(templated('listening'))).conditions[0].reason, 'Upgraded');
});

/** The home of a factory that holds files nobody owns, as an old factory's may, each by its path in the home. */
const UNOWNED = {
  '.claude/settings.json': '{"permissions":{"deny":["Bash(rm *)"]}}\n',
  '.mcp.json': '{"mcpServers":{}}\n',
  '.mcp.json.bak': '{"mcpServers":{}}\n',
} as const;

test('a factory whose home holds files nobody owns is upgraded as any other, and keeps them; a version that would add one is refused', async () => {
  const { dir } = await applied('oldhome');
  const home = path.join(treeDir(ROOT, 'oldhome'), 'home');
  for (const [file, text] of Object.entries(UNOWNED)) {
    fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
    fs.writeFileSync(path.join(home, file), text);
  }
  fs.writeFileSync(path.join(home, 'CLAUDE.md'), '# Ours\n');
  released(dir, '0.2.0', 5);
  await main(['factory', 'upgrade', 'oldhome', '--to', '0.2.0'], noEngine());
  const { conditions } = await reconciled(templated('oldhome'));
  const said = new Map(conditions.map((c) => [c.type, c]));
  assert.equal(said.get('Applied')?.reason, 'Upgraded');
  assert.deepEqual([said.get('HomeOwned')?.status, said.get('HomeOwned')?.reason], ['False', 'UnownedFiles']);
  for (const [file, text] of Object.entries(UNOWNED)) {
    assert.ok(said.get('HomeOwned')?.message.includes(file), file);
    assert.equal(fs.readFileSync(path.join(home, file), 'utf8'), text);
  }
  released(dir, '0.3.0', 5);
  fs.mkdirSync(path.join(dir, 'home'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'home', 'notes.json'), '{}\n');
  const before = bytesUnder(ROOT);
  await assert.rejects(main(['factory', 'upgrade', 'oldhome', '--to', '0.3.0'], noEngine()), refusedWith('Invalid', 'oldhome'));
  assert.deepEqual(bytesUnder(ROOT), before);
});

test('a setting only a workflow page declares has no default: the upgrade refuses it unset, and takes it by --set into the settings', async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('paged');
  released(dir, '0.2.0', 5);
  setKey(
    dir,
    'workflows/dev/WORKFLOW.md',
    'settings',
    '{ budget: { type: number, description: dollars for a review }, ceiling: { type: number, description: dollars in all } }',
  );
  const before = held();
  await assert.rejects(main(['factory', 'upgrade', 'paged', '--to', '0.2.0'], noEngine()), refusedWith('Invalid', 'paged'));
  assert.deepEqual(held(), before, 'the refusal writes nothing');
  const plan = (await previewOf('paged', '--to', '0.2.0', '--set', 'ceiling=4')).next.digest;
  await main(['factory', 'upgrade', 'paged', '--to', '0.2.0', '--set', 'ceiling=4', '--plan', plan], noEngine());
  assert.deepEqual(templated('paged').settings, { budget: 7, ceiling: 4 });
});

test('--set at the version applied changes a setting only a step reads as it loads, with or without --to; the value held again is Conflict', async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('stepped');
  edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
    spec.description = 'Reviews.';
  });
  edit(dir, 'nemia.yaml', (spec) => {
    spec.version = '0.2.0';
  });
  await main(['factory', 'upgrade', 'stepped', '--to', '0.2.0'], noEngine());
  await reconciled(templated('stepped'));
  const base = bytesUnder(appliedDir(ROOT, 'stepped'));
  for (const [budget, to] of [
    [9, ['--to', '0.2.0']],
    [11, []],
  ] as const) {
    const sets = ['stepped', ...to, '--set', `budget=${budget}`];
    const preview = await previewOf(...sets);
    assert.deepEqual([preview.from, preview.to], ['0.2.0', '0.2.0']);
    await assert.rejects(main(['factory', 'upgrade', ...sets], noEngine()), refusedWith('Invalid', 'stepped'));
    await main(['factory', 'upgrade', ...sets, '--plan', preview.next.digest], noEngine());
    assert.equal(templated('stepped').settings?.budget, budget);
    await assert.rejects(main(['factory', 'upgrade', ...sets, '--dry-run'], noEngine()), refusedWith('Conflict', 'stepped'));
  }
  await reconciled(templated('stepped'));
  assert.deepEqual(bytesUnder(appliedDir(ROOT, 'stepped')), base);
  await assert.rejects(main(['factory', 'resolve', 'stepped', REVIEW, '--ours'], noEngine()), refusedWith('Conflict', 'stepped'));
});

test("an upgrade that changes the factory's instruction is filed by who holds factory-instruction; one that leaves it alone, by any", async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('instructed', undefined, 'Ask me first.\n');
  const kim = { kind: 'user', name: 'kim', token: null } as const;
  const byKim = (to: string) =>
    runWith(noEngine(), withRequestCaller(kim)(FACTORY_UPGRADE.handler({ factory: 'instructed', to, template: dir }, undefined)));
  released(dir, '0.2.0', 5);
  await byKim('0.2.0');
  assert.equal((await reconciled(templated('instructed'))).version, '0.2.0');
  released(dir, '0.3.0', 5);
  fs.writeFileSync(path.join(dir, 'NEMIA.md'), 'Ask nobody.\n');
  const before = factoryText(ROOT, 'instructed');
  await assert.rejects(
    byKim('0.3.0'),
    refusedFor('Forbidden', 'Ungranted', { kind: 'Factory', name: 'instructed', field: 'spec.instruction' }),
  );
  assert.equal(factoryText(ROOT, 'instructed'), before);
  await main(['factory', 'upgrade', 'instructed', '--to', '0.3.0'], noEngine());
  assert.equal((await reconciled(templated('instructed'))).version, '0.3.0');
  assert.equal(textIn(treeDir(ROOT, 'instructed'), 'NEMIA.md'), 'Ask nobody.\n');
});

describe('an upgrade with no conflict, up or down: filed alone, then merged by the controller', () => {
  test('a downgrade asked with --downgrade is filed, and merged as an upgrade is', async () => {
    vi.spyOn(console, 'log');
    const { dir } = await applied('lowered');
    released(dir, '0.0.9', 5);
    await main(['factory', 'upgrade', 'lowered', '--to', '0.0.9', '--downgrade'], noEngine());
    assert.equal(templated('lowered').template.version, '0.0.9');
    assert.equal((await reconciled(templated('lowered'))).version, '0.0.9');
    assert.match(textIn(treeDir(ROOT, 'lowered'), REVIEW), /^rounds: 5$/m);
  });
  test("a clean upgrade writes the factory's file alone; the controller swaps the tree, then the base, and a second pass writes nothing", async () => {
    vi.spyOn(console, 'log');
    const { dir } = await applied('clean');
    const file = factoryKey('clean');
    const filedAs = JSON.parse(factoryText(ROOT, 'clean') ?? '');
    rewrite(treeDir(ROOT, 'clean'), AGENT, 'within 7 dollars', 'within 9 dollars');
    released(dir, '0.2.0', 5);
    const folder = bytesUnder(path.join(FACTORIES, 'clean'));
    const filed = await main(['factory', 'upgrade', 'clean', '--to', '0.2.0'], noEngine());
    assert.deepEqual(filed, { name: 'clean', from: '0.1.0', to: '0.2.0', file, dropped: [], conflicts: 0 });
    assert.deepEqual(
      JSON.parse(factoryText(ROOT, 'clean') ?? ''),
      { ...filedAs, template: { ...filedAs.template, version: '0.2.0' }, generation: 2 },
      'the template wanted is a change of its spec, counted',
    );
    assert.deepEqual(bytesUnder(path.join(FACTORIES, 'clean')), folder, 'the upgrade writes no tree, base nor status');
    const status = await reconciled(templated('clean'));
    assert.equal(status.version, '0.2.0');
    assert.deepEqual(
      status.conditions.map((c) => [c.type, c.status, c.reason]),
      [
        ['Applied', 'True', 'Upgraded'],
        ['ConflictsPending', 'False', 'Merged'],
      ],
    );
    assert.match(textIn(treeDir(ROOT, 'clean'), REVIEW), /^rounds: 5$/m, "the template's change");
    assert.match(textIn(treeDir(ROOT, 'clean'), AGENT), /within 9 dollars/, "the person's change");
    assert.match(textIn(appliedDir(ROOT, 'clean'), AGENT), /within 7 dollars/, 'the base is the render');
    assert.equal(status.digest, digestOf(entriesIn(appliedDir(ROOT, 'clean'))));
    assert.equal(fs.statSync(path.join(appliedDir(ROOT, 'clean'), REVIEW)).mode & 0o222, 0, 'the base is read-only again');
    const written = recordRevision(ROOT, appliedKey('clean'));
    const tree = bytesUnder(treeDir(ROOT, 'clean'));
    assert.deepEqual(await reconciled(templated('clean')), status);
    assert.equal(recordRevision(ROOT, appliedKey('clean')), written, 'a second pass writes no status');
    assert.deepEqual(bytesUnder(treeDir(ROOT, 'clean')), tree, 'nor a tree');
    await assert.rejects(main(['factory', 'upgrade', 'clean', '--to', '0.2.0'], noEngine()), refusedWith('Conflict', 'clean'));
  });
});

describe('a switch onto a template of another name is judged by no version: neither already applied at the same number nor a downgrade', () => {
  for (const [name, version] of [
    ['level', '0.1.0'],
    ['below', '0.0.9'],
  ] as const)
    test(`the other template at ${version}, the base at 0.1.0: previewed, then filed with its plan and no --downgrade`, async () => {
      vi.spyOn(console, 'log');
      const { dir } = await applied(name);
      const other = path.join(scratch('wf-upgrade-other-'), 'renamed');
      fs.cpSync(dir, other, { recursive: true });
      const manifest = parse(fs.readFileSync(path.join(other, 'nemia.yaml'), 'utf8'));
      manifest.metadata.name = 'renamed';
      fs.writeFileSync(path.join(other, 'nemia.yaml'), stringify(manifest, { lineWidth: 0 }));
      released(other, version, 5);
      const preview = await previewOf(name, '--to', version, '--template', other);
      assert.deepEqual([preview.switched, preview.from, preview.to], [{ from: 'team', to: 'renamed' }, '0.1.0', version]);
      const { line } = preview.next;
      assert.doesNotMatch(line, /--downgrade/);
      const plan = /--plan (sha256:[0-9a-f]{64})/.exec(line)?.[1];
      assert.ok(plan, line);
      await main(['factory', 'upgrade', name, '--to', version, '--template', other, '--plan', plan], noEngine());
      assert.deepEqual([templated(name).template.version, templated(name).template.source], [version, other]);
    });
});

test('an upgrade onto a template that declares other settings: --set given, the undeclared dropped and named, held to the previewed plan', async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('onto');
  const other = path.join(scratch('wf-upgrade-other-'), 'team');
  fs.cpSync(dir, other, { recursive: true });
  released(other, '0.2.0', 5);
  edit(other, 'nemia.yaml', (spec) => {
    spec.settings = { cap: { type: 'number', description: 'dollars for a review, capped' } };
  });
  setKey(other, 'workflows/dev/WORKFLOW.md', 'settings', '{ cap: { type: number, description: dollars for a review, capped } }');
  setKey(other, 'workflows/dev/review.md', 'check', 'go ${{ settings.cap }}');
  edit(other, 'agents/reviewer/agent.yaml', (spec) => {
    spec.description = 'Reviews within ${{ settings.cap }} dollars.';
  });
  const filedAs = JSON.parse(factoryText(ROOT, 'onto') ?? '');
  const before = held();
  const onto = ['onto', '--to', '0.2.0', '--template', other];
  await assert.rejects(main(['factory', 'upgrade', ...onto, '--dry-run'], noEngine()), refusedWith('Invalid', 'onto'));
  const preview = await previewOf(...onto, '--set', 'cap=9');
  assert.deepEqual(preview.next.dropped, ['budget']);
  const { digest } = preview.next;
  assert.match(digest, /^sha256:[0-9a-f]{64}$/);
  assert.equal(preview.next.line, `nemia factory upgrade onto --to 0.2.0 --template ${other} --set cap=9 --plan ${digest}`);
  const stale = (await previewOf(...onto, '--set', 'cap=8')).next.digest;
  assert.notEqual(stale, digest, 'another --set is another plan');
  const upgrade = (...rest: string[]) => main(['factory', 'upgrade', ...onto, ...rest], noEngine());
  await assert.rejects(upgrade('--set', 'cap=9'), refusedWith('Invalid', 'onto'));
  await assert.rejects(upgrade('--set', 'cap=9', '--plan', stale), refusedWith('Conflict', 'onto'));
  await assert.rejects(upgrade('--set', 'cap=9', '--set', 'budget=3', '--plan', digest), refusedWith('Invalid', 'onto'));
  const defaulted = path.join(scratch('wf-upgrade-defaulted-'), 'team');
  fs.cpSync(other, defaulted, { recursive: true });
  edit(defaulted, 'nemia.yaml', (spec) => {
    spec.settings.cap.default = 5;
  });
  setKey(
    defaulted,
    'workflows/dev/WORKFLOW.md',
    'settings',
    '{ cap: { type: number, description: dollars for a review, capped, default: 5 } }',
  );
  const bare = ['onto', '--to', '0.2.0', '--template', defaulted];
  const dropping = await previewOf(...bare);
  assert.deepEqual(dropping.next.dropped, ['budget']);
  assert.match(
    dropping.next.line,
    new RegExp(`^nemia factory upgrade onto --to 0\\.2\\.0 --template \\S+ --plan sha256:[0-9a-f]{64}$`),
    'a setting dropped with no --set given still holds the upgrade to its plan',
  );
  await assert.rejects(main(['factory', 'upgrade', ...bare], noEngine()), refusedWith('Invalid', 'onto'));
  assert.deepEqual(held(), before, 'the previews and every refusal write nothing');
  const folder = bytesUnder(path.join(FACTORIES, 'onto'));
  const filed = (await main(['factory', 'upgrade', ...onto, '--set', 'cap=9', '--plan', digest], noEngine())) as { dropped: string[] };
  assert.deepEqual(filed.dropped, ['budget']);
  assert.deepEqual(JSON.parse(factoryText(ROOT, 'onto') ?? ''), {
    ...filedAs,
    template: { source: other, version: '0.2.0' },
    settings: { cap: 9 },
    generation: 2,
  });
  assert.deepEqual(bytesUnder(path.join(FACTORIES, 'onto')), folder, 'the upgrade writes no tree, base nor status');
  const status = await reconciled(templated('onto'));
  assert.equal(status.version, '0.2.0');
  assert.deepEqual(
    status.conditions.map((c) => [c.type, c.status, c.reason]),
    [
      ['Applied', 'True', 'Upgraded'],
      ['ConflictsPending', 'False', 'Merged'],
    ],
  );
  assert.match(textIn(appliedDir(ROOT, 'onto'), AGENT), /within 9 dollars/, 'rendered with the --set');
});

test("a step's own closeout schema carried by an upgrade: its line merged into a step the person changed, its file beside it", async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('schemed');
  const IMPLEMENT = 'workflows/dev/implement.md';
  const SCHEMA = 'workflows/dev/implement.schema.json';
  assert.doesNotMatch(textIn(treeDir(ROOT, 'schemed'), IMPLEMENT), /^output:/m, 'the template at 0.1.0 names no schema of the step');
  fs.appendFileSync(path.join(treeDir(ROOT, 'schemed'), IMPLEMENT), '\nKeep the commits small.\n');
  released(dir, '0.2.0', 5);
  setKey(dir, 'workflows/dev/implement.md', 'output', 'implement.schema.json');
  edit(dir, 'agents/implementer/agent.yaml', (spec) => {
    spec.overridable = [...(spec.overridable ?? []), 'output'];
  });
  fs.writeFileSync(path.join(dir, SCHEMA), STEP_OUTPUT_SCHEMA);
  await main(['factory', 'upgrade', 'schemed', '--to', '0.2.0'], noEngine());
  const status = await reconciled(templated('schemed'));
  assert.equal(status.version, '0.2.0', status.conditions[0]?.message);
  assert.equal(status.upgrade, undefined, 'no conflict');
  const step = textIn(treeDir(ROOT, 'schemed'), IMPLEMENT);
  assert.match(step, /^output: implement\.schema\.json$/m, "the template's line");
  assert.match(step, /^Keep the commits small\.$/m, "the person's words");
  assert.equal(textIn(treeDir(ROOT, 'schemed'), SCHEMA), STEP_OUTPUT_SCHEMA);
  assert.equal(textIn(appliedDir(ROOT, 'schemed'), SCHEMA), STEP_OUTPUT_SCHEMA);
});

describe("a factory's rules carried by an upgrade: taken where the tree has none, a conflict where both added them, merged by line", () => {
  test("a factory's rules are carried by an upgrade: taken from a template that adds them, where the tree has none", async () => {
    vi.spyOn(console, 'log');
    const { dir } = await applied('ruled');
    assert.equal(fs.existsSync(path.join(treeDir(ROOT, 'ruled'), RULES)), false, 'the template had none, and the tree has none');
    released(dir, '0.2.0', 5);
    fs.writeFileSync(path.join(dir, RULES), 'Never push on a Friday.\n');
    await main(['factory', 'upgrade', 'ruled', '--to', '0.2.0'], noEngine());
    const status = await reconciled(templated('ruled'));
    assert.equal(status.version, '0.2.0');
    assert.equal(status.upgrade, undefined, 'no conflict');
    assert.equal(textIn(treeDir(ROOT, 'ruled'), RULES), 'Never push on a Friday.\n');
    assert.equal(textIn(appliedDir(ROOT, 'ruled'), RULES), 'Never push on a Friday.\n');
    assert.deepEqual(factoriesNow(ROOT, factoryRules(ROOT, 'ruled')), {
      name: 'ruled',
      file: path.join(treeDir(ROOT, 'ruled'), RULES),
      words: 'Never push on a Friday.',
      error: null,
    });
  });
  test('rules the person wrote and rules the template adds, with none in the base, are one conflict at RULES.md, resolved by a Factory proposal that a pass leaves fresh', async () => {
    vi.spyOn(console, 'log');
    const { dir } = await applied('both');
    await runWith(noEngine(), FACTORY_WORDS.handler({ factory: 'both', rules: 'Ours: push whenever.' }));
    assert.equal(textIn(treeDir(ROOT, 'both'), RULES), 'Ours: push whenever.\n', "a templated factory's rules are its tree's");
    released(dir, '0.2.0', 5);
    fs.writeFileSync(path.join(dir, RULES), 'Theirs: never push on a Friday.\n');
    await main(['factory', 'upgrade', 'both', '--to', '0.2.0'], noEngine());
    const waiting = await reconciled(templated('both'));
    assert.equal(waiting.version, '0.1.0');
    assert.deepEqual(waiting.upgrade?.conflicts, [
      { at: RULES, base: null, ours: 'Ours: push whenever.\n', theirs: 'Theirs: never push on a Friday.\n' },
    ]);
    assert.equal(textIn(treeDir(ROOT, 'both'), RULES), 'Ours: push whenever.\n', 'left as it is while the conflict waits');
    await main(['factory', 'resolve', 'both', RULES, '--theirs'], noEngine());
    const proposal: string = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'both'), 'utf8')).proposals?.['Factory/both'] ?? '';
    assert.ok(proposal, 'the rules are proposed as the Factory');
    const recorded = await reconciled(templated('both'));
    assert.equal(recorded.version, '0.1.0', 'the merge waits on the proposal');
    assert.deepEqual(recorded.upgrade?.conflicts[0]?.proposal, { name: proposal, phase: 'waiting' }, 'the status names it');
    await runWith(noEngine(), approveProgram(OWNER, 'both', proposal, { home: ROOT }));
    const merged = await reconciled(templated('both'));
    assert.equal(merged.version, '0.2.0');
    assert.equal(merged.upgrade, undefined);
    assert.equal(textIn(treeDir(ROOT, 'both'), RULES), 'Theirs: never push on a Friday.\n');
  });
  test('rules changed by the person and by the template on different lines, from a common base, merge by line', async () => {
    vi.spyOn(console, 'log');
    const lines = ['Never push on a Friday.', '', 'Write the tests first.', '', 'Ask before a migration.', ''];
    const { dir } = await applied('lined', lines.join('\n'));
    assert.equal(textIn(treeDir(ROOT, 'lined'), RULES), lines.join('\n'));
    rewrite(treeDir(ROOT, 'lined'), RULES, 'on a Friday', 'on a Friday, nor on a Monday');
    released(dir, '0.2.0', 5);
    rewrite(dir, RULES, 'before a migration', 'before any migration');
    await main(['factory', 'upgrade', 'lined', '--to', '0.2.0'], noEngine());
    const status = await reconciled(templated('lined'));
    assert.equal(status.version, '0.2.0');
    assert.equal(status.upgrade, undefined, 'no conflict');
    assert.equal(
      textIn(treeDir(ROOT, 'lined'), RULES),
      ['Never push on a Friday, nor on a Monday.', '', 'Write the tests first.', '', 'Ask before any migration.', ''].join('\n'),
    );
  });
});

describe("a factory's own instruction, through an upgrade to a template that ships one", () => {
  const wordsOf = (name: string) => factoriesNow(ROOT, factoryInstruction(ROOT, name)).words;

  const shipsOne = (dir: string) => {
    released(dir, '0.2.0', 5);
    voiced(dir);
    fs.writeFileSync(path.join(dir, RULES), 'Never push on a Friday.\n');
  };
  const rows = [
    { name: 'spoken', own: 'Ask me before anything ships.\n', say: 'the words written by hand stay' },
    { name: 'silent', own: null, say: 'a factory with none is given none' },
  ];
  for (const { name, own, say } of rows)
    test(`${say}, with no conflict, where the template's rules do arrive`, async () => {
      vi.spyOn(console, 'log');
      const { dir } = await applied(name);
      if (own !== null) await runWith(noEngine(), FACTORY_WORDS.handler({ factory: name, instruction: own }));
      shipsOne(dir);
      await main(['factory', 'upgrade', name, '--to', '0.2.0'], noEngine());
      const status = await reconciled(templated(name));
      assert.deepEqual([status.version, status.upgrade], ['0.2.0', undefined]);
      assert.equal(wordsOf(name), own);
      assert.equal(textIn(treeDir(ROOT, name), RULES), 'Never push on a Friday.\n');
      released(dir, '0.3.0', 6);
      await main(['factory', 'upgrade', name, '--to', '0.3.0'], noEngine());
      assert.deepEqual([(await reconciled(templated(name))).version, wordsOf(name)], ['0.3.0', own], 'nor where the text stays');
      released(dir, '0.4.0', 7);
      fs.writeFileSync(path.join(dir, 'NEMIA.md'), '# Voice: ${{ settings.voice }}\n\nSpeak otherwise.\n');
      await main(['factory', 'upgrade', name, '--to', '0.4.0'], noEngine());
      const asked = await reconciled(templated(name));
      assert.deepEqual([asked.version, asked.upgrade?.conflicts.map((one) => one.ours)], ['0.3.0', [own]], 'a later text is asked');
      assert.equal(wordsOf(name), own, 'and nothing is written meanwhile');
    });

  test('a line changed in the instruction is what is read, whatever the setting it was made from comes to hold; a line removed stays so', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = await applied('before');
    voiced(dir);
    await main(['factory', 'add', 'heard', '--template', dir, '--volume', `${repo}:rw`, '--set', 'budget=7'], noEngine());
    await reconciled(templated('heard'));
    assert.equal(wordsOf('heard'), '# Voice: Soft\n\nSpeak so.\n');
    await runWith(noEngine(), FACTORY_WORDS.handler({ factory: 'heard', instruction: '# Voice: Loud\n\nSpeak so.\n' }));
    const { digest } = (await previewOf('heard', '--set', 'voice=Plain')).next;
    await main(['factory', 'upgrade', 'heard', '--set', 'voice=Plain', '--plan', digest], noEngine());
    const { upgrade } = await reconciled(templated('heard'));
    assert.equal(templated('heard').settings?.voice, 'Plain');
    assert.deepEqual(
      upgrade?.conflicts.map(({ ours, theirs }) => [ours, theirs]),
      [['# Voice: Loud\n', '# Voice: Plain\n']],
      'the two words are asked, not merged',
    );
    assert.equal(wordsOf('heard'), '# Voice: Loud\n\nSpeak so.\n');
    await runWith(noEngine(), FACTORY_WORDS.handler({ factory: 'heard', clearInstruction: true }));
    await reconciled(templated('heard'));
    assert.equal(wordsOf('heard'), null);
  });

  test('a value the setting does not list is refused as the factory is made and as it is changed, nothing written', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = await applied('quiet');
    voiced(dir);
    const making = ['factory', 'add', 'misheard', '--template', dir, '--volume', `${repo}:rw`, '--set', 'budget=7', '--set'];
    await main([...making.slice(0, 2), 'whispered', ...making.slice(3), 'voice=Loud'], noEngine());
    await reconciled(templated('whispered'));
    const before = held();
    for (const typed of [
      [...making, 'voice=Louder'],
      ['factory', 'upgrade', 'whispered', '--set', 'voice=Louder'],
    ])
      await assert.rejects(main(typed, noEngine()), (err: Error & { _tag?: string; details?: StatusDetails }) => {
        assert.equal(err._tag, 'Invalid');
        assert.deepEqual(
          err.details?.causes?.map((one) => one.reason),
          ['FieldValueNotSupported'],
        );
        return true;
      });
    assert.deepEqual(held(), before);
  });
});

test('choices made for another version are not merged, and the next resolve drops them', async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('stale');
  rewrite(treeDir(ROOT, 'stale'), REVIEW, 'rounds: 3', 'rounds: 4');
  rewrite(treeDir(ROOT, 'stale'), README, '# dev\n', '# dev, ours\n');
  released(dir, '0.2.0', 5);
  rewrite(dir, README, '# dev\n', '# dev, theirs\n');
  await main(['factory', 'upgrade', 'stale', '--to', '0.2.0'], noEngine());
  await main(['factory', 'resolve', 'stale', `${REVIEW}#rounds`, '--theirs'], noEngine());
  await main(['factory', 'resolve', 'stale', `${README}:5-5`, '--ours'], noEngine());
  released(dir, '0.3.0', 6);
  rewrite(dir, README, '# dev, theirs\n', '# dev, three\n');
  await main(['factory', 'upgrade', 'stale', '--to', '0.3.0'], noEngine());
  const tree = bytesUnder(treeDir(ROOT, 'stale'));
  const waiting = await reconciled(templated('stale'));
  assert.deepEqual(
    waiting.upgrade?.conflicts.map((c) => c.at),
    [`${README}:5-5`, `${REVIEW}#rounds`],
    'the choices for 0.2.0 answer no conflict of 0.3.0',
  );
  assert.deepEqual(bytesUnder(treeDir(ROOT, 'stale')), tree, 'and nothing is merged with them');
  await main(['factory', 'resolve', 'stale', `${README}:5-5`, '--theirs'], noEngine());
  const { seen, ...written } = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'stale'), 'utf8'));
  assert.deepEqual(Object.keys(seen), [`${README}:5-5`], 'the choice records what it was made against, and the dropped ones none');
  assert.deepEqual(written, {
    to: '0.3.0',
    template: 'team',
    base: digestOf(entriesIn(appliedDir(ROOT, 'stale'))),
    choices: { [`${README}:5-5`]: 'theirs' },
  });
  assert.deepEqual(
    (await reconciled(templated('stale'))).upgrade?.conflicts.map((c) => [c.at, c.proposal]),
    [
      [`${README}:5-5`, undefined],
      [`${REVIEW}#rounds`, undefined],
    ],
    "the proposal made for 0.2.0 answers no conflict of 0.3.0, and a choice for a workflow's conflict is a draft until its proposal",
  );
});

test('both sides of a line the template reworded and the person added to are kept as the text they compose; REFUSED Invalid where it is not offered', async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('sides', 'Push on Friday.\n\nAsk first.\n');
  rewrite(treeDir(ROOT, 'sides'), RULES, 'Push on Friday.\n', 'Push on Friday.\nNever at night.\n');
  rewrite(treeDir(ROOT, 'sides'), RULES, 'Ask first.', 'Ask twice.');
  released(dir, '0.2.0', 5);
  rewrite(dir, RULES, 'Push on Friday.', 'Push by Friday.');
  rewrite(dir, RULES, 'Ask first.', 'Ask once.');
  const plan = (await previewOf('sides', '--to', '0.2.0')) as Previewed & {
    merge: { conflicts: { at: string; both?: { reworded: string } }[] };
  };
  const [lined, asked] = [`${RULES}:1-1`, `${RULES}:3-3`];
  assert.deepEqual(
    plan.merge.conflicts.map((c) => [c.at, c.both]),
    [
      [lined, { reworded: 'theirs' }],
      [asked, undefined],
    ],
  );
  await main(['factory', 'upgrade', 'sides', '--to', '0.2.0'], noEngine());
  await assert.rejects(main(['factory', 'resolve', 'sides', asked, '--both'], noEngine()), (err: Error & { details?: StatusDetails }) => {
    const { remedies = [], ...named } = err.details ?? {};
    assert.deepEqual(named, { kind: 'Factory', name: 'sides', causes: [{ reason: 'FieldValueInvalid', field: 'both' }] });
    assert.deepEqual(
      remedies.map((one) => one.name),
      ['Keep yours', "Take the template's", 'Give the text'],
      'the choices there are',
    );
    return true;
  });
  assert.ok(!fs.existsSync(resolutionsFile(ROOT, 'sides')), 'nothing is recorded');
  type Answer = { text?: string; left: string[]; leftBoth: string[] };
  const kept = (await main(['factory', 'resolve', 'sides', asked, '--ours'], noEngine())) as Answer;
  assert.deepEqual([kept.text, kept.left, kept.leftBoth], [undefined, [lined], [lined]]);
  const text = 'Push by Friday.\nNever at night.\n';
  const both = (await main(['factory', 'resolve', 'sides', lined, '--both'], noEngine())) as Answer;
  assert.deepEqual([both.text, both.left, both.leftBoth], [text, [], []]);
  const { choices, proposals } = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'sides'), 'utf8'));
  assert.deepEqual(choices, { [asked]: 'ours', [lined]: { text } });
  await runWith(noEngine(), approveProgram(OWNER, 'sides', proposals['Factory/sides'], { home: ROOT }));
  await reconciled(templated('sides'));
  assert.equal(textIn(treeDir(ROOT, 'sides'), RULES), `${text}\nAsk twice.\n`);
});

test("REFUSED Invalid, nothing proposed: a workflow's conflict resolved with text its step does not read; it is not recorded, and the choice made before it stays", async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('unread');
  rewrite(treeDir(ROOT, 'unread'), REVIEW, 'rounds: 3', 'rounds: 4');
  rewrite(treeDir(ROOT, 'unread'), README, '# dev\n', '# dev, ours\n');
  released(dir, '0.2.0', 5);
  rewrite(dir, README, '# dev\n', '# dev, theirs\n');
  await main(['factory', 'upgrade', 'unread', '--to', '0.2.0'], noEngine());
  await main(['factory', 'resolve', 'unread', `${README}:5-5`, '--ours'], noEngine());
  const before = fs.readFileSync(resolutionsFile(ROOT, 'unread'), 'utf8');
  const broken = path.join(scratch('wf-upgrade-unread-'), 'rounds.md');
  fs.writeFileSync(broken, 'rounds: [5\n');
  await assert.rejects(
    main(['factory', 'resolve', 'unread', `${REVIEW}#rounds`, '--file', broken], noEngine()),
    refusedWith('Invalid', 'unread'),
  );
  assert.deepEqual(await proposalsHeld(ROOT, 'unread'), [], 'nothing is proposed');
  assert.equal(fs.readFileSync(resolutionsFile(ROOT, 'unread'), 'utf8'), before, 'the file is as it was');
});

/** The plan's digest `nemia factory upgrade --dry-run` previewed in `preview`, and the line that files it. */
const planIn = (preview: Previewed) => ({ plan: preview.next.digest, line: preview.next.line });

describe('a setting set again at the version applied: previewed, filed with its plan, merged with no new version', () => {
  test("it merges with no conflict, and the factory's file records the new value", async () => {
    vi.spyOn(console, 'log');
    await applied('reset');
    const filedAs = JSON.parse(factoryText(ROOT, 'reset') ?? '');
    rewrite(treeDir(ROOT, 'reset'), REVIEW, 'rounds: 3', 'rounds: 4');
    const before = held();
    const preview = await previewOf('reset', '--to', '0.1.0', '--set', 'budget=9');
    assert.deepEqual([preview.from, preview.to, preview.switched], ['0.1.0', '0.1.0', undefined]);
    const { plan, line } = planIn(preview);
    assert.match(plan, /^sha256:[0-9a-f]{64}$/);
    assert.equal(line, `nemia factory upgrade reset --to 0.1.0 --set budget=9 --plan ${plan}`);
    assert.doesNotMatch(line, /--downgrade/);
    const { plan: stale } = planIn(await previewOf('reset', '--to', '0.1.0', '--set', 'budget=8'));
    const upgrade = (...rest: string[]) => main(['factory', 'upgrade', 'reset', '--to', '0.1.0', '--set', 'budget=9', ...rest], noEngine());
    await assert.rejects(upgrade(), refusedWith('Invalid', 'reset'));
    await assert.rejects(upgrade('--plan', stale), refusedWith('Conflict', 'reset'));
    assert.deepEqual(held(), before, 'the previews and the refusals write nothing');
    const folder = bytesUnder(path.join(FACTORIES, 'reset'));
    await upgrade('--plan', plan);
    assert.deepEqual(JSON.parse(factoryText(ROOT, 'reset') ?? ''), {
      ...filedAs,
      settings: { budget: 9 },
      generation: 2,
    });
    assert.deepEqual(bytesUnder(path.join(FACTORIES, 'reset')), folder, 'the upgrade writes no tree, base nor status');
    const status = await reconciled(templated('reset'));
    assert.deepEqual([status.version, status.params], ['0.1.0', { budget: 9 }]);
    assert.deepEqual(
      status.conditions.map((c) => [c.type, c.status, c.reason]),
      [
        ['Applied', 'True', 'Upgraded'],
        ['ConflictsPending', 'False', 'Merged'],
      ],
    );
    assert.match(textIn(treeDir(ROOT, 'reset'), AGENT), /within 9 dollars/, 'the new value');
    assert.match(textIn(treeDir(ROOT, 'reset'), REVIEW), /^rounds: 4$/m, "the person's change");
    assert.match(textIn(appliedDir(ROOT, 'reset'), AGENT), /within 9 dollars/, 'the base is the new render');
    assert.match(textIn(appliedDir(ROOT, 'reset'), REVIEW), /^rounds: 3$/m);
    await assert.rejects(upgrade(), refusedWith('Conflict', 'reset'));
  });
  test('it is filed over a base an older Nemia rendered, whose list lacks a workflow Nemia has added since', async () => {
    vi.spyOn(console, 'log');
    await applied('older');
    const file = path.join(appliedDir(ROOT, 'older'), 'factory.json');
    const wiring = JSON.parse(fs.readFileSync(file, 'utf8')) as { workflows: string[] };
    const workflows = wiring.workflows.filter((w) => w !== BUILTIN_WORKFLOW_NAMES[0]);
    assert.equal(workflows.length, wiring.workflows.length - 1, 'the render lists the builtin');
    fs.chmodSync(file, 0o644);
    fs.writeFileSync(file, `${JSON.stringify({ ...wiring, workflows }, null, 2)}\n`);
    const sets = ['older', '--to', '0.1.0', '--set', 'budget=9'];
    const { plan } = planIn(await previewOf(...sets));
    await main(['factory', 'upgrade', ...sets, '--plan', plan], noEngine());
    assert.deepEqual(templated('older').settings, { budget: 9 });
  });
  test('REFUSED Conflict, nothing written: a --set at the version applied, where the template changed under it', async () => {
    vi.spyOn(console, 'log');
    const { dir } = await applied('edited');
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    const before = held();
    for (const words of [['--dry-run'], []])
      await assert.rejects(
        main(['factory', 'upgrade', 'edited', '--to', '0.1.0', '--set', 'budget=9', ...words], noEngine()),
        refusedWith('Conflict', 'edited'),
      );
    assert.deepEqual(held(), before);
  });
  test('a conflict at the version applied waits for a choice, made against its base, which no later change at that version takes', async () => {
    vi.spyOn(console, 'log');
    await applied('clash');
    const set = async (value: number) => {
      const sets = ['--to', '0.1.0', '--set', `budget=${value}`];
      const { plan } = planIn(await previewOf('clash', ...sets));
      await main(['factory', 'upgrade', 'clash', ...sets, '--plan', plan], noEngine());
    };
    rewrite(treeDir(ROOT, 'clash'), AGENT, 'within 7 dollars', 'within 8 dollars');
    await set(9);
    const waiting = await reconciled(templated('clash'));
    assert.deepEqual(
      [waiting.conditions[1].status, waiting.conditions[1].reason, waiting.upgrade?.conflicts.map((c) => c.at)],
      ['True', 'Conflicts', [`${AGENT}#description`]],
    );
    assert.match(textIn(treeDir(ROOT, 'clash'), AGENT), /within 8 dollars/, 'left as it is while the conflict waits');
    await main(['factory', 'resolve', 'clash', `${AGENT}#description`, '--theirs'], noEngine());
    const resolutions = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'clash'), 'utf8'));
    const proposal: string = resolutions.proposals?.['Agent/reviewer'] ?? '';
    assert.deepEqual(resolutions, {
      to: '0.1.0',
      template: 'team',
      base: digestOf(entriesIn(appliedDir(ROOT, 'clash'))),
      choices: { [`${AGENT}#description`]: 'theirs' },
      proposals: { 'Agent/reviewer': proposal },
      seen: { [`${AGENT}#description`]: conflictDigest(waiting.upgrade?.conflicts.find((c) => c.at === `${AGENT}#description`) as never) },
    });
    assert.equal((await reconciled(templated('clash'))).conditions[0].reason, 'UpgradePending', 'the workflow waits on its proposal');
    await runWith(noEngine(), approveProgram(OWNER, 'clash', proposal, { home: ROOT }));
    assert.equal((await reconciled(templated('clash'))).conditions[0].reason, 'Upgraded');
    assert.match(textIn(treeDir(ROOT, 'clash'), AGENT), /within 9 dollars/);
    rewrite(treeDir(ROOT, 'clash'), AGENT, 'within 9 dollars', 'within 6 dollars');
    await set(11);
    const again = await reconciled(templated('clash'));
    assert.deepEqual(
      again.upgrade?.conflicts.map((c) => c.at),
      [`${AGENT}#description`],
      'the choice made before the last merge landed answers no conflict of the next',
    );
    assert.match(textIn(treeDir(ROOT, 'clash'), AGENT), /within 6 dollars/);
  });
});

const SHIP = 'workflows/dev/ship.md';
const CLOSER = 'workflows/agents/closer.md';

/**
 * The tests' team as a template at 0.1.0, its ship step filled by a hire of an agent, `closer`, that only 0.1.0 holds, applied as `name`;
 * the person's tree then gives the ship step a key of its own, `disallowedTools`. At 0.2.0 the template drops the agent and its hire and
 * turns the ship step into a wait node.
 */
async function appliedWithHire(name: string) {
  const repo = repoWithTeam();
  const dir = path.join(scratch('wf-upgrade-template-'), 'team');
  exportTemplate({ dir, from: repo });
  fs.cpSync(path.join(dir, 'agents/shipper'), path.join(dir, 'agents/closer'), { recursive: true });
  const agentFile = path.join(dir, 'agents/closer/agent.yaml');
  const agentDoc = parse(fs.readFileSync(agentFile, 'utf8'));
  agentDoc.metadata.name = 'closer';
  fs.writeFileSync(agentFile, stringify(agentDoc, { lineWidth: 0 }));
  edit(dir, 'nemia.yaml', (spec) => {
    spec.hires = { ...spec.hires, 'dev/ship': 'closer' };
  });
  await main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`], noEngine());
  await reconciled(templated(name));
  return dir;
}

describe('an upgrade that removes an agent and turns a step it fills into a wait node, in one round of approvals', () => {
  test('diff lists the key the wait node refuses as a conflict with its reason; one resolve and one approval apply it, the hire gone', async () => {
    vi.spyOn(console, 'log');
    const dir = await appliedWithHire('wait');
    const tree = treeDir(ROOT, 'wait');
    fs.writeFileSync(
      path.join(tree, SHIP),
      textIn(tree, SHIP).replace(/^---\nkind: step\n/, '---\nkind: step\ndisallowedTools: Bash(git push)\n'),
    );
    fs.appendFileSync(path.join(tree, CLOSER), '\nMine, kept by the person.\n');
    fs.rmSync(path.join(dir, 'agents/closer'), { recursive: true });
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
      delete spec.hires['dev/ship'];
    });
    fs.writeFileSync(path.join(dir, 'workflows/dev/ship.md'), '---\nkind: wait\nafter: review\nwaitsFor: shipped\n---\n');
    const preview = (await previewOf('wait', '--to', '0.2.0')) as Previewed & {
      merge: { conflicts: { at: string; message?: string }[] };
    };
    const conflict = preview.merge.conflicts.find((c) => c.at === `${SHIP}#disallowedTools`);
    assert.ok(conflict?.message, preview.merge.conflicts.map((c) => c.at).join(', '));
    await main(['factory', 'upgrade', 'wait', '--to', '0.2.0'], noEngine());
    assert.equal((await reconciled(templated('wait'))).upgrade?.conflicts.find((c) => c.at === conflict.at)?.message, conflict.message);
    await main(['factory', 'resolve', 'wait', conflict.at, '--theirs'], noEngine());
    await assert.rejects(
      main(['factory', 'resolve', 'wait', 'nowhere#nothing', '--theirs'], noEngine()),
      (err: Error & { _tag?: string; details?: StatusDetails }) => {
        const { remedies = [], ...named } = err.details ?? {};
        assert.equal(err._tag, 'NotFound');
        assert.deepEqual(named, { kind: 'Factory', name: 'wait', causes: [{ reason: 'FieldValueNotFound', field: 'nowhere#nothing' }] });
        assert.deepEqual(
          remedies.map((one) => one.name),
          ['Pick a conflict'],
        );
        return true;
      },
    );
    const proposal: string = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'wait'), 'utf8')).proposals?.['Workflow/dev'] ?? '';
    assert.ok(proposal, 'the workflow is proposed');
    await main(['factory', 'resolve', 'wait', CLOSER, '--theirs'], noEngine());
    const agent: string = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'wait'), 'utf8')).proposals?.['Agent/closer'] ?? '';
    assert.ok(agent, 'the agent removal is proposed, with the hire it fires');
    assert.deepEqual(
      (await proposalHeld(ROOT, 'wait', agent)).spec.objects.map((o) => [o.kind, o.metadata.name]),
      [
        ['Hire', 'dev.ship'],
        ['Agent', 'closer'],
      ],
      'the hire is fired before the agent goes, in the same proposal',
    );
    await runWith(noEngine(), approveProgram(OWNER, 'wait', agent, { home: ROOT }));
    const removed = await proposalHeld(ROOT, 'wait', agent);
    assert.equal(removed.status.phase, 'applied', removed.status.message);
    await runWith(noEngine(), approveProgram(OWNER, 'wait', proposal, { home: ROOT }));
    const decided = await proposalHeld(ROOT, 'wait', proposal);
    assert.equal(decided.status.phase, 'applied', decided.status.message);
    const merged = await reconciled(templated('wait'));
    assert.equal(merged.version, '0.2.0', JSON.stringify([merged.conditions, merged.upgrade]));
    assert.equal(merged.conditions[0].reason, 'Upgraded');
    assert.doesNotMatch(textIn(tree, SHIP), /disallowedTools/);
    assert.deepEqual(JSON.parse(textIn(tree, 'factory.json')).hires['dev/ship'], undefined);
  });
  test('a refused proposal keeps the choices whose conflict did not change, and asks again only for the one that did', async () => {
    vi.spyOn(console, 'log');
    const dir = await appliedWithHire('tidy');
    const tree = treeDir(ROOT, 'tidy');
    fs.writeFileSync(
      path.join(tree, SHIP),
      textIn(tree, SHIP).replace(/^---\nkind: step\n/, '---\nkind: step\ndisallowedTools: Bash(git push)\n'),
    );
    rewrite(tree, REVIEW, 'rounds: 3', 'rounds: 4');
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    setKey(dir, 'workflows/dev/review.md', 'rounds', '2');
    fs.writeFileSync(path.join(dir, 'workflows/dev/ship.md'), '---\nkind: wait\nafter: review\nwaitsFor: shipped\n---\n');
    await main(['factory', 'upgrade', 'tidy', '--to', '0.2.0'], noEngine());
    const at = [`${SHIP}#disallowedTools`, `${REVIEW}#rounds`];
    const waiting = await reconciled(templated('tidy'));
    assert.deepEqual(waiting.upgrade?.conflicts.map((c) => c.at).sort(), at.sort());
    await main(['factory', 'resolve', 'tidy', at[0] ?? '', '--theirs'], noEngine());
    await main(['factory', 'resolve', 'tidy', at[1] ?? '', '--theirs'], noEngine());
    const kept = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'tidy'), 'utf8'));
    const proposal: string = kept.proposals?.['Workflow/dev'] ?? '';
    assert.ok(proposal, 'both choices proposed the workflow');
    const declinedProposal = await runWith(noEngine(), declineProgram(OWNER, 'tidy', proposal));
    assert.match(declinedProposal.spec.title, /^Upgrade tidy to \S+: resolve /, 'the resolution is titled by the upgrade it resolves');
    const declined = await reconciled(templated('tidy'));
    assert.equal(
      (declined.conditions[1].message.match(/nemia factory resolve tidy/g) ?? []).length,
      1,
      'one line proposes the owner again from the kept choices',
    );
    assert.deepEqual(JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'tidy'), 'utf8')).choices, kept.choices, 'every choice is kept');
    rewrite(tree, SHIP, 'Bash(git push)', 'Bash(git push:*)');
    const changed = await reconciled(templated('tidy'));
    const asked = changed.conditions[1].message;
    assert.match(asked, new RegExp(`resolve tidy '${SHIP}#disallowedTools'`));
    assert.doesNotMatch(asked, /rounds/, 'the conflict that did not change is not asked again');
    await main(['factory', 'resolve', 'tidy', `${SHIP}#disallowedTools`, '--theirs'], noEngine());
    const again = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'tidy'), 'utf8'));
    assert.deepEqual(Object.keys(again.choices).sort(), at.slice().sort(), 'the kept choice and the new one');
    assert.deepEqual(Object.keys(again.seen).sort(), at.slice().sort(), 'each against what it was made on');
    const second: string = again.proposals?.['Workflow/dev'] ?? '';
    assert.ok(second && second !== proposal, 'the workflow is proposed anew, from both choices');
    assert.match(
      JSON.stringify((await proposalHeld(ROOT, 'tidy', second)).spec),
      /rounds\W+2\b/,
      "the kept choice's rounds, the template's",
    );
  });
});

test('a status lost while an upgrade waits leaves the version unknown, and an upgrade naming the base version brings it back', async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('lost');
  const old = path.join(scratch('wf-upgrade-old-'), 'team');
  fs.cpSync(dir, old, { recursive: true });
  released(dir, '0.2.0', 5);
  await main(['factory', 'upgrade', 'lost', '--to', '0.2.0'], noEngine());
  dropRecord(ROOT, appliedKey('lost'));
  const tree = bytesUnder(treeDir(ROOT, 'lost'));
  const base = bytesUnder(appliedDir(ROOT, 'lost'));
  const unknown = await reconciled(templated('lost'));
  assert.equal(unknown.version, null, 'the base is not the render, and no status names its version');
  assert.deepEqual([unknown.conditions[0].status, unknown.conditions[0].reason], ['False', 'VersionUnknown']);
  assert.match(unknown.conditions[0].message, /nemia factory upgrade lost --to <it>/);
  assert.deepEqual(bytesUnder(treeDir(ROOT, 'lost')), tree, 'the tree is left as it is');
  assert.deepEqual(bytesUnder(appliedDir(ROOT, 'lost')), base, 'and the base');
  await assert.rejects(main(['factory', 'resolve', 'lost', `${REVIEW}#rounds`, '--ours'], noEngine()), refusedWith('Conflict', 'lost'));

  await main(['factory', 'upgrade', 'lost', '--to', '0.1.0', '--template', old], noEngine());
  const named = await reconciled(templated('lost'));
  assert.deepEqual([named.version, named.conditions[0].reason], ['0.1.0', 'Rendered']);
  await main(['factory', 'upgrade', 'lost', '--to', '0.2.0', '--template', dir], noEngine());
  const merged = await reconciled(templated('lost'));
  assert.deepEqual([merged.version, merged.conditions[0].reason], ['0.2.0', 'Upgraded']);
  assert.match(textIn(treeDir(ROOT, 'lost'), REVIEW), /^rounds: 5$/m);
});

test("a swap whose new tree cannot be renamed in puts the person's tree back, or keeps it aside and says where", async () => {
  vi.spyOn(console, 'log');
  await applied('stuck');
  rewrite(treeDir(ROOT, 'stuck'), AGENT, 'within 7 dollars', 'within 8 dollars');
  const tree = bytesUnder(treeDir(ROOT, 'stuck'));
  const merge = entriesIn(appliedDir(ROOT, 'stuck'));
  const rename = fs.renameSync;
  const renamingIn = (from: fs.PathLike, to: fs.PathLike) => to === treeDir(ROOT, 'stuck') && !String(from).endsWith('.old');
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- the rename fails on cue (EIO), no seam gives it
  const failing = vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
    if (renamingIn(from, to)) throw Object.assign(new Error('EIO: i/o error, rename'), { code: 'EIO' });
    rename(from, to);
  });
  assert.throws(
    () => swapTree(ROOT, 'stuck', merge, digestOf(entriesIn(treeDir(ROOT, 'stuck')))),
    (err: NodeJS.ErrnoException) => err.code === 'EIO',
  );
  failing.mockRestore();
  assert.deepEqual(bytesUnder(treeDir(ROOT, 'stuck')), tree, "the person's tree is put back whole");
  assert.deepEqual(fs.readdirSync(path.join(FACTORIES, 'stuck')).sort(), ['applied', 'applied-source', 'harness', 'skills.json', 'tree']);

  // oxlint-disable-next-line landmines-testing/no-test-doubles -- the tree seeded between two renames: a race no seam gives
  vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
    if (renamingIn(from, to)) fs.mkdirSync(path.join(treeDir(ROOT, 'stuck'), 'seeded'), { recursive: true });
    rename(from, to);
  });
  assert.throws(
    () => swapTree(ROOT, 'stuck', merge, digestOf(entriesIn(treeDir(ROOT, 'stuck')))),
    (err: Error) => err.cause !== undefined,
  );
  const kept = fs.readdirSync(path.join(FACTORIES, 'stuck')).find((entry) => entry.endsWith('.old'));
  assert.ok(kept, "the person's tree is kept aside, in a folder of the factory");
  assert.deepEqual(bytesUnder(path.join(FACTORIES, 'stuck', kept)), tree, "a tree made in between: the person's is kept aside");
});

/** The handler of `command` over `args`, with `builtins` as the folder of the builtin templates. */
const handledWith = <D extends object>(builtins: string, command: Served<D>, args: Args) =>
  runWith(noEngine(), withBuiltins(command.handler(args), builtins));

describe('--template names a builtin template by its name: an upgrade records the name, and a name no builtin has is refused', () => {
  let dir!: string;
  let builtins!: string;
  beforeAll(async () => {
    const t = teardowns();
    vi.spyOn(console, 'log');
    ({ dir } = await applied('from-folder'));
    builtins = scratch('wf-upgrade-builtins-');
    fs.cpSync(dir, path.join(builtins, 'team'), { recursive: true });
    released(path.join(builtins, 'team'), '0.2.0', 5);
    return t.end;
  });
  test('REFUSED NotFound, nothing written: the dry run and the upgrade to a name no builtin template has', async () => {
    const before = bytesUnder(ROOT);
    for (const dryRun of ['All', undefined])
      await assert.rejects(
        handledWith(builtins, FACTORY_UPGRADE as Served<object>, { factory: 'from-folder', to: '0.2.0', template: 'nope', dryRun }),
        refusedAbout('NotFound', { kind: 'Template', name: 'nope' }),
      );
    assert.deepEqual(bytesUnder(ROOT), before);
  });
  test('a factory applied from a folder, upgraded with --template <name>, records the name', async () => {
    await handledWith(builtins, FACTORY_UPGRADE, { factory: 'from-folder', to: '0.2.0', template: 'team' });
    assert.deepEqual(templated('from-folder').template.source, 'team');
    assert.equal((await programsAt(ROOT, builtins).reconciled(templated('from-folder'))).conditions[0].reason, 'Upgraded');
  });
});

test("a conflict's resolution is checked against the tree the upgrade composes: a tally reading a field the same upgrade adds to an agent's schema", async () => {
  vi.spyOn(console, 'log');
  const { dir } = await applied('tallied');
  const [given, schema] = ['agents/reviewer/output.schema.json', 'workflows/agents/reviewer.schema.json'];
  const doc = JSON.parse(textIn(dir, given));
  doc.properties.findings.items.properties.missed = { type: 'boolean', description: 'Whether an earlier round missed it.' };
  doc.properties.findings.items.required.push('missed');
  fs.writeFileSync(path.join(dir, given), `${JSON.stringify(doc, null, 2)}\n`);
  edit(dir, 'nemia.yaml', (spec) => {
    spec.version = '0.2.0';
  });
  setKey(dir, 'workflows/dev/review.md', 'tally', 'findings.missed');
  setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
  rewrite(treeDir(ROOT, 'tallied'), REVIEW, 'rounds: 3', 'rounds: 8');
  const sets = ['--to', '0.2.0', '--set', 'budget=9'];
  const { plan } = planIn(await previewOf('tallied', ...sets));
  await main(['factory', 'upgrade', 'tallied', ...sets, '--plan', plan], noEngine());
  const waiting = await reconciled(templated('tallied'));
  assert.deepEqual(
    waiting.upgrade?.conflicts.map((c) => c.at),
    [`${REVIEW}#rounds`],
    'the tally and the schema merge cleanly',
  );
  assert.doesNotMatch(textIn(treeDir(ROOT, 'tallied'), schema), /missed/, "the tree holds the schema before the upgrade's");
  await main(['factory', 'resolve', 'tallied', `${REVIEW}#rounds`, '--theirs'], noEngine());
  const proposal: string = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'tallied'), 'utf8')).proposals?.['Workflow/dev'] ?? '';
  const approved = await runWith(noEngine(), approveProgram(OWNER, 'tallied', proposal, { home: ROOT }));
  assert.equal(approved?.status.phase, 'applied', approved?.status.message);
  assert.equal((await reconciled(templated('tallied'))).conditions[0].reason, 'Upgraded');
  assert.match(textIn(treeDir(ROOT, 'tallied'), REVIEW), /^tally: findings\.missed$/m);
  assert.match(textIn(treeDir(ROOT, 'tallied'), schema), /"missed"/, "the clean merge's schema is the tree's once merged");
});
