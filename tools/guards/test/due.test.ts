/**
 * CI's due decision, pure (`due.ts`): which changed paths one claim makes due (`dueOf`), which jobs a change reaches across every claim
 * (`jobDueOf`, `claimsOf`), the input shapes it refuses rather than guess at, and the written table held to what it is read off.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { specifiersIn, withoutComments } from 'test-kit/imports';
import { ALONE, LEGS, ROOTS, contractFilesUnder, legOf } from '../../contracts/legs.ts';
import {
  claimsOf,
  type Claims,
  dependencyFolders,
  dueOf,
  entriesMoved,
  EVERYWHERE,
  jobDueOf,
  LINT_CONFIGS,
  LINT_READS,
  LINT_SKIPS,
  patternOf,
  rangeOf,
  TASK,
  WRITTEN,
} from '../due.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

const INPUTS = [
  '$TURBO_DEFAULT$',
  '$TURBO_ROOT$/workflows/**',
  '$TURBO_ROOT$/turbo.json',
  '$TURBO_ROOT$/apps/*/CLAUDE.md',
  '$TURBO_ROOT$/apps/*/src/**',
  '$TURBO_ROOT$/apps/*/*.ts',
  'fixtures/**',
  '!$TURBO_ROOT$/apps/web/src/**',
  '!$TURBO_ROOT$/workflows/scratch/**',
];

test('a path under each input shape is due', () => {
  for (const file of [
    'tools/guards/due.ts',
    'workflows/build/implement.md',
    'turbo.json',
    'apps/api/CLAUDE.md',
    'apps/api/src/main.ts',
    'apps/api/vite.config.ts',
    'tools/guards/fixtures/a/b.json',
  ])
    assert.equal(dueOf([file], INPUTS, []).due, true, file);
});

test('a path near an input but outside it is not due', () => {
  for (const file of ['turbo.jsonc', 'apps/api/docs/CLAUDE.md', 'apps/api/src', 'workflowsx/a.md', 'tools/guardsx/a.ts'])
    assert.equal(dueOf([file], INPUTS, []).due, false, file);
});

test('a path matched only by a negation is not due, though a positive input names it', () => {
  assert.equal(dueOf(['apps/web/src/x.tsx'], INPUTS, []).due, false);
  assert.equal(dueOf(['workflows/scratch/a.md'], INPUTS, []).due, false);
  assert.equal(dueOf(['workflows/scratch/a.md', 'workflows/build/a.md'], INPUTS, []).due, true);
});

test('a path under a dependency folder is due', () => {
  assert.equal(dueOf(['packages/agent-runtime/src/core/domain.ts'], INPUTS, ['packages/agent-runtime']).due, true);
  assert.equal(dueOf(['packages/agent-runtime/src/core/domain.ts'], INPUTS, []).due, false);
});

test("a web source is not due under inputs that don't cover it", () => {
  assert.equal(dueOf(['apps/web/src/x.tsx'], ['$TURBO_DEFAULT$', '$TURBO_ROOT$/workflows/**'], ['packages/agent-runtime']).due, false);
});

test('no changed path is not due', () => {
  assert.equal(dueOf([], INPUTS, ['packages/agent-runtime']).due, false);
});

test('an input of a shape it does not read is refused, whatever the paths', () => {
  for (const input of ['$TURBO_ROOT$/{a,b}/**', '$TURBO_ROOT$/a?.ts', '$TURBO_ROOT$/[ab].ts', '$TURBO_ROOT$/a**b', '$TURBO_ROOT$/a/**b/c'])
    assert.throws(() => dueOf([], [input], []), Error, input);
});

test('** is read as a whole segment anywhere: any folders, none included, before another segment, and anything below when last', () => {
  const rows: [string, string, boolean][] = [
    ['$TURBO_ROOT$/tools/**/*.ts', 'tools/a.ts', true],
    ['$TURBO_ROOT$/tools/**/*.ts', 'tools/a/b/c.ts', true],
    ['$TURBO_ROOT$/tools/**/*.ts', 'tools/a.tsx', false],
    ['$TURBO_ROOT$/tools/**/*.ts', 'toolsx/a.ts', false],
    ['$TURBO_ROOT$/a/**/b', 'a/b', true],
    ['$TURBO_ROOT$/a/**/b', 'a/x/y/b', true],
    ['$TURBO_ROOT$/a/**/b', 'a/x/bb', false],
    ['$TURBO_ROOT$/**', 'README.md', true],
    ['$TURBO_ROOT$/a/**', 'a', false],
  ];
  for (const [input, file, due] of rows) assert.equal(patternOf(input).matches(file), due, `${input} on ${file}`);
  const inputs = ['$TURBO_ROOT$/**', '!$TURBO_ROOT$/**/*.md'];
  for (const file of ['README.md', 'a/b/x.md']) assert.equal(dueOf([file], inputs, []).due, false, `${file} is taken out`);
  assert.equal(dueOf(['a/b/x.ts'], inputs, []).due, true);
});

const claim = (inputs: string[], folders: string[] = []) => ({ inputs, folder: '.', folders });

/** Two jobs, each claiming its own folder, and a third whose second claim names a file its first one takes out. */
const PLANTED: Claims = {
  a: [claim(['$TURBO_ROOT$/a/**'])],
  b: [claim(['$TURBO_ROOT$/b/**'], ['lib'])],
  lint: [claim(['$TURBO_ROOT$/**', '!$TURBO_ROOT$/**/*.json']), claim(['$TURBO_ROOT$/.oxlintrc.json'])],
};

test('a job is due when a path is everywhere, claimed by no job, or claimed by its own claims, and not otherwise', () => {
  const rows: [string, string[], boolean, string][] = [
    ['a', ['a/x.ts'], true, "a path of a's own"],
    ['b', ['a/x.ts'], false, "a path of a's alone"],
    ['b', ['lib/x.ts'], true, 'a path under a dependency of b'],
    ['a', ['turbo.json'], true, 'a path every job runs on'],
    ['b', ['nobody/x.json'], true, 'a path no job claims'],
    ['a', ['.oxlintrc.json'], false, "lint's second claim names it though its first takes json out"],
    ['lint', ['.oxlintrc.json'], true, "a negation scopes to its own claim, so lint's second claim names it"],
    ['lint', ['x/y.json'], true, 'claimed by no job, so every job'],
    ['a', [], false, 'no changed path'],
  ];
  for (const [job, changed, due, why] of rows) assert.equal(jobDueOf(job, changed, PLANTED, ['turbo.json']).due, due, `${job}: ${why}`);
});

test('a job no claim holds, and an input of a shape it does not read, are refused before any path is read', () => {
  assert.throws(() => jobDueOf('c', [], PLANTED), Error);
  assert.throws(() => jobDueOf('a', [], { ...PLANTED, b: [claim(['$TURBO_ROOT$/{x,y}/**'])] }), Error);
});

const ROOT_CLAIMS = claimsOf(ROOT);

/** The keys of the repository's own claims a change to `file` makes due. */
const reached = (file: string) => Object.keys(ROOT_CLAIMS).filter((key) => jobDueOf(key, [file], ROOT_CLAIMS).due);

test("on the repository's own claims, a change reaches the jobs that read it and no other, as turbo's inputs say what each reads", () => {
  const rows: { file: string; due: string[]; not: string[] }[] = [
    {
      file: 'apps/docs/src/content/docs/x.mdx',
      due: ['build', 'test docs', 'guards', 'check'],
      not: [
        'test agent-runtime',
        'test agent-orchestrator',
        'test api',
        'test cli',
        'test web',
        'test objects',
        'test templates',
        'e2e',
        'e2e-look',
        'e2e-stories',
        ...LEGS.map((leg) => `contracts ${leg}`),
      ],
    },
    {
      file: 'apps/docs/src/styles/board.css',
      due: ['build', 'test docs', 'check'],
      not: ['test agent-runtime', 'test agent-orchestrator', 'test api', 'e2e', 'e2e-look', 'e2e-stories', 'contracts rest'],
    },
    { file: 'apps/docs/src/repo-paths.ts', due: ['contracts rest', 'test docs', 'build'], not: ['contracts observe', 'e2e'] },
    { file: 'apps/docs/contracts/repo-path.contract.ts', due: ['contracts rest', 'test docs'], not: ['contracts observe', 'e2e'] },
    { file: 'apps/docs/src/sidebar.ts', due: ['test docs', 'build'], not: ['contracts rest'] },
    { file: 'apps/web/contracts/first-card.contract.ts', due: ['test docs', 'contracts web'], not: ['contracts rest'] },
    { file: 'tools/release/install.sh', due: ['test docs'], not: ['build', 'contracts rest'] },
    { file: 'apps/docs/CLAUDE.md', due: ['test docs', 'guards'], not: ['test agent-runtime', 'test agent-orchestrator', 'e2e'] },
    { file: 'apps/api/CLAUDE.md', due: ['test agent-orchestrator'], not: ['test agent-runtime'] },
    { file: 'README.md', due: ['test docs'], not: ['contracts rest', 'e2e', 'check', 'build', 'guards'] },
    {
      file: 'packages/agent-runtime/src/core/domain.ts',
      due: [
        'test agent-runtime',
        'test agent-orchestrator',
        'test api',
        'guards',
        'contracts observe',
        'contracts approval-refusal',
        'contracts rest',
        'e2e',
        'build',
        'check',
      ],
      not: ['e2e-look', 'e2e-stories', 'test objects'],
    },
    {
      file: 'apps/web/src/routes/x.tsx',
      due: ['e2e', 'e2e-look', 'e2e-stories', 'build', 'test web', 'contracts web'],
      not: ['contracts observe', 'contracts approval-refusal', 'contracts rest', 'test api'],
    },
    {
      file: 'packages/ui/src/ds/components/Button.tsx',
      due: ['test ui', 'test web', 'test docs', 'e2e', 'e2e-look', 'e2e-stories', 'build', 'design-system'],
      not: ['test cli', 'test agent-runtime', 'contracts observe'],
    },
    { file: 'packages/ui/src/parts/Questions.tsx', due: ['test ui', 'test docs', 'build'], not: ['test agent-runtime'] },
    { file: 'packages/ui/theme/theme.css', due: ['test ui', 'e2e', 'build', 'test docs'], not: ['test api'] },
    { file: 'tools/release/bwrap.json', due: ['wall-carried'], not: ['build', 'e2e', 'contracts rest'] },
    { file: 'packages/agent-runtime/src/harness/wall-backend.ts', due: ['wall-carried', 'wall-macos', 'test agent-runtime'], not: [] },
    { file: 'packages/agent-runtime/src/service/engine.ts', due: ['wall-macos', 'test agent-runtime'], not: ['wall-carried'] },
    { file: 'tools/release/release.ts', due: ['check', 'guards'], not: ['build', 'e2e', 'contracts rest'] },
    { file: 'tools/observe/render/seed.ts', due: ['check', 'test agent-orchestrator'], not: ['build', 'e2e'] },
    { file: 'apps/web/tsconfig.json', due: ['check', 'test web'], not: ['contracts observe'] },
    { file: 'packages/objects/test/tsconfig.json', due: ['check'], not: ['contracts observe'] },
  ];
  for (const row of rows) {
    const due = reached(row.file);
    for (const key of row.due) assert.ok(due.includes(key), `${row.file} reaches ${key}`);
    for (const key of row.not) assert.ok(!due.includes(key), `${row.file} does not reach ${key}`);
  }
  for (const file of EVERYWHERE) assert.deepEqual(reached(file), Object.keys(ROOT_CLAIMS), `${file} reaches every job`);
});

test("the repository's claims hold a key for each workspace's suite, the guards, the check, build, the e2e, the look, the stories and each contracts leg", () => {
  const suites = Object.keys(ROOT_CLAIMS).filter((key) => key.startsWith('test '));
  assert.ok(suites.includes('test agent-orchestrator') && suites.includes('test web'), 'a key per suite');
  assert.ok(!suites.includes('test guards'), 'the guards are their own job');
  for (const key of ['guards', 'check', 'build', 'e2e', 'e2e-look', 'e2e-stories']) assert.ok(key in ROOT_CLAIMS, key);
  assert.deepEqual(
    Object.keys(ROOT_CLAIMS)
      .filter((key) => key.startsWith('contracts '))
      .sort(),
    LEGS.map((leg) => `contracts ${leg}`).sort(),
  );
});

test('whatever makes the e2e due makes the build due, whose board the shards take', () => {
  assert.ok(ROOT_CLAIMS.e2e.length > 0, 'the e2e has claims to hold');
  for (const claim of ROOT_CLAIMS.e2e)
    assert.ok(
      ROOT_CLAIMS.build.some((each) => isDeepStrictEqual(each, claim)),
      `build has the e2e's claim on ${claim.folder}`,
    );
});

/** The folders of the workspaces `WRITTEN` gives `key`, from the root. */
const writtenFolders = (key: string) => (ROOT_CLAIMS[key] ?? []).map((each) => each.folder).filter((folder) => folder !== '.');

/** Whether `file` lies at or under one of `folders`. */
const under = (file: string, folders: readonly string[]) => folders.some((folder) => file === folder || file.startsWith(`${folder}/`));

test('each contracts leg claims the files tools/contracts/legs.ts gives it, by their workspaces or by name', () => {
  for (const [leg, alone] of Object.entries(ALONE))
    assert.ok(under(alone.file, writtenFolders(`contracts ${leg}`)), `contracts ${leg} claims the workspace of ${alone.file}`);
  for (const file of ROOTS.flatMap((root) => contractFilesUnder(path.join(ROOT, root))).map((f) => path.relative(ROOT, f)))
    assert.ok(reached(file).includes(`contracts ${legOf(file)}`), `contracts ${legOf(file)} claims ${file}`);
  assert.equal(under(ALONE.observe.file, ['apps/web']), false, 'a leg whose workspaces miss its file is refused');
  for (const key of Object.keys(WRITTEN)) assert.ok(writtenFolders(key).length > 0, `${key} names a workspace`);
});

test("each extension the check's claim takes out is one .oxfmtrc.json skips, and the check's configs are read whatever their extension", () => {
  const text = fs.readFileSync(path.join(ROOT, '.oxfmtrc.json'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const ignored = (JSON.parse(text) as { ignorePatterns: string[] }).ignorePatterns;
  for (const ext of LINT_SKIPS) assert.ok(ignored.includes(`**/*.${ext}`), `.oxfmtrc.json skips **/*.${ext}`);
  for (const file of LINT_CONFIGS) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} is there`);
    assert.ok(reached(file).includes('check'), `${file} makes check due`);
  }
  const lint = ROOT_CLAIMS.check ?? [];
  for (const input of LINT_READS)
    assert.ok(
      lint.some((each) => each.inputs.includes(input)),
      `check reads ${input}`,
    );
  assert.ok(reached('tools/x/tsconfig.test.json').includes('check'), 'a tsconfig the type-aware rules resolve through makes check due');
});

test("due.ts and stand.ts import Node's built-ins alone, stand.ts its contract's types and the release tool besides, which holds to them too, so a job runs each before npm ci", () => {
  const erased = /^import type \{[^}]*\} from '\.\/contracts\/stand\.contract\.ts';$/m;
  const importsOf = (file: string) => {
    const source = withoutComments(fs.readFileSync(path.join(ROOT, 'tools', file), 'utf8'));
    return specifiersIn(source.replace(erased, ''), { calls: ['import', 'require'] });
  };
  for (const [file, own] of [
    ['guards/due.ts', []],
    ['guards/stand.ts', ['../release/release.ts']],
    ['release/release.ts', []],
  ] as const) {
    const imports = importsOf(file);
    assert.ok(imports.length > 0, `${file} imports something today`);
    const others = imports.filter((name) => !name.startsWith('node:'));
    assert.deepEqual(others, own, `what ${file} imports beside Node's built-ins`);
  }
});

test("the repository's own guards#test inputs, which turbo caches by, are the ones the due decision reads", () => {
  const turbo = JSON.parse(fs.readFileSync(path.join(ROOT, 'turbo.json'), 'utf8')) as { tasks: Record<string, { inputs?: string[] }> };
  const inputs = turbo.tasks[TASK]?.inputs ?? [];
  assert.ok(inputs.length > 0, `turbo.json lists inputs for ${TASK}`);
  for (const input of inputs) assert.doesNotThrow(() => patternOf(input), input);
  const folders = dependencyFolders(ROOT);
  for (const file of ['.github/workflows/ci.yml', 'docs/x.md']) assert.equal(dueOf([file], inputs, folders).due, true, file);
  for (const file of ['tools/store-measure/report.ts', 'tools/store-measure/fence.ts'])
    assert.equal(dueOf([file], inputs, folders).due, true, `${file}: store-measure.test.ts reads it`);
  for (const file of [
    'apps/web/src/x.tsx',
    'apps/web/vite.config.ts',
    'apps/web/.storybook/preview.tsx',
    'apps/web/glossary.json',
    'apps/api/glossary.json',
    'packages/agent-runtime/glossary.json',
    'packages/agent-orchestrator/src/feed/glossary.json',
  ])
    assert.equal(dueOf([file], inputs, folders).due, true, `${file}: the glossary guard reads it`);
  assert.equal(dueOf(['apps/web/public/x.svg'], inputs, folders).due, false);
});

test("a change of turbo.json reaches the jobs of the workspaces' own entries it changes, and every job by anything else", () => {
  const workspaces = new Map([
    ['docs', 'apps/docs'],
    ['guards', 'tools/guards'],
  ]);
  const entry = (...inputs: string[]) => ({ inputs });
  const turbo = (tasks: Record<string, unknown>, envMode = 'loose') => JSON.stringify({ envMode, tasks });
  const before = turbo({ build: {}, 'docs#test': entry('a'), 'guards#test': entry('a') });
  const rows: [string, string, string[] | undefined][] = [
    ['nothing', before, []],
    ["a workspace's suite", turbo({ build: {}, 'docs#test': entry('a', 'b'), 'guards#test': entry('a') }), ['test docs']],
    ['an entry taken off, and the guards', turbo({ build: {}, 'guards#test': entry('b') }), ['test docs', 'guards']],
    ["a workspace's build", turbo({ build: {}, 'docs#test': entry('a'), 'guards#test': entry('a'), 'docs#build': entry('a') }), ['build']],
    ['a shared task', turbo({ build: entry('a'), 'docs#test': entry('a'), 'guards#test': entry('a') }), undefined],
    ['a setting', turbo({ build: {}, 'docs#test': entry('a'), 'guards#test': entry('a') }, 'strict'), undefined],
    ['an unknown workspace', turbo({ build: {}, 'docs#test': entry('a'), 'guards#test': entry('a'), 'x#test': entry('a') }), undefined],
    ['a task no job runs', turbo({ build: {}, 'docs#test': entry('a'), 'guards#test': entry('a'), 'docs#dev': entry('a') }), undefined],
  ];
  for (const [what, after, jobs] of rows) {
    const moved = entriesMoved(before, after, workspaces);
    assert.deepEqual(moved && [...moved].sort(), jobs && [...jobs].sort(), what);
  }
});

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);

test("a merge group's range is its base to its head, and none where either sha is missing or malformed", () => {
  assert.deepEqual(rangeOf({ GITHUB_EVENT_NAME: 'merge_group', GROUP_BASE: A, GROUP_HEAD: B }), { range: `${A}..${B}` });
  for (const env of [
    { GROUP_BASE: A },
    { GROUP_HEAD: B },
    { GROUP_BASE: '', GROUP_HEAD: B },
    { GROUP_BASE: A, GROUP_HEAD: 'not-a-sha' },
    { BASE: A, HEAD_SHA: B },
  ]) {
    const range = rangeOf({ GITHUB_EVENT_NAME: 'merge_group', ...env });
    assert.ok('none' in range, 'a merge group without both group shas has no range, so every job runs');
  }
});

test("a pull request's, a push's and a dispatch's ranges are as they were", () => {
  assert.deepEqual(rangeOf({ GITHUB_EVENT_NAME: 'pull_request', BASE: A, HEAD_SHA: B }), { range: `${A}...${B}` });
  assert.deepEqual(rangeOf({ GITHUB_EVENT_NAME: 'push', BEFORE: A, GITHUB_SHA: B }), { range: `${A}..${B}` });
  assert.ok('none' in rangeOf({ GITHUB_EVENT_NAME: 'push', BEFORE: '0'.repeat(40), GITHUB_SHA: B }));
  assert.ok('none' in rangeOf({ GITHUB_EVENT_NAME: 'workflow_dispatch' }));
});
