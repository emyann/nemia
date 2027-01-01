/**
 * A workflow folder written from its steps (`writeWorkflow`): what the board's builder saves.
 *
 * The write is the only way the board changes a folder, so what it refuses is refused before a byte is written — each refusal here is
 * asserted in its words and with the folder as it was — and what it writes is what `loadWorkflows` reads back.
 *
 * Its store is its own at `ROOT`. The tests' team's agents and skills are copied
 * beside the store's workflows, as beside its own: dev's steps name them.
 */
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseAgent, WorkflowError, type StepDraft, type StepSpec } from '../src/workflow.ts';
import { agentDeniesOf } from '../src/workflow/index.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM, TEAM_DEV } from './team.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { writeWorkflow } from '../src/runner.ts';
import { writeWorkflowAt } from '../src/folder/write.store.ts';
import { addFactoryAt, knownAt } from '../testing.ts';

const ROOT = scratch('wf-write-');

const STORE = path.join(ROOT, 'workflows');
fs.cpSync(path.join(TEAM, 'agents'), path.join(STORE, 'agents'), { recursive: true });
fs.cpSync(path.join(TEAM, 'skills'), path.join(STORE, 'skills'), { recursive: true });

/** A copy of the tests' team's `dev` — page, comments and all — as a workflow of the store's, named `name`. */
function devIn(name: string) {
  const dir = path.join(STORE, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const file of fs.readdirSync(TEAM_DEV)) fs.copyFileSync(path.join(TEAM_DEV, file), path.join(dir, file));
  return dir;
}

/** Every file under `dir`, by its path from `dir`, with what it holds: what a refused write must leave as it was. */
function snapshot(dir: string) {
  if (!fs.existsSync(dir)) return {} satisfies Record<string, string>;
  return Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => {
        const at = path.join(e.parentPath, e.name);
        return [path.relative(dir, at), fs.readFileSync(at, 'utf8')];
      })
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  ) satisfies Record<string, string>;
}

/** The reason, and the key where there is one, of each cause of a refusal. */
const codesOf = (e: WorkflowError) => e.causes.map(({ reason, field }) => (field === undefined ? [reason] : [reason, field]));

/** The refusal `write` threw — a `WorkflowError`, exit 2 — with `dir` asserted as it was before it; fails the test if it wrote. */
function refusal(dir: string, write: () => unknown) {
  const before = snapshot(dir);
  const existed = fs.existsSync(dir);
  try {
    write();
  } catch (e) {
    assert.ok(e instanceof WorkflowError, String(e));
    assert.equal(e.exitCode, 2, 'the author has something to fix');
    assert.deepEqual(snapshot(dir), before, `${dir} is as it was`);
    assert.equal(fs.existsSync(dir), existed, 'and a folder that was not there is not made');
    return e;
  }
  return assert.fail(`${dir} was written, and should have been refused`);
}

const step = (name: string, more: Partial<StepDraft> = {}) =>
  ({ name, kind: 'step' as const, after: [], place: 'git', body: `${name} it`, ...more }) satisfies StepDraft;

test('a draft whose step reads a setting its page does not declare is refused, naming the page, and once the page declares it the draft is written as it reads', () => {
  const dir = path.join(STORE, 'reads-settings');
  const reading = [step('say', { body: 'Say ${{ settings.word }}.' })];
  assert.deepEqual(codesOf(refusal(dir, () => writeWorkflow(ROOT, dir, reading))), [['FieldValueNotFound', 'steps[say].settings.word']]);
  const page =
    '---\ndescription: says a word\nsettings:\n  word:\n    type: string\n    description: what the step says\n    default: hi\n---\n';
  const done = writeWorkflow(ROOT, dir, reading, page);
  assert.ok(done.written.includes('say.md'), 'the step is written');
  assert.match(fs.readFileSync(path.join(dir, 'say.md'), 'utf8'), /Say \$\{\{ settings\.word \}\}\./);
});

test('a draft with two broken steps is refused once, with one cause for each, naming its step and its key, and nothing is written', () => {
  const dir = path.join(STORE, 'two-broken');
  const colour = { ...step('a'), colour: 'red' };
  const flavour = { ...step('b'), flavour: 'sweet' };
  const before = snapshot(dir);
  let refused: unknown;
  try {
    writeWorkflow(ROOT, dir, [colour, flavour]);
  } catch (e) {
    refused = e;
  }
  assert.ok(refused instanceof WorkflowError, String(refused));
  assert.deepEqual(
    refused.causes.map(({ reason, field }) => ({ reason, field })),
    [
      { reason: 'FieldValueNotSupported', field: 'steps[a].colour' },
      { reason: 'FieldValueNotSupported', field: 'steps[b].flavour' },
    ],
  );
  assert.deepEqual(snapshot(dir), before, 'nothing written');
});

test("a workflow's steps written back as they were leave every file as it was — comments included — and read back as the steps", () => {
  const dir = devIn('as-it-was');
  const before = snapshot(dir);
  const steps = loadWorkflows(dir);
  const done = writeWorkflow(ROOT, dir, steps);
  assert.deepEqual(done, { dir, steps, written: [], kept: ['implement.md', 'review.md', 'ship.md'], removed: [] });
  assert.deepEqual(snapshot(dir), before);
  assert.match(fs.readFileSync(path.join(dir, 'review.md'), 'utf8'), /^# /m, 'the comments are still there');
});

test('a step changed is written with the comments of its other keys, a step unchanged keeps its file, a step gone loses its file — and the schema and the page stay as they are', () => {
  const dir = devIn('changed');
  fs.copyFileSync(path.join(STORE, 'agents', 'review.schema.json'), path.join(dir, 'review.schema.json'));
  const before = snapshot(dir);
  const [implement, review, ship] = loadWorkflows(dir) as [StepSpec, StepSpec, StepSpec];

  const fewer = writeWorkflow(ROOT, dir, [implement, { ...review, rounds: 2 }, ship]);
  assert.deepEqual([fewer.written, fewer.kept, fewer.removed], [['review.md'], ['implement.md', 'ship.md'], []]);
  assert.equal(fs.readFileSync(path.join(dir, 'implement.md'), 'utf8'), before['implement.md'], 'byte for byte');
  assert.match(fs.readFileSync(path.join(dir, 'review.md'), 'utf8'), /^rounds: 2$/m);
  assert.match(fs.readFileSync(path.join(dir, 'review.md'), 'utf8'), /^# /m, 'the comments beside the keys it kept are kept');
  assert.deepEqual(loadWorkflows(dir), fewer.steps, 'what it returns is what the folder reads as');
  assert.equal(fewer.steps.find((s) => s.name === 'review')!.rounds, 2);

  const docs = step('docs', { after: ['implement'], model: 'sonnet' });
  const other = writeWorkflow(ROOT, dir, [docs, implement]);
  assert.deepEqual(
    [other.written, other.kept, other.removed],
    [['docs.md'], ['implement.md'], ['review.md', 'ship.md']],
    'implement and docs, review and ship gone: docs.md written, their files removed',
  );
  assert.deepEqual(Object.keys(snapshot(dir)), ['WORKFLOW.md', 'docs.md', 'implement.md', 'review.schema.json']);
  assert.equal(snapshot(dir)['WORKFLOW.md'], before['WORKFLOW.md'], 'the page untouched');
  assert.equal(
    snapshot(dir)['review.schema.json'],
    before['review.schema.json'],
    "a schema in the folder is the folder's, and no write of the steps touches it",
  );
  assert.equal(
    fs.readFileSync(path.join(dir, 'docs.md'), 'utf8'),
    '---\nkind: step\nafter: implement\nplace: git\nmodel: sonnet\n---\ndocs it\n',
  );
  assert.deepEqual(
    loadWorkflows(dir).map((s) => s.name),
    ['implement', 'docs'],
  );

  fs.writeFileSync(path.join(dir, 'notes.txt'), 'mine\n');
  fs.mkdirSync(path.join(dir, 'schemas'));
  fs.writeFileSync(path.join(dir, 'schemas', 'old.md'), 'not a step: not in the folder itself\n');
  assert.deepEqual(
    writeWorkflow(ROOT, dir, [implement]).removed,
    ['docs.md'],
    "a folder's other files are not steps, and not the write's to remove",
  );
  assert.deepEqual(
    Object.keys(snapshot(dir)),
    ['WORKFLOW.md', 'implement.md', 'notes.txt', 'review.schema.json', path.join('schemas', 'old.md')],
    "a folder's other files stay",
  );
});

describe('a step changed keeps the text of each key its write does not change, and reads back as the write asked', () => {
  const HEAD = [
    '# the head of the file',
    'kind: "step"',
    'place:   git  # where it works',
    '',
    '# how much it reads',
    'context: 200000',
    'budget: 1.50 # cap',
    '# what proves it',
    'checks: [ { name: size, run: "true" }, { name: unit, run: \'npm test\', after: size } ]',
    'env:',
    "  MODE: 'fast'  # not slow",
    'retries: 02 # at most',
    '',
  ].join('\n');
  const FILE = `---\n${HEAD}---\n\nDo the work.\n`;
  const keys = {
    kind: 'step',
    place: 'git',
    context: 200_000,
    budget: 1.5,
    checks: JSON.stringify([
      { name: 'size', run: 'true' },
      { name: 'unit', run: 'npm test', after: 'size' },
    ]),
    env: { MODE: 'fast' },
    retries: 2,
  };
  const body = 'Do the work.';
  const rows: [row: string, file: string, draft: object, wanted: string][] = [
    ['one key', FILE, { ...keys, budget: 30, body }, FILE.replace('1.50 # cap', '30')],
    ['the body', FILE, { ...keys, body: 'Do it again.' }, `---\n${HEAD}---\nDo it again.\n`],
    ['a key taken out', FILE, { ...keys, budget: undefined, body }, FILE.replace('budget: 1.50 # cap\n', '')],
    ['a key added', FILE, { ...keys, model: 'opus', body }, FILE.replace('works\n', 'works\nmodel: opus\n')],
    ['a key of a map', FILE, { ...keys, env: { MODE: 'slow' }, body }, FILE.replace("'fast'  # not slow", 'slow')],
    [
      'a fence beside an expression',
      '---\nkind: step\nplace: git\nclaude:\n  fence:\n    disallowedTools: [ "Bash(a)", Write ]\nmemoryRequest: "${{ settings.room }}"\nretries: 1\n---\nDo the work.\n',
      { kind: 'step', place: 'git', disallowedTools: ['Bash(a)', 'Write'], memoryRequest: '${{ settings.room }}', retries: 2, body },
      '---\nkind: step\nplace: git\nclaude:\n  fence:\n    disallowedTools: [ "Bash(a)", Write ]\nmemoryRequest: "${{ settings.room }}"\nretries: 2\n---\nDo the work.\n',
    ],
    [
      'a fence key in its former place, beside one that changed',
      '---\nkind: step\nplace: git\npermissionMode: "auto" # f\ndisallowedTools: Write\n---\nDo the work.\n',
      { kind: 'step', place: 'git', permissionMode: 'auto', disallowedTools: ['Edit'], body },
      '---\nkind: step\nplace: git\npermissionMode: "auto" # f\nclaude:\n  fence:\n    disallowedTools: Edit\n---\nDo the work.\n',
    ],
    [
      'a key added under blank lines that were a value, where the text kept would read otherwise',
      '---\nkind: "step"\nplace: git\nenv:\n  MODE: |+\n    fast\n\n---\nDo the work.\n',
      { kind: 'step', place: 'git', env: { MODE: 'fast\n\n' }, retries: 1, body },
      '---\nkind: step\nplace: git\nenv:\n  MODE: |+\n    fast\n\nretries: 1\n---\nDo the work.\n',
    ],
  ];
  test('a step loaded and written back with another body keeps its after: line, or none, where resume: names a step', () => {
    const dir = path.join(STORE, 'kept-resume');
    const start = '---\nkind: step\nplace: git\n---\nStart.\n';
    const both = '---\nkind: step\nplace: git\nafter: [ "c" ] # why\nresume: "a"\n---\n';
    const alone = '---\nkind: step\nplace: git\nresume: "a"\n---\n';
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, text] of Object.entries({ a: start, c: start, both: `${both}Go on.\n`, alone: `${alone}Go on.\n` }))
      fs.writeFileSync(path.join(dir, `${name}.md`), text);
    const steps = loadWorkflows(dir).map((one) => (one.resume === undefined ? one : { ...one, body: 'Go again.' }));
    assert.deepEqual(writeWorkflow(ROOT, dir, steps).written, ['alone.md', 'both.md']);
    assert.equal(fs.readFileSync(path.join(dir, 'both.md'), 'utf8'), `${both}Go again.\n`);
    assert.equal(fs.readFileSync(path.join(dir, 'alone.md'), 'utf8'), `${alone}Go again.\n`);
  });
  const page = '---\ndescription: d\nsettings:\n  room:\n    type: string\n    description: The memory.\n    default: 1Gi\n---\n';
  test.each(rows)('%s', (row, file, draft, wanted) => {
    const dir = path.join(STORE, `kept-${row.replaceAll(/\W+/g, '-')}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), page);
    fs.writeFileSync(path.join(dir, 'work.md'), file);
    const drafted = { name: 'work', after: [], ...draft } as unknown as StepDraft;
    const done = writeWorkflow(ROOT, dir, [drafted]);
    assert.deepEqual(done.written, ['work.md']);
    assert.equal(fs.readFileSync(path.join(dir, 'work.md'), 'utf8'), wanted);
    const afresh = writeWorkflow(ROOT, `${dir}-afresh`, [drafted], page);
    assert.deepEqual(done.steps, afresh.steps, 'the step read back is the one a file rendered whole reads as');
  });
});

test('the page is written only when it is given, to the name the page already has', () => {
  const dir = devIn('page-name');
  const steps = loadWorkflows(dir);
  fs.renameSync(path.join(dir, 'WORKFLOW.md'), path.join(dir, 'workflow.md'));
  const done = writeWorkflow(ROOT, dir, steps, '---\ndescription: What it is for, now.\n---\n');
  assert.deepEqual([done.written, done.kept], [['workflow.md'], ['implement.md', 'review.md', 'ship.md']]);
  assert.deepEqual(
    Object.keys(snapshot(dir)).filter((f) => /workflow\.md/i.test(f)),
    ['workflow.md'],
    'no second page beside it',
  );
  assert.equal(
    writeWorkflow(ROOT, dir, steps, '---\ndescription: What it is for, now.\n---\n').kept.includes('workflow.md'),
    true,
    'the same text is left as it is',
  );
});

test("a draft naming its agent that sends the resolved denies, as the board lists them, is written with the step's own alone", () => {
  const dir = path.join(STORE, 'own-denies');
  const file = fs.readFileSync(path.join(STORE, 'agents', 'implementer.md'), 'utf8');
  const agentDenies = agentDeniesOf(parseAgent('implementer', file));
  assert.ok(agentDenies.length, "the tests' implementer denies something");
  const done = writeWorkflow(ROOT, dir, [
    step('implement', { agent: 'implementer', disallowedTools: ['Bash(npm run build)', ...agentDenies] }),
  ]);
  const written = fs.readFileSync(path.join(dir, 'implement.md'), 'utf8');
  assert.match(written, /^claude:\n {2}fence:\n {4}disallowedTools: Bash\(npm run build\)$/m);
  assert.doesNotMatch(written, /^disallowedTools:/m, 'in its harness block, and no fence key at the top level');
  assert.deepEqual(done.steps[0].disallowedTools, ['Bash(npm run build)', ...agentDenies], "the session is still refused the agent's");
});

test("written where the board lists workflows from — the store's workflows/ and a known repository's — and anywhere else with `{ anywhere: true }`", () => {
  const repo = scratch('wf-write-repo-');
  addFactoryAt(ROOT, { name: 'write-known', volumes: [repo].map((r) => `${r}:rw`) });
  assert.equal(fs.existsSync(path.join(repo, '.git')), false, 'a repository a factory names is known with no .git read');
  fs.mkdirSync(path.join(repo, '.claude', 'agents'), { recursive: true });
  fs.writeFileSync(
    path.join(repo, '.claude', 'agents', 'only-here.md'),
    '---\nrole: Engineer\ndescription: Only in the repository.\n---\nYou are.\n',
  );
  assert.deepEqual(
    writeWorkflow(ROOT, path.join(repo, 'workflows', 'dev'), [step('implement', { agent: 'only-here' })], undefined, {
      known: knownAt(ROOT),
    }).written,
    ['implement.md'],
    "a factory's repository's, its agents found in its .claude/",
  );
  const named = scratch('wf-write-named-');
  assert.deepEqual(
    writeWorkflow(ROOT, path.join(named, 'workflows', 'dev'), [step('implement')], undefined, { places: { repo: named, home: ROOT } })
      .written,
    ['implement.md'],
    'the repository the caller names in its places',
  );

  const elsewhere = path.join(scratch('wf-write-elsewhere-'), 'dev');
  assert.deepEqual(writeWorkflow(ROOT, elsewhere, [step('implement')], undefined, { anywhere: true }).written, ['implement.md']);
  assert.deepEqual(
    loadWorkflows(elsewhere).map((s) => s.name),
    ['implement'],
  );
});

/** A row of the refusals: the folder it writes, the write, and the reason, and the key where it is one, of each cause of the refusal. */
type Refused = {
  row: string;
  dir: () => string;
  write: (dir: string) => unknown;
  causes: [reason: string, field?: string][];
  asLoaded?: (dir: string) => WorkflowError;
};

/** What `loadWorkflows` refuses a copy of dev with `file` written as `text` with: a folder on disk read as a write reads it. */
const loadRefusal = (file: string, text: string) => {
  const copy = devIn(`copy-${path.basename(file, '.md')}-${Math.random().toString(36).slice(2, 6)}`);
  fs.writeFileSync(path.join(copy, file), text);
  try {
    loadWorkflows(copy);
  } catch (e) {
    return e as WorkflowError;
  }
  return assert.fail(`${file} loaded`);
};

/** dev's steps, in a copy of its own. */
const devSteps = (dir: string) => loadWorkflows(dir) as [StepSpec, StepSpec, StepSpec];

/** What each linked file pointed at held when it was linked, by the path it points at. */
const linkedTo = new Map<string, string>();

/** `file` of `dir` moved out of it and linked back in, where it was. */
const linked = (dir: string, file: string) => {
  const to = path.join(scratch('wf-write-linked-'), file);
  fs.renameSync(path.join(dir, file), to);
  fs.symlinkSync(to, path.join(dir, file));
  linkedTo.set(to, fs.readFileSync(to, 'utf8'));
};

describe('REFUSED at shipped defaults, with the folder as it was, before a byte is written: a write a folder could not take', () => {
  beforeAll(() => {
    fs.writeFileSync(path.join(outside, 'old.md'), 'a step nobody meant to remove\n');
    fs.mkdirSync(path.join(unknown, '.git'));
    fs.writeFileSync(file, 'not a folder\n');
  });
  const outside = scratch('wf-write-outside-');
  const unknown = scratch('wf-write-unknown-');
  const file = path.join(STORE, 'a-file');
  const theirs = path.join(devIn('theirs'), 'review.schema.json');
  const rows: Refused[] = [
    {
      row: 'a folder outside both',
      dir: () => outside,
      write: (dir) => writeWorkflow(ROOT, dir, [step('implement')]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: "a workflows/ no factory names is no repository's",
      dir: () => path.join(outside, 'workflows', 'dev'),
      write: (dir) => writeWorkflow(ROOT, dir, [step('implement')]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: 'a .git no factory names is not known by it',
      dir: () => path.join(unknown, 'workflows', 'dev'),
      write: (dir) => writeWorkflow(ROOT, dir, [step('implement')]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: "the store's workflows/ itself",
      dir: () => STORE,
      write: (dir) => writeWorkflow(ROOT, dir, [step('implement')]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: 'a folder below a workflow',
      dir: () => path.join(devIn('below'), 'ui'),
      write: (dir) => writeWorkflow(ROOT, dir, [step('implement')]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: 'a relative path, resolved',
      dir: () => outside,
      write: () => writeWorkflow(ROOT, path.relative(process.cwd(), outside), [step('implement')]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: 'a key a step does not have, in the words of a folder on disk',
      dir: () => devIn('refused-key'),
      write: (dir) => writeWorkflow(ROOT, dir, [devSteps(dir)[0], { ...devSteps(dir)[1], afer: ['implement'] } as StepDraft]),
      causes: [['FieldValueNotSupported', 'steps[review].afer']],
      asLoaded: () => loadRefusal('review.md', '---\nkind: step\nplace: git\nafer: implement\n---\nreview it\n'),
    },
    {
      row: 'a loop to a step it does not wait on',
      dir: () => devIn('refused-unwaited'),
      write: (dir) => {
        const [implement, review] = devSteps(dir);
        return writeWorkflow(ROOT, dir, [
          implement,
          step('docs', { after: ['implement'] }),
          { ...review, after: ['implement'], loop: 'docs' },
        ]);
      },
      causes: [['FieldValueInvalid', 'steps[review].after']],
    },
    {
      row: 'a loop to itself',
      dir: () => devIn('refused-self'),
      write: (dir) => writeWorkflow(ROOT, dir, [devSteps(dir)[0], { ...devSteps(dir)[1], loop: 'review' }]),
      causes: [['FieldValueInvalid', 'steps[review].loop']],
    },
    {
      row: 'rounds that are no count',
      dir: () => devIn('refused-rounds'),
      write: (dir) => writeWorkflow(ROOT, dir, [devSteps(dir)[0], { ...devSteps(dir)[1], rounds: 0 }]),
      causes: [['FieldValueInvalid', 'steps[review].rounds']],
    },
    {
      row: 'an output schema not there',
      dir: () => devIn('output-absent'),
      write: (dir) => writeWorkflow(ROOT, dir, [devSteps(dir)[0], { ...devSteps(dir)[1], output: { file: 'reviews.schema.json' } }]),
      causes: [['FieldValueNotFound', 'steps[review].output']],
    },
    {
      row: 'an output schema beside another workflow, by a path that climbs',
      dir: () => devIn('output-up'),
      write: (dir) => writeWorkflow(ROOT, dir, [devSteps(dir)[0], { ...devSteps(dir)[1], output: { file: path.relative(dir, theirs) } }]),
      causes: [['FieldValueInvalid', 'steps[review].output']],
    },
    {
      row: 'an output schema by an absolute path',
      dir: () => devIn('output-absolute'),
      write: (dir) => writeWorkflow(ROOT, dir, [devSteps(dir)[0], { ...devSteps(dir)[1], output: { file: theirs } }]),
      causes: [['FieldValueInvalid', 'steps[review].output']],
    },
    {
      row: 'a folder that is a file',
      dir: () => STORE,
      write: () => writeWorkflow(ROOT, file, [step('implement')]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: "a step's file that is a link, rendered through it",
      dir: () => {
        const dir = devIn('linked-render');
        linked(dir, 'review.md');
        return dir;
      },
      write: (dir) => {
        const [implement, review, ship] = devSteps(dir);
        return writeWorkflow(ROOT, dir, [implement, { ...review, rounds: 2 }, ship]);
      },
      causes: [['FieldValueInvalid']],
    },
    {
      row: "a step's file that is a link, its step gone",
      dir: () => {
        const dir = devIn('linked-gone');
        linked(dir, 'review.md');
        return dir;
      },
      write: (dir) => writeWorkflow(ROOT, dir, [devSteps(dir)[0]]),
      causes: [['FieldValueInvalid']],
    },
    {
      row: 'a page that is a link, when a page is given',
      dir: () => {
        const dir = devIn('linked-page');
        linked(dir, 'WORKFLOW.md');
        return dir;
      },
      write: (dir) => writeWorkflow(ROOT, dir, devSteps(dir), '---\ndescription: Theirs.\n---\n'),
      causes: [['FieldValueInvalid']],
    },
    {
      row: 'a tally the closeout cannot hold, in the words of a folder on disk',
      dir: () => devIn('tallied'),
      write: (dir) =>
        writeWorkflow(
          ROOT,
          dir,
          devSteps(dir).map((s) => (s.name === 'review' ? { ...s, tally: ['findings', 'nope'] } : s)),
        ),
      causes: [['FieldValueInvalid', 'steps[review].tally']],
      asLoaded: (dir) => {
        const review = path.join(dir, 'review.md');
        const original = fs.readFileSync(review, 'utf8');
        fs.writeFileSync(review, original.replace(/^budget: 20$/m, 'budget: 20\ntally: findings, nope'));
        try {
          loadWorkflows(dir);
        } catch (e) {
          return e as WorkflowError;
        } finally {
          fs.writeFileSync(review, original);
        }
        return assert.fail('a tally the closeout cannot hold loaded');
      },
    },
  ];
  for (const { row, dir, write, causes, asLoaded } of rows)
    test(row, () => {
      const at = dir();
      const refused = refusal(at, () => write(at));
      assert.deepEqual(codesOf(refused), causes);
      if (asLoaded) assert.deepEqual(codesOf(asLoaded(at)), causes, 'the causes a folder on disk is refused with');
    });
  afterAll(() => {
    assert.equal(fs.readFileSync(file, 'utf8'), 'not a folder\n', 'the file a folder was asked of is untouched');
    for (const [to, was] of linkedTo) assert.equal(fs.readFileSync(to, 'utf8'), was, `${to}, what a link points at, is untouched`);
  });
});

test("a schema given with a step is not what is written or read: the folder's file is", () => {
  const dir = devIn('output');
  const [implement, review] = devSteps(dir);
  const loose = { type: 'object', properties: { x: { type: 'string' } }, required: [], additionalProperties: false } as const;
  const written = writeWorkflow(ROOT, dir, [implement, { ...review, output: { file: 'review.schema.json', schema: loose } } as StepDraft]);
  assert.deepEqual(written.steps.find((s) => s.name === 'review')?.output, review.output);
});

test('a link a write does not touch is no refusal: with no page given, a linked page is left as it is', () => {
  const dir = devIn('linked-kept');
  const steps = devSteps(dir);
  linked(dir, 'WORKFLOW.md');
  assert.deepEqual(writeWorkflow(ROOT, dir, steps).kept, ['implement.md', 'review.md', 'ship.md']);
});

test('a tally the closeout of the step can hold is written, and reads back', () => {
  const dir = devIn('tally-kept');
  writeWorkflow(
    ROOT,
    dir,
    devSteps(dir).map((s) => (s.name === 'review' ? { ...s, tally: ['findings'] } : s)),
  );
  assert.match(fs.readFileSync(path.join(dir, 'review.md'), 'utf8'), /^tally: findings$/m);
  assert.deepEqual(loadWorkflows(dir).find((s) => s.name === 'review')?.tally, ['findings']);
});

/**
 * Whether this filesystem tells `plan.md` from `Plan.md` apart. Where it does not, they are one file, and a step renamed by case is that
 * file renamed.
 */
const caseSensitive = (() => {
  const probe = fs.mkdtempSync(path.join(ROOT, 'case-'));
  fs.writeFileSync(path.join(probe, 'a.md'), '---\nkind: step\nplace: git\n---\n');
  const apart = !fs.existsSync(path.join(probe, 'A.md'));
  fs.rmSync(probe, { recursive: true, force: true });
  return apart;
})();

test('the files of the steps the folder no longer has go before a byte of the new ones is written', () => {
  const dir = devIn('order');
  const [implement, review] = loadWorkflows(dir) as [StepSpec, StepSpec];
  const removals = vi.spyOn(fs, 'rmSync');
  const writes = vi.spyOn(fs, 'writeFileSync');
  let order: string[] = [];
  try {
    writeWorkflow(ROOT, dir, [implement, { ...review, name: 'REVIEW', rounds: 2 }]);
  } finally {
    order = [
      ...removals.mock.calls.map(([at], i) => ({ at: removals.mock.invocationCallOrder[i], said: `removed ${path.basename(String(at))}` })),
      ...writes.mock.calls.map(([at], i) => ({ at: writes.mock.invocationCallOrder[i], said: `wrote ${path.basename(String(at))}` })),
    ]
      .sort((a, b) => a.at - b.at)
      .map((call) => call.said);
    removals.mockRestore();
    writes.mockRestore();
  }
  const wrote = order.indexOf('wrote REVIEW.md');
  assert.ok(wrote >= 0, order.join(', '));
  assert.deepEqual(
    order.slice(0, wrote).sort(),
    ['removed review.md', 'removed ship.md'],
    "both removals come before the write, in readdirSync's order, the filesystem's: where case is not told apart review.md and " +
      'REVIEW.md are one file, and a removal after the write would remove what was written',
  );
  assert.deepEqual(order.slice(wrote), ['wrote REVIEW.md'], 'and nothing is removed after it — implement.md is left as it is');
});

test.skipIf(caseSensitive && 'this filesystem tells implement.md from Implement.md apart, where a rename by case is an ordinary rename')(
  'a step renamed by case keeps its file where the filesystem does not tell case apart',
  () => {
    const dir = devIn('case');
    const [implement] = loadWorkflows(dir) as [StepSpec];
    const done = writeWorkflow(ROOT, dir, [{ ...implement, name: 'Implement' }]);
    assert.deepEqual([done.written, done.removed], [['Implement.md'], ['implement.md', 'review.md', 'ship.md']]);
    assert.deepEqual(
      Object.keys(snapshot(dir)),
      ['Implement.md', 'WORKFLOW.md', 'review.schema.json'],
      'the step it was given is there, under its new name',
    );
    assert.deepEqual(
      loadWorkflows(dir).map((s) => s.name),
      ['Implement'],
      'and the folder reads as that step',
    );
  },
);

test('a line break in a value is written as a literal block, and read back as the one value, never as a key of its own', () => {
  const dir = devIn('names');
  const [implement, review] = loadWorkflows(dir) as [StepSpec, StepSpec];
  writeWorkflow(ROOT, dir, [{ ...implement, check: 'npm test\nharness: codex' }, review]);
  assert.match(fs.readFileSync(path.join(dir, 'implement.md'), 'utf8'), /^check: \|-$/m);
  const [read] = loadWorkflows(dir) as [StepSpec];
  assert.equal(read.check, 'npm test\nharness: codex');
  assert.equal(read.harness, implement.harness);
});

describe('a step sent as its file, and a dry run of a write', () => {
  const found: never = { agents: new Map(), skills: new Map() } as never;
  const sent = '---\nkind: step\nplace: git\n# Kept as written.\ncheck: npm test\n---\nDo it.\n';
  const options = { anywhere: true, found };

  test('a step sent as its text is written byte for byte, comment and all, reads back, and a second write of the same bytes keeps it', () => {
    const dir = path.join(STORE, 'texted');
    const first = writeWorkflowAt(ROOT, dir, [{ name: 'plan', text: sent }], '---\ndescription: A test workflow.\n---\n', options);
    assert.equal(fs.readFileSync(path.join(dir, 'plan.md'), 'utf8'), sent);
    assert.deepEqual(first.written, ['WORKFLOW.md', 'plan.md']);
    assert.deepEqual(
      loadWorkflows(dir).map((s) => s.name),
      ['plan'],
    );
    const again = writeWorkflowAt(ROOT, dir, [{ name: 'plan', text: sent }], '---\ndescription: A test workflow.\n---\n', options);
    assert.deepEqual([again.written, again.kept], [[], ['WORKFLOW.md', 'plan.md']]);
  });

  test('a dry run judges the folder and writes nothing, and answers what a write would write', () => {
    const dir = path.join(STORE, 'dried');
    const plan = '---\nkind: step\nplace: git\n---\nPlan it.\n';
    const dry = writeWorkflowAt(ROOT, dir, [{ name: 'plan', text: plan }], '---\ndescription: A test workflow.\n---\n', {
      ...options,
      dryRun: true,
    });
    assert.deepEqual(dry.written, ['WORKFLOW.md', 'plan.md']);
    assert.equal(fs.existsSync(dir), false, 'a folder that was not there is not made');
    refusal(dir, () =>
      writeWorkflowAt(ROOT, dir, [{ name: 'plan', text: '---\nkind: step\nplace: git\nretry: 2\n---\nPlan it.\n' }], undefined, {
        ...options,
        dryRun: true,
      }),
    );
  });
});
