/**
 * The format read from a folder on disk: an empty or missing folder, a README, a folder of workflows, the shipped examples, every key
 * read, the keys' meanings, a step's `output:` schema file, `workflowFolder`'s lookup, the former lines `nemia start` is told of, a
 * skill's `rules.json`, the round trip of every folder there is, and the words a person reads. A step file's own keys, the list
 * entries, the former names and `renderStep` are tables beside the parser (`src/workflow/step-file.test.ts`); the structure of a
 * workflow is `src/workflow/validate.test.ts`; a step's name and `parseFolder`, `src/folder/folder.test.ts`.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseWorkflow, WorkflowError } from '../src/workflow.ts';
import { workflowBody, workflowDescription, workflowFolder, workflowPageRefused } from '../src/folder/folder.store.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import {
  pageHanding,
  pageSettings,
  stepNameRefusal,
  workflowPageComposed,
  workflowPageParts,
  workflowPageRefusal,
} from '../src/folder/folder.ts';
import { stepSetRefusal } from '../src/workflow/index.ts';
import { CLOSEOUT_FIELDS, outputFields, NODE_KEY_MEANINGS, NODE_KEYS, type NodeKey } from '../src/workflow.ts';
import { agentsDir, parseFolder, renderStep, writtenAfter, type StepDraft } from '../src/workflow.ts';
import { skillsFor } from '../src/skills/read.store.ts';
import { loadAgents } from '../src/agents/read.store.ts';
import {
  cardRetired,
  codexModeLine,
  codexModeWritten,
  formerKeyLine,
  formerKeysIn,
  harnessPromptLine,
  parseAgent,
} from '../src/workflow.ts';
import { formerKeyLines } from '../src/folder/folder.store.ts';
import { Schema } from 'effect';
import { WorkflowDir } from '../src/folder/folder.model.ts';
import { formerFenceLine, placeLine } from '../src/former/former.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM_DEV, teamCopy } from './team.ts';

/**
 * That `message` opens on `at` — the step or file it is about — and names each of `named`: the line as written, and the key, line or
 * command its fix names. The sentence around them is the code's to word ("Errors say what to do next", CLAUDE.md).
 */
const names = (message: string, at: string, ...named: string[]) => {
  assert.ok(message.startsWith(at), `opens on ${at}: ${message}`);
  for (const name of named) assert.ok(message.includes(name), `names ${name}: ${message}`);
  return true as const satisfies true;
};

/** A refusal of a `WorkflowError` with exit 2 whose causes' codes are `expected`: for `assert.throws`. */
const codesAre = (expected: unknown[]) => (e: unknown) => {
  assert.ok(e instanceof WorkflowError, String(e));
  assert.equal(e.exitCode, 2);
  assert.deepEqual(codesOf(e), expected);
  return true;
};

/** The reason, and the key where there is one, of each cause of a refusal. */
const codesOf = (e: WorkflowError) => e.causes.map(({ reason, field }) => (field === undefined ? [reason] : [reason, field]));

/** A strict output schema: `findings`, each a file, a line and what would go wrong. */
const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: { file: { type: 'string' }, line: { type: ['integer', 'null'] }, what: { type: 'string' } },
        required: ['file', 'line', 'what'],
        additionalProperties: false,
      },
    },
  },
  required: ['findings'],
  additionalProperties: false,
};

/** `FINDINGS`, and `again`: what a step with `loop:` declares. */
const LOOPING = {
  ...FINDINGS,
  properties: { ...FINDINGS.properties, again: { type: 'boolean' } },
  required: ['findings', 'again'],
};
test('an empty or missing folder says so', () => {
  const dir = scratch('wf-');
  assert.throws(() => loadWorkflows(dir), codesAre([['FieldValueRequired']]));
  assert.throws(() => loadWorkflows(path.join(dir, 'nope')), codesAre([['FieldValueNotFound']]));
});

/** A folder holding `files`, by name. */
const folder = (files: Record<string, string>) => {
  const dir = scratch('wf-readme-');
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
};

/** What `loadWorkflows` refused `dir` with; fails the test if it loaded. */
const folderRefusal = (dir: string) => {
  try {
    loadWorkflows(dir);
  } catch (e) {
    assert.ok(e instanceof WorkflowError, String(e));
    return e satisfies WorkflowError;
  }
  return assert.fail(`${dir} loaded, and should have been refused`) satisfies WorkflowError;
};

test("a README or a WORKFLOW.md in a workflow folder is not a step, and the page's description is the workflow's", () => {
  const dir = folder({
    'WORKFLOW.md': '---\ndescription: Implement what was asked, then review it.\n---\n# dev\n\nA body.\n',
    'README.md': '# dev\n\nPeople read this.\n',
    'implement.md': '---\nkind: step\nplace: git\nharness: claude\n---\nImplement it.\n',
    'review.md': '---\nkind: step\nafter: implement\nplace: git\n---\nReview it.\n',
  });
  assert.deepEqual(
    loadWorkflows(dir).map((s) => s.name),
    ['implement', 'review'],
  );
  assert.equal(workflowDescription(dir), 'Implement what was asked, then review it.');
  assert.equal(workflowBody(dir), '# dev\n\nA body.\n');

  const lower = folder({
    'workflow.md': '---\ndescription: A change a person will see.\nowner: ui\n---\n',
    'implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n',
  });
  assert.deepEqual(
    loadWorkflows(lower).map((s) => s.name),
    ['implement'],
    'a page in any case, with frontmatter a step would be refused for, is skipped, not parsed',
  );
  assert.equal(workflowDescription(lower), 'A change a person will see.');
  assert.equal(workflowBody(lower), null, 'a page with no body has none');

  assert.equal(
    workflowDescription(folder({ 'implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n' })),
    null,
    'no page: no description',
  );
  assert.equal(
    workflowDescription(
      folder({ 'README.md': '# dev\n\nA README is not read.\n', 'implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n' }),
    ),
    null,
    'a README says nothing of the workflow',
  );
  assert.equal(workflowDescription(path.join(scratch('wf-none-'), 'no-such-folder')), null);

  const frozen = folder({
    'README.md': '# dev\n\nA run began on this folder.\n',
    'implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n',
  });
  assert.deepEqual(
    loadWorkflows(frozen).map((s) => s.name),
    ['implement'],
    'a run already going on a folder that holds a README and no page still reads its steps, and no step is named README',
  );
});

test('a folder with no page, no description or a description over two lines says so, naming the fix', () => {
  const step = { 'implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n' };
  assert.match(workflowPageRefused(folder({ 'README.md': '# dev\n', ...step })) ?? '', /WORKFLOW\.md/);
  assert.match(workflowPageRefused(folder({ 'WORKFLOW.md': '# dev\n', ...step })) ?? '', /description/);
  assert.match(workflowPageRefused(folder({ 'WORKFLOW.md': '---\ndescription: "a\\nb"\n---\n', ...step })) ?? '', /one line/);
  assert.equal(workflowPageRefused(folder({ 'WORKFLOW.md': '---\ndescription: Plan.\n---\n', ...step })), undefined);
});

test('the parts of a page, read and written: a part given is written, a part left out kept, nothing changed writes nothing', () => {
  const tool = { name: 'tool', message: 'the tool', check: 'command -v tool' };
  const onDisk =
    '---\ndescription: Plan.\nneeds:\n  - name: tool\n    message: the tool\n    check: command -v tool\nowner: ops\n---\n# dev\n';
  assert.deepEqual(workflowPageParts(onDisk).others, { owner: 'ops' });
  assert.equal(workflowPageComposed(onDisk, {}), undefined, 'none given: nothing to write');
  assert.equal(
    workflowPageComposed(onDisk, { description: 'Plan.', needs: [tool], body: '# dev\n' }),
    undefined,
    'the parts read and given back: nothing to write',
  );
  const bodyOnly = workflowPageComposed(onDisk, { body: '# again\n' }) ?? '';
  assert.equal(bodyOnly, onDisk.replace('# dev', '# again'), "a body alone: the page's frontmatter is kept, in its order");
  const none = workflowPageComposed(onDisk, { needs: [] }) ?? '';
  assert.doesNotMatch(none, /needs/, 'an empty list takes the needs away');
  assert.match(none, /owner: ops/, 'and keeps the other keys');
  const other = { name: 'other', message: 'the other', check: 'command -v other' };
  const two = workflowPageParts(workflowPageComposed(onDisk, { needs: [other, tool] }) ?? '').needs;
  assert.deepEqual(two, [other, tool], 'needs given are the ones written, each in its order');
  assert.equal(
    workflowPageComposed('', { description: 'New.', body: null }),
    '---\ndescription: New.\n---\n',
    'a folder with no page yet: the given parts',
  );
  assert.equal(workflowPageRefusal({ found: true, description: 'a\nb' })?.reason, 'description-lines');
});

test('a page written keeps the text of each key the write does not change, and reads back as the write asked', () => {
  const onDisk = [
    '---',
    '# the template 1.2',
    'description: "Plan: then build."',
    '',
    '# who keeps it',
    'owner:   "ops"  # since May',
    'settings:',
    '  room:',
    '    description: "The memory."',
    "    type: 'string'",
    '    default: "1.10"',
    '# what it needs',
    'needs: [ { name: tool, message: \'the tool\', check: "true" } ]',
    '---',
    '# dev',
    '',
  ].join('\n');
  const rows: [what: string, given: Parameters<typeof workflowPageComposed>[1], wanted: string][] = [
    ['the body', { body: '# again\n' }, onDisk.replace('# dev', '# again')],
    ['one key', { description: 'Plan.' }, onDisk.replace('"Plan: then build."', 'Plan.')],
    ['a key taken out', { needs: [] }, onDisk.replace(/needs: .*\n/, '')],
    [
      'a key added',
      { handsBack: ['change'] },
      onDisk.replace('# what it needs\nneeds', 'NEEDS').replace(/NEEDS(.*\n)/, '# what it needs\nneeds$1handsBack:\n  - change\n'),
    ],
    [
      'a setting',
      { settings: [{ name: 'room', type: 'string', description: 'The memory.', default: '2' }] },
      onDisk.replace(/ {4}description[^#]*/, '    type: string\n    description: The memory.\n    default: "2"\n'),
    ],
  ];
  for (const [what, given, wanted] of rows) {
    const written = workflowPageComposed(onDisk, given) ?? '';
    assert.equal(written, wanted, what);
    const { needs, settings, others } = workflowPageParts(written);
    if (given.needs === undefined) assert.deepEqual(needs, workflowPageParts(onDisk).needs, what);
    if (given.settings === undefined) assert.deepEqual(settings, workflowPageParts(onDisk).settings, what);
    assert.deepEqual(others, { owner: 'ops' }, what);
  }
  assert.equal(
    workflowPageComposed('---\ndescription: |-\n  Plan\n  # not a comment\n  # about the owner\nowner: "x"\n---\n', {
      description: 'Build.',
    }),
    '---\ndescription: Build.\nowner: "x"\n---\n',
    "a literal block's line that opens on a # goes with its key",
  );
  assert.equal(
    workflowPageComposed('---\ndescription: Plan.\nhandsBack:\n  - a\n  # about the owner\nowner: "x"\n---\n', { handsBack: ['b'] }),
    '---\ndescription: Plan.\nhandsBack:\n  - b\n  # about the owner\nowner: "x"\n---\n',
    'an indented comment above a key kept is kept',
  );
  const anchored = '---\ndescription: &d Plan.\nowner: *d\n---\n';
  assert.equal(
    workflowPageComposed(anchored, { description: 'Build.' }),
    '---\ndescription: Build.\nowner: Plan.\n---\n',
    'a key that names the anchor of the one changed is written by its value',
  );
});

test('what a run takes and hands back, read from the page and written back item for item, a page read and given back unchanged', () => {
  const onDisk =
    '---\ndescription: Plan.\ntakes:\n  intent:\n    description: What to build.\n    optional: true\n  card: {}\nhandsBack: [change]\n---\n# dev\n';
  const read = pageHanding(onDisk);
  assert.deepEqual(read.takes, [
    { name: 'intent', description: 'What to build.', optional: true },
    { name: 'card', description: '', optional: false },
  ]);
  assert.deepEqual(read.handsBack, ['change']);
  assert.equal(workflowPageComposed(onDisk, read), undefined, 'the parts read and given back: nothing to write');
  const written = workflowPageComposed(onDisk, { takes: [{ name: 'other', description: '', optional: false }], handsBack: [] }) ?? '';
  assert.deepEqual(pageHanding(written), { takes: [{ name: 'other', description: '', optional: false }], handsBack: [] });
  assert.throws(() => pageHanding('---\ndescription: x\ntakes: [intent]\n---\n'), codesAre([['FieldValueInvalid', 'page.takes']]));
  assert.throws(() => pageHanding('---\ndescription: x\nhandsBack: {a: b}\n---\n'), codesAre([['FieldValueInvalid', 'page.handsBack']]));
});

test("a page's settings: that does not read is refused at the setting to mend, or at settings: where it is no map", () => {
  const page = (settings: string) => () => pageSettings(`---\ndescription: x\nsettings:${settings}\n---\n`);
  assert.throws(page(' [paths]'), codesAre([['FieldValueInvalid', 'page.settings']]));
  const good = '\n  paths:\n    type: string\n    description: Which paths.';
  for (const bad of [
    'type: text',
    'type: string',
    'type: number\n    description: d\n    default: x',
    'type: string\n    description: d\n    group: 3',
  ])
    assert.throws(page(`${good}\n  added:\n    ${bad}`), codesAre([['FieldValueInvalid', 'page.settings.added']]), bad);
});

test("a README or a WORKFLOW.md is never a step's name", () => {
  assert.ok(stepNameRefusal('README'));
  assert.ok(stepNameRefusal('workflow'));
});

test('REFUSED: a folder with a page and no step, as a folder with no step is — saying the page is not one', () => {
  for (const file of ['README.md', 'Readme.md', 'WORKFLOW.md']) {
    const e = folderRefusal(folder({ [file]: '# dev\n\nImplement, then review.\n' }));
    assert.equal(e.exitCode, 2);
    assert.deepEqual(codesOf(e), [['FieldValueRequired']], file);
  }
});

describe('REFUSED: a command node or a named check the run could not file as written, opening on the step', () => {
  const IMPLEMENT = '---\nkind: step\nplace: git\n---\nImplement it.\n';
  const rows: [string, Record<string, string>, [reason: string, field: string]][] = [
    [
      'a command node with an instruction of its own',
      { 'file-notes.md': '---\nkind: command\nafter: implement\nplace: git\nagent: implementer\nrun: node notes.ts\n---\nFile them.\n' },
      ['FieldValueInvalid', 'steps[file-notes].run'],
    ],
    [
      'a command node that names no agent',
      { 'file-notes.md': '---\nkind: command\nafter: implement\nplace: git\nrun: node notes.ts\n---\n' },
      ['FieldValueRequired', 'steps[file-notes].agent'],
    ],
    [
      'a command node that names no agent and has an instruction, its agent asked for first',
      { 'file-notes.md': '---\nkind: command\nafter: implement\nplace: git\nrun: node notes.ts\n---\nFile them.\n' },
      ['FieldValueRequired', 'steps[file-notes].agent'],
    ],
    [
      'a check with a key a check does not take',
      {
        'review.md':
          '---\nkind: step\nafter: implement\nplace: git\nchecks:\n  - { name: wait, run: npm run wait, holds: false }\n---\nReview it.\n',
      },
      ['FieldValueNotSupported', 'steps[review].checks'],
    ],
  ];
  const inTeam = (files: Record<string, string>) => {
    const dir = path.join(teamCopy(), 'rows');
    fs.mkdirSync(dir);
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
    return dir;
  };
  for (const [what, files, cause] of rows)
    test(what, () => {
      const refused = folderRefusal(inTeam({ 'implement.md': IMPLEMENT, ...files }));
      assert.equal(refused.exitCode, 2);
      assert.deepEqual(codesOf(refused), [cause]);
    });

  test("a step named for another step's named check loads, and no run may take it (`stepSetRefusal`), the refusal opening on it", () => {
    const steps = loadWorkflows(
      folder({
        'implement.md': '---\nkind: step\nplace: git\nchecks:\n  - { name: probe, run: npm run probe }\n---\nImplement it.\n',
        'implement-check-probe.md': '---\nkind: step\nafter: implement\nplace: git\n---\nProbe it.\n',
      }),
    );
    names(stepSetRefusal(steps) ?? '', 'implement-check-probe:');
  });
});

test('REFUSED: a folder of workflows is not a workflow, and the refusal names the ones in it', () => {
  const dir = folder({
    'dev/README.md': '# dev\n',
    'dev/implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n',
    'ui/implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n',
    'notes/README.md': '# notes\n',
  });
  const e = folderRefusal(dir);
  assert.equal(e.exitCode, 2);
  assert.ok(
    e.message.includes(`it holds workflows, each a folder of steps: dev, ui. Name one of them: ${path.join(dir, 'dev')}.`),
    `a folder with only a README holds no workflow to name: ${e.message}`,
  );
});

test('the shipped examples are valid workflows too', () => {
  const examples = path.join(import.meta.dirname, '..', 'wf-examples');
  for (const d of fs.readdirSync(examples, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'agents')) {
    assert.ok(loadWorkflows(path.join(examples, d.name)).length, `${d.name} has steps`);
  }

  const split = loadWorkflows(path.join(examples, 'split'));
  assert.deepEqual(
    split.map((s) => s.name),
    ['split'],
    'the splitter proposes parts and files none: one step on its own; the runs a person starts after reading PLAN.md are concurrent',
  );
  assert.deepEqual(split[0].after, [], 'nothing precedes it — splitting is the first thing');
});

/** `lines` with `place: git` before them, unless they say a place already, as every step file must. */
const placed = (lines: string) => (/^(place:|workspace: folder)/m.test(lines) ? lines : `place: git\n${lines}`);

/** A step with this frontmatter and a body, with `place: git` unless it says a place (`placed`), as a folder hands it to the parser. */
const fm = (name: string, lines: string, kind = 'step') => parseWorkflow(name, `---\nkind: ${kind}\n${placed(lines)}\n---\nDo the work.\n`);

test('every key a step has is read — none is accepted and then dropped', () => {
  const values: Record<
    Exclude<
      NodeKey,
      | 'workspace'
      | 'view'
      | 'gateView'
      | 'slot'
      | 'triggerRule'
      | 'agent'
      | 'skills'
      | 'mcp'
      | 'sandbox'
      | 'routes'
      | 'route'
      | 'workflow'
      | 'brief'
      | 'forEach'
      | 'card'
      | 'relabel'
      | 'waitsFor'
      | 'checks'
      | 'env'
      | 'run'
    >,
    string
  > = {
    kind: 'step',
    after: 'implement',
    resume: 'implement',
    consumes: 'change',
    place: 'folder',
    writable: 'web, docs',
    reads: 'inbox',
    harness: 'claude',
    model: 'opus',
    effort: 'xhigh',
    context: '150000',
    codeMode: 'true',
    tracing: 'false',
    permissionMode: 'dontAsk',
    tools: 'Read, Grep, Glob, Bash',
    disallowedTools: 'Bash(npm run build), SendMessage',
    allowedTools: 'Edit(**), Bash(npm test)',
    denials: 'fail',
    remote: 'true',
    deadlineSeconds: '900',
    memory: '4Gi',
    memoryRequest: '1Gi',
    budget: '2.50',
    check: 'npm test && npm run typecheck',
    checkMemory: '256Mi',
    checkFailurePolicy: '{ rules: [ { action: FailStep, onExitCodes: { operator: In, values: [78] } } ] }',
    retries: '1',
    gate: 'true',
    produces: 'verdict',
    output: 'review.schema.json',
    tally: 'findings',
    loop: 'implement',
    rounds: '2',
  };
  const text = `---\n${Object.entries(values)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---\nDo the work.\n`;
  const w = parseWorkflow('review', text, (file) => (file === 'review.schema.json' ? JSON.stringify(LOOPING) : undefined));
  const watching = fm('supervise', 'slot: none');
  assert.equal(watching.slot, 'none', "slot: is read on a step of its own: it is a workflow of one step's");
  const gathering = fm('gather', 'after: north, east\ntriggerRule: all_done_min_one_success');
  assert.equal(
    gathering.triggerRule,
    'all_done_min_one_success',
    'triggerRule: is read on a step after several: src/omitted/omitted.test.ts',
  );
  const attached = parseWorkflow(
    'build',
    '---\nkind: step\nplace: git\nagent: implementer\nskills: look\nmcp: docs\n---\nBuild it.\n',
    undefined,
    new Map([['implementer', { name: 'implementer', keys: {}, body: '', read: () => undefined }]]),
  );
  assert.equal(
    attached.agent?.name,
    'implementer',
    'agent: names an agent the step is resolved with, and src/agents/agents.test.ts reads it too',
  );
  assert.deepEqual(attached.skills, ['look'], 'skills: is read on a step with an agent, and test/step-skills.test.ts reads it too');
  assert.deepEqual(attached.mcp, ['docs'], 'mcp: is read on a step with an agent, and src/agents/agents.test.ts reads it too');
  const fenced = fm('review', 'harness: codex\nsandbox: read-only');
  assert.equal(fenced.sandbox, 'read-only', "sandbox: is read on a step of its own: it is Codex's, and the step above runs on Claude Code");
  const condition = fm('triage', 'routes: { web: to-build, docs: end }\nroute: judge', 'condition');
  assert.deepEqual([condition.routes, condition.route], [{ web: ['to-build'], docs: [] }, { kind: 'judge' }]);
  const routed = fm('to-build', 'after: triage\nworkflow: build\nbrief: card', 'workflow');
  assert.deepEqual([routed.workflow, routed.brief], ['build', 'card'], 'a node on a route: src/route/route.test.ts reads them too');
  const sliced = fm('slice', 'after: triage\nworkflow: build\nforEach: plan.parts', 'workflow');
  assert.equal(sliced.forEach, 'plan.parts', 'a node over a list: test/for-each.test.ts starts it');
  const filedBack = fm('backlog', 'after: triage\nrelabel: [ready-]', 'card');
  assert.deepEqual([filedBack.kind, filedBack.relabel], ['card', ['ready-']], 'a card node: src/send/send.verb.test.ts reads them too');
  const waiting = fm('ready', 'after: verify\nwaitsFor: [ready]', 'wait');
  assert.deepEqual(waiting.waitsFor, ['ready'], 'a wait node: test/wait-node.test.ts walks it');
  const checked = fm('verify', 'checks:\n  - name: lint\n    run: npm run lint\n  - name: tests\n    run: npm test');
  assert.deepEqual(
    checked.checks?.map((c) => [c.name, c.after]),
    [
      ['lint', []],
      ['tests', ['lint']],
    ],
    'checks: is read into its plan, and src/check/checks-plan.test.ts reads it too',
  );
  const commanded = fm('publish', 'after: verify\nrun: npm publish', 'command');
  assert.equal(commanded.run, 'npm publish', 'a command node: src/command-node/command-node.test.ts reads it too');
  const given = fm('ship', 'env: { LEVEL: info }');
  assert.deepEqual(given.env, { LEVEL: 'info' }, 'env: is a map, and src/workflow/step-env.test.ts reads it too');
  const viewed = parseWorkflow(
    'viewed',
    '---\nkind: step\nplace: git\noutput: v.schema.json\nview: v.view.json\ngateView: v.view.json\n---\nDo the work.\n',
    (file) =>
      file === 'v.view.json'
        ? '{"root":"root","elements":{"root":{"type":"Stack","props":{},"children":[]}}}'
        : '{"type":"object","properties":{"a":{"type":"string"}},"required":["a"],"additionalProperties":false}',
  );
  assert.equal(viewed.output?.view?.file, 'v.view.json', 'a view: src... test/view-key.test.ts reads it too');
  assert.equal(viewed.output?.gateView?.file, 'v.view.json', 'and its gate view');
  const all = {
    ...w,
    triggerRule: gathering.triggerRule,
    view: viewed.view,
    gateView: viewed.gateView,
    checks: checked.checks,
    run: commanded.run,
    env: given.env,
    routes: condition.routes,
    route: condition.route,
    workflow: routed.workflow,
    brief: routed.brief,
    forEach: sliced.forEach,
    relabel: filedBack.relabel,
    waitsFor: waiting.waitsFor,
    slot: watching.slot,
    agent: attached.agent,
    skills: attached.skills,
    mcp: attached.mcp,
    sandbox: fenced.sandbox,
  };
  for (const key of NODE_KEYS) assert.notEqual(all[key], undefined, `${key} is on the list and never read`);
  assert.equal(w.deadlineSeconds, 900);
  assert.equal(w.memory, '4Gi');
  assert.equal(w.retries, 1);
  assert.deepEqual(w.consumes, ['change']);
  assert.equal(w.produces, 'verdict');
  assert.deepEqual(w.output, { file: 'review.schema.json', schema: LOOPING });
  assert.deepEqual(w.tally, ['findings']);
  assert.deepEqual([w.loop, w.rounds], ['implement', 2]);
  assert.equal(w.gate, true);
  assert.equal(w.remote, true);
  assert.deepEqual(
    [w.effort, w.tools, w.disallowedTools, w.allowedTools],
    ['xhigh', ['Read', 'Grep', 'Glob', 'Bash'], ['Bash(npm run build)', 'SendMessage'], ['Edit(**)', 'Bash(npm test)']],
  );
  assert.equal(w.context, 150000);
  assert.equal(w.denials, 'fail');
});

/** A table of one line of meaning per key, as the board lays a file's keys out: why `meanings` is not one, or null. */
function meaningsRefusal(keys: readonly string[], meanings: Readonly<Record<string, string>>) {
  if (JSON.stringify(Object.keys(meanings)) !== JSON.stringify(keys))
    return `keys ${Object.keys(meanings).join(', ')} are not ${keys.join(', ')}, in that order` satisfies string | null;
  const bad = Object.entries(meanings).find(([, line]) => typeof line !== 'string' || !line.trim() || /[\r\n]/.test(line));
  return (bad ? `${bad[0]}'s meaning is not one line: ${JSON.stringify(bad[1])}` : null) satisfies string | null;
}

test("every key a step has has one line of meaning, in the keys' order — a count's in its refusal's words", () => {
  assert.equal(meaningsRefusal(NODE_KEYS, NODE_KEY_MEANINGS), null);
  for (const [key, bad] of [
    ['retries', '-1'],
    ['deadlineSeconds', '0'],
  ] as const) {
    assert.throws(
      () => fm('review', `${key}: ${bad}`),
      (e: Error) => e.message.includes(`\`${key}\` is ${NODE_KEY_MEANINGS[key]}:`),
      `a ${key} refused says its meaning`,
    );
  }
});

test('REFUSED: a table of meanings with a key missing, one out of order, an extra one, an empty line or one on two lines', () => {
  const { after, resume, ...rest } = NODE_KEY_MEANINGS;
  assert.match(String(meaningsRefusal(NODE_KEYS, { resume, ...rest })), /are not kind, after, triggerRule, resume/, 'after missing');
  assert.match(String(meaningsRefusal(NODE_KEYS, { resume, after, ...rest })), /in that order/, 'out of order');
  assert.match(String(meaningsRefusal(NODE_KEYS, { ...NODE_KEY_MEANINGS, colour: 'red' })), /are not/, 'a key the step does not have');
  assert.match(String(meaningsRefusal(NODE_KEYS, { ...NODE_KEY_MEANINGS, model: ' ' })), /^model's meaning is not one line/);
  assert.match(
    String(meaningsRefusal(NODE_KEYS, { ...NODE_KEY_MEANINGS, model: 'the model\nand more' })),
    /^model's meaning is not one line/,
  );
});

/**
 * A workflow folder: `implement`, then `review` declaring `output: review.schema.json`, then whatever
 * `files` add or replace — by file name, text or a schema object; `null` leaves the file out.
 */
const outputFolder = (files: Record<string, string | object | null> = {}) => {
  const dir = scratch('wf-output-');
  const all: Record<string, string | object | null> = {
    'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n',
    'review.md': '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\n---\nreview it\n',
    'review.schema.json': FINDINGS,
    ...files,
  };
  for (const [name, content] of Object.entries(all)) {
    if (content === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return dir;
};

/** A row of a table read from disk: what it does; a refusal's causes are `CAUSES`' entry of its name. */
type Row = { row: string; run: () => unknown };

/** What each refusal row carries: the reason, and the key it is about where it is one, of each of its causes. */
const CAUSES: Record<string, [reason: string, field?: string][]> = {
  'REFUSED: a file that is not there': [['FieldValueNotFound', 'steps[review].output']],
  'REFUSED: a file that is not there, though a step of its name is': [['FieldValueNotFound', 'steps[review].output']],
  'REFUSED: a step read without its folder': [['FieldValueInvalid', 'output']],
  'REFUSED: a path that climbs out': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: an absolute path': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: out, however spelled': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: outside, read without its folder': [['FieldValueInvalid', 'output']],
  'REFUSED: not strict: required empty': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not strict: open': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not strict: required names a ghost': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not strict: an item field not required': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not strict: an item open': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not strict: deep in an anyOf': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not JSON': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not a schema of fields: []': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not a schema of fields: {"type":"array","items":{}}': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: not a schema of fields: {"type":"object","properties":{},"required":[],"additionalProperties":false}': [
    ['FieldValueInvalid', 'steps[review].output'],
  ],
  'REFUSED: a definition beside the properties': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: a field every closeout has: apiVersion': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: a field every closeout has: outcome': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: a field every closeout has: summary': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: a field every closeout has: body': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: a field every closeout has: artifacts': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: a field every closeout has: needs': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: a $ref to a loose definition': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: $ref, however strict the target': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: $dynamicRef, however strict the target': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: $recursiveRef, however strict the target': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.$defs.value': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.definitions.value': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.not': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.if': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.then': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.else': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product[]': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.contains': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.additionalItems': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.unevaluatedItems': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.additionalProperties': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.patternProperties.^x-': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.dependentSchemas.a': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.dependencies.a': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.unevaluatedProperties': [['FieldValueInvalid', 'steps[review].output']],
  'REFUSED: loose under product.propertyNames': [['FieldValueInvalid', 'steps[review].output']],
};

/** Each row of `rows` as a subtest of `t`: a refusal read as a `WorkflowError` with exit 2 carrying its causes; any other, run. */
function table(rows: readonly Row[]) {
  for (const { row, run } of rows)
    test(row, () => {
      const causes = CAUSES[row];
      if (!causes) return void run();
      assert.throws(run, (e: unknown) => {
        assert.ok(e instanceof WorkflowError, String(e));
        assert.equal(e.exitCode, 2, e.message);
        assert.deepEqual(codesOf(e), causes);
        return true;
      });
    });
}

/** A row refusing `outputFolder(files)` at load, its causes `CAUSES`' entry of `row`. */
const atLoad = (row: string, files: Record<string, string | object | null>) =>
  ({
    row: `REFUSED: ${row}`,
    run: () => loadWorkflows(outputFolder(files)),
  }) satisfies Row;

describe('`output:` schema files are read at load, beside the steps: the file as the step names it, strict, inside the folder', () => {
  beforeAll(() => {
    fs.writeFileSync(outside, JSON.stringify(FINDINGS));
  });
  const items = FINDINGS.properties.findings.items;
  const withItems = (changed: object) => ({ ...FINDINGS, properties: { findings: { type: 'array', items: { ...items, ...changed } } } });
  const { additionalProperties: _, ...open } = FINDINGS;
  const outside = path.join(scratch('wf-outside-'), 'review.schema.json');
  const naming = (file: string) => ({ 'review.md': `---\nkind: step\nafter: implement\nplace: git\noutput: ${file}\n---\nreview it\n` });
  const up = path.relative(outputFolder(), outside);
  const loose = { type: 'object', properties: { optional: { type: 'string' } } };
  const around = (product: object) => ({
    'review.schema.json': { type: 'object', properties: { product }, required: ['product'], additionalProperties: false },
  });
  const closed = { type: 'object', properties: {}, required: [], additionalProperties: false };
  const under: Array<[object, string]> = [
    [{ type: 'string', $defs: { value: loose } }, 'product.$defs.value'],
    [{ type: 'string', definitions: { value: loose } }, 'product.definitions.value'],
    [{ type: 'string', not: loose }, 'product.not'],
    [{ if: loose, then: { type: 'string' }, else: { type: 'string' } }, 'product.if'],
    [{ if: { type: 'string' }, then: loose, else: { type: 'string' } }, 'product.then'],
    [{ if: { type: 'string' }, then: { type: 'string' }, else: loose }, 'product.else'],
    [{ type: 'array', items: [loose] }, 'product[]'],
    [{ type: 'array', contains: loose }, 'product.contains'],
    [{ type: 'array', additionalItems: loose }, 'product.additionalItems'],
    [{ type: 'array', unevaluatedItems: loose }, 'product.unevaluatedItems'],
    [{ type: 'string', additionalProperties: loose }, 'product.additionalProperties'],
    [{ ...closed, patternProperties: { '^x-': loose } }, 'product.patternProperties.^x-'],
    [{ ...closed, dependentSchemas: { a: loose } }, 'product.dependentSchemas.a'],
    [{ ...closed, dependencies: { a: loose } }, 'product.dependencies.a'],
    [{ ...closed, unevaluatedProperties: loose }, 'product.unevaluatedProperties'],
    [{ ...closed, propertyNames: loose }, 'product.propertyNames'],
  ];
  table([
    {
      row: 'the file and the schema it held, and a .json beside the steps is no step',
      run: () => {
        const steps = loadWorkflows(outputFolder());
        assert.deepEqual(
          steps.map((s) => s.name),
          ['implement', 'review'],
        );
        assert.deepEqual(steps[1].output, { file: 'review.schema.json', schema: FINDINGS });
        assert.deepEqual(outputFields(steps[1]), ['findings']);
        assert.equal(steps[0].output, undefined, 'absent means the step declares nothing');
      },
    },
    {
      row: 'a path relative to the workflow folder',
      run: () => {
        const dir = outputFolder({ 'review.schema.json': null, 'schemas/review.json': FINDINGS, ...naming('schemas/review.json') });
        assert.deepEqual(loadWorkflows(dir)[1].output?.schema, FINDINGS);
      },
    },
    {
      row: 'a path that only passes through a folder, inside',
      run: () => assert.deepEqual(loadWorkflows(outputFolder(naming('schemas/../review.schema.json')))[1].output?.schema, FINDINGS),
    },
    atLoad('a file that is not there', { 'review.schema.json': null }),
    atLoad('a file that is not there, though a step of its name is', {
      'review.schema.json': null,
      'review.schema.json.md': '---\nkind: step\nplace: git\n---\nnot the schema\n',
    }),
    {
      row: 'REFUSED: a step read without its folder',
      run: () => parseWorkflow('review', '---\nkind: step\nplace: git\noutput: review.schema.json\n---\nreview it\n'),
    },
    atLoad('a path that climbs out', naming(up)),
    atLoad('an absolute path', naming(outside)),
    atLoad('out, however spelled', naming('schemas/../../review.schema.json')),
    {
      row: 'REFUSED: outside, read without its folder',
      run: () => parseWorkflow('review', naming(outside)['review.md']),
    },
    atLoad('not strict: required empty', { 'review.schema.json': { ...FINDINGS, required: [] } }),
    atLoad('not strict: open', { 'review.schema.json': open }),
    atLoad('not strict: required names a ghost', { 'review.schema.json': { ...FINDINGS, required: ['findings', 'ghost'] } }),
    atLoad('not strict: an item field not required', { 'review.schema.json': withItems({ required: ['file', 'what'] }) }),
    atLoad('not strict: an item open', { 'review.schema.json': withItems({ additionalProperties: true }) }),
    atLoad('not strict: deep in an anyOf', {
      'review.schema.json': withItems({
        properties: {
          ...items.properties,
          fix: { anyOf: [{ type: 'null' }, { type: 'object', properties: { patch: { type: 'string' } } }] },
        },
        required: [...items.required, 'fix'],
      }),
    }),
    atLoad('not JSON', { 'review.schema.json': '{ "findings": ' }),
    ...[[], { type: 'array', items: {} }, closed].map((shape) =>
      atLoad(`not a schema of fields: ${JSON.stringify(shape)}`, { 'review.schema.json': shape }),
    ),
    atLoad('a definition beside the properties', { 'review.schema.json': { ...FINDINGS, $defs: { finding: items } } }),
    ...CLOSEOUT_FIELDS.map((field) =>
      atLoad(`a field every closeout has: ${field}`, {
        'review.schema.json': {
          type: 'object',
          properties: { ...FINDINGS.properties, [field]: { type: 'string' } },
          required: ['findings', field],
          additionalProperties: false,
        },
      }),
    ),
    atLoad('a $ref to a loose definition', around({ $defs: { value: loose }, $ref: '#/properties/product/$defs/value' })),
    ...['$ref', '$dynamicRef', '$recursiveRef'].map((ref) =>
      atLoad(
        `${ref}, however strict the target`,
        around({
          $defs: { value: { ...loose, required: ['optional'], additionalProperties: false } },
          [ref]: '#/properties/product/$defs/value',
        }),
      ),
    ),
    ...under.map(([product, at]) => atLoad(`loose under ${at}`, around(product))),
  ]);
});

/** A repository whose workflows/ holds `dev` and `ui`, each a folder of one step, and `notes`, a folder of none. */
const withWorkflows = () => {
  const repo = scratch('wf-named-');
  const workflows = path.join(repo, 'workflows');
  for (const name of ['dev', 'ui']) {
    fs.mkdirSync(path.join(workflows, name), { recursive: true });
    fs.writeFileSync(path.join(workflows, name, 'implement.md'), 'implement it\n');
  }
  fs.mkdirSync(path.join(workflows, 'notes'));
  const plans = path.join(repo, 'plans');
  fs.mkdirSync(path.join(plans, 'dev'), { recursive: true });
  fs.mkdirSync(path.join(plans, 'agents'));
  fs.writeFileSync(path.join(repo, 'brief.md'), 'a brief\n');
  return { repo, workflows, plans } satisfies { repo: string; workflows: string; plans: string };
};

describe("`workflowFolder`: a path from where it is written first, then a name under the repository's workflows/ — and a refusal naming where it looked", () => {
  const { repo, workflows, plans } = withWorkflows();
  const relative = path.relative(process.cwd(), repo);
  const bare = scratch('wf-bare-');
  const found: Array<[row: string, given: string, from: string, root: string, dir: string]> = [
    ['a name', 'dev', repo, repo, path.join(workflows, 'dev')],
    ['a name, from anywhere', 'ui', plans, repo, path.join(workflows, 'ui')],
    ['a path from where it is written', 'workflows/ui', repo, repo, path.join(workflows, 'ui')],
    ['a path that climbs', '../workflows/ui', plans, repo, path.join(workflows, 'ui')],
    ['an absolute path', path.join(workflows, 'dev'), plans, repo, path.join(workflows, 'dev')],
    ["the folder where it is written, before the repository's", 'dev', plans, repo, path.join(plans, 'dev')],
    ['a relative repository, resolved', 'ui', plans, relative, path.join(workflows, 'ui')],
  ];
  const theirs = ["The repository's workflows are: dev, ui"];
  const refused: Array<[row: string, given: string, from: string, root: string, named: string[]]> = [
    [
      'a name it does not have',
      'deb',
      repo,
      repo,
      [`no workflow folder at ${path.join(repo, 'deb')}`, `nor a workflow named deb in ${workflows}`, ...theirs],
    ],
    ['a path that is not there', './workflows/deb', repo, repo, [`no workflow folder at ${path.join(workflows, 'deb')}.`, ...theirs]],
    [
      "a path from elsewhere, never the repository's name",
      'workflows/dev',
      plans,
      repo,
      [`no workflow folder at ${path.join(plans, 'workflows', 'dev')}.`],
    ],
    [
      'a file',
      'brief.md',
      repo,
      repo,
      [`no workflow folder at ${path.join(repo, 'brief.md')}`, 'nor a workflow named brief.md', ...theirs],
    ],
    [
      'a repository with no workflows',
      'dev',
      bare,
      bare,
      [`nor a workflow named dev in ${path.join(bare, 'workflows')}`, 'Give the path to a workflow folder'],
    ],
    ['an agents folder', './agents', plans, repo, []],
  ];
  for (const [row, given, from, root, dir] of found)
    test(row, () => {
      assert.equal(workflowFolder(given, from, root), dir);
      assert.equal(Schema.is(WorkflowDir.OnCreate)(workflowFolder(given, from, root)), true, "minted as the Workflow door's id");
    });
  for (const [row, given, from, root, named] of refused)
    test(`REFUSED: ${row}`, () => {
      assert.throws(
        () => workflowFolder(given, from, root),
        (e: unknown) => {
          assert.ok(e instanceof WorkflowError, String(e));
          assert.equal(e.exitCode, 2);
          for (const name of named) assert.ok(e.message.includes(name), `names ${name}: ${e.message}`);
          return true;
        },
      );
    });
});

describe('a folder whose step or agent is in the former line form does not load: refused naming the file and its line', () => {
  for (const [row, files, file, line, said] of [
    ['a step', { 'team/write.md': '---\nkind: step\nplace: git\ncheck: { npm test; npm run lint: x; }\n---\nWrite.\n' }, 'write', 4, 4],
    [
      'an agent a step names',
      {
        'team/write.md': '---\nkind: step\nplace: git\nagent: writer\n---\nWrite.\n',
        'agents/writer.md': '---\nmodel: opus\ndisallowedTools: Bash(echo a: b)\n---\nWrite.\n',
      },
      'agents/writer.md',
      4,
      3,
    ],
  ] as const)
    test(row, () => {
      const root = folder(files);
      assert.throws(
        () => loadWorkflows(path.join(root, 'team')),
        (e: unknown) => {
          assert.ok(e instanceof WorkflowError, String(e));
          assert.equal(e.exitCode, 2);
          assert.deepEqual(
            e.causes.map((cause) => cause.line),
            [line],
            file,
          );
          assert.ok(e.message.includes(`${file}:${said}:`), e.message);
          return true;
        },
      );
    });
});

describe('`nemia start` is told which files of a folder still say a former line, which reads as it did — and nothing of one on the new', () => {
  const rows: Array<[row: string, files: Record<string, string>, dir: string, lines: (root: string, dir: string) => string[]]> = [
    [
      'disallow and allow: the steps, then the agents they name',
      {
        'team/write.md': '---\nkind: step\nplace: git\nagent: writer\ndisallow: SendMessage\n---\n',
        'team/review.md': '---\nkind: step\nafter: write\nplace: git\n---\nReview.\n',
        'agents/writer.md': '---\nallow: Edit(**)\noverridable: fence\n---\nWrite.\n',
        'agents/unused.md': '---\nallow: Edit(**)\n---\nNobody names me.\n',
      },
      'team',
      (root, dir) => [
        formerKeyLine(path.join(dir, 'write.md'), 'disallow'),
        formerKeyLine(path.join(root, 'agents', 'writer.md'), 'allow'),
      ],
    ],
    [
      'the lists on the new names',
      { 'write.md': '---\nkind: step\nplace: git\nclaude:\n  fence:\n    allowedTools: Edit(**)\n---\nWrite.\n' },
      '',
      () => [],
    ],
    [
      'the fence keys at the top',
      {
        'team/write.md': '---\nkind: step\nplace: git\nagent: writer\ncheck: "{ npm test; npm run lint: x; }"\n---\nWrite.\n',
        'team/review.md': '---\nkind: step\nafter: write\nplace: git\ncheck: "npm test # all of it"\n---\nReview.\n',
        'agents/writer.md': '---\nmodel: opus\noverridable: fence\ndisallowedTools: "Bash(git push:*), Bash(echo a: b)"\n---\nWrite.\n',
      },
      'team',
      (root) => [formerFenceLine(path.join(root, 'agents', 'writer.md'), 'disallowedTools')],
    ],
    [
      'systemPrompt: an agent a step names, and not one on harnessPrompt or one nobody names',
      {
        'team/write.md': '---\nkind: step\nplace: git\nagent: writer\n---\n',
        'team/review.md': '---\nkind: step\nafter: write\nplace: git\nagent: reviewer\n---\n',
        'agents/writer.md': '---\nsystemPrompt: own\noverridable: fence\n---\nWrite.\n',
        'agents/reviewer.md': '---\nharnessPrompt: no-coding\noverridable: fence\n---\nReview.\n',
        'agents/unused.md': '---\nsystemPrompt: default\n---\nNobody names me.\n',
      },
      'team',
      (root) => [harnessPromptLine(path.join(root, 'agents', 'writer.md'), 'own')],
    ],
    [
      "a codex sandbox as permissionMode: a step's own line or its agent's, and the agent's",
      {
        'team/review.md': '---\nkind: step\nplace: git\nharness: codex\npermissionMode: read-only\n---\nReview.\n',
        'team/check.md': '---\nkind: step\nafter: review\nplace: git\nagent: checker\npermissionMode: read-only\n---\nCheck.\n',
        'team/implement.md': '---\nkind: step\nafter: check\nplace: git\npermissionMode: dontAsk\n---\nImplement.\n',
        'agents/checker.md': '---\nharness: codex\noverridable: fence\npermissionMode: read-only\n---\nYou check.\n',
      },
      'team',
      (root, dir) => [
        formerFenceLine(path.join(dir, 'check.md'), 'permissionMode'),
        codexModeLine(path.join(dir, 'check.md'), 'read-only'),
        formerFenceLine(path.join(dir, 'implement.md'), 'permissionMode'),
        formerFenceLine(path.join(dir, 'review.md'), 'permissionMode'),
        codexModeLine(path.join(dir, 'review.md'), 'read-only'),
        formerFenceLine(path.join(root, 'agents', 'checker.md'), 'permissionMode'),
        codexModeLine(path.join(root, 'agents', 'checker.md'), 'read-only'),
      ],
    ],
    [
      "a codex sandbox in codex's block",
      { 'review.md': '---\nkind: step\nplace: git\nharness: codex\ncodex:\n  fence:\n    sandbox: read-only\n---\nReview.\n' },
      '',
      () => [],
    ],
    [
      'workspace: folder',
      {
        'write.md': '---\nkind: step\nworkspace: folder\n---\nWrite.\n',
        'review.md': '---\nkind: step\nafter: write\nworkspace: folder\n---\nReview.\n',
      },
      '',
      (_, dir) => [placeLine(path.join(dir, 'review.md')), placeLine(path.join(dir, 'write.md'))],
    ],
    ['place: folder', { 'write.md': '---\nkind: step\nplace: folder\n---\nWrite.\n' }, '', () => []],
  ];
  for (const [row, files, sub, lines] of rows)
    test(row, () => {
      const root = folder(files);
      const dir = path.join(root, sub);
      assert.doesNotThrow(() => loadWorkflows(dir), 'the folder starts: the former lines stop nothing');
      assert.deepEqual(formerKeyLines(dir), lines(root, dir));
    });
  test('the files a line is about, and what it names', () => {
    assert.deepEqual(formerKeysIn('---\nallow: Edit(**)\n# disallow: Bash\ndisallow : SendMessage\n---\nallow: is in the body\n'), [
      'allow',
      'disallow',
    ]);
    assert.deepEqual(formerKeysIn('no frontmatter\nallow: x\n'), []);
    assert.deepEqual(formerKeyLines(path.join(scratch('wf-none-'), 'nope')), [], 'no folder: nothing to say');
    const [write, review] = loadWorkflows(path.join(folder(rows[2][1]), 'team'));
    assert.equal(write.check, '{ npm test; npm run lint: x; }', 'a quoted value reads as written');
    assert.equal(review.check, 'npm test # all of it', 'a quoted value is YAML');
  });
});

test('REFUSED: a date, a card, a finding or a measured version in the words a person reads of a former key, a retired card file or a refusal', () => {
  const said = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      return (e as Error).message;
    }
    return assert.fail('refused');
  };
  const builder = new Map([['builder', parseAgent('builder', '---\nharnessPrompt: no-coding\n---\nYou build.\n')]]);
  const words = [
    formerKeyLine('w/write.md', 'allow'),
    harnessPromptLine('w/agents/builder.md', 'own'),
    codexModeLine('w/review.md', 'read-only'),
    codexModeWritten('w/review.md', 'read-only').message,
    cardRetired('agents/builder.md', 'card'),
    said(() =>
      renderStep({ name: 'write', kind: 'step' as const, after: [], body: 'Write.', disallow: ['SendMessage'] } as unknown as StepDraft),
    ),
    said(() => fm('review', 'harness: codex\npermissionMode: read-only\nsandbox: read-only')),
    said(() => fm('write', 'background: true')),
    said(() => parseAgent('builder', '---\nskills: write-a-note\ntools: Read, Write\n---\nx\n')),
    said(() =>
      parseFolder(
        [
          ['plan', '---\nkind: step\nplace: git\n---\nPlan.\n'],
          ['build', '---\nkind: step\nplace: git\nagent: builder\nafter: plan\nresume: plan\n---\n'],
        ],
        undefined,
        builder,
      ),
    ),
  ];
  for (const w of words) {
    assert.doesNotMatch(w, /\d{4}-\d{2}-\d{2}|\bcard \d|\(F\d+|\bmeasured\b|\d+\.\d+\.\d+|minutes/, w);
  }
});

test('REFUSED at load: a skill whose `rules.json` does not read — not JSON, a rule with no `breaks`, two rules under one id — naming the skill, the file and the field', () => {
  const refusedWith = (rules: string) => {
    const root = teamCopy('wf-rules-');
    fs.writeFileSync(path.join(root, 'skills', 'implement-a-change', 'rules.json'), rules);
    try {
      loadWorkflows(path.join(root, 'dev'));
    } catch (e) {
      assert.ok(e instanceof WorkflowError, String(e));
      assert.equal(e.exitCode, 2);
      return e.message;
    }
    return assert.fail('loaded, and should have been refused');
  };
  const rule = (id: string, breaks: string[]) => ({ id, says: 'Read a file with Read', breaks });

  const notJson = refusedWith('{');
  assert.match(notJson, /^implement: `agent: implementer` gives the skill `implement-a-change`, which cannot be used — /);
  assert.match(notJson, /skills\/implement-a-change\/rules\.json is not JSON/);
  const empty = refusedWith(JSON.stringify({ rules: [rule('a', [])] }));
  assert.match(empty, /skills\/implement-a-change\/rules\.json does not read as a skill's rules: its `rules\.0\.breaks` /);
  const twice = refusedWith(JSON.stringify({ rules: [rule('a', ['Bash(cat:*)']), rule('a', ['Bash(head:*)'])] }));
  assert.match(twice, /skills\/implement-a-change\/rules\.json names the rule `a` twice, at `rules\.0` and `rules\.1`/);
  for (const message of [notJson, empty, twice]) assert.match(message, /Write it as \{ "rules": \[\{ "id", "says", "breaks" \}\] \}/);

  const root = teamCopy('wf-rules-');
  fs.writeFileSync(path.join(root, 'skills', 'implement-a-change', 'rules.json'), JSON.stringify({ rules: [rule('a', ['Bash(cat:*)'])] }));
  assert.equal(loadWorkflows(path.join(root, 'dev')).length, 3, 'a rules.json that reads is no refusal');
});

/** A folder's own files, for `parseWorkflow`'s `read`, as `loadWorkflows` reads them. */
const readIn = (dir: string) => (file: string) => {
  try {
    return fs.readFileSync(path.resolve(dir, file), 'utf8') satisfies string | undefined;
  } catch {
    return undefined satisfies string | undefined;
  }
};

/** Every workflow folder there is to read: the tests' team's `dev`, and the package's examples, whose agents are in `agents/` beside them. */
const everyFolder = () => {
  const examples = path.join(import.meta.dirname, '..', 'wf-examples');
  return [
    TEAM_DEV,
    ...fs
      .readdirSync(examples)
      .filter((name) => name !== 'agents')
      .map((name) => path.join(examples, name))
      .filter((dir) => fs.statSync(dir).isDirectory()),
  ] satisfies string[];
};

test('`renderStep` is the parser run backwards: every step of every folder there is, loaded, rendered and parsed again, is the step it was — and the folder rendered is the folder', () => {
  const folders = everyFolder();
  const root = path.dirname(TEAM_DEV);
  assert.ok(folders.length > 1, `the team and the examples are read: ${folders.join(', ')}`);
  for (const dir of folders) {
    const steps = loadWorkflows(dir);
    const read = readIn(dir);
    const agents = loadAgents(agentsDir(dir));
    const filed = steps.map((step) => ({ ...step, after: writtenAfter(step, steps) }));
    for (const step of filed) {
      const text = renderStep(step);
      assert.deepEqual(
        parseWorkflow(step.name, text, read, agents),
        step,
        `${path.relative(root, dir)}/${step.name}.md, rendered:\n${text}`,
      );
      assert.equal(renderStep(parseWorkflow(step.name, text, read, agents)), text, 'and renders to the same text again');
    }
    assert.deepEqual(
      parseFolder(
        filed.map((step) => [step.name, renderStep(step)]),
        read,
        agents,
        skillsFor(dir),
      ),
      steps,
      dir,
    );
  }
  const review = loadWorkflows(TEAM_DEV).find((s) => s.name === 'review')!;
  assert.equal(
    renderStep(review),
    [
      '---',
      'kind: step',
      'after: implement',
      'place: git',
      'agent: reviewer',
      'budget: 20',
      'loop: implement',
      'rounds: 3',
      '---',
      '',
      '',
    ].join('\n'),
    "a step of the team rendered: the keys it sets in the keys' order, no comments, then its own note, none; the keys its agent gives it " +
      "are the agent's file's, and are not written into the step's",
  );
  assert.equal(review.model, 'opus', "and the step runs with the agent's keys all the same");
  assert.doesNotMatch(
    renderStep(review).split('\n---\n')[0],
    /^#/m,
    'the file has comments in its frontmatter, and the step does not carry them',
  );
  assert.match(fs.readFileSync(path.join(root, 'dev', 'review.md'), 'utf8'), /^# /m);
});
