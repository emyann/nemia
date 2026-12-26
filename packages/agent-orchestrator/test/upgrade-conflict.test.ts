/**
 * An upgrade with a conflict, told as one person's story on the stage (`story.ts`) over a scratch store: a factory applied from the
 * tests' team at 0.1.0 with its rules, a run started on it, the person changing the review step's rounds and budget and a line of the
 * rules and a line of the workflow's script, and the template's 0.2.0 changing the same rounds and the same lines. `nemia factory
 * upgrade --dry-run`
 * previews it and writes nothing; `nemia factory upgrade` files the version alone; the controller writes only its status while the three
 * conflicts wait; `nemia factory resolve` refuses what is no choice and writes each one, the rules' settling the merge itself and the
 * workflow's two, once both have one, proposing the workflow as they compose it, which the status names until the person approves it; the
 * controller merges once it applied, taking that workflow from the tree, a pass stopped between its writes ending on the next; the run in
 * flight keeps the steps frozen on its record; and the tree is swapped only where no one wrote it since the merge read it. Then a
 * resolution's proposal declined, which the status says to resolve again, and resolved again; and one made from a session's token, the
 * session's agent's, or refused where the session is another factory's.
 *
 * What upgrade and resolve refuse beyond this, a clean upgrade, the rules carried and a status lost are
 * `src/factory/upgrade/upgrade.verb.test.ts`; the three-way merge itself, `src/factory/upgrade/merge.test.ts`. Its store is its own at
 * `ROOT`, given as `ENV`.
 */
import { stepsOfRecord } from '../testing.ts';
import { proposalHeld, proposalsHeld } from './proposal-walks.ts';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { setKey } from './step-key.ts';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { teamCopy } from './team.ts';
import { templated as programsAt } from './templated.ts';
import { readFactoryAt } from '../testing.ts';
import { appliedDir, digestOf, entriesIn, replaceBase, resolutionsFile, swapTree, treeDir } from '../src/factory/applied/applied.store.ts';
import { factoryText, plantKey, readStatus, recordText } from '../testing.ts';
import { appliedKey } from '../src/factory/door/index.ts';
import { approveProgram, declineProgram } from '../src/approval/approve.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import { mintToken } from '../src/token/token.store.ts';
import { factoryTyped } from './factory-typed.ts';
import type { StartedAnswer } from './typed.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';
import { readKeys } from '../src/former/former.ts';
import { MAP_KEYS } from '../src/frontmatter/frontmatter.ts';
import { splitFrontmatter } from '../src/step/step.ts';
import { checksOf } from '../src/check/index.ts';
import { refusedBare, refusedFor, refusedAbout } from './assessed.ts';

const ROOT = scratch('wf-upgrade-conflict-');
const FACTORIES = path.join(ROOT, 'factories');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const { exportTemplate, reconciled, reconciledAt } = programsAt(ROOT);
const stage = staged({ runWith, main: factoryTyped, engineOf, env: ENV });

/** The document `file` of `dir`, its spec changed by `change`. */
function edit(dir: string, file: string, change: (spec: Record<string, any>) => void) {
  const doc = parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  change(doc.spec);
  fs.writeFileSync(path.join(dir, file), stringify(doc, { lineWidth: 0 }));
}

/** Every file under `dir`, by its path in it, with its bytes, so a pass is seen to have written nothing there. */
const bytesUnder = (dir: string) =>
  Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => fs.statSync(path.join(dir, f)).isFile())
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'base64')]),
  ) satisfies Record<string, string>;

/** The text of `file` in `folder`. */
const textIn = (folder: string, file: string) => fs.readFileSync(path.join(folder, file), 'utf8');

/** `file` in `folder` with `from` replaced by `to`. */
const rewrite = (folder: string, file: string, from: string, to: string) => {
  const text = textIn(folder, file);
  assert.ok(text.includes(from), `${file} holds ${from}`);
  fs.writeFileSync(path.join(folder, file), text.replace(from, to));
};

/** What `argv` printed, as `nemia` prints it, line by line. */
async function printedBy(t: TestContext, ...argv: string[]) {
  const printed: string[] = [];
  const log = vi.spyOn(console, 'log');
  try {
    await stage.main(argv);
  } finally {
    printed.push(...log.mock.calls.flatMap((words) => [words.join(' ')]));
    log.mockRestore();
  }
  return printed.flatMap((p) => p.split('\n'));
}

/** The factory `name`, read as the controller reads it. */
const factory = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

const REVIEW = 'workflows/dev/review.md';
const RULES = 'RULES.md';
const ROUNDS = `${REVIEW}#rounds`;
const LINE = `${RULES}:1-1`;
const SCRIPT = 'workflows/dev/check.ts';
const SCRIPT_LINE = `${SCRIPT}:3-3`;

/** The workflow's script at 0.1.0, in the person's tree and in the template's 0.2.0, and as the person's choice composes it. */
const SCRIPT_AT = {
  base: 'export const checks = [\n  "lint",\n  "test",\n];\n',
  ours: 'export const checks = [\n  "lint",\n  "test --mine",\n];\n',
  theirs: 'export const checks = [\n  "lint",\n  "test --theirs",\n];\n',
  composed: 'export const checks = [\n  "lint",\n  "test --mine --theirs",\n];\n',
};

/** Where a proposal is read and applied: this test's store. */
const PLACE = { home: ROOT, repo: ROOT };

/** The proposal `name` of the factory `factory`, as the store holds it, through the Proposal door. */
const proposalIn = async (factory: string, name: string) => JSON.parse(JSON.stringify(await proposalHeld(ROOT, factory, name)));

/** The proposals of the factory `factory` the store holds, by name, through the Proposal door. */
const proposalsOf = (factory: string) => proposalsHeld(ROOT, factory);

/** The proposal recorded for the owner `owner` (`<Kind>/<name>`) of `factory`'s upgrade, in `resolutions.json`. */
const recordedFor = (factory: string, owner: string) =>
  (JSON.parse(fs.readFileSync(resolutionsFile(ROOT, factory), 'utf8')) as { proposals?: Record<string, string> }).proposals?.[owner];

/**
 * A factory `name` applied from the tests' team with the workflow's script at 0.1.0, the person's line of it in its tree, and the
 * template at 0.2.0 changing the same line, the upgrade filed with the words `attached`: one conflict, the script's line.
 */
async function scripted(t: TestContext, name: string, ...attached: string[]) {
  const repo = scratch(`wf-upgrade-conflict-${name}-repo-`);
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  const at = path.join(scratch(`wf-upgrade-conflict-${name}-`), 'team');
  exportTemplate({ dir: at, from: repo });
  fs.writeFileSync(path.join(at, SCRIPT), SCRIPT_AT.base);
  await printedBy(t, 'factory', 'add', name, '--template', at, '--volume', `${repo}:rw`);
  await reconciled(factory(name));
  fs.writeFileSync(path.join(treeDir(ROOT, name), SCRIPT), SCRIPT_AT.ours);
  edit(at, 'nemia.yaml', (spec) => {
    spec.version = '0.2.0';
  });
  fs.writeFileSync(path.join(at, SCRIPT), SCRIPT_AT.theirs);
  const upgrade = ['factory', 'upgrade', name, '--to', '0.2.0', ...attached];
  const plan = attached.length === 0 ? [] : ['--plan', await planOf(upgrade)];
  await printedBy(t, ...upgrade, ...plan);
  assert.deepEqual(
    (await reconciled(factory(name))).upgrade?.conflicts.map((c) => c.at),
    [SCRIPT_LINE],
  );
}

/** The digest of the plan the upgrade `argv` previews, which a person files it with. */
async function planOf(argv: string[]) {
  const plan = await factoryTyped([...argv, '--dry-run'], stage.board().e, undefined, stage.place().place, ENV);
  return (plan as { next: { digest: string } }).next.digest;
}

/** The person's own text for the script's line, in a file of its own. */
const scriptChoice = () => {
  const mine = path.join(scratch('wf-upgrade-conflict-script-'), 'line.ts');
  fs.writeFileSync(mine, '  "test --mine --theirs",\n');
  return mine;
};

describe('an upgrade with a conflict: previewed, filed, waited on with the status alone, resolved, then merged', () => {
  let dir!: string;
  beforeAll(() => {
    const t = teardowns();
    dir = path.join(scratch('wf-upgrade-conflict-template-'), 'team');
    return t.end;
  });
  const s = story(test);
  const tree = () => treeDir(ROOT, 'crew');
  let run = '';
  let waitingTree: Record<string, string> = {};
  let waitingBase: Record<string, string> = {};
  let proposal = '';
  let rules = '';
  let mergedScript = '';
  let baseScript = '';
  s.test('a factory applied at 0.1.0 with its rules, a run started on it, and the person’s changes to its tree', async (t) => {
    const repo = scratch('wf-upgrade-conflict-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    stage.place().world.repository(repo, {});
    stage.place().world.commit(repo, 'base');
    exportTemplate({ dir, from: repo });
    fs.writeFileSync(path.join(dir, RULES), 'Never push on a Friday.\n\nWrite the tests first.\n');
    fs.writeFileSync(path.join(dir, SCRIPT), SCRIPT_AT.base);
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = { budget: { type: 'number', description: 'dollars for a review' } };
    });
    setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', '{ budget: { type: number, description: dollars for a review } }');
    setKey(dir, 'workflows/dev/review.md', 'check', 'go ${{ settings.budget }}');
    setKey(dir, 'workflows/dev/review.md', 'budget', '7');
    await printedBy(t, 'factory', 'add', 'crew', '--template', dir, '--volume', `${repo}:rw`, '--set', 'budget=7');
    assert.equal((await reconciled(factory('crew'))).conditions[0].reason, 'Rendered');
    run = ((await stage.main(['start', 'Cache the views', '--factory', 'crew', '--workflows', 'dev'])) as StartedAnswer).id;
    assert.equal(stepsOfRecord(ROOT, run).find((step) => step.name === 'review')?.rounds, 3);
    rewrite(tree(), REVIEW, 'rounds: 3', 'rounds: 4');
    rewrite(tree(), REVIEW, 'budget: 7', 'budget: 9');
    rewrite(tree(), RULES, 'on a Friday', 'on a Friday, nor on a Monday');
    assert.equal(textIn(tree(), SCRIPT), SCRIPT_AT.base, "the template's script, carried into the tree");
    fs.writeFileSync(path.join(tree(), SCRIPT), SCRIPT_AT.ours);
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    rewrite(dir, RULES, 'Never push on a Friday.', 'Never push on a weekend.');
    rewrite(dir, RULES, 'Write the tests first.', 'Write the tests first, always.');
    fs.writeFileSync(path.join(dir, SCRIPT), SCRIPT_AT.theirs);
  });
  s.test(
    'nemia factory upgrade --dry-run previews what merges cleanly and each conflict, then the upgrade to file before the line that resolves each, and writes nothing',
    async () => {
      const before = bytesUnder(FACTORIES);
      const preview = (await stage.main(['factory', 'upgrade', 'crew', '--to', '0.2.0', '--dry-run'])) as {
        from?: string;
        to: string;
        merge: { conflicts: ReadonlyArray<{ at: string }> };
        next: { line: string; digest: string };
      };
      assert.deepEqual(bytesUnder(FACTORIES), before, 'the plan writes nothing');
      assert.deepEqual([preview.from, preview.to], ['0.1.0', '0.2.0']);
      assert.deepEqual(
        preview.merge.conflicts.map((c) => c.at),
        [LINE, SCRIPT_LINE, ROUNDS],
      );
      assert.match(preview.next.line, /^nemia factory upgrade crew --to 0\.2\.0/, 'the upgrade to file before each is resolved');
      assert.match(preview.next.digest, /^sha256:[0-9a-f]{64}$/, 'the digest the upgrade is held to, where one is');
    },
  );
  s.test('a resolve typed before its upgrade is filed is refused as a Conflict whose fix is that upgrade, and writes nothing', async () => {
    const before = bytesUnder(FACTORIES);
    await assert.rejects(
      stage.main(['factory', 'resolve', 'crew', LINE, '--ours']),
      refusedAbout('Conflict', { kind: 'Factory', name: 'crew' }, ['Preview the upgrade']),
    );
    assert.deepEqual(bytesUnder(FACTORIES), before, 'nothing is resolved');
  });
  s.test("nemia factory upgrade files the version wanted in the factory's file, and nothing else", async () => {
    const filedAs = JSON.parse(factoryText(ROOT, 'crew') ?? '{}');
    const folder = bytesUnder(path.join(FACTORIES, 'crew'));
    const filed = (await stage.main(['factory', 'upgrade', 'crew', '--to', '0.2.0'])) as { conflicts: number };
    assert.equal(filed.conflicts, 3, 'three conflicts wait for a choice');
    assert.deepEqual(JSON.parse(factoryText(ROOT, 'crew') ?? '{}'), {
      ...filedAs,
      template: { ...filedAs.template, version: '0.2.0' },
      generation: 2,
    });
    assert.deepEqual(bytesUnder(path.join(FACTORIES, 'crew')), folder, 'the upgrade writes no tree, base nor status');
  });
  s.test('while the conflicts wait the controller writes only its status: the tree and the base are left as they are', async () => {
    waitingTree = bytesUnder(tree());
    waitingBase = bytesUnder(appliedDir(ROOT, 'crew'));
    const waiting = await reconciled(factory('crew'));
    assert.deepEqual(bytesUnder(tree()), waitingTree, 'the tree is left as it is while a conflict waits');
    assert.deepEqual(bytesUnder(appliedDir(ROOT, 'crew')), waitingBase, 'and the base');
    assert.equal(waiting.version, '0.1.0');
    assert.deepEqual(
      waiting.conditions.map((c) => [c.type, c.status, c.reason]),
      [
        ['Applied', 'False', 'UpgradePending'],
        ['ConflictsPending', 'True', 'Conflicts'],
      ],
    );
    assert.ok(waiting.conditions[1].message.includes(`nemia factory resolve crew '${LINE}' `), waiting.conditions[1].message);
    assert.deepEqual(waiting.upgrade, {
      from: '0.1.0',
      to: '0.2.0',
      conflicts: [
        {
          at: LINE,
          base: 'Never push on a Friday.\n',
          ours: 'Never push on a Friday, nor on a Monday.\n',
          theirs: 'Never push on a weekend.\n',
        },
        { at: SCRIPT_LINE, base: '  "test",\n', ours: '  "test --mine",\n', theirs: '  "test --theirs",\n' },
        { at: ROUNDS, base: 'rounds: 3\n', ours: 'rounds: 4\n', theirs: 'rounds: 5\n' },
      ],
    });
    assert.deepEqual(readStatus(ROOT, 'crew'), waiting);
  });
  s.test('resolve refuses what is no conflict or not one choice, writing nothing, and writes each choice it is given', async () => {
    const resolve = (...rest: string[]) => stage.main(['factory', 'resolve', 'crew', ...rest]);
    const resolvedBy = async (...rest: string[]) =>
      (await resolve(...rest)) as {
        left: readonly string[];
        proposed?: { kind: string; name: string; proposal: string };
        waits: readonly string[];
      };
    await assert.rejects(
      resolve('nowhere.md', '--ours'),
      refusedFor('NotFound', 'FieldValueNotFound', { kind: 'Factory', name: 'crew', field: 'nowhere.md' }),
    );
    await assert.rejects(resolve(ROUNDS), refusedBare('Invalid'));
    await assert.rejects(resolve(ROUNDS, '--ours', '--theirs'), refusedBare('Invalid'));
    await assert.rejects(
      resolve(ROUNDS, '--file', path.join(dir, 'gone.md')),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Factory', name: 'crew', field: 'file' }),
    );
    assert.ok(!fs.existsSync(resolutionsFile(ROOT, 'crew')), 'a refused resolve writes nothing');
    assert.deepEqual((await resolvedBy(ROUNDS, '--theirs')).left, [LINE, SCRIPT_LINE], 'two conflicts still wait');
    assert.deepEqual(await proposalsOf('crew'), [], "the workflow's other conflict has no choice yet, so nothing is proposed");
    assert.deepEqual(
      (await reconciled(factory('crew'))).upgrade?.conflicts.map((c) => [c.at, c.proposal]),
      [
        [LINE, undefined],
        [SCRIPT_LINE, undefined],
        [ROUNDS, undefined],
      ],
      "a choice for a workflow's conflict is a draft: it settles nothing by itself",
    );
    assert.deepEqual(bytesUnder(tree()), waitingTree, 'nothing merged');
    const proposing = await resolvedBy(SCRIPT_LINE, '--file', scriptChoice());
    proposal = recordedFor('crew', 'Workflow/dev') ?? '';
    assert.deepEqual(await proposalsOf('crew'), [proposal], 'each conflict of the workflow has a choice: it is proposed, once');
    assert.deepEqual(proposing.proposed, { kind: 'Workflow', name: 'dev', proposal }, 'the Workflow dev, as the choices compose it');
    const made = await proposalIn('crew', proposal);
    assert.equal(made.status.phase, 'waiting');
    assert.deepEqual(made.status.proposedBy, { user: 'owner' }, 'the owner, from a shell with no session token');
    assert.deepEqual(
      made.status.changes.map((c: { resource: string; name: string; verb: string }) => [c.resource, c.name, c.verb]),
      [['workflows', 'dev', 'update']],
    );
    const object = made.spec.objects[0];
    assert.match(object.metadata.resourceVersion, /\S/, 'proposed at the version the tree is at');
    assert.deepEqual(
      object.spec.files.filter((f: { path: string }) => f.path === 'check.ts'),
      [{ path: 'check.ts', text: SCRIPT_AT.composed }],
    );
    const review = object.spec.nodes.find((step: { name: string }) => step.name === 'review');
    assert.deepEqual([review.keys.rounds, review.keys.budget], [5, 9], "the template's rounds and the person's budget");
    assert.deepEqual(bytesUnder(tree()), waitingTree, 'the tree is left as it is: the proposal writes it once applied');
    const recorded = fs.readFileSync(resolutionsFile(ROOT, 'crew'), 'utf8');
    await assert.rejects(
      resolve(ROUNDS, '--ours'),
      refusedAbout('Conflict', { kind: 'Factory', name: 'crew' }, ['Approve the proposal', 'Decline it and choose again']),
    );
    assert.equal(fs.readFileSync(resolutionsFile(ROOT, 'crew'), 'utf8'), recorded, 'a refused resolve writes nothing');
    const mine = path.join(scratch('wf-upgrade-conflict-choice-'), 'line.md');
    fs.writeFileSync(mine, 'Never push on a Friday, nor on a weekend.\n');
    const last = await resolvedBy(LINE, '--file', mine);
    rules = recordedFor('crew', 'Factory/crew') ?? '';
    assert.ok(rules !== '' && rules !== proposal, 'the rules are proposed as the Factory, a proposal of their own');
    assert.deepEqual(last.left, [], 'every conflict has a choice');
    for (const p of [proposal, rules]) assert.ok(last.waits.includes(p), `the merge waits on ${p}: ${last.waits.join(', ')}`);
    assert.deepEqual(
      (await proposalIn('crew', rules)).spec.objects.map((o: { kind: string; spec: { rules?: string } }) => [o.kind, o.spec.rules]),
      [['Factory', 'Never push on a Friday, nor on a weekend.\n\nWrite the tests first, always.\n']],
      'the rules as the choice composes them with what merged cleanly',
    );
    const { seen, ...written } = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'crew'), 'utf8'));
    assert.deepEqual(Object.keys(seen).sort(), Object.keys(written.choices).sort(), 'each choice records what it was made against');
    assert.deepEqual(written, {
      to: '0.2.0',
      template: 'team',
      base: digestOf(entriesIn(appliedDir(ROOT, 'crew'))),
      choices: {
        [ROUNDS]: 'theirs',
        [SCRIPT_LINE]: { text: '  "test --mine --theirs",\n' },
        [LINE]: { text: 'Never push on a Friday, nor on a weekend.\n' },
      },
      proposals: { 'Workflow/dev': proposal, 'Factory/crew': rules },
    });
  });
  s.test('while the proposals wait the controller writes only its status, naming each and the line that approves it', async () => {
    const waiting = await reconciled(factory('crew'));
    assert.deepEqual(bytesUnder(tree()), waitingTree, 'the tree is left as it is');
    assert.deepEqual(bytesUnder(appliedDir(ROOT, 'crew')), waitingBase, 'and the base');
    assert.deepEqual(
      waiting.upgrade?.conflicts.map((c) => [c.at, c.proposal]),
      [
        [LINE, { name: rules, phase: 'waiting' }],
        [SCRIPT_LINE, { name: proposal, phase: 'waiting' }],
        [ROUNDS, { name: proposal, phase: 'waiting' }],
      ],
      "the rules' conflict waits on the Factory's proposal, the workflow's on its own",
    );
    assert.ok(waiting.conditions[1].message.includes(`nemia proposals approve ${proposal} -n crew`), waiting.conditions[1].message);
  });
  s.test(
    'the person approves both proposals, and they apply: the tree holds the workflow and the rules as the choices composed them',
    async () => {
      const applied = await stage.runWith(stage.board().e, approveProgram(OWNER, 'crew', proposal, PLACE));
      assert.equal(applied.status.phase, 'applied');
      await reconciled(factory('crew'));
      const factoryApplied = await stage.runWith(stage.board().e, approveProgram(OWNER, 'crew', rules, PLACE));
      assert.equal(factoryApplied.status.phase, 'applied', "a pass between them leaves the Factory's proposal fresh");
      assert.equal(textIn(tree(), RULES), 'Never push on a Friday, nor on a weekend.\n\nWrite the tests first, always.\n');
      assert.match(textIn(tree(), REVIEW), /^budget: 9$/m);
      assert.match(textIn(tree(), REVIEW), /^rounds: 5$/m);
      assert.deepEqual(bytesUnder(appliedDir(ROOT, 'crew')), waitingBase, 'the base is left to the controller');
    },
  );
  s.test(
    'once its proposal applied the controller merges, the workflow taken from the tree: the tree takes every choice, the base the template',
    async () => {
      const oldBase = entriesIn(appliedDir(ROOT, 'crew'));
      const oldStatus = recordText(ROOT, appliedKey('crew')) ?? '';
      const at = '2026-11-01T09:00:00.000Z';
      const merged = await reconciledAt(factory('crew'), at);
      assert.equal(merged.version, '0.2.0');
      assert.equal(merged.conditions[0].reason, 'Upgraded');
      assert.equal(merged.upgrade, undefined, 'no conflict is said once merged');
      assert.match(
        textIn(tree(), REVIEW),
        /^budget: 9\ncheck: go .*\nloop: implement\nrounds: 5$/m,
        "the template's rounds and the person's budget",
      );
      assert.equal(textIn(tree(), RULES), 'Never push on a Friday, nor on a weekend.\n\nWrite the tests first, always.\n');
      assert.equal(textIn(appliedDir(ROOT, 'crew'), RULES), 'Never push on a weekend.\n\nWrite the tests first, always.\n');
      assert.equal(fs.statSync(path.join(appliedDir(ROOT, 'crew'), REVIEW)).mode & 0o222, 0, 'the base is read-only again');
      const mergedTree = bytesUnder(tree());
      mergedScript = textIn(tree(), SCRIPT);
      baseScript = textIn(appliedDir(ROOT, 'crew'), SCRIPT);
      replaceBase(ROOT, 'crew', oldBase);
      plantKey(ROOT, appliedKey('crew'), oldStatus);
      assert.deepEqual(await reconciledAt(factory('crew'), at), merged, 'stopped after the tree was swapped, the next pass ends it');
      assert.deepEqual(bytesUnder(tree()), mergedTree, 'composing the same tree');
      plantKey(ROOT, appliedKey('crew'), oldStatus);
      const after = await reconciled(factory('crew'));
      assert.deepEqual([after.version, after.conditions[0].status], ['0.2.0', 'True'], 'stopped after the base: the version is the render');
      assert.deepEqual(bytesUnder(tree()), mergedTree);
      await assert.rejects(
        stage.main(['factory', 'resolve', 'crew', LINE, '--ours']),
        refusedAbout('Conflict', { kind: 'Factory', name: 'crew' }, ['Preview the upgrade']),
      );
    },
  );
  s.test('the run in flight keeps the steps frozen on its record', () => {
    assert.equal(stepsOfRecord(ROOT, run).find((step) => step.name === 'review')?.rounds, 3, 'its review step as it started');
  });
  s.test('the tree is swapped only where no one wrote it since the merge read it', () => {
    const read = digestOf(entriesIn(tree()));
    rewrite(tree(), REVIEW, 'budget: 9', 'budget: 8');
    const written = bytesUnder(tree());
    const merge = entriesIn(appliedDir(ROOT, 'crew'));
    assert.equal(swapTree(ROOT, 'crew', merge, read), false, 'a write since the read: refused');
    assert.deepEqual(bytesUnder(tree()), written);
    assert.equal(swapTree(ROOT, 'crew', merge, digestOf(entriesIn(tree()))), true);
    assert.match(textIn(tree(), REVIEW), /^budget: 7$/m);
    const staged = fs
      .readdirSync(path.join(FACTORIES, 'crew'))
      .filter((f) => !['applied', 'applied-source', 'harness', 'proposals', 'resolutions.json', 'skills.json', 'tree'].includes(f));
    assert.deepEqual(staged, [], 'no folder is left staged beside it');
    const board = stage.board();
    assert.deepEqual([board.filings, board.stopped], [[], []], 'no command of the story filed on the engine');
  });
  s.test(
    "the merged tree's script was the text the person's choice composed, written by the applied proposal and kept by the merge",
    () => {
      assert.equal(baseScript, SCRIPT_AT.theirs, "the base is the template's");
      assert.equal(mergedScript, SCRIPT_AT.composed);
    },
  );
});

describe("a workflow's resolution declined: the status says to resolve again, and resolving again proposes anew", () => {
  const s = story(test);
  let first = '';
  s.test('a factory whose upgrade conflicts in a line of its workflow, resolved: proposed', async (t) => {
    await scripted(t, 'refused');
    await printedBy(t, 'factory', 'resolve', 'refused', SCRIPT_LINE, '--file', scriptChoice());
    first = recordedFor('refused', 'Workflow/dev') ?? '';
    assert.deepEqual(await proposalsOf('refused'), [first]);
  });
  s.test('declined, the conflict carries its phase, and the status says to resolve it again', async () => {
    await stage.runWith(stage.board().e, declineProgram(OWNER, 'refused', first));
    const status = await reconciled(factory('refused'));
    assert.deepEqual(
      status.upgrade?.conflicts.map((c) => [c.at, c.proposal]),
      [[SCRIPT_LINE, { name: first, phase: 'declined' }]],
    );
    assert.ok(
      status.conditions[1].message.includes(
        `nemia factory resolve refused '${SCRIPT_LINE}' --file <path> to propose the Workflow dev again from your kept choices`,
      ),
      status.conditions[1].message,
    );
  });
  s.test('resolved again, a new proposal is made and recorded in place of the declined one', async (t) => {
    await printedBy(t, 'factory', 'resolve', 'refused', SCRIPT_LINE, '--theirs');
    const second = recordedFor('refused', 'Workflow/dev') ?? '';
    assert.notEqual(second, first);
    assert.deepEqual((await proposalsOf('refused')).sort(), [first, second].sort());
    assert.equal((await proposalIn('refused', second)).status.phase, 'waiting');
    assert.deepEqual(
      (await reconciled(factory('refused'))).upgrade?.conflicts.map((c) => c.proposal),
      [{ name: second, phase: 'waiting' }],
    );
  });
  s.test('a resolutions.json from before other kinds had proposals, keyed by the bare workflow, still names its proposal', async () => {
    const file = resolutionsFile(ROOT, 'refused');
    const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
    const second = kept.proposals['Workflow/dev'];
    fs.writeFileSync(file, JSON.stringify({ ...kept, proposals: { dev: second } }));
    assert.deepEqual(
      (await reconciled(factory('refused'))).upgrade?.conflicts.map((c) => c.proposal),
      [{ name: second, phase: 'waiting' }],
    );
  });
});

describe("a workflow's resolution made from a session: its agent's in its own factory, refused in another", () => {
  const s = story(test);
  const liveToken = async (factoryName: string, task: string) => {
    const token = mintToken(ROOT, {
      agent: 'implementer',
      holds: 'agent',
      factory: factoryName,
      run: null,
      workflow: null,
      step: null,
      attempt: 1,
      task,
    });
    await Effect.runPromise(stage.board().e.file({ id: task, brief: 'resolve it', cwd: ROOT, restartPolicy: 'Always' }));
    return token;
  };
  const resolveIn = (token: string, factoryName: string, ...rest: string[]) =>
    factoryTyped(['factory', 'resolve', factoryName, ...rest], stage.board().e, undefined, stage.place().place, {
      ...ENV,
      WF_SESSION_TOKEN: token,
    });
  s.test('from a session of another factory, refused Forbidden: no proposal, and the choice stays a draft', async (t) => {
    await scripted(t, 'theirs');
    const token = await liveToken('elsewhere', 'elsewhere-session');
    vi.spyOn(console, 'log');
    await assert.rejects(
      resolveIn(token, 'theirs', SCRIPT_LINE, '--theirs'),
      (err: Error & { _tag?: string; details?: { causes?: { reason?: string }[] }; exitCode?: number }) =>
        err._tag === 'Forbidden' && err.details?.causes?.[0]?.reason === 'OtherFactory' && err.exitCode === 2,
    );
    assert.deepEqual(await proposalsOf('theirs'), []);
    const record = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'theirs'), 'utf8'));
    assert.deepEqual([record.choices, record.proposals], [{ [SCRIPT_LINE]: 'theirs' }, undefined]);
  });
  s.test("from a live session of the factory, the proposal is its agent's", async () => {
    const token = await liveToken('theirs', 'theirs-session');
    vi.spyOn(console, 'log');
    await resolveIn(token, 'theirs', SCRIPT_LINE, '--theirs');
    const made = recordedFor('theirs', 'Workflow/dev') ?? '';
    assert.deepEqual((await proposalIn('theirs', made)).status.proposedBy, { agent: 'implementer' });
  });
});

describe('a workflow whose step writes checkFailurePolicy as a block map: a conflict in another of its files resolved, applied, and the map kept', () => {
  const s = story(test);
  const name = 'policed';
  const IMPLEMENT = 'workflows/dev/implement.md';
  let applied = '';
  let proposed = '';
  s.test('a factory whose implement writes its policy as a block map, as sdlc does, upgraded with a conflict in its script', async (t) => {
    const repo = scratch(`wf-upgrade-conflict-${name}-repo-`);
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    const policy =
      'checkFailurePolicy:\n  rules:\n    - action: FailStep\n      onExitCodes:\n        operator: In\n        values: [78]\n';
    rewrite(repo, IMPLEMENT, 'check: npm test && npm run typecheck && npm run lint\n', `check: npm test\nretries: 2\n${policy}`);
    stage.place().world.repository(repo, {});
    stage.place().world.commit(repo, 'base');
    const at = path.join(scratch(`wf-upgrade-conflict-${name}-`), 'team');
    exportTemplate({ dir: at, from: repo });
    fs.writeFileSync(path.join(at, SCRIPT), SCRIPT_AT.base);
    await printedBy(t, 'factory', 'add', name, '--template', at, '--volume', `${repo}:rw`);
    await reconciled(factory(name));
    applied = textIn(treeDir(ROOT, name), IMPLEMENT);
    assert.match(applied, /^checkFailurePolicy:\n {2}rules:\n/m, 'the applied step writes its policy as a block map');
    fs.writeFileSync(path.join(treeDir(ROOT, name), SCRIPT), SCRIPT_AT.ours);
    edit(at, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    fs.writeFileSync(path.join(at, SCRIPT), SCRIPT_AT.theirs);
    await printedBy(t, 'factory', 'upgrade', name, '--to', '0.2.0');
    assert.deepEqual(
      (await reconciled(factory(name))).upgrade?.conflicts.map((c) => c.at),
      [SCRIPT_LINE],
    );
  });
  s.test('resolved with a file, the workflow is proposed, its policy carried as the text the loader reads', async (t) => {
    await printedBy(t, 'factory', 'resolve', name, SCRIPT_LINE, '--file', scriptChoice());
    proposed = recordedFor(name, 'Workflow/dev') ?? '';
    assert.deepEqual(await proposalsOf(name), [proposed]);
    const implement = (await proposalIn(name, proposed)).spec.objects[0].spec.nodes.find(
      (step: { name: string }) => step.name === 'implement',
    );
    assert.equal(typeof implement.keys.checkFailurePolicy, 'string', "NodeKeys' text, as readKeys keeps it");
    assert.deepEqual(JSON.parse(implement.keys.checkFailurePolicy), {
      rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: ['78'] } }],
    });
  });
  s.test('approved, the upgrade applies, and the applied implement.md keeps its map as it was written', async () => {
    const approved = await stage.runWith(stage.board().e, approveProgram(OWNER, name, proposed, PLACE));
    assert.equal(approved.status.phase, 'applied');
    const merged = await reconciled(factory(name));
    assert.deepEqual([merged.version, merged.conditions[0].reason], ['0.2.0', 'Upgraded']);
    assert.equal(textIn(treeDir(ROOT, name), SCRIPT), SCRIPT_AT.composed);
    assert.equal(textIn(treeDir(ROOT, name), IMPLEMENT), applied, 'the block map stays a block map');
  });
});

describe("an upgrade onto a version whose step writes named checks: the tree's own `check:` in conflict, resolved, proposed, approved, and merged with the template's `checks:`", () => {
  const s = story(test);
  const name = 'checked';
  const IMPLEMENT_FILE = 'workflows/dev/implement.md';
  const CHECK = `${IMPLEMENT_FILE}#check`;
  let proposed = '';
  s.test("a factory whose tree changes implement's `check:`, upgraded onto a template that replaces it with `checks:`", async (t) => {
    const repo = scratch(`wf-upgrade-conflict-${name}-repo-`);
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    stage.place().world.repository(repo, {});
    stage.place().world.commit(repo, 'base');
    const at = path.join(scratch(`wf-upgrade-conflict-${name}-`), 'team');
    exportTemplate({ dir: at, from: repo });
    await printedBy(t, 'factory', 'add', name, '--template', at, '--volume', `${repo}:rw`);
    await reconciled(factory(name));
    rewrite(treeDir(ROOT, name), IMPLEMENT_FILE, 'check: npm test && npm run typecheck && npm run lint', 'check: npm test --mine');
    edit(at, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    rewrite(
      at,
      IMPLEMENT_FILE,
      'check: npm test && npm run typecheck && npm run lint',
      `checks: [ { name: test, run: 'npm test', after: [] }, { name: lint, run: 'npm run lint', after: [ test ] } ]`,
    );
    await printedBy(t, 'factory', 'upgrade', name, '--to', '0.2.0');
    assert.deepEqual(
      (await reconciled(factory(name))).upgrade?.conflicts.map((c) => c.at),
      [CHECK],
    );
  });
  s.test("resolved with the template's side, the workflow is proposed, its checks the text a step's key takes", async (t) => {
    await printedBy(t, 'factory', 'resolve', name, CHECK, '--theirs');
    proposed = recordedFor(name, 'Workflow/dev') ?? '';
    assert.deepEqual(await proposalsOf(name), [proposed]);
    const implement = (await proposalIn(name, proposed)).spec.objects[0].spec.nodes.find(
      (step: { name: string }) => step.name === 'implement',
    );
    assert.equal(typeof implement.keys.checks, 'string', "NodeKeys' text, as readKeys keeps it");
    assert.equal('check' in implement.keys, false, "the tree's `check:` gone, as the template's side has it");
  });
  s.test("approved, the upgrade applies, and the applied implement runs the template's checks", async () => {
    const approved = await stage.runWith(stage.board().e, approveProgram(OWNER, name, proposed, PLACE));
    assert.equal(approved.status.phase, 'applied', approved.status.message);
    const merged = await reconciled(factory(name));
    assert.deepEqual([merged.version, merged.conditions[0].reason], ['0.2.0', 'Upgraded']);
    const text = textIn(treeDir(ROOT, name), IMPLEMENT_FILE);
    const keys = readKeys('implement', splitFrontmatter('implement', text).block ?? '', () => undefined, MAP_KEYS).meta;
    assert.equal(keys.check, undefined, "the tree's `check:` gone");
    assert.deepEqual(
      checksOf('implement', keys.check, keys.checks)?.map((c) => [c.name, 'run' in c ? c.run : c.condition, c.after]),
      [
        ['test', 'npm test', []],
        ['lint', 'npm run lint', ['test']],
      ],
    );
  });
});

/** The step the factory's own edit changes, the file it adds and what that holds, and a skill the factory's repository alone holds. */
const IMPLEMENT = 'workflows/dev/implement.md';
const PICTURES = 'workflows/dev/pictures.ts';
const OWN = 'export const pictures = true;\n';
const OWN_CHECK = 'check: npm test && npm run typecheck\nskills: look';

/** The factory's own edit of dev's implement with a harness's block besides, as the nemia factory's tree fences its steps. */
const OWN_FENCE = `${OWN_CHECK}\nclaude:\n  fence:\n    disallowedTools: Bash(*:4318*), Bash(*:4317*)`;

/**
 * A factory `name` applied from the tests' team at 0.1.0, then edited in its tree as `nemia apply -f workflow.yaml` edits it: a file
 * added to dev, and dev's implement given `own`, another check and a skill only the factory's repository holds, as the nemia factory's
 * overlays give one; the person and the template's 0.2.0 each changing a line of dev's script, the upgrade filed: its conflicts.
 */
async function editedAfterApply(t: TestContext, name: string, own = OWN_CHECK) {
  const repo = scratch(`wf-upgrade-conflict-${name}-repo-`);
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  fs.mkdirSync(path.join(repo, '.claude/skills/look'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude/skills/look/SKILL.md'), '---\nname: look\ndescription: Look at the board.\n---\nLook.\n');
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  const at = path.join(scratch(`wf-upgrade-conflict-${name}-`), 'team');
  exportTemplate({ dir: at, from: repo });
  fs.writeFileSync(path.join(at, SCRIPT), SCRIPT_AT.base);
  await printedBy(t, 'factory', 'add', name, '--template', at, '--volume', `${repo}:rw`);
  await reconciled(factory(name));
  const tree = treeDir(ROOT, name);
  fs.writeFileSync(path.join(tree, PICTURES), OWN);
  rewrite(tree, IMPLEMENT, 'check: npm test && npm run typecheck && npm run lint', own);
  fs.writeFileSync(path.join(tree, SCRIPT), SCRIPT_AT.ours);
  edit(at, 'nemia.yaml', (spec) => {
    spec.version = '0.2.0';
  });
  fs.writeFileSync(path.join(at, SCRIPT), SCRIPT_AT.theirs);
  await printedBy(t, 'factory', 'upgrade', name, '--to', '0.2.0');
  return ((await reconciled(factory(name))).upgrade?.conflicts ?? []).map((c) => c.at);
}

describe("a tree edited after its apply: the resolution is proposed on the tree as it stands, and approving it keeps the factory's own edits", () => {
  const s = story(test);
  const name = 'edited';
  let proposed = '';
  s.test("the factory's own edits after its apply, a file added and a step changed in dev, and one conflict in it", async (t) => {
    assert.deepEqual(await editedAfterApply(t, name), [SCRIPT_LINE]);
  });
  s.test("resolved with a file, the workflow is proposed with the factory's own edits", async (t) => {
    await printedBy(t, 'factory', 'resolve', name, SCRIPT_LINE, '--file', scriptChoice());
    proposed = recordedFor(name, 'Workflow/dev') ?? '';
    assert.deepEqual(await proposalsOf(name), [proposed]);
    const spec = (await proposalIn(name, proposed)).spec.objects[0].spec;
    const implement = spec.nodes.find((step: { name: string }) => step.name === 'implement');
    assert.deepEqual([implement.keys.check, implement.keys.skills], ['npm test && npm run typecheck', ['look']]);
    assert.deepEqual(
      spec.files.filter((f: { path: string }) => f.path === 'pictures.ts'),
      [{ path: 'pictures.ts', text: OWN }],
    );
  });
  s.test('approved, the upgrade applies, and the applied dev keeps the added file and the changed step', async () => {
    const approved = await stage.runWith(stage.board().e, approveProgram(OWNER, name, proposed, PLACE));
    assert.equal(approved.status.phase, 'applied', approved.status.message);
    const merged = await reconciled(factory(name));
    assert.deepEqual([merged.version, merged.conditions[0].reason], ['0.2.0', 'Upgraded']);
    const tree = treeDir(ROOT, name);
    assert.equal(textIn(tree, SCRIPT), SCRIPT_AT.composed);
    assert.equal(textIn(tree, PICTURES), OWN);
    assert.ok(textIn(tree, IMPLEMENT).includes(`${OWN_CHECK}\n`), 'the changed step stays');
  });
});

describe('a tree written between the resolve and the approval: the approval is refused stale, naming the resolve to type again', () => {
  const s = story(test);
  const name = 'moved';
  let proposed = '';
  s.test('resolved with a file, then dev written in the tree before the person approves', async (t) => {
    assert.deepEqual(await editedAfterApply(t, name), [SCRIPT_LINE]);
    await printedBy(t, 'factory', 'resolve', name, SCRIPT_LINE, '--file', scriptChoice());
    proposed = recordedFor(name, 'Workflow/dev') ?? '';
    fs.writeFileSync(path.join(treeDir(ROOT, name), PICTURES), 'export const pictures = false;\n');
  });
  s.test('approved, it is stale: nothing written, its message the resolve line of the conflict, the upgrade still waiting', async () => {
    const after = await stage.runWith(stage.board().e, approveProgram(OWNER, name, proposed, PLACE));
    assert.equal(after.status.phase, 'stale');
    assert.ok(after.status.message?.includes(`nemia factory resolve ${name} '${SCRIPT_LINE}'`), after.status.message);
    assert.equal(textIn(treeDir(ROOT, name), SCRIPT), SCRIPT_AT.ours);
    assert.equal(textIn(treeDir(ROOT, name), PICTURES), 'export const pictures = false;\n');
    assert.equal((await reconciled(factory(name))).version, '0.1.0');
  });
});

describe("a tree whose step carries a harness's block: the resolution's proposal is approved, and the applied step keeps its block", () => {
  const s = story(test);
  const name = 'fenced';
  let proposed = '';
  s.test("dev's implement given a `claude: fence:` block in the factory's tree, and one conflict in dev", async (t) => {
    assert.deepEqual(await editedAfterApply(t, name, OWN_FENCE), [SCRIPT_LINE]);
  });
  s.test('resolved with a file, the workflow is proposed with the block read as its fence', async (t) => {
    await printedBy(t, 'factory', 'resolve', name, SCRIPT_LINE, '--file', scriptChoice());
    proposed = recordedFor(name, 'Workflow/dev') ?? '';
    const spec = (await proposalIn(name, proposed)).spec.objects[0].spec;
    const implement = spec.nodes.find((step: { name: string }) => step.name === 'implement');
    assert.deepEqual(implement.keys.disallowedTools, ['Bash(*:4318*)', 'Bash(*:4317*)']);
  });
  s.test('approved, the upgrade applies, and the applied implement keeps its block', async () => {
    const approved = await stage.runWith(stage.board().e, approveProgram(OWNER, name, proposed, PLACE));
    assert.equal(approved.status.phase, 'applied', approved.status.message);
    const merged = await reconciled(factory(name));
    assert.deepEqual([merged.version, merged.conditions[0].reason], ['0.2.0', 'Upgraded']);
    const tree = treeDir(ROOT, name);
    assert.equal(textIn(tree, SCRIPT), SCRIPT_AT.composed);
    assert.match(textIn(tree, IMPLEMENT), /^claude:\n {2}fence:\n {4}disallowedTools: Bash\(\*:4318\*\), Bash\(\*:4317\*\)$/m);
  });
});

/**
 * An add-on `signed-files`, in a folder of its own: a gated command node before dev's ship, its gate naming the role the add-on
 * brings and the files its settings give, as an author writes it.
 */
function signedFiles() {
  const dir = path.join(scratch('wf-upgrade-conflict-add-on-'), 'signed-files');
  const about = (kind: string, name: string, spec: unknown) =>
    stringify({ apiVersion: 'nemia.dev/v1alpha1', kind, metadata: { name, description: 'Signs files.' }, spec }, { lineWidth: 0 });
  const files = {
    'nemia.yaml': about('AddOn', 'signed-files', {
      version: '1.0.0',
      needs: { template: { name: 'team', version: '>=0.1' } },
      hires: { 'dev/sign': 'reviewer' },
      settings: {
        signedPaths: { type: 'string', description: 'The files signed.', default: 'docs/**' },
        signedAdded: { type: 'boolean', description: 'Whether an added file is signed.', default: false },
      },
      insert: [{ workflow: ['dev'], node: 'sign', before: 'ship' }],
    }),
    'steps/sign.md': `---\n${stringify({ kind: 'command', place: 'git', run: 'true', gate: SIGNED_GATE }, { lineWidth: 0 })}---\n`,
    'roles/signer/role.yaml': about('Role', 'signer', {
      rules: [{ resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] }],
    }),
  };
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

/** The gate of the add-on's node, a role and files whose paths and changes its settings give. */
const SIGNED_GATE = {
  role: 'signer',
  files: { paths: '${{ settings.signedPaths }}', changes: "modified removed ${{ case(settings.signedAdded, 'added', '') }}" },
};

describe("an upgrade that attaches an add-on whose node's gate names a role and files by settings: resolved, proposed, approved, and merged", () => {
  const s = story(test);
  const name = 'signed';
  const SIGN = 'workflows/dev/sign.md';
  let proposed = '';
  s.test('a factory with a line of its script in conflict, its upgrade attaching the add-on', async (t) => {
    await scripted(t, name, '--add-on', signedFiles());
  });
  s.test('resolved, the workflow is proposed with the gate as the add-on writes it, its expressions unfilled', async (t) => {
    await printedBy(t, 'factory', 'resolve', name, SCRIPT_LINE, '--file', scriptChoice());
    proposed = recordedFor(name, 'Workflow/dev') ?? '';
    assert.deepEqual(await proposalsOf(name), [proposed]);
    const { nodes } = (await proposalIn(name, proposed)).spec.objects[0].spec;
    assert.deepEqual(nodes.find((step: { name: string }) => step.name === 'sign').keys.gate, SIGNED_GATE);
  });
  s.test("approved, the upgrade applies, and the applied node's gate is the add-on's", async () => {
    const approved = await stage.runWith(stage.board().e, approveProgram(OWNER, name, proposed, PLACE));
    assert.equal(approved.status.phase, 'applied', approved.status.message);
    const merged = await reconciled(factory(name));
    assert.deepEqual([merged.version, merged.conditions[0].reason], ['0.2.0', 'Upgraded']);
    const tree = treeDir(ROOT, name);
    assert.equal(textIn(tree, SCRIPT), SCRIPT_AT.composed);
    assert.deepEqual(parse(splitFrontmatter('sign', textIn(tree, SIGN)).block ?? '').gate, SIGNED_GATE);
  });
});
