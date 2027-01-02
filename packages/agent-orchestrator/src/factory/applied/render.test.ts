/**
 * A template rendered into a factory's tree: the tests' team exported, rendered back, and loaded by today's reader as the team itself
 * loads, its hires filling the steps; a setting given where a document names it; and what today's folder has no line for refused by
 * name.
 */
import { describe, test } from 'vitest';
import { refusedFor } from '../../../test/assessed.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setKey } from '../../../test/step-key.ts';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { plantStepOutput, STEP_OUTPUT_SCHEMA, teamCopy } from '../../../test/team.ts';
import { readTreeWiring, treeDir, writeTreeWiring } from './applied.store.ts';
import { checkedTree, packageSkillNames } from '../../template/template.store.ts';
import { templated } from '../../../test/templated.ts';
import { loadWorkflows } from '../../workflows/workflows.store.ts';
import { renderFactory, resolveSettings } from './index.ts';
import { declaredSettings } from '../../template/index.ts';
import { workflowBody, workflowDescription, workflowNeeds, workflowNeedsRead } from '../../folder/folder.store.ts';
import { parseAgent } from '../../agents/agents.ts';
import { WorkflowError } from '../../step/step.ts';

const ROOT = scratch('wf-render-');
const { exportTemplate, openTemplate } = templated(ROOT);

/** The tests' team exported into a template folder, and the repository it came from. */
function exported() {
  const repo = scratch('wf-render-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  const dir = path.join(scratch('wf-render-out-'), 'team');
  exportTemplate({ dir, from: repo });
  return { repo, dir };
}

/** The template `dir` rendered with `sets`, written into a new tree. */
function rendered(dir: string, sets: string[] = []) {
  const read = openTemplate(dir);
  const out = renderFactory(read, resolveSettings(declaredSettings(read.folder, read.text), sets, {}).settings, ['stats-review']);
  const tree = scratch('wf-render-tree-');
  for (const file of out.files) {
    fs.mkdirSync(path.dirname(path.join(tree, file.path)), { recursive: true });
    fs.writeFileSync(path.join(tree, file.path), file.text);
  }
  for (const copy of out.copies) fs.cpSync(path.join(dir, copy.from), path.join(tree, copy.path));
  return { tree, out };
}

/**
 * The steps of a loaded workflow, each without where its hire came from, which the team names in its step file and the tree in its
 * wiring, and its schema's file unnamed: the tree names it after its agent, and its schema is compared whole.
 */
const stepsOf = (workflows: ReturnType<typeof loadWorkflows>) =>
  JSON.parse(
    JSON.stringify(workflows, (key, value) => {
      if (key === 'hire') return undefined;
      return typeof value === 'string' && value.endsWith('.schema.json') ? '<schema>' : value;
    }),
  );

/** The document `file` of `dir`, its spec changed by `change`. */
function edit(dir: string, file: string, change: (spec: Record<string, any>) => void) {
  const doc = parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  change(doc.spec);
  fs.writeFileSync(path.join(dir, file), stringify(doc, { lineWidth: 0 }));
}

describe("what a render writes into a factory's tree, read back as today's folder reads it", () => {
  test("a template's access is copied to the same paths at the tree's root, byte for byte, and is no file the render writes", () => {
    const { dir } = exported();
    const files = {
      'roles/reader/role.yaml': 'kind: Role # kept as written\n',
      'rolebindings/readers/rolebinding.yaml': 'kind: RoleBinding\n',
      'clusterrolebindings/viewers/clusterrolebinding.yaml': 'kind: ClusterRoleBinding\n',
    };
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), text);
    }
    const { tree, out } = rendered(dir);
    for (const [file, text] of Object.entries(files)) {
      assert.ok(out.copies.some((copy) => copy.path === file && copy.from === file));
      assert.equal(fs.readFileSync(path.join(tree, file), 'utf8'), text);
    }
  });
  test("the tests' team, exported and rendered, loads as the team loads, its hires filling the steps and its skills carried", () => {
    const { repo, dir } = exported();
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.deepEqual(out.wiring, {
      workflows: ['dev', 'stats-review', 'triage'],
      hires: {
        'dev/implement': 'implementer',
        'dev/review': 'reviewer',
        'dev/ship': 'shipper',
        'triage/build-backend': 'implementer',
        'triage/build-web': 'implementer',
        'triage/notes': 'implementer',
        'triage/plan': 'reviewer',
      },
    });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')), out.wiring);
    const fills = { factory: 'team', workflow: 'dev', agents: { implement: 'implementer', review: 'reviewer', ship: 'shipper' } };
    assert.deepEqual(
      stepsOf(loadWorkflows(path.join(tree, 'workflows', 'dev'), {}, fills)),
      stepsOf(loadWorkflows(path.join(repo, 'workflows', 'dev'))),
    );
    assert.equal(
      fs.readFileSync(path.join(tree, 'workflows/skills/review-a-change/SKILL.md'), 'utf8'),
      fs.readFileSync(path.join(repo, 'workflows/skills/review-a-change/SKILL.md'), 'utf8'),
    );
    assert.equal(
      fs.readFileSync(path.join(tree, 'workflows/dev/WORKFLOW.md'), 'utf8'),
      fs.readFileSync(path.join(repo, 'workflows/dev/WORKFLOW.md'), 'utf8'),
    );
  });
  test("a step's own closeout schema is rendered back as its output: line, the schema beside it, and loads as it did", () => {
    const repo = scratch('wf-render-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    plantStepOutput(path.join(repo, 'workflows'));
    const dir = path.join(scratch('wf-render-out-'), 'team');
    exportTemplate({ dir, from: repo });
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/dev/implement.md'), 'utf8'), /^output: implement\.schema\.json$/m);
    assert.equal(fs.readFileSync(path.join(tree, 'workflows/dev/implement.schema.json'), 'utf8'), STEP_OUTPUT_SCHEMA);
    const fills = { factory: 'team', workflow: 'dev', agents: { implement: 'implementer', review: 'reviewer', ship: 'shipper' } };
    const loaded = loadWorkflows(path.join(tree, 'workflows', 'dev'), {}, fills);
    assert.deepEqual(stepsOf(loaded), stepsOf(loadWorkflows(path.join(repo, 'workflows', 'dev'))));
    assert.deepEqual(loaded.find((step) => step.name === 'implement')?.output?.schema, JSON.parse(STEP_OUTPUT_SCHEMA));
  });
  test("a step's `memory:` is placed by the export, rendered back as its line, and loads as it did", () => {
    const repo = scratch('wf-render-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    const review = path.join(repo, 'workflows', 'dev', 'review.md');
    fs.writeFileSync(review, fs.readFileSync(review, 'utf8').replace('budget: 20', 'budget: 20\nmemory: 4Gi'));
    const dir = path.join(scratch('wf-render-out-'), 'team');
    exportTemplate({ dir, from: repo });
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/dev/review.md'), 'utf8'), /^memory: 4Gi$/m);
    const fills = { factory: 'team', workflow: 'dev', agents: { implement: 'implementer', review: 'reviewer', ship: 'shipper' } };
    const loaded = loadWorkflows(path.join(tree, 'workflows', 'dev'), {}, fills);
    assert.equal(loaded.find((step) => step.name === 'review')?.memory, '4Gi');
    assert.deepEqual(stepsOf(loaded), stepsOf(loadWorkflows(path.join(repo, 'workflows', 'dev'))));
  });
  test("a step's `checkMemory:` is placed by the export, rendered back as its line and loads as it did", () => {
    const repo = scratch('wf-render-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    const ship = path.join(repo, 'workflows', 'dev', 'ship.md');
    fs.writeFileSync(ship, fs.readFileSync(ship, 'utf8').replace(/^gate: true$/m, 'gate: true\ncheckMemory: 256Mi\ncheck: true'));
    const dir = path.join(scratch('wf-render-out-'), 'team');
    exportTemplate({ dir, from: repo });
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/dev/ship.md'), 'utf8'), /^checkMemory: 256Mi$/m);
    const fills = { factory: 'team', workflow: 'dev', agents: { implement: 'implementer', review: 'reviewer', ship: 'shipper' } };
    const loaded = loadWorkflows(path.join(tree, 'workflows', 'dev'), {}, fills);
    assert.equal(loaded.find((step) => step.name === 'ship')?.checkMemory, '256Mi');
    assert.deepEqual(stepsOf(loaded), stepsOf(loadWorkflows(path.join(repo, 'workflows', 'dev'))));
  });
  test("a manifest's revisions policy is rendered into the tree's wiring, and a manifest that says none renders none", () => {
    const { dir } = exported();
    assert.equal(Object.hasOwn(rendered(dir).out.wiring, 'revisions'), false, 'a manifest that says nothing leaves the factory pinned');
    edit(dir, 'nemia.yaml', (spec) => (spec.revisions = 'follow'));
    const { tree, out } = rendered(dir);
    assert.equal(out.wiring.revisions, 'follow');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')).revisions, 'follow');
  });
  test("an agent's mcp: line has its place in a template: exported in the agent's spec, and rendered back as the line it was", () => {
    const repo = scratch('wf-render-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    const reviewer = path.join(repo, 'workflows', 'agents', 'reviewer.md');
    fs.writeFileSync(reviewer, fs.readFileSync(reviewer, 'utf8').replace('---\n', '---\nmcp: playwright, docs\n'));
    const dir = path.join(scratch('wf-render-out-'), 'team');
    exportTemplate({ dir, from: repo });
    assert.deepEqual(parse(fs.readFileSync(path.join(dir, 'agents/reviewer/agent.yaml'), 'utf8')).spec.mcp, ['playwright', 'docs']);
    assert.equal(Object.hasOwn(parse(fs.readFileSync(path.join(dir, 'agents/implementer/agent.yaml'), 'utf8')).spec, 'mcp'), false);
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.md'), 'utf8'), /^mcp: playwright, docs$/m);
    assert.doesNotMatch(fs.readFileSync(path.join(tree, 'workflows/agents/implementer.md'), 'utf8'), /^mcp:/m);
    const fills = { factory: 'team', workflow: 'dev', agents: { implement: 'implementer', review: 'reviewer', ship: 'shipper' } };
    const review = loadWorkflows(path.join(tree, 'workflows', 'dev'), {}, fills).find((step) => step.name === 'review');
    assert.deepEqual(review?.agent?.mcp, ['playwright', 'docs']);
  });
  test("a step's mcp: line has its place in a template: exported in the step's overrides, and rendered back as the step's own line", () => {
    const repo = scratch('wf-render-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    const step = path.join(repo, 'workflows', 'dev', 'review.md');
    fs.writeFileSync(step, fs.readFileSync(step, 'utf8').replace('---\nkind: step\n', '---\nkind: step\nmcp: docs, playwright\n'));
    const reviewer = path.join(repo, 'workflows', 'agents', 'reviewer.md');
    fs.writeFileSync(
      reviewer,
      fs.readFileSync(reviewer, 'utf8').replace('overridable: output, skills', 'overridable: output, skills, mcp'),
    );
    const dir = path.join(scratch('wf-render-out-'), 'team');
    exportTemplate({ dir, from: repo });
    const stepFile = path.join(dir, 'workflows/dev/review.md');
    assert.match(fs.readFileSync(stepFile, 'utf8'), /^mcp: docs, playwright$/m);
    assert.equal(Object.hasOwn(parse(fs.readFileSync(path.join(dir, 'agents/reviewer/agent.yaml'), 'utf8')).spec, 'mcp'), false);
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/dev/review.md'), 'utf8'), /^mcp: docs, playwright$/m);
    assert.doesNotMatch(fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.md'), 'utf8'), /^mcp:/m);
    const fills = { factory: 'team', workflow: 'dev', agents: { implement: 'implementer', review: 'reviewer', ship: 'shipper' } };
    const review = loadWorkflows(path.join(tree, 'workflows', 'dev'), {}, fills).find((s) => s.name === 'review');
    assert.deepEqual(
      [review?.mcp, review?.agent?.mcp],
      [
        ['docs', 'playwright'],
        ['docs', 'playwright'],
      ],
    );
    setKey(dir, 'workflows/dev/review.md', 'mcp', 'docs server, playwright');
    assert.throws(
      () => loadWorkflows(path.join(rendered(dir).tree, 'workflows', 'dev'), {}, fills),
      refusedFor('Invalid', 'FieldValueInvalid', { field: 'steps[review].mcp' }),
    );
  });
  test("an agent's overridable: line has its place in a template: exported in the agent's spec, rendered back as the line it was, and none stays none", () => {
    const repo = scratch('wf-render-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    const implementer = path.join(repo, 'workflows', 'agents', 'implementer.md');
    fs.writeFileSync(implementer, fs.readFileSync(implementer, 'utf8').replace(/^overridable: .*\n/m, ''));
    const dir = path.join(scratch('wf-render-out-'), 'team');
    exportTemplate({ dir, from: repo });
    const specOf = (name: string) => parse(fs.readFileSync(path.join(dir, `agents/${name}/agent.yaml`), 'utf8')).spec;
    assert.deepEqual(specOf('reviewer').overridable, ['output', 'skills']);
    assert.deepEqual(specOf('shipper').overridable, ['fence']);
    assert.equal(Object.hasOwn(specOf('implementer'), 'overridable'), false, 'an agent with no line offers everything, and says none');
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    const agentFile = (name: string) => fs.readFileSync(path.join(tree, `workflows/agents/${name}.md`), 'utf8');
    assert.match(agentFile('reviewer'), /^overridable: output, skills$/m);
    assert.match(agentFile('shipper'), /^overridable: fence$/m);
    assert.doesNotMatch(agentFile('implementer'), /^overridable:/m);
    const fills = { factory: 'team', workflow: 'dev', agents: { implement: 'implementer', review: 'reviewer', ship: 'shipper' } };
    assert.deepEqual(
      stepsOf(loadWorkflows(path.join(tree, 'workflows', 'dev'), {}, fills)),
      stepsOf(loadWorkflows(path.join(repo, 'workflows', 'dev'))),
    );
  });
  test('a setting is given where a document names it, and a default where no --set gives it', () => {
    const { dir } = exported();
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = {
        model: { type: 'string', description: 'the model', default: 'sonnet' },
        budget: { type: 'number', description: 'dollars' },
      };
      spec.instruction = 'Operate this factory.';
    });
    edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
      spec.claude.model = '${{ settings.model }}';
    });
    const { tree } = rendered(dir, ['budget=7']);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.md'), 'utf8'), /^model: sonnet$/m);
    assert.equal(fs.readFileSync(path.join(tree, 'NEMIA.md'), 'utf8'), 'Operate this factory.\n');
    const { tree: other } = rendered(dir, ['budget=9', 'model=haiku']);
    assert.match(fs.readFileSync(path.join(other, 'workflows/agents/reviewer.md'), 'utf8'), /^model: haiku$/m);
  });
  test("a workflow's page is copied byte for byte, its needs written with the factory's settings when the page is read", () => {
    const { repo, dir } = exported();
    const page = path.join(dir, 'workflows/dev/WORKFLOW.md');
    fs.writeFileSync(
      page,
      fs
        .readFileSync(page, 'utf8')
        .replace(
          '\n---\n',
          () =>
            '\nneeds:\n  - name: tool\n    message: the tool is installed\n    check: command -v ${{ settings.tool }}\nsettings:\n  tool:\n    type: string\n    description: the tool\n    default: make\n---\n',
        ),
    );
    const { tree, out } = rendered(dir, ['tool=just']);
    assert.deepEqual(out.refusals, []);
    const folder = path.join(tree, 'workflows', 'dev');
    assert.equal(fs.readFileSync(path.join(folder, 'WORKFLOW.md'), 'utf8'), fs.readFileSync(page, 'utf8'));
    assert.deepEqual(workflowNeeds(folder), [{ name: 'tool', message: 'the tool is installed', check: 'command -v make' }]);
    assert.equal(workflowNeedsRead(folder, { tool: 'just' }).needs[0]?.check, 'command -v just');
    assert.equal(workflowDescription(folder), workflowDescription(path.join(repo, 'workflows/dev')));
    assert.equal(workflowBody(folder), workflowBody(path.join(repo, 'workflows/dev')));
    assert.equal(fs.existsSync(path.join(folder, 'README.md')), false, 'no README is rendered');
  });
  test('a ${{ settings.<name> }} is written with its value in an agent, NEMIA.md and RULES.md, and a workflow file and a carried file are left as they are', () => {
    const { dir } = exported();
    const expression = '${{ settings.c }}';
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = { c: { type: 'string', description: 'the check', default: 'ci' } };
    });
    setKey(dir, 'workflows/dev/implement.md', 'check', `go --check ${expression}`);
    const append = (file: string, words: string) => fs.appendFileSync(path.join(dir, file), words);
    append('workflows/dev/review.md', `\nWait on ${expression}.\n`);
    append('agents/reviewer/instructions.md', `\nRead ${expression}.\n`);
    fs.writeFileSync(path.join(dir, 'RULES.md'), `A card waits on ${expression}.\n`);
    fs.writeFileSync(path.join(dir, 'NEMIA.md'), `Operate on ${expression}.\n`);
    const tool = `const check = '${expression}';\n`;
    fs.writeFileSync(path.join(dir, 'workflows/dev/tool.ts'), tool);
    const schemaFile = path.join(dir, 'agents/reviewer/output.schema.json');
    const schema = fs.readFileSync(schemaFile, 'utf8').replace('{', `{ "$comment": "${expression}",`);
    fs.writeFileSync(schemaFile, schema);
    const { tree, out } = rendered(dir, ['c=checks']);
    assert.deepEqual(out.refusals, []);
    const at = (file: string) => fs.readFileSync(path.join(tree, file), 'utf8');
    assert.match(at('workflows/dev/implement.md'), /^check: go --check \$\{\{ settings\.c \}\}$/m);
    assert.match(at('workflows/dev/review.md'), /^Wait on \$\{\{ settings\.c \}\}\.$/m);
    assert.match(at('workflows/agents/reviewer.md'), /^Read checks\.$/m);
    assert.equal(at('RULES.md'), 'A card waits on checks.\n');
    assert.equal(at('NEMIA.md'), 'Operate on checks.\n');
    assert.ok(
      out.copies.some((copy) => copy.path === 'workflows/dev/tool.ts'),
      'the script is carried, never rendered',
    );
    assert.equal(
      out.files.some((file) => file.path === 'workflows/dev/tool.ts'),
      false,
    );
    assert.equal(at('workflows/dev/tool.ts'), tool);
    assert.equal(at('workflows/agents/reviewer.schema.json'), schema, "an agent's schema is carried as it is");
    assert.match(fs.readFileSync(path.join(rendered(dir).tree, 'workflows/agents/reviewer.md'), 'utf8'), /^Read ci\.$/m, 'its default');
  });
  test("an agent's view.json and gate-view.json are rendered beside it as <name>.view.json and <name>.gate-view.json, and its file names them", () => {
    const { dir } = exported();
    const view = '{"root":"root","elements":{"root":{"type":"Stack","props":{},"children":[]}}}\n';
    fs.writeFileSync(path.join(dir, 'agents/reviewer/view.json'), view);
    fs.writeFileSync(path.join(dir, 'agents/reviewer/gate-view.json'), `${view}\n`);
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.equal(fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.view.json'), 'utf8'), view);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.md'), 'utf8'), /^view: reviewer\.view\.json$/m);
    assert.equal(fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.gate-view.json'), 'utf8'), `${view}\n`);
    assert.match(fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.md'), 'utf8'), /^gateView: reviewer\.gate-view\.json$/m);
  });
  test("a template's RULES.md, or its manifest's rules, is rendered as the tree's RULES.md; a template with neither renders none", () => {
    const { dir } = exported();
    assert.equal(
      rendered(dir).out.files.some((f) => f.path === 'RULES.md'),
      false,
    );
    fs.writeFileSync(path.join(dir, 'RULES.md'), '\nNever push on a Friday.\n\n');
    const fromFile = rendered(dir);
    assert.deepEqual(fromFile.out.refusals, []);
    assert.equal(fs.readFileSync(path.join(fromFile.tree, 'RULES.md'), 'utf8'), 'Never push on a Friday.\n');
    edit(dir, 'nemia.yaml', (spec) => {
      spec.rules = 'Write the tests first.';
    });
    assert.equal(
      fs.readFileSync(path.join(rendered(dir).tree, 'RULES.md'), 'utf8'),
      'Write the tests first.\n',
      "the manifest's own first",
    );
    fs.writeFileSync(path.join(dir, 'RULES.md'), '  \n');
    edit(dir, 'nemia.yaml', (spec) => {
      delete spec.rules;
    });
    assert.equal(
      rendered(dir).out.files.some((f) => f.path === 'RULES.md'),
      false,
      'blank rules are none',
    );
  });
});

describe('a condition, a node on one of its routes and a workflow node are rendered as their lines', () => {
  const routed = (steps: Record<string, string>) => {
    const { dir } = exported();
    for (const [name, frontmatter] of Object.entries(steps))
      fs.writeFileSync(path.join(dir, `workflows/dev/${name}.md`), `---\n${frontmatter}---\n`);
    return rendered(dir);
  };
  const triage = 'kind: condition\nafter: implement\nroutes:\n  web: build-web\n  docs: end\n';
  const nodes = {
    'build-web': 'kind: step\nafter: triage\n',
    'to-build': 'kind: workflow\nafter: triage\nworkflow: build\n',
  };
  test('routes: and workflow: are written as the lines a step file says them in', () => {
    const { tree, out } = routed({ triage, ...nodes });
    const file = (name: string) => fs.readFileSync(path.join(tree, `workflows/dev/${name}.md`), 'utf8');
    assert.deepEqual(out.refusals, []);
    assert.match(file('triage'), /^routes:\n {2}web: build-web\n {2}docs: end$/m);
    assert.match(file('build-web'), /^kind: step$/m);
    assert.match(file('to-build'), /^workflow: build$/m);
  });
  const routes = [
    ['route: judge\n', /^route: judge$/m],
    ['route:\n  script: routes/pick.ts\n', /^route:\n {2}script: routes\/pick\.ts$/m],
    [
      'route:\n  from: implement.surface\n  table:\n    web: web\n    docs: docs\n',
      /^route:\n {2}from: implement\.surface\n {2}table:\n {4}web: web\n {4}docs: docs$/m,
    ],
  ] as const;
  for (const [route, line] of routes)
    test(`${JSON.stringify(route)} is copied as it is written`, () => {
      const { tree, out } = routed({ triage: triage + route, ...nodes });
      assert.deepEqual(out.refusals, []);
      assert.match(fs.readFileSync(path.join(tree, 'workflows/dev/triage.md'), 'utf8'), line);
    });
});

describe('what a render refuses by name, with nothing of it to write', () => {
  test('a file a render asks for that is no file of the template is refused, so a {path} cannot reach outside it', () => {
    const { dir } = exported();
    fs.writeFileSync(path.join(path.dirname(dir), 'outside.md'), 'not the template');
    const read = openTemplate(dir);
    assert.equal(read.text('nemia.yaml'), fs.readFileSync(path.join(dir, 'nemia.yaml'), 'utf8'));
    assert.throws(
      () => read.text('../outside.md'),
      refusedFor('Invalid', 'FieldValueNotFound', { kind: 'Template', field: 'files[../outside.md]' }),
    );
  });
  test('REFUSED by name, nothing to write: rules that open with a frontmatter block, in RULES.md or in the manifest', () => {
    const { dir } = exported();
    fs.writeFileSync(path.join(dir, 'RULES.md'), '---\nallowedTools: Bash\n---\nUse Bash.\n');
    const fromFile = renderFactory(openTemplate(dir), {}, []);
    assert.equal(fromFile.refusals.length, 1, fromFile.refusals.join('\n'));
    assert.ok(fromFile.refusals[0].startsWith('RULES.md'), fromFile.refusals[0]);
    assert.ok(fromFile.refusals[0].includes('`---`'), fromFile.refusals[0]);
    assert.match(fromFile.refusals[0], /Mend the template, and apply again\.$/);
    assert.equal(
      fromFile.files.some((f) => f.path === 'RULES.md'),
      false,
    );
    fs.rmSync(path.join(dir, 'RULES.md'));
    edit(dir, 'nemia.yaml', (spec) => {
      spec.rules = '---\nmodel: opus\n---\n';
    });
    assert.match(renderFactory(openTemplate(dir), {}, []).refusals.join('\n'), /^RULES\.md opens with a frontmatter block/);
  });
  test('REFUSED by name: a trigger whose selector a setting renders unreadable, the setting named; a readable one is wired', () => {
    const { dir } = exported();
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = { ...spec.settings, doorLabel: { type: 'string', default: '' } };
      spec.triggers = { door: { selector: '${{ settings.doorLabel }}', target: { kind: 'Workflow', name: 'dev' } } };
    });
    const { out } = rendered(dir, ['doorLabel=Ready Now']);
    assert.equal(out.refusals.length, 1, out.refusals.join('\n'));
    assert.ok(out.refusals[0].startsWith("nemia.yaml: trigger door's selector"), out.refusals[0]);
    assert.ok(out.refusals[0].includes('--set doorLabel='), out.refusals[0]);
    assert.equal(out.wiring.triggers, undefined);
    const readable = rendered(dir, ['doorLabel=ready']).out;
    assert.deepEqual(readable.refusals, []);
    assert.deepEqual(readable.wiring.triggers?.door?.selector, 'ready');
  });
  test("a program's duties are wired, and one a setting renders to no condition the program writes is refused by the program's name", () => {
    const { dir } = exported();
    const program = {
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'Program',
      metadata: { name: 'keeper' },
      spec: { run: 'node keeper.ts', writes: ['ready'], duties: [{ condition: '${{ settings.duty }}', phase: 'setup' }] },
    };
    fs.mkdirSync(path.join(dir, 'programs/keeper'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'programs/keeper/program.yaml'), stringify(program));
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = { ...spec.settings, duty: { type: 'string', default: '' } };
    });
    const wired = rendered(dir, ['duty=ready']).out;
    assert.deepEqual(wired.refusals, []);
    assert.deepEqual(wired.wiring.programs?.keeper?.duties, [{ condition: 'ready', phase: 'setup', optional: false }]);
    const refused = rendered(dir).out;
    assert.equal(refused.refusals.length, 1, refused.refusals.join('\n'));
    assert.ok(refused.refusals[0].includes('keeper'), refused.refusals[0]);
    assert.equal(refused.wiring.programs, undefined);
  });
  test("a program's variables are wired, their settings filled, and one filled with what no Secret is named is refused by the program's name", () => {
    const { dir } = exported();
    const spec = {
      run: 'node keeper.ts',
      env: { TOKEN: { valueFrom: { secretKeyRef: { name: '${{ settings.secret }}', key: 'token' } } } },
    };
    fs.mkdirSync(path.join(dir, 'programs/keeper'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'programs/keeper/program.yaml'),
      stringify({ apiVersion: 'nemia.dev/v1alpha1', kind: 'Program', metadata: { name: 'keeper' }, spec }),
    );
    edit(dir, 'nemia.yaml', (held) => {
      held.settings = { ...held.settings, secret: { type: 'string', default: 'github' } };
    });
    const { wiring, refusals } = rendered(dir).out;
    assert.deepEqual(refusals, []);
    const root = scratch('wf-env-');
    fs.mkdirSync(treeDir(root, 'mill'), { recursive: true });
    writeTreeWiring(root, 'mill', wiring);
    const read = readTreeWiring(root, 'mill');
    assert.ok('wiring' in read);
    assert.deepEqual(read.wiring.programs?.keeper?.env, { TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } });
    const refused = rendered(dir, ['secret=two words']).out;
    assert.equal(refused.refusals.length, 1, refused.refusals.join('\n'));
    assert.ok(refused.refusals[0].includes('keeper'), refused.refusals[0]);
    assert.equal(refused.wiring.programs, undefined);
  });
  test("a program's states reach the tree's wiring and are read back from it, and one that declares none has no such key", () => {
    const { dir } = exported();
    for (const [name, more] of [
      ['keeper', { states: { ready: ['Queued', 'Ready'] } }],
      ['plain', {}],
    ] as const) {
      fs.mkdirSync(path.join(dir, 'programs', name), { recursive: true });
      const spec = { run: 'node x.ts', writes: ['ready'], ...more };
      const document = { apiVersion: 'nemia.dev/v1alpha1', kind: 'Program', metadata: { name }, spec };
      fs.writeFileSync(path.join(dir, 'programs', name, 'program.yaml'), stringify(document));
    }
    const { out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    const root = scratch('wf-states-');
    fs.mkdirSync(treeDir(root, 'mill'), { recursive: true });
    writeTreeWiring(root, 'mill', out.wiring);
    const read = readTreeWiring(root, 'mill');
    assert.ok('wiring' in read);
    const { programs } = read.wiring;
    assert.deepEqual(programs?.keeper?.states, { ready: ['Queued', 'Ready'] });
    assert.equal('states' in (programs?.plain ?? {}), false);
  });
  test('the values each label key takes, rendered from a setting into the wiring; a word no label is refused naming it; empty wires none', () => {
    const { dir } = exported();
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = { ...spec.settings, v: { type: 'string', default: '' } };
      spec.labelValues = '${{ settings.v }}';
    });
    const taken = rendered(dir, ['v=work=feature work=fix']).out;
    assert.deepEqual(taken.refusals, []);
    assert.deepEqual(taken.wiring.labelValues, { work: ['feature', 'fix'] });
    assert.deepEqual(JSON.parse(taken.files.find((f) => f.path === 'factory.json')?.text ?? '{}').labelValues, {
      work: ['feature', 'fix'],
    });
    const refused = rendered(dir, ['v=work=a:b']).out;
    assert.equal(refused.refusals.length, 1, refused.refusals.join('\n'));
    assert.ok(refused.refusals[0].includes('--set v='), refused.refusals[0]);
    assert.equal(refused.wiring.labelValues, undefined);
    const none = rendered(dir, ['v=']).out;
    assert.deepEqual(none.refusals, []);
    assert.equal('labelValues' in none.wiring, false);
  });
  test('the label keys every card carries, rendered from a setting into the wiring; a key no label takes is refused naming it; empty wires none', () => {
    const { dir } = exported();
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = { ...spec.settings, v: { type: 'string', default: '' } };
      spec.requiredLabels = '${{ settings.v }}';
    });
    const taken = rendered(dir, ['v=team stage']).out;
    assert.deepEqual(taken.refusals, []);
    assert.deepEqual(taken.wiring.requiredLabels, ['team', 'stage']);
    const refused = rendered(dir, ['v=kind']).out;
    assert.equal(refused.refusals.length, 1, refused.refusals.join('\n'));
    assert.ok(refused.refusals[0].includes('--set v='), refused.refusals[0]);
    assert.equal(refused.wiring.requiredLabels, undefined);
    assert.equal('requiredLabels' in rendered(dir, ['v=']).out.wiring, false);
  });
  test("the workflow of a first card is passed through into the wiring and the factory's file", () => {
    const { dir } = exported();
    edit(dir, 'nemia.yaml', (spec) => {
      spec.firstWorkflow = 'dev';
    });
    const taken = rendered(dir).out;
    assert.deepEqual(taken.refusals, []);
    assert.equal(taken.wiring.firstWorkflow, 'dev');
    const filed = JSON.parse(taken.files.find((f) => f.path === 'factory.json')?.text ?? '{}');
    assert.equal(filed.firstWorkflow, 'dev');
  });
  test('the workflow of a first card, rendered from a setting; one the template has not is refused; empty wires none', () => {
    const { dir } = exported();
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = { ...spec.settings, v: { type: 'string', default: '' } };
      spec.firstWorkflow = '${{ settings.v }}';
    });
    const taken = rendered(dir, ['v=dev']).out;
    assert.deepEqual([taken.refusals, taken.wiring.firstWorkflow], [[], 'dev']);
    const refused = rendered(dir, ['v=nope']).out;
    assert.deepEqual([refused.refusals.length, refused.wiring.firstWorkflow], [1, undefined]);
    const none = rendered(dir, ['v=']).out;
    assert.deepEqual([none.refusals, 'firstWorkflow' in none.wiring], [[], false]);
  });
  test("a block's variables and flags are written into the agent's file, and the loader reads them back", () => {
    const { dir } = exported();
    edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
      spec.claude.env = { SOME_HARNESS_SWITCH: '1' };
      spec.claude.options = { fallbackModel: 'sonnet', verboseThing: true };
    });
    const { out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    const file = out.files.find((f) => f.path === 'workflows/agents/reviewer.md');
    assert.ok(file && 'text' in file, 'the agent is written');
    assert.deepEqual(
      parseAgent('reviewer', file.text, (name) => out.files.find((f) => f.path === `workflows/agents/${name}`)?.text).passed,
      {
        env: { SOME_HARNESS_SWITCH: '1' },
        options: { fallbackModel: 'sonnet', verboseThing: true },
      },
    );
  });
  test('a block of a harness the agent does not run on is refused by name', () => {
    const { dir } = exported();
    edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
      spec.codex = { model: 'gpt-5' };
    });
    const { out } = rendered(dir);
    assert.equal(out.refusals.length, 1, out.refusals.join('\n'));
    const said = (prefix: string, ...tokens: string[]) =>
      out.refusals.some((r) => r.startsWith(prefix) && tokens.every((token) => r.includes(token)));
    const block = ['a block for codex', 'runs on claude', 'Remove the block'];
    assert.ok(said('agents/reviewer/agent.yaml: `codex:`', ...block), out.refusals.join('\n'));
  });
});

describe("a template's carried folder and its shared lines, as the render writes them into the factory's tree", () => {
  test('carried/ is copied byte for byte to workflows/carried/, at any depth', () => {
    const { dir } = exported();
    const bytes = Buffer.from([0x23, 0x21, 0x00, 0xff, 0x0a, 0x7f]);
    fs.mkdirSync(path.join(dir, 'carried/deep'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'carried/deep/land.ts'), bytes);
    fs.writeFileSync(path.join(dir, 'carried/notes.md'), 'Read me ${{ settings.check }} as I am.\n');
    const { tree, out } = rendered(dir, ['check=npm test']);
    assert.deepEqual(out.refusals, []);
    assert.deepEqual(fs.readFileSync(path.join(tree, 'workflows/carried/deep/land.ts')), bytes);
    assert.equal(
      fs.readFileSync(path.join(tree, 'workflows/carried/notes.md'), 'utf8'),
      'Read me ${{ settings.check }} as I am.\n',
      'a carried file is no text the render writes: its expressions stay as they are',
    );
  });
  test("a fence list's { path } items are written as the file's lines, each line once, in their places", () => {
    const { dir } = exported();
    fs.mkdirSync(path.join(dir, 'fences'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'fences/read.yaml'), '# what a reader may run\n- Bash(git log:*)  # reads history\n- Bash(ls:*)\n');
    edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
      spec.claude.fence.allowedTools = ['Bash(git diff:*)', { path: 'fences/read.yaml' }, 'Bash(ls:*)', 'Bash(wc:*)'];
    });
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    assert.match(
      fs.readFileSync(path.join(tree, 'workflows/agents/reviewer.md'), 'utf8'),
      /^ {4}allowedTools: Bash\(git diff:\*\), Bash\(git log:\*\), Bash\(ls:\*\), Bash\(wc:\*\)$/m,
    );
  });
  test("an agent's views and a step's go through the export, the template's check and the render, and load as the repository's do", () => {
    const repo = scratch('wf-render-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    const at = (file: string) => path.join(repo, 'workflows', file);
    const view = (title: string) =>
      JSON.stringify({
        root: 'root',
        elements: {
          root: { type: 'Stack', props: {}, children: ['said'] },
          said: { type: 'Group', props: { title }, children: ['field:findings'] },
        },
      });
    fs.writeFileSync(at('agents/of-agent.view.json'), view('From the agent'));
    fs.writeFileSync(at('dev/of-step.view.json'), view('From the step'));
    setKey(path.join(repo, 'workflows'), 'agents/reviewer.md', 'view', 'of-agent.view.json');
    setKey(path.join(repo, 'workflows'), 'dev/review.md', 'view', 'of-step.view.json');
    fs.writeFileSync(at('agents/of-agent.gate-view.json'), view('The agent, at the gate'));
    fs.writeFileSync(at('dev/of-step.gate-view.json'), view('The step, at the gate'));
    setKey(path.join(repo, 'workflows'), 'agents/reviewer.md', 'gateView', 'of-agent.gate-view.json');
    setKey(path.join(repo, 'workflows'), 'dev/review.md', 'gateView', 'of-step.gate-view.json');
    const dir = path.join(scratch('wf-render-out-'), 'team');
    exportTemplate({ dir, from: repo });
    assert.deepEqual(checkedTree(openTemplate(dir), packageSkillNames()).problems, []);
    const { tree, out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    const titleIn = (workflow: string, step: string, agents: Record<string, string>) => {
      const output = loadWorkflows(path.join(tree, 'workflows', workflow), {}, { factory: 'team', workflow, agents }).find(
        (s) => s.name === step,
      )?.output;
      return [output?.view, output?.gateView].map((one) => one?.spec.elements.said);
    };
    const said = (...titles: string[]) => titles.map((title) => ({ type: 'Group', props: { title }, children: ['field:findings'] }));
    assert.deepEqual(
      titleIn('dev', 'review', { implement: 'implementer', review: 'reviewer', ship: 'shipper' }),
      said('From the step', 'The step, at the gate'),
    );
    assert.deepEqual(
      titleIn('triage', 'plan', { 'build-backend': 'implementer', 'build-web': 'implementer', notes: 'implementer', plan: 'reviewer' }),
      said('From the agent', 'The agent, at the gate'),
    );
  });
  test('a workflow named carried is refused by name, since carried/ beside the workflows is the carried folder', () => {
    const { dir } = exported();
    fs.cpSync(path.join(dir, 'workflows/triage'), path.join(dir, 'workflows/carried'), { recursive: true });
    const { out } = rendered(dir);
    assert.ok(
      out.refusals.some((r) => r.startsWith('workflows/carried/WORKFLOW.md: ')),
      out.refusals.join('\n'),
    );
  });
});

/** A template folder whose one workflow `w` is a folder in a factory's format, its step files holding `frontmatter` of the step `a`. */
function folderTemplate(frontmatter: string, body = 'Do it.\n', page = '---\ndescription: Does a thing.\n---\nA page.\n') {
  const dir = path.join(scratch('wf-render-folder-'), 'team');
  const files: Record<string, string> = {
    'nemia.yaml': stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'FactoryTemplate',
      metadata: { name: 'team' },
      spec: {
        version: '1.0.0',
        hires: {},
        settings: {
          m: { type: 'string', description: 'memory', default: '' },
          gh: { type: 'boolean', description: 'github', default: false },
          q: { type: 'string', description: 'text', default: 'x' },
        },
      },
    }),
    'workflows/w/WORKFLOW.md': page,
    'workflows/w/a.md': `---\nkind: step\n${frontmatter}---\n${body}`,
    'workflows/w/b.md': '---\nkind: command\nafter: a\nrun: echo hi\n---\n\n',
    'workflows/w/a.schema.json': '{ "type": "object", "x": "${{ settings.q }}" }\n',
    'workflows/w/tool.ts': 'export const t = "${{ settings.q }}";\n',
  };
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

/** The text of `file` of the workflow `w` of `dir` rendered with `sets`. */
const renderedFile = (dir: string, file: string, sets: string[] = []) =>
  fs.readFileSync(path.join(rendered(dir, sets).tree, 'workflows/w', file), 'utf8');

describe("a template's workflow is a factory's folder: copied byte for byte, its settings read when it loads", () => {
  test('a workflow folder with no expression in it is rendered byte for byte, under the same paths', () => {
    const dir = folderTemplate('output: a.schema.json\nbudget: 4\n');
    const { out } = rendered(dir);
    assert.deepEqual(out.refusals, []);
    const written = [...out.files.map((f) => f.path), ...out.copies.map((c) => c.path)].filter((p) => p.startsWith('workflows/w/')).sort();
    assert.deepEqual(written, [
      'workflows/w/WORKFLOW.md',
      'workflows/w/a.md',
      'workflows/w/a.schema.json',
      'workflows/w/b.md',
      'workflows/w/tool.ts',
    ]);
    for (const file of ['WORKFLOW.md', 'a.md', 'b.md', 'a.schema.json', 'tool.ts'])
      assert.equal(renderedFile(dir, file), fs.readFileSync(path.join(dir, 'workflows/w', file), 'utf8'));
  });

  test('a workflow file holding setting expressions is copied as it is: nothing in it is written at render', () => {
    const dir = folderTemplate(
      "memoryRequest: ${{ settings.m }}\nmcp: ${{ case(settings.gh, 'github', '') }}\nchecks:\n  - name: c\n    run: 'echo \"${{ settings.q }}\"'\n",
      'Body ${{ settings.q }}.\n',
      '---\ndescription: Does ${{ settings.q }}.\n---\nPage.\n',
    );
    for (const file of ['a.md', 'WORKFLOW.md', 'tool.ts', 'a.schema.json'])
      assert.equal(renderedFile(dir, file, ['q=say', 'm=1Gi', 'gh=true']), fs.readFileSync(path.join(dir, 'workflows/w', file), 'utf8'));
  });
});

describe('a memory amount written wholly as one setting, as the workflow loads', () => {
  const amount = { type: 'string', description: 'an amount', default: '1Gi' };
  const page = stringify({ description: 'Does it.', settings: { sessionMemory: amount, checksMemory: amount, heavyCheck: amount } });
  const step = [
    'memory: ${{ settings.sessionMemory }}',
    'checkMemory: ${{ settings.checksMemory }}',
    "checks: [ { name: heavy, memoryRequest: '${{ settings.heavyCheck }}', run: 'true' }, { name: light, run: 'true' } ]",
  ].join('\n');
  const loaded = (settings: Record<string, string>) => {
    const dir = path.join(scratch('wf-render-amounts-'), 'w');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), `---\n${page}---\n`);
    fs.writeFileSync(path.join(dir, 'a.md'), `---\nkind: step\nplace: git\n${step}\n---\nDo it.\n`);
    return loadWorkflows(dir, {}, { factory: 'team', workflow: 'w', agents: {}, settings })[0];
  };
  test('a check asks its own setting, and one set blank names none, so its step’s checkMemory: stands', () => {
    const asked = (settings: Record<string, string>) => {
      const a = loaded(settings);
      return [a?.checkMemory, ...(a?.checks ?? []).map((check) => check.memoryRequest)];
    };
    assert.deepEqual(asked({ checksMemory: '256Mi', heavyCheck: '3Gi' }), ['256Mi', '3Gi', undefined]);
    assert.deepEqual(asked({ checksMemory: '256Mi', heavyCheck: '' }), ['256Mi', undefined, undefined]);
    assert.deepEqual(asked({ checksMemory: '', heavyCheck: ' ' }), [undefined, undefined, undefined]);
  });
  for (const name of ['sessionMemory', 'checksMemory', 'heavyCheck'])
    test(`REFUSED: ${name} set to no quantity, by the setting's name`, () => {
      assert.throws(
        () => loaded({ [name]: 'lots' }),
        (err) => {
          assert.ok(err instanceof WorkflowError);
          assert.deepEqual(
            err.causes.map(({ reason, field }) => ({ reason, field })),
            [{ reason: 'FieldValueInvalid', field: `steps[a].settings.${name}` }],
          );
          return true;
        },
      );
    });
});
