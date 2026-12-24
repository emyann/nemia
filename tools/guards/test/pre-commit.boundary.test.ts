/**
 * The pre-commit hook (`.husky/pre-commit`, lint-staged's commands in the root `package.json`) run in a scratch git repository that
 * holds this checkout's lint configuration and one package with a test kept beside its source, the package's three tsconfigs copied
 * from the orchestrator's. Its type-aware lint checks each staged file under the tsconfig its nearest one names: a test beside its
 * source is excluded from its package's `tsconfig.json` and held by `test/tsconfig.json`, which the solution-style
 * `src/tsconfig.json` references beside the package's own. Without it the test is checked alone in an inferred program, with no
 * Node types, and a commit of a file `vp check` passes is refused. The hook still refuses a real type or lint error, in a source
 * and in a test.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from 'test-kit/repo';
import { scratch } from 'test-kit/scratch';

const PACKAGE = 'packages/agent-orchestrator';

const GIT_ENV = {
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'guards',
  GIT_AUTHOR_EMAIL: 'guards@example.invalid',
  GIT_COMMITTER_NAME: 'guards',
  GIT_COMMITTER_EMAIL: 'guards@example.invalid',
};

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...GIT_ENV, HOME: cwd } }).trim();

const write = (root: string, file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};

const copy = (root: string, file: string, to = file) => write(root, to, fs.readFileSync(path.join(REPO, file), 'utf8'));

const SOURCE = 'export const first = (xs: readonly number[]) => xs[0];\n';

const TEST = [
  "import { test } from 'vitest';",
  "import assert from 'node:assert/strict';",
  "import { first } from './first.ts';",
  '',
  "test('first', () => {",
  '  const rows = [{ n: 1 }].filter((row) => row.n > 0);',
  '  const row = rows[0];',
  '  assert.equal(row.n, 1);',
  '  const found = first([2]);',
  '  assert.ok(found);',
  '  assert.equal(found.toFixed(0), "2");',
  '});',
  '',
].join('\n');

/** A repository of the checkout's lint configuration and one package, `p`, whose source is committed, its `node_modules` the checkout's. */
const planted = () => {
  const repo = path.join(scratch('guards-pre-commit-'), 'repo');
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8')) as { 'lint-staged': object };
  write(repo, 'package.json', JSON.stringify({ name: 'r', private: true, type: 'module', 'lint-staged': manifest['lint-staged'] }));
  write(repo, '.gitignore', 'node_modules\nlint\n');
  for (const file of ['.husky/pre-commit', 'vite.config.ts', '.oxlintrc.json', '.oxfmtrc.json', 'tsconfig.base.json']) copy(repo, file);
  for (const file of ['tsconfig.json', 'test/tsconfig.json', 'src/tsconfig.json']) copy(repo, `${PACKAGE}/${file}`, `packages/p/${file}`);
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(repo, 'node_modules'));
  fs.symlinkSync(path.join(REPO, 'lint'), path.join(repo, 'lint'));
  write(repo, 'packages/p/src/first.ts', SOURCE);
  write(repo, 'packages/p/test/seat.ts', 'export const seat = 1;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'base');
  return repo;
};

/** Stages `files` in `repo` and runs the hook as husky runs it: its exit code. */
const hook = (repo: string, files: Record<string, string>) => {
  for (const [file, text] of Object.entries(files)) write(repo, file, text);
  git(repo, 'add', ...Object.keys(files));
  return spawnSync('sh', ['.husky/pre-commit'], { cwd: repo, encoding: 'utf8', env: { ...process.env, ...GIT_ENV, HOME: repo } });
};

test('a test beside its source that the whole check passes is committed', () => {
  const ran = hook(planted(), { 'packages/p/src/first.test.ts': TEST });
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
});

test('a commit of vendored files alone, which the lint ignores, is made', () => {
  const ran = hook(planted(), { 'apps/web/src/components/ui/ds/utils.ts': SOURCE });
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
});

test('the hook still refuses a type error in a test beside its source', () => {
  const ran = hook(planted(), { 'packages/p/src/first.test.ts': TEST.replace('first([2]);', "first(['2']);") });
  assert.notEqual(ran.status, 0, 'a string where a number is due');
  assert.match(ran.stdout + ran.stderr, /TS2322/);
});

test('the hook still refuses a lint error in a test beside its source', () => {
  const ran = hook(planted(), { 'packages/p/src/first.test.ts': TEST.replace('  const found', '  debugger;\n  const found') });
  assert.notEqual(ran.status, 0, 'a debugger statement');
  assert.match(ran.stdout + ran.stderr, /no-debugger/);
});

test("the hook still refuses a source that leaves out its package's unchecked index", () => {
  const ran = hook(planted(), { 'packages/p/src/first.ts': 'export const first = (xs: readonly number[]): number => xs[0];\n' });
  assert.notEqual(ran.status, 0, 'an index read as a number under noUncheckedIndexedAccess');
  assert.match(ran.stdout + ran.stderr, /TS2322/);
});
