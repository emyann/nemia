/**
 * The legs CI proves the contracts in (`tools/contracts/legs.ts`), and the `contracts` job of `.github/workflows/ci.yml` that runs
 * them: every file a contract may be in proved by exactly one leg, a leg of its own whose file is gone refused by every leg, the files
 * a contract may be in found as tsverify's CLI finds them, and the job wired to the legs — a matrix of every leg, each with its own
 * verdict cache, none cancelled by another — while `npm run contracts` still proves them all. `prove.ts` ends a failed run on the
 * contracts not proved, on a planted report; its commands are proved by running it: CI's job does on every push.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { readWorkflow, type Workflow } from './ci-workflow.ts';
import {
  isIdentifier,
  isImportDeclaration,
  isNamedImports,
  isStringLiteral,
  isTypeAliasDeclaration,
  isTypeReferenceNode,
  isVariableStatement,
  SyntaxKind,
} from 'tsrs/ast';
import { loadProject, readContract } from '@emyann/tsverify/api';
import { parsed } from 'test-kit/compiler';
import { files as repoFiles } from 'test-kit/repo';
import {
  ALONE,
  LEGS,
  ORCHESTRATOR,
  ORCHESTRATOR_LEGS,
  ROOTS,
  commandsOf,
  contractFilesUnder,
  legOf,
  shardOf,
} from '../../contracts/legs.ts';
import { main } from '../../contracts/prove.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** The job that proves the contracts, one leg per entry of its matrix. */
const JOB = 'contracts';

/** The leg's step, as the job runs it. */
const RUN = 'npm run contracts -- ${{ matrix.leg }}';

/** What the root's `contracts` script runs: every leg, with none named. */
const SCRIPT = 'node tools/contracts/prove.ts';

const CACHE = 'node_modules/.cache/tsverify';

const LEG = '${{ matrix.leg }}';

/** Where the `contracts` job and the root's script drift from the legs, each said with its fix. */
const contractsDrift = (workflow: Workflow, script: string | undefined) => {
  const job = workflow.jobs[JOB];
  if (job === undefined) return [`ci.yml has no ${JOB} job: add it back, a matrix of the legs tools/contracts/legs.ts names`];
  const drift: string[] = [];
  const legs = job.strategy?.matrix?.leg ?? [];
  if ([...legs].map(String).sort().join() !== [...LEGS].sort().join())
    drift.push(
      `the ${JOB} job's matrix.leg is [${legs.join(', ')}]: list every leg of tools/contracts/legs.ts, [${LEGS.join(', ')}], and no other`,
    );
  if (job.strategy?.['fail-fast'] !== false)
    drift.push(`the ${JOB} job's strategy cancels the other legs when one fails: set fail-fast: false, so each leg gives its verdict`);
  const steps = job.steps ?? [];
  if (!steps.some((s) => s.run === RUN))
    drift.push(`the ${JOB} job runs no step \`${RUN}\`: each leg proves its own contracts, by that command`);
  const cache = steps.find((s) => s.with?.path === CACHE);
  if (cache === undefined || !String(cache.with?.key).includes(LEG) || !String(cache.with?.['restore-keys']).includes(LEG))
    drift.push(`the ${JOB} job keeps no verdict cache of each leg's own at ${CACHE}: put ${LEG} in its cache step's key and restore-keys`);
  if (script !== SCRIPT)
    drift.push(`the root's contracts script is ${JSON.stringify(script)}: set it to \`${SCRIPT}\`, which proves every leg`);
  return drift;
};

const rootScript = () =>
  (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }).scripts?.contracts;

/** The nearest `tsconfig.json` in `dir` or above it, or undefined. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const configAbove = (dir: string): string | undefined => {
  const here = path.join(dir, 'tsconfig.json');
  if (fs.existsSync(here)) return here;
  const up = path.dirname(dir);
  return up === dir ? undefined : configAbove(up);
};

/** Whether the file at `file` (absolute) exports `name` as a contract tsverify reads, through the program its CLI reads it by. */
const exportsContract = (file: string, name: string) => {
  const config = configAbove(path.dirname(file));
  assert.ok(config !== undefined, `a tsconfig.json above ${file}`);
  const project = loadProject([file], config);
  const exported = parsed(file, fs.readFileSync(file, 'utf8')).statements.some(
    (stmt) =>
      isVariableStatement(stmt) &&
      stmt.modifiers?.some((m) => m.kind === SyntaxKind.ExportKeyword) &&
      stmt.declarationList.declarations.some((d) => isIdentifier(d.name) && d.name.text === name),
  );
  if (!exported) return false;
  try {
    readContract(project, file, name);
    return true;
  } catch {
    return false;
  }
};

const FILES = [
  'apps/cli/src/route.ts',
  ALONE.observe.file,
  'packages/agent-runtime/src/harness/mcp.ts',
  'packages/agent-runtime/src/core/engine/filing.ts',
  ALONE['approval-refusal'].file,
  'packages/agent-orchestrator/src/adopt/adopt.ts',
  'packages/agent-orchestrator/place/git/git.ts',
];

test('every file a contract may be in is proved by exactly one leg, a root at a time', () => {
  const named = LEGS.flatMap((leg) => commandsOf(FILES, leg).flatMap((args) => args.filter((a) => a !== '--cache')));
  assert.equal(named.length, FILES.length, 'no file is proved twice');
  assert.deepEqual(new Set(named), new Set(FILES), 'no file is left out');
  for (const [leg, alone] of Object.entries(ALONE)) {
    assert.equal(legOf(alone.file), leg);
    assert.deepEqual(commandsOf(FILES, legOf(alone.file)), [[alone.file, '--cache']], leg);
  }
  assert.deepEqual(commandsOf(FILES, 'rest'), [
    ['packages/agent-runtime/src/core/engine/filing.ts', 'packages/agent-runtime/src/harness/mcp.ts', '--cache'],
    ['apps/cli/src/route.ts', '--cache'],
  ]);
  for (const file of ['packages/agent-orchestrator/src/adopt/adopt.ts', 'packages/agent-orchestrator/place/git/git.ts'])
    assert.deepEqual(
      commandsOf(FILES, shardOf(file)).filter((args) => args.includes(file)),
      [[file, '--cache']],
      `${file} is proved by its orchestrator leg, under its own root`,
    );
});

test("an orchestrator file's leg is a hash of its path alone, whatever other files there are", () => {
  const file = 'packages/agent-orchestrator/src/adopt/adopt.ts';
  assert.equal(shardOf(file), 'orchestrator-2', 'a pinned leg: a new hash would move every file off its cached verdict');
  assert.equal(legOf(file), shardOf(file));
  const more = [...FILES, ...Array.from({ length: 40 }, (_, i) => `${ORCHESTRATOR}src/added/a${i}.ts`)];
  const legsOf = (files: readonly string[]) =>
    LEGS.flatMap((leg) => commandsOf(files, leg).flatMap((args) => args.filter((a) => a !== '--cache').map((f) => [f, leg])));
  const before = new Map(legsOf(FILES).map(([f, leg]) => [f, leg]));
  for (const [f, leg] of legsOf(more)) if (before.has(f)) assert.equal(leg, before.get(f), `${f} keeps its leg`);
  assert.equal(
    new Set(
      legsOf(more)
        .map(([, leg]) => leg)
        .filter((leg) => leg.startsWith('orchestrator-')),
    ).size,
    ORCHESTRATOR_LEGS.length,
  );
  assert.equal(legOf('packages/agent-runtime/src/harness/mcp.ts'), 'rest', 'only the orchestrator is spread');
});

test("every leg proves some file of this checkout's contracts", () => {
  const files = ROOTS.flatMap((root) => contractFilesUnder(path.join(ROOT, root))).map((f) => path.relative(ROOT, f));
  for (const leg of LEGS) assert.ok(commandsOf(files, leg).length > 0, `${leg} proves a file`);
});

test('REFUSED: a leg of its own whose file holds no contract any more, by every leg', () => {
  const moved = FILES.filter((f) => f !== ALONE.observe.file);
  for (const leg of LEGS) assert.throws(() => commandsOf(moved, leg), Error, leg);
});

test("the contracts ALONE names are each a contract tsverify reads in this checkout's file, and only there", () => {
  for (const alone of Object.values(ALONE)) assert.ok(exportsContract(path.join(ROOT, alone.file), alone.contract), alone.contract);
  assert.equal(exportsContract(path.join(ROOT, ALONE.observe.file), ALONE['approval-refusal'].contract), false, 'a name the file lacks');
});

test('a file may hold a contract when it imports tsverify, or relatively imports a file that does, and not otherwise', () => {
  const root = scratch('contract-files');
  fs.mkdirSync(path.join(root, 'contracts'));
  fs.mkdirSync(path.join(root, 'src', 'deep'), { recursive: true });
  fs.writeFileSync(path.join(root, 'contracts', 'f.contract.ts'), "import { spec } from '@emyann/tsverify';\nexport type F = 1;\n");
  fs.writeFileSync(
    path.join(root, 'src', 'deep', 'f.ts'),
    "import type { F } from '../../contracts/f.contract.ts';\nexport const f = 1;\n",
  );
  fs.writeFileSync(path.join(root, 'src', 'own.ts'), "import { contract } from '@emyann/tsverify';\n");
  fs.writeFileSync(path.join(root, 'src', 'plain.ts'), "import { g } from './deep/g.ts';\nexport const h = 1;\n");
  assert.deepEqual(
    contractFilesUnder(path.join(root, 'src')).map((f) => path.relative(root, f)),
    [path.join('src', 'deep', 'f.ts'), path.join('src', 'own.ts')],
  );
});

test('the contracts job runs every leg with a verdict cache of its own, and npm run contracts proves them all', () => {
  assert.deepEqual(contractsDrift(readWorkflow(), rootScript()), []);
});

test("REFUSED: a leg left out of the matrix, legs cancelled by one, a leg's command, a cache shared by the legs, and a script of one leg", () => {
  const shipped = readWorkflow();
  const broken = (edit: (job: NonNullable<Workflow['jobs'][string]>) => void) => {
    const copy = structuredClone(shipped);
    const job = copy.jobs[JOB];
    assert.ok(job !== undefined, `the ${JOB} job is there today`);
    edit(job);
    return copy;
  };
  const cases: [string, Workflow, string | undefined][] = [
    ['a leg left out', broken((job) => job.strategy?.matrix?.leg?.splice(LEGS.indexOf('observe'), 1)), SCRIPT],
    ['fail-fast', broken((job) => delete job.strategy?.['fail-fast']), SCRIPT],
    ['every contract in each leg', broken((job) => job.steps?.forEach((s) => s.run === RUN && (s.run = 'npm run contracts'))), SCRIPT],
    [
      'one cache for every leg',
      broken((job) => job.steps?.forEach((s) => s.with?.path === CACHE && (s.with.key = 'tsverify-${{ github.sha }}'))),
      SCRIPT,
    ],
    ['a script of one leg', shipped, `${SCRIPT} rest`],
  ];
  for (const [why, workflow, script] of cases) assert.equal(contractsDrift(workflow, script).length, 1, why);
});

/** A report as tsverify prints it: two files proved, and between them one whose contract is undecided, with its fix under it. */
const PLANTED = `packages/a/src/one.ts
  ✓ first  3 laws  (12 ms)
packages/a/src/wiring.ts
  ◐ rewired        8 laws · trusts withName  (94702 ms)
    ◐ undecided  (output.origins === undefined)
      both { … }
      e.g. (…)
      add the law that picks one, or say in the spec that the choice is the code's: \`open: ["output.origins"]\`
packages/a/src/three.ts
  ✓ third  2 laws  (8 ms)
    ✓ A law with a note  (keeps, 4 ms)
      whether it says anything of the function was not settled: read as saying something

◐ 1 undecided
✓ 13 laws proved
  3 contracts in 3 files · 95 s
`;

const UNDECIDED = PLANTED.split('\n').slice(2, 8);

test('a run whose tsverify left a contract undecided ends on that contract and its fix, after every passing line', async () => {
  const written: string[] = [];
  let first = true;
  const run = async () => {
    const ran = first ? { status: 1, output: PLANTED } : { status: 0, output: PLANTED.replace(/◐/g, '✓') };
    first = false;
    return ran;
  };
  assert.equal(await main(['rest'], ROOT, (line) => written.push(...line.split('\n')), run), 1);
  assert.deepEqual(written.slice(-UNDECIDED.length), UNDECIDED);
  assert.equal(written.filter((l) => l.includes('three.ts')).length, 0, 'a proved file is not repeated');

  const passed: string[] = [];
  assert.equal(
    await main(
      ['rest'],
      ROOT,
      (line) => passed.push(line),
      async () => ({ status: 0, output: PLANTED.replace(/◐/g, '✓') }),
    ),
    0,
  );
  assert.ok(
    passed.every((l) => l === '' || l.startsWith('\ntsverify ')),
    'a run that proved everything repeats nothing',
  );
});

/** The names of `file`'s own exports that are `type X = Implementation<…>`: what a contract hands an implementer to be typed by. */
const implementationTypes = (file: string) =>
  parsed(file, fs.readFileSync(file, 'utf8'))
    .statements.filter(isTypeAliasDeclaration)
    .filter((s) => isTypeReferenceNode(s.type) && isIdentifier(s.type.typeName) && s.type.typeName.text === 'Implementation')
    .map((s) => s.name.text);

/**
 * The files of `files` (paths from `root`) that export a variable typed by a contract's `Implementation` alias, imported by a relative
 * `.contract` path, and that no root of `roots` reads: tsverify proves a file only through a leg that names it.
 * @param root The repository's root, where the paths of `files` and `roots` start.
 * @param files Every file of the repository, from `root`.
 * @param roots The roots the legs prove, from `root`.
 */
const unprovedImplementers = (root: string, files: readonly string[], roots: readonly string[]) => {
  const proved = new Set(roots.flatMap((r) => contractFilesUnder(path.join(root, r))).map((f) => path.relative(root, f)));
  const aliases = new Map<string, string[]>();
  const implementing = (file: string) => {
    const tree = parsed(file, fs.readFileSync(path.join(root, file), 'utf8'));
    const typed = new Set<string>();
    for (const stmt of tree.statements) {
      if (!isImportDeclaration(stmt) || !isStringLiteral(stmt.moduleSpecifier) || !/\.contract(\.ts)?$/.test(stmt.moduleSpecifier.text))
        continue;
      const bindings = stmt.importClause?.namedBindings;
      if (bindings === undefined || !isNamedImports(bindings)) continue;
      const from = path.join(path.dirname(path.join(root, file)), stmt.moduleSpecifier.text);
      const target = from.endsWith('.ts') ? from : `${from}.ts`;
      if (!fs.existsSync(target)) continue;
      let known = aliases.get(target);
      if (known === undefined) aliases.set(target, (known = implementationTypes(target)));
      for (const el of bindings.elements) if (known.includes((el.propertyName ?? el.name).text)) typed.add(el.name.text);
    }
    return tree.statements.some(
      (stmt) =>
        isVariableStatement(stmt) &&
        stmt.modifiers?.some((m) => m.kind === SyntaxKind.ExportKeyword) &&
        stmt.declarationList.declarations.some(
          (d) => d.type !== undefined && isTypeReferenceNode(d.type) && isIdentifier(d.type.typeName) && typed.has(d.type.typeName.text),
        ),
    );
  };
  return files
    .filter(
      (f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts') && !f.split('/').includes('node_modules') && !f.split('/').includes('contracts'),
    )
    .filter((f) => !proved.has(f) && fs.existsSync(path.join(root, f)) && implementing(f))
    .sort();
};

test('every file that implements a contract is proved by a leg', () => {
  assert.deepEqual(
    unprovedImplementers(ROOT, repoFiles(ROOT), ROOTS),
    [],
    'add each file listed, or its folder, to ROOTS in tools/contracts/legs.ts: no leg proves its laws today',
  );
});

test("REFUSED: a file implementing a contract that no root reads, and not a file that only takes a contract's shape", () => {
  const root = scratch('unproved-implementers');
  fs.mkdirSync(path.join(root, 'contracts'));
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(
    path.join(root, 'contracts', 'f.contract.ts'),
    "import { spec, type Implementation } from '@emyann/tsverify';\nconst fSpec = spec<() => number>({ ensures: {} });\nexport type FOf = Implementation<typeof fSpec>;\nexport type Shape = { readonly a: number };\n",
  );
  fs.writeFileSync(
    path.join(root, 'src', 'f.ts'),
    "import type { FOf as Made } from '../contracts/f.contract.ts';\nexport const f: Made = () => 1;\n",
  );
  fs.writeFileSync(
    path.join(root, 'src', 'shape.ts'),
    "import type { Shape } from '../contracts/f.contract.ts';\nexport const s: Shape = { a: 1 };\n",
  );
  const all = ['contracts/f.contract.ts', 'src/f.ts', 'src/shape.ts'];
  assert.deepEqual(unprovedImplementers(root, all, []), ['src/f.ts']);
  assert.deepEqual(unprovedImplementers(root, all, ['src']), []);
});
