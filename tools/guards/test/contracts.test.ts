/**
 * The legs CI proves the contracts in (`tools/contracts/legs.ts`), and the `contracts` job of `.github/workflows/ci.yml` that runs
 * them: every file a contract may be in proved by exactly one leg, a leg of its own whose file is gone refused by every leg, the files
 * a contract may be in found as tsverify's CLI finds them, and the job wired to the legs — a matrix of every leg, each with its own
 * verdict cache and main's restored under it, none cancelled by another, its verdicts handed on where the run is no push — while
 * `npm run contracts` still proves them all; and `.github/workflows/verdicts.yml`, which saves what a landing's legs handed on under
 * main. `prove.ts` ends a failed run on the contracts not proved, on a planted report; its commands are proved by running it: CI's job
 * does on every push.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import {
  actionDrift,
  DUE_IF,
  readWorkflow,
  setupCacheDrift,
  STAND_COMMAND,
  stallDrift,
  targetDrift,
  type Step,
  type Workflow,
} from './ci-workflow.ts';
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
import { ALONE, LEGS, ORCHESTRATOR, ORCHESTRATOR_LEGS, ROOTS, contractFilesUnder, filesOf, legOf, shardOf } from '../../contracts/legs.ts';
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

/** One worker a core of the job's runner. */
const WORKERS = '4';

/** What the key of every save main keeps of `leg` starts with: no other ref saves by it, so it finds main's from any of them. */
const mainKeyOf = (leg: string) => `tsverify-main-${leg}-`;

/** What the key of a ref's own saves starts with: main's on main, where they are the ones every other ref restores. */
const OWN_KEY = `\${{ github.ref == 'refs/heads/main' && 'tsverify-main' || 'tsverify' }}-${LEG}-`;

/** The commit of main the tree under test holds: the first parent of the merge a pull request or a merge group is tested as. */
const BASE = '${{ github.event.pull_request.base.sha || github.event.merge_group.base_sha }}';

/** Where a leg restores main's verdicts besides its own: due, and off main, whose own are main's. */
const OFF_MAIN = `${DUE_IF} && (github.ref != 'refs/heads/main')`;

/** Where a leg hands its verdicts on: due, and on no push, whose own cache step saves under main. */
const HANDS_ON = `${DUE_IF} && (github.event_name != 'push')`;

/** The artifact a leg hands its verdicts on by, and the file in it. */
const artifactOf = (leg: string) => `tsverify-${leg}`;

/** The step that packs `leg`'s verdicts, and the one that unpacks them, each tar keeping the times tsverify prunes by. */
const packOf = (leg: string) => `tar -czf ${artifactOf(leg)}.tgz ${CACHE}`;
const unpackOf = (leg: string) => `rm -rf ${CACHE} && tar -xzf verdicts/${artifactOf(leg)}.tgz ${CACHE}`;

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
  const restores = (s: Step, action: string, key: string, prefix: string) =>
    s.uses?.startsWith(action) === true && s.with?.path === CACHE && s.with.key === key && s.with['restore-keys'] === prefix;
  if (!steps.some((s) => s.if === DUE_IF && restores(s, 'actions/cache@', `${OWN_KEY}\${{ github.sha }}`, OWN_KEY)))
    drift.push(
      `the ${JOB} job keeps no verdict cache of each leg's own at ${CACHE}: give it an actions/cache step with restore-keys ${OWN_KEY} and that and the commit as its key`,
    );
  const mains = steps.findIndex((s) => s.if === OFF_MAIN && restores(s, 'actions/cache/restore@', mainKeyOf(LEG) + BASE, mainKeyOf(LEG)));
  const proof = steps.findIndex((s) => s.run === RUN);
  if (mains < 0 || (proof >= 0 && mains > proof))
    drift.push(
      `the ${JOB} job does not restore main's verdicts before it proves: GitHub finds a branch's own save before main's, so give it an actions/cache/restore step of its own, with key ${mainKeyOf(LEG)}${BASE}, restore-keys ${mainKeyOf(LEG)} and if: ${OFF_MAIN}`,
    );
  if (steps.some((s) => s.run === RUN && s.env?.CONTRACTS_WORKERS !== WORKERS))
    drift.push(`the ${JOB} job's step \`${RUN}\` asks no worker a core: give it env CONTRACTS_WORKERS: '${WORKERS}'`);
  if (!steps.some((s) => s.run === packOf(LEG) && s.if === HANDS_ON))
    drift.push(`the ${JOB} job does not pack each leg's verdicts: give it a step \`${packOf(LEG)}\` with if: ${HANDS_ON}`);
  const upload = steps.find((s) => s.uses?.startsWith('actions/upload-artifact@'));
  if (upload?.if !== HANDS_ON || upload.with?.name !== artifactOf(LEG) || upload.with.path !== `${artifactOf(LEG)}.tgz`)
    drift.push(
      `the ${JOB} job does not hand each leg's verdicts on: upload ${artifactOf(LEG)}.tgz as ${artifactOf(LEG)} with if: ${HANDS_ON}, which verdicts.yml saves under main`,
    );
  if (script !== SCRIPT)
    drift.push(`the root's contracts script is ${JSON.stringify(script)}: set it to \`${SCRIPT}\`, which proves every leg`);
  return drift;
};

/** The workflow that saves a landing's verdicts under main. */
const VERDICTS_FILE = '.github/workflows/verdicts.yml';

/**
 * Where the workflow that saves a landing's verdicts drifts from the legs and from the path and key the `contracts` job restores main's by.
 *
 * @param workflow `VERDICTS_FILE`, parsed.
 */
const verdictsDrift = (workflow: Workflow) => {
  const drift: string[] = [];
  if (JSON.stringify(workflow.on) !== JSON.stringify({ push: { branches: ['main'] } }))
    drift.push(`${VERDICTS_FILE} does not run on every push to main: write on: push: branches: [main], and no paths`);
  const jobs = Object.values(workflow.jobs);
  if (jobs.length !== 1) drift.push(`${VERDICTS_FILE} holds ${jobs.length} jobs: keep one for every leg, so a landing holds one runner`);
  const steps = jobs.flatMap((job) => job.steps ?? []);
  const stand = steps.find((s) => s.run === STAND_COMMAND)?.id;
  const download = steps.find((s) => s.uses?.startsWith('actions/download-artifact@'));
  if (stand === undefined || download?.with?.['run-id'] !== `\${{ steps.${stand}.outputs.run }}`)
    drift.push(
      `${VERDICTS_FILE} takes verdicts of a run ${STAND_COMMAND} did not name: give the download run-id from that step's output run`,
    );
  const saves = steps.filter((s) => s.uses?.startsWith('actions/cache/save@'));
  for (const leg of LEGS) {
    const taken = `hashFiles('verdicts/${artifactOf(leg)}.tgz') != ''`;
    const at = steps.findIndex((s) => s.run === unpackOf(leg) && s.if === taken);
    const save = at < 0 ? undefined : steps[at + 1];
    if (
      save === undefined ||
      !saves.includes(save) ||
      save.if !== taken ||
      save.with?.path !== CACHE ||
      save.with.key !== `${mainKeyOf(leg)}\${{ github.sha }}`
    )
      drift.push(
        `${VERDICTS_FILE} does not save the ${leg} leg's verdicts as the ${JOB} job restores them: give it \`${unpackOf(leg)}\`, then a save of ${CACHE} by the key ${mainKeyOf(leg)}\${{ github.sha }}, each with if: ${taken}`,
      );
  }
  if (saves.length > LEGS.length) drift.push(`${VERDICTS_FILE} saves more than the legs of tools/contracts/legs.ts: take the others off`);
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
  'apps/web/src/lib/pageWay.ts',
  'packages/ui/src/facts/filesShown.ts',
  ALONE.observe.file,
  'packages/agent-runtime/src/harness/mcp.ts',
  'packages/agent-runtime/src/core/engine/filing.ts',
  ALONE['approval-refusal'].file,
  'packages/agent-orchestrator/src/adopt/adopt.ts',
  'packages/agent-orchestrator/place/git/git.ts',
];

test('every file a contract may be in is proved by exactly one leg', () => {
  const named = LEGS.flatMap((leg) => filesOf(FILES, leg));
  assert.equal(named.length, FILES.length, 'no file is proved twice');
  assert.deepEqual(new Set(named), new Set(FILES), 'no file is left out');
  for (const [leg, alone] of Object.entries(ALONE)) {
    assert.equal(legOf(alone.file), leg);
    assert.deepEqual(filesOf(FILES, legOf(alone.file)), [alone.file], leg);
  }
  assert.deepEqual(filesOf(FILES, 'web'), ['apps/web/src/lib/pageWay.ts', 'packages/ui/src/facts/filesShown.ts']);
  assert.deepEqual(filesOf(FILES, 'rest'), [
    'apps/cli/src/route.ts',
    'packages/agent-runtime/src/core/engine/filing.ts',
    'packages/agent-runtime/src/harness/mcp.ts',
  ]);
  for (const file of ['packages/agent-orchestrator/src/adopt/adopt.ts', 'packages/agent-orchestrator/place/git/git.ts'])
    assert.ok(filesOf(FILES, shardOf(file)).includes(file), `${file} is proved by its orchestrator leg`);
});

test("an orchestrator file's leg is a hash of its path alone, whatever other files there are", () => {
  const file = 'packages/agent-orchestrator/src/adopt/adopt.ts';
  assert.equal(shardOf(file), 'orchestrator-2', 'a pinned leg: a new hash would move every file off its cached verdict');
  assert.equal(legOf(file), shardOf(file));
  const more = [...FILES, ...Array.from({ length: 40 }, (_, i) => `${ORCHESTRATOR}src/added/a${i}.ts`)];
  const legsOf = (files: readonly string[]) => LEGS.flatMap((leg) => filesOf(files, leg).map((f) => [f, leg]));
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
  for (const leg of LEGS) assert.ok(filesOf(files, leg).length > 0, `${leg} proves a file`);
});

test('REFUSED: a leg of its own whose file holds no contract any more, by every leg', () => {
  const moved = FILES.filter((f) => f !== ALONE.observe.file);
  for (const leg of LEGS) assert.throws(() => filesOf(moved, leg), Error, leg);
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

test("REFUSED: a leg left out of the matrix, legs cancelled by one, a leg's command, a cache shared by the legs, main's verdicts not restored, by the branch's key, after the proof or on main, main's own saves under a branch's key, no workers, verdicts handed on by no leg, by one name or on a push, and a script of one leg", () => {
  const shipped = readWorkflow();
  const broken = (edit: (job: NonNullable<Workflow['jobs'][string]>) => void) => {
    const copy = structuredClone(shipped);
    const job = copy.jobs[JOB];
    assert.ok(job !== undefined, `the ${JOB} job is there today`);
    edit(job);
    return copy;
  };
  const isUpload = (step: Step) => step.uses?.startsWith('actions/upload-artifact@') === true;
  const isOwn = (step: Step) => step.with?.path === CACHE && step.uses?.startsWith('actions/cache@') === true;
  const isMains = (step: Step) => step.with?.path === CACHE && step.uses?.startsWith('actions/cache/restore@') === true;
  const cases: [string, Workflow, string | undefined][] = [
    ['a leg left out', broken((job) => job.strategy?.matrix?.leg?.splice(LEGS.indexOf('observe'), 1)), SCRIPT],
    ['fail-fast', broken((job) => delete job.strategy?.['fail-fast']), SCRIPT],
    ['every contract in each leg', broken((job) => job.steps?.forEach((s) => s.run === RUN && (s.run = 'npm run contracts'))), SCRIPT],
    [
      'one cache for every leg',
      broken((job) => job.steps?.forEach((s) => isOwn(s) && (s.with = { ...s.with, key: 'tsverify-${{ github.sha }}' }))),
      SCRIPT,
    ],
    [
      "main's saves under a branch's key",
      broken((job) =>
        job.steps?.forEach(
          (s) => isOwn(s) && (s.with = { ...s.with, key: `tsverify-${LEG}-\${{ github.sha }}`, 'restore-keys': `tsverify-${LEG}-` }),
        ),
      ),
      SCRIPT,
    ],
    ["main's not restored", broken((job) => (job.steps = job.steps?.filter((s) => !isMains(s)))), SCRIPT],
    [
      "main's by the branch's key",
      broken((job) => job.steps?.forEach((s) => isMains(s) && (s.with = { ...s.with, 'restore-keys': `tsverify-${LEG}-` }))),
      SCRIPT,
    ],
    [
      "main's restored after the proof",
      broken((job) => (job.steps = [...(job.steps ?? []).filter((s) => !isMains(s)), ...(job.steps ?? []).filter(isMains)])),
      SCRIPT,
    ],
    ["main's restored on main", broken((job) => job.steps?.forEach((s) => isMains(s) && (s.if = DUE_IF))), SCRIPT],
    ['no workers', broken((job) => job.steps?.forEach((s) => s.run === RUN && delete s.env)), SCRIPT],
    ['a pack on a push', broken((job) => job.steps?.forEach((s) => s.run === packOf(LEG) && (s.if = DUE_IF))), SCRIPT],
    ['no upload', broken((job) => (job.steps = job.steps?.filter((s) => !isUpload(s)))), SCRIPT],
    [
      'an upload shared by the legs',
      broken((job) => job.steps?.forEach((s) => isUpload(s) && (s.with = { ...s.with, name: 'tsverify' }))),
      SCRIPT,
    ],
    ['an upload on a push', broken((job) => job.steps?.forEach((s) => isUpload(s) && (s.if = DUE_IF))), SCRIPT],
    ['a script of one leg', shipped, `${SCRIPT} rest`],
  ];
  for (const [why, workflow, script] of cases) assert.equal(contractsDrift(workflow, script).length, 1, why);
});

test("REFUSED: a landing's verdicts kept on some pushes alone, a leg left out, taken from another run, saved under another key or path, and saved where none was unpacked", () => {
  const text = fs.readFileSync(path.join(ROOT, VERDICTS_FILE), 'utf8');
  const shipped = readWorkflow(text);
  assert.deepEqual(
    [
      ...verdictsDrift(shipped),
      ...stallDrift(shipped, VERDICTS_FILE),
      ...actionDrift(shipped, VERDICTS_FILE),
      ...setupCacheDrift(shipped, VERDICTS_FILE),
      ...targetDrift(text, VERDICTS_FILE),
    ],
    [],
    "every landing's verdicts are kept today",
  );
  assert.deepEqual(shipped.permissions, { contents: 'read', actions: 'read' }, 'its token reads and writes nothing');
  const saveOf = (steps: Step[], leg: string) => {
    const save = steps.find((s) => String(s.with?.key).startsWith(mainKeyOf(leg)));
    assert.ok(save !== undefined, `${leg} is saved today`);
    return save;
  };
  const cases: [why: string, change: (workflow: Workflow, steps: Step[]) => void][] = [
    ['some pushes alone', (workflow) => (workflow.on = { push: { branches: ['main'], paths: ['packages/**'] } })],
    ['a leg left out', (_, steps) => steps.splice(steps.indexOf(saveOf(steps, 'observe')), 1)],
    ['another key', (_, steps) => (saveOf(steps, 'rest').with = { path: CACHE, key: 'tsverify-rest-${{ github.sha }}' })],
    ['another path', (_, steps) => (saveOf(steps, 'rest').with = { ...saveOf(steps, 'rest').with, path: `./${CACHE}` })],
    ['nothing unpacked', (_, steps) => delete saveOf(steps, 'rest').if],
    ['a second job', (workflow) => (workflow.jobs.more = { ...Object.values(workflow.jobs)[0], steps: [] })],
    [
      'a save of no leg',
      (_, steps) => steps.push({ ...saveOf(steps, 'rest'), with: { path: CACHE, key: 'tsverify-main-more-${{ github.sha }}' } }),
    ],
    ['another run', (_, steps) => steps.forEach((s) => s.with?.['run-id'] !== undefined && (s.with['run-id'] = '${{ github.run_id }}'))],
  ];
  for (const [why, change] of cases) {
    const workflow = structuredClone(shipped);
    const [job] = Object.values(workflow.jobs);
    change(workflow, job.steps ?? []);
    assert.equal(verdictsDrift(workflow).length, 1, why);
  }
});

/** The commands `main` runs for `argv` from `root`, with `workers` as CONTRACTS_WORKERS, and its exit code. */
const commandsRun = async (argv: string[], root: string, workers: string | undefined) => {
  const before = process.env.CONTRACTS_WORKERS;
  const set = (value: string | undefined) => {
    if (value === undefined) delete process.env.CONTRACTS_WORKERS;
    else process.env.CONTRACTS_WORKERS = value;
  };
  const commands: string[][] = [];
  set(workers);
  try {
    const status = await main(
      argv,
      root,
      () => {},
      async (_, args) => {
        commands.push(args);
        return { status: 0, output: '' };
      },
    );
    return { status, commands };
  } finally {
    set(before);
  }
};

test('a leg is proved by one command over all its files, with the workers CONTRACTS_WORKERS asks and none unasked', async () => {
  const files = ROOTS.flatMap((root) => contractFilesUnder(path.join(ROOT, root))).map((f) => path.relative(ROOT, f));
  const whole = [...filesOf(files, 'rest'), '--cache'];
  for (const [workers, asked] of [
    [undefined, []],
    ['', []],
    ['4', ['--workers', '4']],
  ] as const)
    assert.deepEqual(await commandsRun(['rest'], ROOT, workers), { status: 0, commands: [[...whole, ...asked]] }, String(workers));
});

test('REFUSED: a leg that proves no file, for which tsverify would verify the whole folder', async () => {
  const root = scratch('contracts-empty-leg-');
  for (const at of ROOTS) {
    const file = at.endsWith('.ts') ? at : path.join(at, 'plain.ts');
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), 'export const plain = 1;\n');
  }
  for (const { file } of Object.values(ALONE)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), "import { spec } from '@emyann/tsverify';\n");
  }
  const empty = ORCHESTRATOR_LEGS.find(
    (leg) => !ROOTS.some((at) => at.startsWith(ORCHESTRATOR) && at.endsWith('.ts') && shardOf(at) === leg),
  );
  assert.ok(empty !== undefined, 'a leg none of the roots that are one file falls in');
  assert.deepEqual(await commandsRun([empty], root, undefined), { status: 1, commands: [] });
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
