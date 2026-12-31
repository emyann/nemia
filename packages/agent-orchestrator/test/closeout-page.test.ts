/**
 * A step's closeout on a run's detail (`closeoutIn`), read in either version: a v1 closeout's body, its values, each linked only where it
 * is an http(s) address (`valueOf`), and what the run refuses of its envelope; a v0 closeout converted, its first line the summary and
 * its whole text the body. And what a step's files and values link: the run's own `closeout.json` is no file of the step's folder
 * listing (`folderFiles`), and a picture a step's browser wrote into its files directory is linked and drawn where the same picture
 * under `/tmp/playwright-mcp`, where a step's browser wrote before, is its path alone (`artifactOf`).
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { closeoutNarrowed, type GateAsks } from 'objects';
import { artifactsDir } from '../src/store-files/paths.store.ts';
import type { Views } from '../src/summary/reads.verb.ts';
import type { Run } from '../src/run.ts';
import type { StepSpec } from '../src/workflow.ts';
import { closeoutIn, commandWordsIn, gateAsksOf } from '../src/resource/tries.verb.ts';
import { gateChanges } from '../src/gate-changes/gate-changes.ts';
import type { Closeout } from '../src/closeout/index.ts';
import type { CommandPrintedRead } from '../src/command-node/command-node.verb.ts';
import { artifactOf, folderFiles, valueOf } from '../src/resource/files.store.ts';
import { toldOf } from '../src/resource/told.verb.ts';
import { approvedSection, fromSection, retrySection } from '../src/brief/brief-sections.ts';
import { fromRunSection } from '../src/brief/handed.ts';
import { artifactsContract } from '../src/artifacts/artifacts.ts';
import type { PlaceService } from '../src/place/place.store.ts';
import { run as aRun } from './assessed.ts';
import { STORE } from './ambient.ts';

const RUN = { id: 'r-closeout', steps: {} } as unknown as Run;
const STEP = { name: 'implement', kind: 'step' as const, after: [], body: 'x' } as unknown as StepSpec;

/** The closeout `said` as the step's detail reads it, off an engine whose task holds it as its last attempt's. */
const read = (said: unknown) =>
  closeoutIn(
    STORE,
    RUN,
    'implement',
    STEP,
    't1',
    new Map([['t1', { state: { attempts: [{ closeout: said }] } }]]) as unknown as Views,
    [STEP],
    new Map(),
    null,
  );

describe("closeoutIn: a step's closeout read in either version", () => {
  test('a v1 closeout gives its body and its values, linked only where a value is an http(s) address, and its envelope refused', () => {
    const c = read({
      apiVersion: 'nemia/v1',
      outcome: 'done',
      summary: 'Opened the pull request.',
      body: '## What\n\nAll of it.',
      artifacts: [
        { name: 'PR', value: 'https://example.com/pr/1' },
        { name: 'script', value: 'javascript:alert(1)' },
        { name: 'version', value: '0.4.0' },
      ],
      needs: 'look at it',
    })!;
    assert.deepEqual([c.apiVersion, c.summary, c.body], ['nemia/v1', 'Opened the pull request.', '## What\n\nAll of it.']);
    assert.deepEqual(c.values, [
      { name: 'PR', value: 'https://example.com/pr/1', link: 'https://example.com/pr/1' },
      { name: 'script', value: 'javascript:alert(1)', link: null },
      { name: 'version', value: '0.4.0', link: null },
    ]);
    assert.equal(c.refused.length, 1);
    assert.match(c.refused[0], /`needs` is set on a `done` closeout/);
  });
  test('a v0 closeout is converted on read: its first line the summary, its whole text the body, nothing refused', () => {
    const c = read({ outcome: 'done', summary: 'First line.\n\nMore.', artifacts: ['a.md'], needs: 'x' })!;
    assert.deepEqual(
      [c.apiVersion, c.summary, c.body, c.values, c.refused, c.artifacts],
      [null, 'First line.', 'First line.\n\nMore.', [], [], [{ path: 'a.md', relativePath: 'a.md' }]],
    );
  });
});

describe("closeoutIn: a command node's try is served the closeout its exit and answer sign", () => {
  const NODE = { ...STEP, name: 'approve', run: 'node approve.ts' } as unknown as StepSpec;
  const nodeRun = { id: 'r-command', steps: { approve: { taskId: 't2' } } } as unknown as Run;
  const attempt = (a: object, id = 't1') => new Map([[id, { state: { attempts: [a] } }]]) as unknown as Views;
  const served = (a: object, printed: CommandPrintedRead = new Map(), id = 't1') =>
    closeoutIn(STORE, nodeRun, 'approve', NODE, id, attempt(a, id), [NODE], printed, null);
  test("an answer's summary is the line, the answer's text its raw", () => {
    const text = '{"summary":"Approved 3 candidates","approved":3}';
    const c = served({ exitCode: 0, terminationMessage: text })!;
    assert.deepEqual([c.outcome, c.summary, c.raw], ['done', 'Approved 3 candidates', text]);
  });
  test('an answer that gives none says its exit and the last line it printed on stdout', () => {
    const printed = new Map([['t1', { stdout: 'approve: committed the approval of 3 candidates at 1a2b3c4', stderr: undefined }]]);
    assert.equal(served({ exitCode: 0 }, printed)!.summary, 'exit 0: approve: committed the approval of 3 candidates at 1a2b3c4');
  });
  test('no answer and nothing read says the exit alone', () => {
    assert.equal(served({ exitCode: 0 })!.summary, 'exit 0');
  });
  test('a non-zero exit is served no closeout', () => {
    assert.equal(served({ exitCode: 1 }), null);
  });
  test("a try behind the current one is served its own task's closeout", () => {
    const printed = new Map([['t0', { stdout: 'earlier try said this', stderr: undefined }]]);
    assert.equal(served({ exitCode: 0 }, printed, 't0')!.summary, 'exit 0: earlier try said this');
  });
});

describe("commandWordsIn: the line a command step's failed try says", () => {
  const NODE = { ...STEP, name: 'approve', run: 'node approve.ts' } as unknown as StepSpec;
  const views = (exitCode: number) => new Map([['t1', { state: { attempts: [{ exitCode }] } }]]) as unknown as Views;
  const printed = new Map([['t1', { stdout: 'out', stderr: 'approve: refused' }]]);
  test('exit 1 says its exit and the last line of its stderr', () => {
    assert.equal(commandWordsIn(NODE, 't1', views(1), printed), 'exit 1: approve: refused');
  });
  test('a clean exit, and a step that is no command node, say none', () => {
    assert.equal(commandWordsIn(NODE, 't1', views(0), printed), null);
    assert.equal(commandWordsIn(STEP, 't1', views(1), printed), null);
  });
});

describe('closeoutIn: the shape of each field it serves', () => {
  const properties = { pr: { type: ['string', 'null'] }, notes: { type: 'string' } };
  const output = { file: 'o.json', schema: { type: 'object', properties, required: ['pr', 'notes'], additionalProperties: false } };
  const said = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', artifacts: [], pr: 'https://x.test/pr/1', notes: 'n' };
  const served = (step: StepSpec) =>
    closeoutIn(
      STORE,
      RUN,
      'implement',
      step,
      't1',
      new Map([['t1', { state: { attempts: [{ closeout: said }] } }]]) as unknown as Views,
      [step],
      new Map(),
      null,
    )!;
  test('a step whose output marked a field `link` serves its shape', () => {
    const c = served({ ...STEP, output: { ...output, shapes: { pr: 'link' } } } as unknown as StepSpec);
    assert.deepEqual(c.shapes, { pr: 'link' });
    assert.deepEqual(Object.keys(c.schema), ['pr', 'notes']);
  });
  test('a run frozen before shapes were kept serves none, and still reads', () => {
    const c = served({ ...STEP, output } as unknown as StepSpec);
    assert.equal(c.shapes, undefined);
    assert.equal(c.output.pr, 'https://x.test/pr/1');
  });
  test('a step serves who asked for each field it serves, off its frozen output', () => {
    const owners = {
      pr: { by: 'agent', name: 'builder', file: 'builder.json' },
      notes: { by: 'step', name: 'implement', file: 'o.json' },
      replies: { by: 'step', name: 'implement', file: 'o.json' },
    };
    const c = served({ ...STEP, agent: { name: 'builder' }, output: { ...output, owners } } as unknown as StepSpec);
    assert.deepEqual(c.owners, { pr: owners.pr, notes: owners.notes });
  });
  test('a run frozen before who asked was kept, its step with an agent, serves none, and still reads', () => {
    const c = served({ ...STEP, agent: { name: 'builder' }, output } as unknown as StepSpec);
    assert.equal('owners' in c, false);
    assert.equal(c.output.pr, 'https://x.test/pr/1');
  });
});

describe('closeoutIn: the counts a step declares', () => {
  const said = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', artifacts: [], issues: [{ open: true }, { open: false }] };
  const served = (step: StepSpec) =>
    closeoutIn(
      STORE,
      RUN,
      'implement',
      step,
      't1',
      new Map([['t1', { state: { attempts: [{ closeout: said }] } }]]) as unknown as Views,
      [step],
      new Map(),
      null,
    )!;
  test('each tally its step declares is valued off the closeout, in the step order', () => {
    const c = served({ ...STEP, tally: ['issues', 'issues.open'] });
    assert.deepEqual(c.tallies, [
      { tally: 'issues', value: 2 },
      { tally: 'issues.open', value: 1 },
    ]);
  });
  test('a step that declares none serves none, whatever its output holds', () => {
    assert.deepEqual(served(STEP).tallies, []);
  });
});

describe("what a step's values and files link: valueOf, folderFiles, artifactOf", () => {
  test('valueOf links an http(s) address', () => {
    assert.equal(valueOf({ name: 'a', value: 'http://x.test/a' }).link, 'http://x.test/a');
  });
  test('valueOf links no other scheme', () => {
    assert.equal(valueOf({ name: 'a', value: 'ftp://x.test/a' }).link, null);
  });
  test('valueOf links no address inside words', () => {
    assert.equal(valueOf({ name: 'a', value: 'see https://x.test' }).link, null);
  });
  test("a step's folder listing leaves out the closeout.json the run wrote there", () => {
    const dir = artifactsDir(STORE, RUN, 'implement');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'closeout.json'), '{}');
    fs.writeFileSync(path.join(dir, 'notes.md'), 'n');
    assert.deepEqual(
      folderFiles(RUN, 'implement', dir, 'artifacts').files.map((f) => f.path),
      [path.join(dir, 'notes.md')],
    );
  });
  const pictures = { id: 'r-pictures' };
  test('a picture in the step files directory reads with its url and as an image', () => {
    const dir = artifactsDir(STORE, pictures, 'design');
    fs.mkdirSync(dir, { recursive: true });
    const picture = path.join(dir, 'page-1.png');
    fs.writeFileSync(picture, 'png');
    assert.deepEqual(artifactOf(STORE, pictures, 'design', picture, null), {
      path: picture,
      relativePath: 'page-1.png',
      name: 'page-1.png',
      url: '/api/runs/r-pictures/steps/design/files/page-1.png',
      kind: 'image',
      size: 3,
    });
  });
  test('a nested file named by its path from the workspace is served where the run collected it, and is its path once the copy is gone', () => {
    const copy = path.join(artifactsDir(STORE, pictures, 'design'), 'apps', 'web', 'card.png');
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    fs.writeFileSync(copy, 'png');
    const named = 'apps/web/card.png';
    const row = { path: named, relativePath: named };
    assert.deepEqual(artifactOf(STORE, pictures, 'design', named, null), {
      ...row,
      name: named,
      url: '/api/runs/r-pictures/steps/design/files/apps%2Fweb%2Fcard.png',
      kind: 'image',
      size: 3,
    });
    fs.rmSync(copy);
    assert.deepEqual(artifactOf(STORE, pictures, 'design', named, null), row);
    const pruned = {
      ...pictures,
      pruned: { at: 'then', worktrees: [], artifacts: { at: 'then', bytes: 3, path: '/x' } },
    } as unknown as Run;
    assert.deepEqual(artifactOf(STORE, pruned, 'design', named, null), row);
  });
  test('one under /tmp/playwright-mcp, by its path alone', () => {
    assert.deepEqual(artifactOf(STORE, pictures, 'design', '/tmp/playwright-mcp/page-1.png', null), {
      path: '/tmp/playwright-mcp/page-1.png',
    });
  });
  test("every file a step's folder lists carries its path from that folder, one that is a directory included", () => {
    const dir = artifactsDir(STORE, { id: 'r-relative' }, 'implement');
    fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'shot.png'), 'png');
    const files = folderFiles(RUN, 'implement', dir, 'artifacts').files;
    assert.deepEqual(
      files.map((f) => f.relativePath),
      ['shot.png', 'sub'],
    );
    for (const f of files) assert.equal(path.dirname(path.resolve(dir, f.relativePath ?? '/')), path.resolve(dir));
  });
  describe('a named file carries its path from the step folder that holds it, and none outside every one', () => {
    const dir = artifactsDir(STORE, pictures, 'design');
    const work = path.join(STORE, 'folders', 'r-pictures-design');
    const rows: [string, string, string | null, string | undefined][] = [
      ['a picture in the artifacts folder', path.join(dir, 'page-1.png'), null, 'page-1.png'],
      ['one nested under it', path.join(dir, 'sub', 'x.png'), null, path.join('sub', 'x.png')],
      ['a path from the workspace root', 'notes/./x.md', null, path.join('notes', 'x.md')],
      ["a folder run's absolute path in its own folder", path.join(work, 'out', 'y.md'), work, path.join('out', 'y.md')],
      ['an absolute path in no folder of the step', '/tmp/playwright-mcp/page-1.png', work, undefined],
      ['one that climbs out of the workspace', '../x', null, undefined],
      ["the run's own closeout", 'closeout.json', null, undefined],
    ];
    for (const [name, file, folder, relative] of rows) {
      test(name, () => {
        assert.equal(artifactOf(STORE, pictures, 'design', file, folder).relativePath, relative);
      });
    }
  });
});

describe('what a step was told: its task cut back into the sections the run composed, each with whose words it carries', () => {
  let record!: ReturnType<typeof aRun>;
  let task!: string;
  let views!: Views;
  let parts!: import('../src/runner.ts').TaskPart[];
  beforeAll(() => {
    record = aRun(
      { design: 't-d', implement: 't-i' },
      {
        id: 'r-told',
        stepsFiles: 'ab',
        after: ['parent-a1'],
        approvals: [{ step: 'design', try: 1, at: '2026-01-01T00:00:00Z', message: 'Go on.' }],
      },
    );
    task = [
      'Opened by the run.',
      '',
      '## What was asked for',
      '',
      'Add a flag.',
      '',
      '## From nowhere',
      '',
      'A heading of the card that names no step of the run.',
      fromSection('design', steps, () => said),
      approvedSection(implement, record, steps),
      retrySection(implement, { try: 2, by: 'retries', mode: 'fresh', resumed: false, status: 'failed', refusal }),
      fromRunSection(parent),
      artifactsContract('/a/implement'),
    ].join('\n');
    views = new Map([['t-i', { state: { brief: task } }]]) as unknown as Views;
    parts = toldOf(record, 'implement', steps, views, {} as PlaceService['Service']).taskParts ?? [];
  });
  const findings = { type: 'array', items: { type: 'string' } };
  const design = {
    name: 'design',
    kind: 'step' as const,
    after: [],
    body: 'd',
    gate: true,
    output: { file: 'd.json', schema: { type: 'object', properties: { findings }, required: ['findings'], additionalProperties: false } },
  } as unknown as StepSpec;
  const implement = { name: 'implement', kind: 'step' as const, after: ['design'], consumes: ['design'], body: 'i' } as unknown as StepSpec;
  const steps = [design, implement];
  const said = { outcome: 'done' as const, summary: 's', artifacts: [], output: { findings: ['one'] } };
  const parent = { run: 'parent-a1', asked: 'Lay the ground.', steps: [], how: 'waited' as const, succeeded: true };
  const refusal = { command: 'npm test', verdict: 1 as const, stdout: '## not a heading of the brief', stderr: '' };
  test('each section is cut with its source, and a step or check part names the step that gave it', () => {
    assert.deepEqual(
      parts.map((p) => (p.kind === 'from' ? ['from', p.run, p.how] : [p.source, p.step])),
      [
        ['run', undefined],
        ['person', undefined],
        ['step', 'design'],
        ['person', undefined],
        ['run', undefined],
        ['check', 'implement'],
        ['from', 'parent-a1', 'waited'],
        ['run', undefined],
      ],
    );
  });
  test("a card's heading that names no step stays inside the person's part", () => {
    const asked = parts[1];
    assert.ok(asked.kind === 'text' && asked.text.includes('## From nowhere'));
  });
  test('the parts, joined, give the task back', () => {
    const texts = parts.map((p) => (p.kind === 'text' ? p.text : `## From run ${p.run}\n${p.body}`));
    assert.equal(texts.join('\n'), task);
  });
});

describe("closeoutIn: a step's closeout view", () => {
  const OUTPUT = {
    file: 'x.schema.json',
    schema: {
      type: 'object' as const,
      properties: { report: { type: 'string' }, extra: { type: 'string' } },
      required: ['report', 'extra'],
      additionalProperties: false as const,
    },
  };
  const VIEW = {
    file: 'x.view.json',
    spec: {
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['group'] },
        group: { type: 'Group', props: { title: 'Report' }, children: ['field:report'] },
      },
    },
  };
  const said = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', report: 'all of it', extra: 'one more', artifacts: [] };
  const viewOf = (step: StepSpec) =>
    closeoutIn(
      STORE,
      RUN,
      'implement',
      step,
      't1',
      new Map([['t1', { state: { attempts: [{ closeout: said }] } }]]) as unknown as Views,
      [step],
      new Map(),
      null,
    )?.view;

  test("a step that wrote a view is served it, filled: its fields placed by name drawn, the one it did not place closing the root, with source 'authored'", () => {
    const view = viewOf({ ...STEP, output: { ...OUTPUT, view: VIEW } });
    assert.equal(view?.source, 'authored');
    assert.deepEqual(view?.elements.root?.children, ['group', 'field:extra']);
    assert.equal(view?.elements.group?.type, 'Group');
    assert.deepEqual(view?.elements['field:report']?.props, { text: { $state: '/output/report' } });
  });
  test('a group whose title is bound to a field that holds nothing is left out, and the field it held closes the root', () => {
    const root = { type: 'Stack', props: {}, children: ['group'] };
    const group = { type: 'Group', props: { title: { $state: '/output/unset' } }, children: ['field:report'] };
    const view = viewOf({
      ...STEP,
      output: { ...OUTPUT, view: { file: 'x.view.json', spec: { root: 'root', elements: { root, group } } } },
    });
    assert.equal(view?.source, 'authored');
    assert.deepEqual(view?.elements.root?.children, ['field:extra', 'field:report']);
    assert.deepEqual(view?.elements['field:report']?.props, { text: { $state: '/output/report' } });
  });
  test('a view frozen with a part this catalog lacks is served with its field drawn by the default, where the node stood', () => {
    const elements = {
      root: { type: 'Stack', props: {}, children: ['field:extra', 'chart'] },
      'field:extra': { type: 'Chart', props: {}, children: [] },
      chart: { type: 'Chart', props: { of: { $state: '/output/report' } }, children: [] },
    };
    const view = viewOf({ ...STEP, output: { ...OUTPUT, view: { file: 'x.view.json', spec: { root: 'root', elements } } } });
    assert.equal(view?.source, 'authored');
    assert.deepEqual(view?.elements.root?.children, ['field:extra', 'field:report']);
    assert.deepEqual(view?.elements['field:extra'], { type: 'Prose', props: { text: { $state: '/output/extra' } }, children: [] });
  });
  test("a step that wrote none, as every run frozen before views is, is served the default view, source 'default'", () => {
    const view = viewOf({ ...STEP, output: OUTPUT });
    assert.equal(view?.source, 'default');
    assert.deepEqual(view?.elements.root?.children, ['field:report', 'field:extra']);
  });
});

describe("closeoutIn: a step's gate view", () => {
  const text = { type: 'string' };
  const list = { type: 'array', items: text };
  const OUTPUT = {
    file: 'x.schema.json',
    schema: {
      type: 'object' as const,
      properties: { report: text, risks: list, tests: list, cost: { type: 'number' } },
      required: ['report', 'risks', 'tests', 'cost'],
      additionalProperties: false as const,
    },
  };
  const count = (field: string) => ({
    type: 'Count',
    props: { items: { $state: `/output/${field}` }, one: 'one', many: 'many' },
    children: [],
  });
  const NOTHING: GateAsks = { questions: [], asks: [], files: false, changes: false, budgets: false };
  const gateOf = (elements: Record<string, unknown> | null, given: Record<string, unknown>, asks: GateAsks | null = NOTHING) => {
    const written = elements && { gateView: { file: 'x.gate-view.json', spec: { root: 'root', elements } } };
    const step = { ...STEP, output: { ...OUTPUT, ...written } } as StepSpec;
    const said = {
      apiVersion: 'nemia/v1',
      outcome: 'done',
      summary: 's',
      artifacts: [],
      report: null,
      risks: [],
      tests: [],
      cost: 0,
      ...given,
    };
    return closeoutIn(
      STORE,
      RUN,
      'implement',
      step,
      't1',
      new Map([['t1', { state: { attempts: [{ closeout: said }] } }]]) as unknown as Views,
      [step],
      new Map(),
      asks,
    );
  };
  const root = (...children: string[]) => ({ type: 'Stack', props: {}, children });

  test('is served short, its props bound and no value repeated, an empty field left out and none added', () => {
    const served = gateOf(
      { root: root('field:report', 'risks', 'tests'), risks: count('risks'), tests: count('tests') },
      { report: 'all of it', risks: ['a', 'b'] },
    );
    assert.deepEqual(served?.gateView, {
      source: 'authored',
      root: 'root',
      elements: {
        root: root('field:report', 'risks'),
        'field:report': { type: 'Prose', props: { text: { $state: '/output/report' } }, children: [] },
        risks: count('risks'),
      },
    });
    assert.equal(served?.view?.source, 'default', 'the closeout keeps its own view');
  });
  test("gives its place to Nemia's where every field it reads is empty", () => {
    const { source, elements } = gateOf({ root: root('risks'), risks: count('risks') }, { report: 'x' })?.gateView ?? {};
    assert.deepEqual([source, elements?.root?.children, elements?.['hands-on']?.children], ['default', ['hands-on'], ['lead']]);
  });
  test('leaves out a part handed a value it does not take, with the group that held it alone', () => {
    const group = { type: 'Group', props: { title: 'Cost' }, children: ['figure'] };
    const figure = { type: 'Prose', props: { text: { $state: '/output/cost' } }, children: [] };
    const served = gateOf({ root: root('field:report', 'group'), group, figure }, { report: 'x', cost: 3 });
    assert.deepEqual(Object.keys(served?.gateView?.elements ?? {}).sort(), ['field:report', 'root']);
    assert.equal(gateOf({ root: root('group'), group, figure }, { cost: 3 })?.gateView?.source, 'default');
  });
  test('a part this catalog lacks is the field it read, drawn by the default where it stood', () => {
    const chart = { type: 'Chart', props: { of: { $state: '/output/report' } }, children: [] };
    const served = gateOf({ root: root('chart', 'risks'), chart, risks: count('risks') }, { report: 'x', risks: ['a'] });
    assert.deepEqual(served?.gateView?.elements.root?.children, ['field:report', 'risks']);
    assert.equal(served?.gateView?.elements['field:report']?.type, 'Prose');
  });
  test("a view of the step's files alone is served where the closeout names one, and gives its place where it names none", () => {
    const view = {
      root: root('risks', 'files'),
      risks: count('risks'),
      files: { type: 'Files', props: { title: 'To look at' }, children: [] },
    };
    assert.deepEqual(gateOf(view, { artifacts: [{ path: 'shot.png' }] })?.gateView?.elements, { root: root('files'), files: view.files });
    assert.equal(gateOf(view, {})?.gateView?.source, 'default');
  });
  test("a step that wrote none, as every run frozen before is, serves Nemia's; one with no gate, or an earlier try, serves none", () => {
    const dir = artifactsDir(STORE, RUN, 'implement');
    fs.mkdirSync(dir, { recursive: true });
    for (const name of ['gate.png', 'gate.json']) fs.writeFileSync(path.join(dir, name), '{}');
    const naming = (name: string) => ({ report: 'x', risks: ['a'], artifacts: [{ path: path.join(dir, name) }] });
    const given = naming('gate.png');
    for (const name of ['gate.json', 'gone.png'])
      assert.deepEqual(gateOf(null, naming(name))?.gateView?.elements.root?.children, ['hands-on'], `no frame shows ${name}`);
    const served = gateOf(null, given)?.gateView;
    assert.deepEqual([served?.source, served?.elements.root?.children], ['default', ['files', 'hands-on']]);
    assert.equal(gateOf(null, given, null)?.gateView, undefined);
    assert.equal(gateOf({ root: root('field:report') }, given, null)?.gateView, undefined);
  });
  test('what approving acts on and an author left out is served after their view', () => {
    const asks = { ...NOTHING, files: true, questions: ['tests'], changes: true, budgets: true };
    const served = gateOf({ root: root('field:report') }, { report: 'x', tests: ['a'] }, asks)?.gateView;
    assert.equal(served?.source, 'authored');
    assert.deepEqual(served?.elements.root?.children, ['field:report', 'changed-files', 'changes', 'field:tests', 'budgets']);
  });
  test('a group dropped at serving, its bound title empty, takes no question with it', () => {
    const group = { type: 'Group', props: { title: { $state: '/output/cost' } }, children: ['field:tests'] };
    const served = gateOf(
      { root: root('field:report', 'group'), group },
      { report: 'x', tests: ['a'] },
      { ...NOTHING, questions: ['tests'] },
    );
    assert.deepEqual(served?.gateView?.elements.root?.children, ['field:report', 'field:tests']);
    assert.equal(served?.gateView?.elements['field:tests']?.type, 'Questions');
  });
  test('a read that names no field, or not every one, leaves it out', () => {
    const served = gateOf({ root: root('field:report') }, { report: 'x' }) as unknown as Parameters<typeof closeoutNarrowed>[0];
    assert.equal(closeoutNarrowed(served, undefined).gateView, undefined);
    assert.equal(closeoutNarrowed(served, ['report']).gateView, undefined);
    assert.notEqual(closeoutNarrowed(served, ['*']).gateView, undefined);
  });
});

describe('gateAsksOf: what approving a gate acts on, as the gate lists it', () => {
  const plan = { ...STEP, name: 'plan', gate: true, after: ['find'] } as StepSpec;
  const find = { ...STEP, name: 'find' };
  const file = { kind: 'card', name: 'file', after: ['plan'], forEach: 'find.cards' } as unknown as StepSpec;
  const run = { id: 'r1', steps: {} } as unknown as Run;
  const cards = [{ kind: 'Card', name: 'fix-it', action: 'create', body: 'Fix it.', files: [], labels: [], resourceVersion: null }];
  const said = (step: string) => ({ outcome: 'done', output: step === 'find' ? { cards } : {} }) as unknown as Closeout;
  const none = () => undefined;

  test('it names the changes another step lists, exactly where the gate lists them', () => {
    const steps = [find, plan, file];
    const listed = gateChanges(run, plan, steps, said);
    assert.equal(listed?.length, 1);
    assert.deepEqual(gateAsksOf(run, plan, steps, said, none), { questions: [], asks: [], files: false, changes: true, budgets: false });
    assert.equal(gateAsksOf(run, plan, [find, plan], said, none)?.changes, false);
  });
  test('it is null for a step with no gate', () => assert.equal(gateAsksOf(run, find, [find], said, none), null));
});
