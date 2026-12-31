/**
 * `nemia frontmatter rewrite` over a scratch store and a folder: the former form rewritten as YAML in the store's workflows, inbox and a
 * templated factory's tree and applied base alike, the body untouched; a second run finds nothing; `--check` writes nothing and ends with
 * exit 1; a file in neither form is refused at its line, exit 2; and a ` #` tail of a YAML file is listed and left as written.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { scratch } from 'test-kit/scratch';
import { inFormerForm, readFrontmatter, rewriteFormer } from './frontmatter.ts';
import { readKeys } from '../former/former.ts';
import { splitFrontmatter, WorkflowError } from '../step/step.ts';
import { folderOf, FRONTMATTER_REWRITE, rewritePlaces, rewrittenLines, storePlaces, type Rewritten } from './frontmatter.verb.ts';
import { parseAgent, parseWorkflow } from '../workflow.ts';
import { storeGiven } from '../../test/config-given.ts';

const FORMER = fs.readFileSync(path.join(import.meta.dirname, '../../test/fixtures/former-frontmatter/build-land.md'), 'utf8');
const TAIL = '---\nkind: step\ncheck: npm test # every file\nbudget: 2\n---\nThe body.\n';
const NEITHER = '---\nkind: step\nafter: [review\nthis line is prose\n---\nThe body.\n';

/** `text` written at `file`, its folders made. */
const put = (file: string, text: string, mode = 0o644) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  fs.chmodSync(file, mode);
  return file;
};

/** What follows a file's frontmatter, byte for byte. */
const bodyOf = (text: string) => text.slice(text.indexOf('\n---\n', 3) + 5);

/** A file's keys as the step and agent readers read them (`readKeys`), a harness's block read into its fence keys. */
const keysOf = (file: string, text: string) => readKeys(file, splitFrontmatter(file, text).block!, () => undefined).meta;

/** The command's handler run on `argv`'s arguments over the store `home`: its answer, or how it failed and the exit code it carries. */
async function rewrite(home: string, args: { folders?: string[]; check?: true }) {
  const exit = await Effect.runPromiseExit(storeGiven(home)(FRONTMATTER_REWRITE.handler(args)) as Effect.Effect<Rewritten, unknown>);
  if (Exit.isSuccess(exit)) return { found: exit.value, failed: undefined };
  const failed = Cause.squash(exit.cause) as Error & { exitCode?: number };
  return { found: undefined, failed };
}

test("the store's workflows, inbox and a templated factory's tree and applied base are rewritten alike, once, the body untouched", async () => {
  const home = scratch('wf-frontmatter-store-');
  const files = [
    put(path.join(home, 'workflows', 'build', 'land.md'), FORMER),
    put(path.join(home, 'inbox', 'card.md'), FORMER, 0o600),
    put(path.join(home, 'factories', 'acme', 'tree', 'workflows', 'build', 'land.md'), FORMER),
    put(path.join(home, 'factories', 'acme', 'applied', 'workflows', 'build', 'land.md'), FORMER, 0o444),
  ];
  put(path.join(home, 'workflows', 'node_modules', 'x', 'land.md'), FORMER);
  put(path.join(home, 'workflows', '.git', 'land.md'), FORMER);
  assert.deepEqual(
    storePlaces(home).map((place) => place.folder),
    [
      path.join(home, 'workflows'),
      path.join(home, 'inbox'),
      path.join(home, 'factories', 'acme', 'tree'),
      path.join(home, 'factories', 'acme', 'applied'),
    ],
  );

  const checked = await rewrite(home, { check: true });
  assert.equal(checked.failed?.exitCode, 1, '--check ends with exit 1 where a rewrite is due');
  for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), FORMER, '--check writes nothing');

  const first = await rewrite(home, {});
  assert.deepEqual(first.found?.rewritten, files, 'each of the four, and nothing under .git or node_modules');
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    assert.notEqual(text, FORMER);
    assert.equal(inFormerForm(splitFrontmatter(file, text).block!), false, 'now YAML');
    assert.deepEqual(
      keysOf(file, text),
      keysOf(file, rewriteFormer(file, FORMER).text),
      'every value as the former reader read it (the line rewrite keeps each, `frontmatter.test.ts`), a top-level fence key read from its block',
    );
    assert.equal(bodyOf(text), bodyOf(FORMER), 'the body byte for byte');
  }
  assert.equal(fs.statSync(files[3]).mode & 0o777, 0o444, "the applied base's file stays read-only");
  assert.equal(fs.statSync(files[1]).mode & 0o777, 0o600, "and the inbox's file keeps its own mode");
  assert.equal(fs.readFileSync(path.join(home, 'workflows', 'node_modules', 'x', 'land.md'), 'utf8'), FORMER);
  assert.deepEqual(fs.readdirSync(path.dirname(files[0])), ['land.md'], 'no file left beside the one renamed onto it');

  const again = await rewrite(home, {});
  assert.deepEqual(again.found?.rewritten, [], 'a second run finds nothing to rewrite');
  assert.equal((await rewrite(home, { check: true })).failed, undefined, 'and --check passes');
});

test('a step in the inbox takes the harness of the agent beside it, and a store with no inbox is covered like any other', async () => {
  const home = scratch('wf-frontmatter-inbox-');
  assert.deepEqual((await rewrite(home, {})).found?.rewritten, []);
  const step = put(path.join(home, 'inbox', 'dev', 'review.md'), '---\nkind: step\nagent: reviewer\npermissionMode: plan\n---\nReview.\n');
  put(path.join(home, 'inbox', 'agents', 'reviewer.md'), '---\nharness: codex\nmodel: gpt-5\n---\nYou review.\n');
  const { found } = await rewrite(home, {});
  assert.deepEqual([found?.rewritten, found?.kept], [[step], []]);
});

test('an inbox that is a link to itself is passed over, and the rest of the store is rewritten', async () => {
  const home = scratch('wf-frontmatter-loop-');
  fs.symlinkSync(path.join(home, 'inbox'), path.join(home, 'inbox'));
  const file = put(path.join(home, 'workflows', 'build', 'land.md'), FORMER);
  assert.deepEqual((await rewrite(home, {})).found?.rewritten, [file]);
});

test('REFUSED: a mode that cannot be set leaves the read-only file in place, unreplaced, and no hidden file beside it', () => {
  const dir = scratch('wf-frontmatter-mode-');
  const file = put(path.join(dir, 'land.md'), FORMER, 0o444);
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- chmod refused on cue, no seam gives it
  const chmod = vi.spyOn(fs, 'chmodSync').mockImplementation(() => {
    throw new Error('chmod refused');
  });
  try {
    assert.throws(() => rewritePlaces([folderOf(dir)], false));
    assert.ok(chmod.mock.calls.length > 0, 'the mode step was reached');
  } finally {
    chmod.mockRestore();
  }
  assert.equal(fs.readFileSync(file, 'utf8'), FORMER);
  assert.equal(fs.statSync(file).mode & 0o777, 0o444);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['land.md']);
});

test('a folder given: a file in neither form refused at its line, a ` #` tail listed and left, a file already YAML untouched', async () => {
  const home = scratch('wf-frontmatter-home-');
  const dir = scratch('wf-frontmatter-folder-');
  const former = put(path.join(dir, 'a', 'former.md'), FORMER);
  const tail = put(path.join(dir, 'tail.md'), TAIL);
  const neither = put(path.join(dir, 'neither.md'), NEITHER);
  const plain = put(path.join(dir, 'plain.md'), 'No frontmatter.\n');

  const found = rewritePlaces([folderOf(dir)], false);
  assert.deepEqual(found.rewritten, [former]);
  assert.deepEqual(found.tails, [`${tail}:3`], 'the line YAML ends at " #"');
  assert.deepEqual(
    found.refused.map((r) => r.file),
    [neither],
  );
  assert.ok(found.refused[0].why.startsWith(`${neither}:`), 'the refusal names the file and its line');
  assert.equal(fs.readFileSync(tail, 'utf8'), TAIL, 'a tail is the author’s to settle: not rewritten');
  assert.equal(fs.readFileSync(neither, 'utf8'), NEITHER);
  assert.equal(fs.readFileSync(plain, 'utf8'), 'No frontmatter.\n');

  const handled = await rewrite(home, { folders: [dir] });
  assert.ok(handled.failed instanceof WorkflowError, 'a refused file ends the command as its refusal');
  assert.equal(handled.failed?.exitCode, 2);
  fs.rmSync(neither);
  const clean = await rewrite(home, { folders: [dir], check: true });
  assert.equal(clean.failed, undefined, 'a tail alone is no rewrite due');
  assert.deepEqual(clean.found?.tails, [`${tail}:3`]);
});

test("a top-level fence key moves into the block of the harness its file runs on, its agent's where it names none, every value kept", async () => {
  const home = scratch('wf-frontmatter-fence-');
  const dir = path.join(home, 'team');
  const step = put(
    path.join(dir, 'dev', 'review.md'),
    '---\nkind: step\nplace: git\nagent: reviewer\npermissionMode: bypassPermissions\n---\nReview.\n',
  );
  const agent = put(path.join(dir, 'agents', 'reviewer.md'), '---\nharness: codex\nmodel: gpt-5\n---\nYou review.\n');
  assert.equal((await rewrite(home, { folders: [dir], check: true })).failed?.exitCode, 1, '--check ends with exit 1: a move is due');
  assert.deepEqual((await rewrite(home, { folders: [dir] })).found?.rewritten, [step], 'the step alone: its agent writes no fence');
  const moved = fs.readFileSync(step, 'utf8');
  const read = readFrontmatter(step, splitFrontmatter(step, moved).block!).entries;
  assert.deepEqual(
    read.map((e) => e.key),
    ['kind', 'place', 'agent', 'codex'],
    "no fence key left at the top level: the block named by its agent's harness",
  );
  assert.deepEqual(
    keysOf(step, moved),
    { kind: 'step', place: 'git', agent: 'reviewer', sandbox: 'danger-full-access' },
    "codex's former mode is its sandbox",
  );
  assert.equal(bodyOf(moved), bodyOf('---\n---\nReview.\n'), 'the body byte for byte');
  assert.equal(fs.readFileSync(agent, 'utf8'), '---\nharness: codex\nmodel: gpt-5\n---\nYou review.\n');
  assert.equal((await rewrite(home, { folders: [dir], check: true })).failed, undefined, 'and --check passes after');
});

test('a step that names no agent: each fence key goes to the harness that takes it, and a `permissionMode` it cannot place is kept and said', async () => {
  const home = scratch('wf-frontmatter-hired-');
  const dir = path.join(home, 'factories', 'acme', 'applied', 'workflows', 'dev');
  const step = put(path.join(dir, 'review.md'), '---\nkind: step\nplace: git\nsandbox: read-only\npermissionMode: plan\n---\nReview.\n');
  const found = (await rewrite(home, { folders: [dir] })).found;
  assert.deepEqual(found?.rewritten, [step]);
  assert.deepEqual(found?.kept, [{ file: step, key: 'permissionMode' }], 'its harness is not known here: the line is kept');
  assert.ok(
    rewrittenLines(found).some((line) => line.startsWith('kept:') && line.includes(step) && line.includes('permissionMode')),
    'and the command says so',
  );
  const moved = fs.readFileSync(step, 'utf8');
  assert.deepEqual(
    readFrontmatter(step, splitFrontmatter(step, moved).block!).entries.map((e) => e.key),
    ['kind', 'place', 'permissionMode', 'codex'],
    "`sandbox` under codex's block, whatever harness the file's own lines would guess",
  );
  const agents = new Map([['coder', parseAgent('coder', '---\nharness: codex\nmodel: gpt-5\n---\nYou code.\n')]]);
  const hired = parseWorkflow('review', moved.replace('permissionMode: plan\n', ''), undefined, agents, undefined, {
    agent: 'coder',
    factory: 'acme',
    step: 'dev/review',
  });
  assert.equal(hired.sandbox, 'read-only', 'the moved step loads hired onto a Codex agent');
});
