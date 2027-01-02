/**
 * `checkTemplate` on folders held in memory, as one table: draft 3's example package `software-team/`, without its imports, lock and
 * fetched file, its agents named as the tests' team names them and its designer an agent of its own, passes; each row breaks a rule
 * by a fixture, and the refusal names where.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { HARNESS_KNOBS } from 'agent-runtime/vocabulary';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { checkTemplate, homeStrays } from './check.ts';
import { needsDeclaredIn } from '../folder/needs.model.ts';
import { sharedLinesOf } from './template.store.ts';
import type { Refusal } from './layout.ts';

/** A document of `kind` named `name`, holding `spec`. */
const doc = (kind: string, name: string, spec: Record<string, unknown>) => ({
  apiVersion: 'nemia.dev/v1alpha1',
  kind,
  metadata: { name },
  spec,
});

/** Draft 3's `software-team/`, its documents by file: no imports, no lock, no fetch, and designer and grilling carried in the folder. */
const documents = () => ({
  'nemia.yaml': {
    ...doc('FactoryTemplate', 'software-team', {
      version: '1.0.0',
      settings: { check: { type: 'string', description: 'The command that proves the work.', default: 'npm test && npm run lint' } },
      hires: { 'dev/design': 'designer', 'dev/implement': 'implementer', 'dev/review': 'reviewer', 'dev/land': 'shipper' },
    }),
    metadata: { name: 'software-team', description: 'Builds accepted intents into reviewed code on main.' },
  },
  'agents/implementer/agent.yaml': doc('Agent', 'implementer', {
    role: 'Software engineer',
    description: 'Builds the change a spec describes, with the tests that prove it.',
    skills: ['implement-a-change', 'grilling'],
    harness: 'claude',
    claude: {
      model: 'opus',
      effort: 'high',
      fence: { permissionMode: 'auto', disallowedTools: ['Bash(git push:*)', 'Bash(pkill:*)'] },
      options: { maxTurns: 60 },
    },
    codex: { model: 'gpt-5-codex', effort: 'high', fence: { sandbox: 'workspace-write' } },
  }),
  'agents/reviewer/agent.yaml': doc('Agent', 'reviewer', {
    role: 'Code reviewer',
    description: 'Reviews a change as a second engineer would.',
    skills: ['review-a-change'],
    claude: {
      model: 'opus',
      effort: 'high',
      fence: { permissionMode: 'dontAsk', allowedTools: ['Read', 'Grep'], disallowedTools: ['Edit', 'Write'] },
    },
    codex: { fence: { sandbox: 'read-only' } },
  }),
  'agents/shipper/agent.yaml': doc('Agent', 'shipper', {
    role: 'Release engineer',
    description: "Lands a run's result on the base branch once a person approves it.",
    skills: ['land-a-branch'],
    claude: { model: 'sonnet', effort: 'medium', fence: { permissionMode: 'dontAsk', disallowedTools: ['Bash(git push:*)'] } },
  }),
  'agents/designer/agent.yaml': doc('Agent', 'designer', {
    role: 'Software architect',
    description: 'Turns an accepted intent into a spec.',
    skills: ['write-a-spec'],
  }),
});

/** The page's `settings:` block that declares `check`, as the manifest declares it. */
const CHECK_SETTING =
  'settings:\n  check:\n    type: string\n    description: The command that proves the work.\n    default: npm test && npm run lint\n';

/** The files of workflow `dev`, a factory's folder: its page, and each step's keys in the frontmatter of its file. */
const DEV: Readonly<Record<string, string>> = {
  'workflows/dev/WORKFLOW.md': `---\ndescription: "An accepted intent to main: design → implement ⇄ review → land."\n${CHECK_SETTING}---\nDesign, implement, review, land.\n`,
  'workflows/dev/design.md': '---\nkind: step\ngate: true\nbudget: 4\n---\nDesign it.\n',
  'workflows/dev/implement.md':
    "---\nkind: step\nafter: design\nplace: git\nbudget: 40\ncheck: ${{ settings.check }}\noutput: implement.schema.json\nskills: change-the-board\nclaude:\n  fence:\n    disallowedTools: ['Bash(npm publish:*)']\n---\nBuild it.\n",
  'workflows/dev/review.md': '---\nkind: step\nafter: implement\nloop: implement\nrounds: 3\nbudget: 16\nmodel: sonnet\n---\nReview it.\n',
  'workflows/dev/land.md': '---\nkind: step\nafter: review\ngate: true\ncheck: ${{ settings.check }}\n---\n',
};

/** The page of `dev` declaring `check` and the settings `flow` (one flow-style `name: {…}` entry) gives. */
const pageDeclaring = (flow: string) =>
  `---\ndescription: Builds.\nsettings:\n  check: { type: string, description: The command that proves the work., default: 'npm test && npm run lint' }\n  ${flow.split('; ').join('\n  ')}\n---\nDesign, implement, review, land.\n`;

/** The text of the step `step` of `dev` with its frontmatter lines `edit` gives, as a texts entry. */
const stepText = (step: string, edit: (lines: string[]) => string[]) => {
  const [, block = '', ...rest] = (DEV[`workflows/dev/${step}.md`] ?? '').split('---\n');
  return {
    [`workflows/dev/${step}.md`]: `---\n${edit(block.split('\n').filter(Boolean)).join('\n')}\n---\n${rest.join('---\n')}`,
  };
};

/** The files of `software-team/` that are no document. */
const OTHER_FILES = [
  'NEMIA.md',
  'agents/implementer/instructions.md',
  'agents/implementer/output.schema.json',
  'agents/reviewer/instructions.md',
  'agents/shipper/instructions.md',
  'skills/change-the-board/SKILL.md',
  'skills/grilling/SKILL.md',
  'skills/implement-a-change/SKILL.md',
  'skills/implement-a-change/scripts/coverage.ts',
  'skills/land-a-branch/SKILL.md',
  'skills/review-a-change/SKILL.md',
  'skills/write-a-spec/SKILL.md',
  'workflows/dev/WORKFLOW.md',
  'workflows/dev/design.md',
  'workflows/dev/implement.md',
  'workflows/dev/implement.schema.json',
  'workflows/dev/land.md',
  'workflows/dev/review.md',
];

/** The refusals of `software-team/` once `edit` has changed its documents and `files` its other files; `packageSkills` are shipped. */
function refusalsOf(
  edit: (docs: Record<string, any>) => void = () => {},
  files: (others: string[]) => string[] = (others) => others,
  packageSkills: readonly string[] = [],
  texts: Readonly<Record<string, string>> = {},
  placeNeeds: readonly string[] = [],
) {
  const docs = documents();
  edit(docs);
  return checkTemplate(
    { name: 'software-team', files: [...Object.keys(docs), ...files([...OTHER_FILES])].sort(), documents: new Map(Object.entries(docs)) },
    packageSkills,
    (file) => texts[file] ?? DEV[file] ?? '',
    (file) => sharedLinesOf(texts[file] ?? ''),
    needsDeclaredIn,
    placeNeeds,
  );
}

/** Whether `refusals` hold one in `file` at `at` whose words include `words`. */
const refuses = (refusals: Refusal[], file: string, at: ReadonlyArray<string | number>, words: string) =>
  refusals.some((r) => r.file === file && JSON.stringify(r.at) === JSON.stringify(at) && r.message.includes(words));

/** Asserts `refusals` hold the one described, printing them all when they do not. */
function assertRefused(refusals: Refusal[], file: string, at: ReadonlyArray<string | number>, words: string) {
  assert.ok(
    refuses(refusals, file, at, words),
    `no refusal in ${file} at ${JSON.stringify(at)} saying "${words}":\n${JSON.stringify(refusals, null, 1)}`,
  );
}

/** A harness the runtime fences by a word and its tool lists, and one fenced by a word alone, as the runtime gives them. */
const LISTED = Object.keys(HARNESS_KNOBS).find((h) => HARNESS_KNOBS[h].fence.lists.length > 0)!;
const WORDED = Object.keys(HARNESS_KNOBS).find((h) => HARNESS_KNOBS[h].fence.lists.length === 0)!;
const AGENT = 'agents/implementer/agent.yaml';

describe('the check of a template folder: the whole folder passes, and each rule broken is refused at its file and key', () => {
  test("draft 3's software-team, carried whole in its folder, passes", () => {
    assert.deepEqual(refusalsOf(), []);
  });
  test('a file outside the layout is refused by name, and so is a folder without its file', () => {
    const refusals = refusalsOf(undefined, (others) => [...others, 'agents/implementer/extra.yaml', 'notes.txt', 'agents/designer.md']);
    for (const file of ['agents/implementer/extra.yaml', 'notes.txt', 'agents/designer.md'])
      assertRefused(refusals, file, [], 'outside the template');
    assertRefused(
      refusalsOf(undefined, (others) => others.filter((f) => f !== 'skills/grilling/SKILL.md').concat('skills/grilling/x.sh')),
      'skills/grilling',
      [],
      'holds no SKILL.md',
    );
    assertRefused(
      refusalsOf((docs) => delete docs['nemia.yaml']),
      'nemia.yaml',
      [],
      'has no nemia.yaml',
    );
  });
  test("its home holds its page and its skills: any other file is refused where the template is written, and a factory's render takes it", () => {
    const home = ['home/CLAUDE.md', 'home/.claude/skills/draw/SKILL.md', 'home/.claude/skills/draw/more.md'];
    const strays = ['home/.claude/settings.json', 'home/.mcp.json', 'home/.claude/skills/empty/notes.md'];
    const written = homeStrays({ name: 'software-team', files: [...home, ...strays], documents: new Map() });
    assert.deepEqual(
      written.map((r) => r.file),
      strays,
    );
    assert.deepEqual(
      refusalsOf(undefined, (others) => [...others, ...home, ...strays]),
      [],
    );
  });
  test("a workflow's folder holds its WORKFLOW.md, and a workflow.yaml of the former layout is refused with where its keys go", () => {
    assertRefused(
      refusalsOf(undefined, (others) => others.filter((f) => f !== 'workflows/dev/WORKFLOW.md')),
      'workflows/dev',
      [],
      'holds no WORKFLOW.md',
    );
    const former = refusalsOf(undefined, (others) => [...others, 'workflows/dev/workflow.yaml']);
    assertRefused(former, 'workflows/dev/workflow.yaml', [], '<step>.md');
    assertRefused(former, 'workflows/dev/workflow.yaml', [], 'WORKFLOW.md');
  });
  test("RULES.md at the root is a file of the layout, the factory's rules; another .md there, or RULES.md further down, is outside it", () => {
    assert.deepEqual(
      refusalsOf(undefined, (others) => [...others, 'RULES.md']),
      [],
    );
    const refusals = refusalsOf(undefined, (others) => [...others, 'POLICY.md', 'agents/RULES.md']);
    assertRefused(refusals, 'POLICY.md', [], 'nemia.lock.yaml at its root');
    assertRefused(refusals, 'agents/RULES.md', [], 'outside the template');
    assert.deepEqual(
      refusalsOf((docs) => (docs['nemia.yaml'].spec.rules = 'Never push on a Friday.')),
      [],
      'the manifest may hold them instead',
    );
  });
  test("a workflow's needs: each declared once, and a need that fills one fills a need a shipped place declares", () => {
    const page = 'workflows/dev/WORKFLOW.md';
    const tool = { name: 'tool', message: 'the tool', check: 'command -v tool' };
    const filling = { name: 'from-host', message: 'from the host', check: 'true', fills: 'git-identity' };
    const withNeeds = (needs: unknown[]) => ({
      [page]: `---\ndescription: Builds.\nneeds: ${JSON.stringify(needs)}\n${CHECK_SETTING}---\nPage.\n`,
    });
    assert.deepEqual(refusalsOf(undefined, undefined, undefined, withNeeds([tool, filling]), ['git-identity']), []);
    const twice = refusalsOf(undefined, undefined, undefined, withNeeds([tool, tool]), ['git-identity']);
    assertRefused(twice, page, ['needs', 1, 'name'], 'twice');
    assertRefused(refusalsOf(undefined, undefined, undefined, withNeeds([filling])), page, ['needs', 0, 'fills'], 'git-identity');
    assert.ok(
      refusalsOf(undefined, undefined, undefined, withNeeds([{ name: 'tool' }])).some((r) => r.file === page && r.at[0] === 'needs'),
    );
  });
  test("a workflow's page holds a one-line description, and a frontmatter that reads", () => {
    const page = 'workflows/dev/WORKFLOW.md';
    const refused = (text: string) => refusalsOf(undefined, undefined, undefined, { [page]: text });
    assertRefused(refused('Just a body.\n'), page, ['description'], 'one-line description');
    assertRefused(refused('---\nneeds: []\n---\nPage.\n'), page, ['description'], 'one-line description');
    assertRefused(refused('---\ndescription: |\n  Two\n  lines\n---\nPage.\n'), page, ['description'], 'one-line description');
    assertRefused(refused('---\ndescription: [unclosed\n---\nPage.\n'), page, [], 'does not read');
  });
  test("a workflow's README and its files that are no .md or .yaml are carried, and any other .md is a step's file", () => {
    assert.deepEqual(
      refusalsOf(undefined, (others) => [...others, 'workflows/dev/README.md', 'workflows/dev/coverage.ts']),
      [],
    );
    assert.deepEqual(
      refusalsOf(undefined, (others) => [...others, 'workflows/dev/notes.md']),
      [],
      'a step file with no frontmatter is a step with no key set',
    );
    assertRefused(
      refusalsOf(undefined, (others) => [...others, 'workflows/dev/extra.yaml']),
      'workflows/dev/extra.yaml',
      [],
      'outside',
    );
  });
  test("a document's apiVersion, kind and name are refused when wrong, and a key it has no place for", () => {
    assertRefused(
      refusalsOf((d) => (d[AGENT].apiVersion = 'nemia.dev/v1')),
      AGENT,
      ['apiVersion'],
      'write nemia.dev/v1alpha1',
    );
    assertRefused(
      refusalsOf((d) => (d[AGENT].metadata.name = 'other')),
      AGENT,
      ['metadata', 'name'],
      'write implementer',
    );
    assertRefused(
      refusalsOf((d) => (d['nemia.yaml'].metadata.name = 'team')),
      'nemia.yaml',
      ['metadata', 'name'],
      'write software-team',
    );
    assertRefused(
      refusalsOf((d) => (d[AGENT].spec.agent = 'x')),
      AGENT,
      ['spec', 'agent'],
      'no key of spec',
    );
    assertRefused(
      refusalsOf((d) => (d['nemia.yaml'].spec.revisions = 'always')),
      'nemia.yaml',
      ['spec', 'revisions'],
      'follow or pinned',
    );
    assertRefused(
      refusalsOf((d) => delete d[AGENT].spec.role),
      AGENT,
      ['spec'],
      'no `role`',
    );
  });
  test("a condition's routes and its route of each eval, and a workflow node are keys a step file may hold", () => {
    for (const route of ['judge', '{ script: routes/pick.ts }', '{ from: design.surface, table: { web: web, docs: docs } }']) {
      const routed = {
        'workflows/dev/triage.md': `---\nkind: condition\nafter: design\nroutes: { web: to-build, docs: end }\nroute: ${route}\n---\n`,
        'workflows/dev/to-build.md': '---\nkind: workflow\nafter: triage\nworkflow: build\n---\n',
      };
      assert.deepEqual(
        refusalsOf(undefined, (others) => [...others, ...Object.keys(routed)], undefined, routed),
        [],
        route,
      );
    }
  });
  test("an agent's overridable words are what a step may override: one that is none is refused at its place", () => {
    assert.deepEqual(
      refusalsOf((d) => (d[AGENT].spec.overridable = ['fence', 'skills'])),
      [],
    );
    assertRefused(
      refusalsOf((d) => (d[AGENT].spec.overridable = ['fence', 'wiring'])),
      AGENT,
      ['spec', 'overridable', 1],
      'wiring',
    );
    assertRefused(
      refusalsOf((d) => (d[AGENT].spec.overridable = ['model', 'fence'])),
      AGENT,
      ['spec', 'overridable', 0],
      'model',
    );
  });
  test('a hire naming no workflow, no step or no agent is refused', () => {
    const hire = (key: string, agent: string) => refusalsOf((d) => (d['nemia.yaml'].spec.hires[key] = agent));
    assertRefused(hire('dev/nope', 'implementer'), 'nemia.yaml', ['spec', 'hires', 'dev/nope'], 'names no step of dev');
    assertRefused(hire('nope/design', 'implementer'), 'nemia.yaml', ['spec', 'hires', 'nope/design'], 'names no workflow');
    assertRefused(hire('dev/design', 'nobody'), 'nemia.yaml', ['spec', 'hires', 'dev/design'], 'no agent of agents/');
  });
  test("a card trigger to no workflow of the folder, or whose selector written whole does not read, is refused; a setting's is read once rendered", () => {
    const trigger = (selector: string, name: string, kind = 'Workflow') =>
      refusalsOf((d) => (d['nemia.yaml'].spec.triggers = { door: { selector, target: { kind, name } } }));
    const at = ['spec', 'triggers', 'door'];
    assert.deepEqual(trigger('ready', 'dev'), []);
    assert.deepEqual(trigger('${{ settings.check }}', 'dev'), [], 'a selector a setting writes is read rendered, an empty one no trigger');
    assertRefused(trigger('ready', 'nope'), 'nemia.yaml', at, 'no workflow of workflows/');
    assertRefused(trigger('ready', 'dev', 'Job'), 'nemia.yaml', at, 'targets a Workflow');
    assertRefused(trigger('a in (b', 'dev'), 'nemia.yaml', at, 'selector');
  });
  test("the label values written whole that are no key=value labels are refused; a setting's are read once rendered", () => {
    const values = (labelValues: string) => refusalsOf((d) => (d['nemia.yaml'].spec.labelValues = labelValues));
    assert.deepEqual(values('work=feature work=fix'), []);
    assert.deepEqual(values('${{ settings.check }}'), []);
    assertRefused(values('work=a:b'), 'nemia.yaml', ['spec', 'labelValues'], '"a:b"');
    assertRefused(values('work'), 'nemia.yaml', ['spec', 'labelValues'], '"work"');
  });
  test("the required label keys written whole that no label can take are refused; a setting's are read once rendered", () => {
    const keys = (requiredLabels: string) => refusalsOf((d) => (d['nemia.yaml'].spec.requiredLabels = requiredLabels));
    assert.deepEqual(keys('team stage'), []);
    assert.deepEqual(keys('${{ settings.check }}'), []);
    assertRefused(keys('kind'), 'nemia.yaml', ['spec', 'requiredLabels'], 'kind');
  });
  test('a firstWorkflow naming no workflow of the template is refused, one a setting writes is read once rendered', () => {
    const first = (name: string) => refusalsOf((d) => (d['nemia.yaml'].spec.firstWorkflow = name));
    assert.deepEqual(first('dev'), []);
    assert.deepEqual(first('${{ settings.check }}'), []);
    assertRefused(first('nope'), 'nemia.yaml', ['spec', 'firstWorkflow'], 'set spec.firstWorkflow to one of');
  });
  test("a skill the folder lacks is refused, an agent's or a step's, and `git` is one", () => {
    assertRefused(
      refusalsOf((d) => d[AGENT].spec.skills.push('nope')),
      AGENT,
      ['spec', 'skills', 2],
      'skill nope is not in skills/',
    );
    const implement = 'workflows/dev/implement.md';
    const skills = (words: string) =>
      stepText('implement', (lines) => [...lines.filter((l) => !l.startsWith('skills:')), `skills: ${words}`]);
    assertRefused(refusalsOf(undefined, undefined, undefined, skills('change-the-board, nope')), implement, ['skills', 1], 'skill nope');
    assert.deepEqual(
      refusalsOf((d) => d[AGENT].spec.skills.push('app:y'), undefined, undefined, skills('change-the-board, apps/web:ds-build')),
      [],
      'named with its folder: named, never carried',
    );

    assertRefused(
      refusalsOf((d) => d[AGENT].spec.skills.push('App:Y')),
      AGENT,
      ['spec', 'skills', 2],
      'skill App:Y is not in skills/',
    );
    assertRefused(
      refusalsOf((d) => d[AGENT].spec.skills.push('../app:y')),
      AGENT,
      ['spec', 'skills', 2],
      'skill ../app:y is not in skills/',
    );
    assertRefused(
      refusalsOf((d) => d[AGENT].spec.skills.push('git')),
      AGENT,
      ['spec', 'skills', 2],
      'skill git',
    );
  });
  test('after: and loop: naming no sibling step are refused', () => {
    const review = 'workflows/dev/review.md';
    const step = (key: string, value: string) =>
      refusalsOf(
        undefined,
        undefined,
        undefined,
        stepText('review', (lines) => [...lines.filter((l) => !l.startsWith(`${key}:`)), `${key}: ${value}`]),
      );
    assertRefused(step('after', 'nope'), review, ['after', 0], 'no other step');
    assertRefused(step('loop', 'nope'), review, ['loop'], 'no other step');
    assertRefused(step('loop', 'review'), review, ['loop'], 'no other step');
    assertRefused(step('after', 'ghost'), review, ['after', 0], 'name a sibling');
  });
  test("a step file's agent: and writable: have no place in a template, which hires an agent and writes no folder", () => {
    const design = 'workflows/dev/design.md';
    const refused = (line: string) =>
      refusalsOf(
        undefined,
        undefined,
        undefined,
        stepText('design', (lines) => [...lines, line]),
      );
    assertRefused(refused('agent: designer'), design, [], 'hires');
    assertRefused(refused('writable: app'), design, [], 'no place in a template');
    assertRefused(refused('resume: design'), design, [], 'no place in a template');
  });
  test("a step file's harness block is the block of the harness it runs on", () => {
    const design = 'workflows/dev/design.md';
    const codex = stepText('design', (lines) => [...lines, 'codex:', '  fence:', '    sandbox: read-only']);
    assertRefused(refusalsOf(undefined, undefined, undefined, codex), design, [], 'codex');
    const on = stepText('design', (lines) => [...lines, 'harness: codex', 'codex:', '  fence:', '    sandbox: read-only']);
    assert.deepEqual(refusalsOf(undefined, undefined, undefined, on), []);
  });
  test("a step's place, workspace, reads and tally are today's words", () => {
    const design = 'workflows/dev/design.md';
    const step = (extra: string) =>
      refusalsOf(
        undefined,
        undefined,
        undefined,
        stepText('design', (lines) => [...lines, ...extra.split('\n')]),
      );
    assert.deepEqual(step('reads: costs\ntally: findings, findings.kind=placement, findings.fixed'), []);
    assertRefused(step('reads: secrets'), design, ['reads', 0], 'reads is one of');
    assertRefused(step('tally: a.b.c'), design, ['tally', 0], 'none of a field');
    assertRefused(step('place: cloud'), design, ['place'], 'place is one of');
  });
  test("a step's budget, counts, gate, route, failure policy and checks are read as the loader reads them, where no expression stands in them", () => {
    const design = 'workflows/dev/design.md';
    const step = (extra: string) =>
      refusalsOf(
        undefined,
        undefined,
        undefined,
        stepText('design', (lines) => [...lines.filter((l) => !/^(budget|gate|check|checks):/.test(l)), ...extra.split('\n')]),
      );
    assert.deepEqual(step('budget: 4\nrounds: 2\nretries: 1\nroute: judge'), []);
    assertRefused(step('budget: four'), design, ['budget'], 'budget');
    assertRefused(step('rounds: x'), design, ['rounds'], 'rounds');
    assertRefused(step('retries: x'), design, ['retries'], 'retries');
    assertRefused(step('gate: maybe'), design, ['gate'], 'gate');
    assertRefused(step('gate: { role: signer }'), design, ['gate'], 'signer');
    const FILLED = '${{ settings.check }}';
    const files = (gate: string) => step(`gate: { ${gate} files: { paths: "${FILLED}", changes: "modified ${FILLED}" } }`);
    assert.deepEqual(files(''), []);
    assertRefused(files('role: signer,'), design, ['gate'], 'signer');
    assertRefused(step('gate: { files: { paths: "${{ settings.check }}", changes: renamed } }'), design, ['gate'], 'renamed');
    assertRefused(step('route: vote'), design, ['route'], 'route');
    assertRefused(step('checkFailurePolicy: nope'), design, ['checkFailurePolicy'], 'checkFailurePolicy');
    assertRefused(step('checks: [ { run: x } ]'), design, ['checks'], 'name');
    assert.deepEqual(step('budget: ${{ settings.check }}'), []);
  });
  test("a step file's fence list takes no { path } item, which an agent's list alone may hold", () => {
    const design = 'workflows/dev/design.md';
    const planted = stepText('design', (lines) => [
      ...lines,
      'claude:',
      '  fence:',
      '    disallowedTools:',
      '      - { path: fences/x.yaml }',
    ]);
    assertRefused(refusalsOf(undefined, undefined, undefined, planted), design, [], 'agent');
  });
  test("a step's own closeout schema is a file of its workflow's folder, named from it, refused anywhere else", () => {
    const implement = 'workflows/dev/implement.md';
    const output = (value: string) =>
      refusalsOf(
        undefined,
        undefined,
        undefined,
        stepText('implement', (lines) => [...lines.filter((l) => !l.startsWith('output:')), `output: ${value}`]),
      );
    assert.deepEqual(output('implement.schema.json'), []);
    assertRefused(output('missing.schema.json'), implement, ['output'], 'no schema of workflows/dev/');
    assertRefused(output('../implementer.schema.json'), implement, ['output'], 'no schema of workflows/dev/');
    assertRefused(output('/etc/x.json'), implement, ['output'], 'no schema of workflows/dev/');
    assertRefused(output('implement.md'), implement, ['output'], 'no schema of workflows/dev/');
    assertRefused(output('x.md'), implement, ['output'], 'no schema of workflows/dev/');
  });
  for (const [key, ext, what] of [
    ['view', 'view.json', 'no view of workflows/dev/'],
    ['gateView', 'gate-view.json', 'no gate view of workflows/dev/'],
  ] as const)
    test(`the \`${key}:\` of an agent and of a step is carried beside each, and a step's that is no file of its workflow's folder is refused`, () => {
      const viewed = (named: string) =>
        refusalsOf(
          (docs) => (docs[AGENT].spec[key] = { path: `agents/implementer/${ext}` }),
          (others) => [...others, `agents/implementer/${ext}`, `workflows/dev/implement.${ext}`],
          undefined,
          stepText('implement', (lines) => [...lines, `${key}: ${named}`]),
        );
      assert.deepEqual(viewed(`implement.${ext}`), []);
      for (const named of [`missing.${ext}`, `../dev/implement.${ext}`, '/etc/x.json'])
        assertRefused(viewed(named), 'workflows/dev/implement.md', [key], what);
    });
  test("a setting the workflow's page does not declare is refused in a step key, and a declared one passes", () => {
    const design = 'workflows/dev/design.md';
    const spent = stepText('design', (lines) => [...lines.filter((l) => !l.startsWith('budget:')), 'budget: ${{ settings.spend }}']);
    assertRefused(refusalsOf(undefined, undefined, undefined, spent), design, [], 'spend');
    const page = { 'workflows/dev/WORKFLOW.md': pageDeclaring('spend: { type: number, description: Dollars a try., default: 3 }') };
    assert.deepEqual(refusalsOf(undefined, undefined, undefined, { ...spent, ...page }), []);
  });
  test("a workflow's files are judged against its page alone, an agent's against the manifest alone, and a { param } value is refused", () => {
    const design = 'workflows/dev/design.md';
    const spent = stepText('design', (lines) => [...lines.filter((l) => !l.startsWith('budget:')), 'budget: ${{ settings.spend }}']);
    const manifestOnly = (d: Record<string, any>) => {
      d['nemia.yaml'].spec.settings.spend = { type: 'number', description: 'Dollars a try.', default: 3 };
    };
    assertRefused(refusalsOf(manifestOnly, undefined, undefined, spent), design, [], 'spend');
    const pageOnly = {
      'workflows/dev/WORKFLOW.md': pageDeclaring('only: { type: string, description: Page only., default: x }'),
      'agents/reviewer/instructions.md': 'Read ${{ settings.only }}.',
    };
    assertRefused(
      refusalsOf(undefined, (others) => [...others, 'RULES.md'], ['git'], pageOnly),
      'agents/reviewer/instructions.md',
      [],
      'only',
    );
    const retired = refusalsOf((d) => {
      d['agents/designer/agent.yaml'].spec.description = { param: 'spend' };
    });
    assert.ok(
      retired.some((r) => r.file === 'agents/designer/agent.yaml' && /spend/.test(r.message)),
      JSON.stringify(retired),
    );
  });
  test('the retired spelling of a setting, ${{ parameters.x }}, is refused with the one to write', () => {
    const implement = 'workflows/dev/implement.md';
    const old = stepText('implement', (lines) => [...lines.filter((l) => !l.startsWith('check:')), 'check: ${{ parameters.check }}']);
    assertRefused(refusalsOf(undefined, undefined, undefined, old), implement, [], 'settings.check');
  });
  test('a manifest that declares its settings under the former key, parameters, is refused with the key to write', () => {
    const former = refusalsOf((d) => {
      const { settings, ...spec } = d['nemia.yaml'].spec;
      d['nemia.yaml'].spec = { ...spec, parameters: settings };
    });
    assertRefused(former, 'nemia.yaml', ['spec', 'parameters'], 'spec.settings');
  });
  test('two places that declare one setting differently are refused, and alike they pass', () => {
    const page = 'workflows/dev/WORKFLOW.md';
    const apart = { [page]: pageDeclaring('spend: { type: number, description: Dollars., default: 3 }') };
    const manifest = (default_: number) => (d: Record<string, any>) => {
      d['nemia.yaml'].spec.settings.spend = { type: 'number', description: 'Dollars.', default: default_ };
    };
    assert.deepEqual(refusalsOf(manifest(3), undefined, undefined, apart), []);
    assertRefused(refusalsOf(manifest(4), undefined, undefined, apart), page, ['settings', 'spend'], 'spend');
  });
  test('a manifest setting may name a group, which is no blank or non-string, and every place that declares it names the same', () => {
    const page = 'workflows/dev/WORKFLOW.md';
    const named = (group: unknown) =>
      refusalsOf((d) => (d['nemia.yaml'].spec.settings.spend = { type: 'number', description: 'Dollars.', default: 3, group }));
    assert.deepEqual(named('Checks'), []);
    assertRefused(named(''), 'nemia.yaml', ['spec', 'settings', 'spend', 'group'], 'group');
    assert.ok(
      named(3).some((r) => r.file === 'nemia.yaml' && r.at.includes('group')),
      'a number is refused at the group',
    );
    const manifest = (group?: string) => (d: Record<string, any>) => {
      d['nemia.yaml'].spec.settings.spend = {
        type: 'number',
        description: 'Dollars.',
        default: 3,
        ...(group === undefined ? {} : { group }),
      };
    };
    const apart = (group: string) => ({
      [page]: pageDeclaring(`spend: { type: number, description: Dollars., default: 3${group === '' ? '' : `, group: ${group}`} }`),
    });
    assert.deepEqual(refusalsOf(manifest('Checks'), undefined, undefined, apart('Checks')), []);
    assert.deepEqual(refusalsOf(manifest(), undefined, undefined, apart('')), []);
    assertRefused(refusalsOf(manifest('Checks'), undefined, undefined, apart('Landing')), page, ['settings', 'spend'], 'group');
    assertRefused(refusalsOf(manifest('Checks'), undefined, undefined, apart('')), page, ['settings', 'spend'], 'group');
    assertRefused(refusalsOf(manifest(), undefined, undefined, apart('Landing')), page, ['settings', 'spend'], 'group');
  });
  test('a manifest setting may list its values, which a person can pick from, and every place that declares it lists the same', () => {
    const page = 'workflows/dev/WORKFLOW.md';
    const choices = (...words: string[]) => words.map((word) => ({ const: word, description: `It is ${word}.` }));
    const voiced =
      (oneOf?: unknown, more: Record<string, unknown> = {}) =>
      (d: Record<string, any>) => {
        d['nemia.yaml'].spec.settings.voice = {
          type: 'string',
          description: 'How it speaks.',
          default: 'Soft',
          ...(oneOf === undefined ? {} : { oneOf }),
          ...more,
        };
      };
    const at = ['spec', 'settings', 'voice', 'oneOf'];
    assert.deepEqual(refusalsOf(voiced(choices('Soft', 'Loud'))), []);
    assertRefused(refusalsOf(voiced([])), 'nemia.yaml', at, 'oneOf');
    assertRefused(refusalsOf(voiced(choices('Soft', 'Loud', 'Loud'))), 'nemia.yaml', at, 'Loud');
    assertRefused(refusalsOf(voiced(choices('Loud'))), 'nemia.yaml', at, 'Soft');
    assertRefused(refusalsOf(voiced(choices('3'), { type: 'number', default: 3 })), 'nemia.yaml', at, 'oneOf');
    const apart = (...words: string[]) => {
      const listed = words.map((word) => `{ const: ${word}, description: It is ${word}. }`).join(', ');
      const list = words.length ? `, oneOf: [${listed}]` : '';
      return { [page]: pageDeclaring(`voice: { type: string, description: How it speaks., default: Soft${list} }`) };
    };
    const both = voiced(choices('Soft', 'Loud'));
    assert.deepEqual(refusalsOf(both, undefined, undefined, apart('Soft', 'Loud')), []);
    assertRefused(refusalsOf(both, undefined, undefined, apart('Soft')), page, ['settings', 'voice'], 'oneOf');
    assertRefused(refusalsOf(both, undefined, undefined, apart()), page, ['settings', 'voice'], 'oneOf');
    assertRefused(refusalsOf(voiced(), undefined, undefined, apart('Soft')), page, ['settings', 'voice'], 'oneOf');
  });
  test("a setting's whenOrigin is a bare lower-case host on a boolean, refused on another type or as a URL", () => {
    const at = ['spec', 'settings', 'follow', 'whenOrigin'];
    const declared = (parameter: Record<string, unknown>) =>
      refusalsOf((d) => (d['nemia.yaml'].spec.settings.follow = { description: 'Follows the host.', ...parameter }));
    assert.deepEqual(declared({ type: 'boolean', default: false, whenOrigin: 'example.org' }), []);
    assertRefused(declared({ type: 'string', whenOrigin: 'example.org' }), 'nemia.yaml', at, 'boolean');
    assertRefused(declared({ type: 'boolean', whenOrigin: 'https://Example.org/' }), 'nemia.yaml', at, 'host');
  });
  test("a starting add-on's condition is a bare lower-case host, and an entry gives one of the two keys", () => {
    const listed = (entry: Record<string, unknown>) => refusalsOf((d) => (d['nemia.yaml'].spec.addOns = [{ name: 'proof', ...entry }]));
    assert.deepEqual(listed({ whenOrigin: 'github.com' }), []);
    assert.deepEqual(listed({ unlessOrigin: 'github.com', settings: { strict: true, rounds: 3, command: 'x' } }), []);
    assertRefused(listed({ whenOrigin: 'https://github.com' }), 'nemia.yaml', ['spec', 'addOns', 0, 'whenOrigin'], 'host');
    assertRefused(listed({ unlessOrigin: 'GitHub.com' }), 'nemia.yaml', ['spec', 'addOns', 0, 'unlessOrigin'], 'host');
    assertRefused(listed({ whenOrigin: 'github.com', unlessOrigin: 'gitlab.com' }), 'nemia.yaml', ['spec', 'addOns', 0], 'both');
    assert.ok(listed({ settings: { strict: ['no'] } }).some((r) => r.file === 'nemia.yaml' && r.at.includes('strict')));
  });
  test('a setting the template asks (ask: true) passes, refused with whenOrigin at its ask and by the layout where ask is no boolean', () => {
    const declared = (parameter: Record<string, unknown>) =>
      refusalsOf((d) => (d['nemia.yaml'].spec.settings.follow = { description: 'Asked of the person.', ...parameter }));
    assert.deepEqual(declared({ type: 'string', default: '', ask: true }), []);
    assert.deepEqual(declared({ type: 'boolean', default: false, whenOrigin: 'example.org', ask: false }), []);
    assertRefused(
      declared({ type: 'boolean', default: false, whenOrigin: 'example.org', ask: true }),
      'nemia.yaml',
      ['spec', 'settings', 'follow', 'ask'],
      'whenOrigin',
    );
    assert.ok(
      declared({ type: 'string', default: '', ask: 'yes' }).some((r) => r.file === 'nemia.yaml' && r.at.includes('ask')),
      'ask: yes is refused by the layout at the setting',
    );
  });
  test('a ${{ settings.<name> }} nemia.yaml does not declare is refused, in a step file at its line and in a text the render writes at its file, and a declared one passes', () => {
    const implement = 'workflows/dev/implement.md';
    const named = stepText('implement', (lines) => [
      ...lines.filter((l) => !l.startsWith('check:')),
      'check: go --check ${{ settings.nope }}',
    ]);
    const inStep = refusalsOf(undefined, undefined, undefined, named);
    assertRefused(inStep, implement, [], 'nope');
    const written = named[implement] ?? '';
    assert.equal(inStep.find((r) => r.file === implement)?.line, written.split('\n').findIndex((l) => l.startsWith('check:')) + 1);
    const texts = {
      'RULES.md': 'A card says what it is.\nIts areas: ${{settings.nope}}.\n',
      'workflows/dev/review.md': '---\nkind: step\nafter: implement\n---\nWait on ${{ settings.nope }}.',
      'workflows/dev/WORKFLOW.md': '---\ndescription: Builds.\n---\nPage ${{ settings.nope }}.\n',
      'agents/reviewer/instructions.md': 'Read ${{ settings.nope }}.',
      'NEMIA.md': 'Operate ${{ settings.nope }}.',
    };
    const withRules = (others: string[]) => [...others, 'RULES.md'];
    const inTexts = refusalsOf(undefined, withRules, ['git'], texts);
    for (const file of Object.keys(texts)) assertRefused(inTexts, file, [], 'nope');
    assert.deepEqual([inTexts.find((r) => r.file === 'RULES.md')?.line, inTexts.find((r) => r.file === 'RULES.md')?.col], [2, 12]);
    const carried = refusalsOf(undefined, withRules, ['git'], {
      'skills/implement-a-change/scripts/coverage.ts': '${{ settings.nope }}',
      'workflows/dev/coverage.ts': '${{ settings.nope }}',
    });
    assert.deepEqual(carried, [], 'a carried file is copied as it is, and the check reads none of it');
    const declared = (d: Record<string, any>) => {
      d['nemia.yaml'].spec.settings.nope = { type: 'string', description: 'Declared now.', default: 'ci' };
    };
    const onPage = {
      'workflows/dev/WORKFLOW.md': pageDeclaring('nope: { type: string, description: Declared now., default: ci }').replace(
        'Design, implement, review, land.',
        'Page ${{ settings.nope }}.',
      ),
    };
    assert.deepEqual(refusalsOf(declared, withRules, ['git'], { ...texts, ...named, ...onPage }), []);
  });
  test('a case over a setting declared with a type other than boolean is refused, in a step file and in a text, and over a boolean it passes', () => {
    const implement = 'workflows/dev/implement.md';
    const cased = stepText('implement', (lines) => [
      ...lines.filter((l) => !l.startsWith('check:')),
      "check: go ${{ case(settings.flag, 'a', '') }}",
    ]);
    const declare = (type: string) => ({
      'workflows/dev/WORKFLOW.md': pageDeclaring(
        `flag: { type: ${type}, description: A flag., default: ${type === 'boolean' ? 'true' : 'x'} }`,
      ),
    });
    assertRefused(refusalsOf(undefined, undefined, undefined, { ...cased, ...declare('string') }), implement, [], 'flag');
    assert.deepEqual(refusalsOf(undefined, undefined, undefined, { ...cased, ...declare('boolean') }), []);
    assertRefused(refusalsOf(undefined, undefined, undefined, cased), implement, [], 'flag');
    const texts = { 'workflows/dev/review.md': "---\nkind: step\nafter: implement\n---\n${{ case(settings.flag, 'a', 'b') }}" };
    assertRefused(refusalsOf(undefined, undefined, ['git'], { ...texts, ...declare('string') }), 'workflows/dev/review.md', [], 'flag');
  });
  test("an effort, a fence key or word, a context and an option the harness lacks are refused, through the runtime's knobs", () => {
    const block = (harness: string, profile: Record<string, unknown>) => refusalsOf((d) => (d[AGENT].spec[harness] = profile));
    const at = (harness: string, ...rest: string[]) => ['spec', harness, ...rest];
    assertRefused(block(LISTED, { effort: 'enormous' }), AGENT, at(LISTED, 'effort'), `no effort ${LISTED} knows`);
    const listedKey = HARNESS_KNOBS[LISTED].fence.key;
    const wordedKey = HARNESS_KNOBS[WORDED].fence.key;
    assertRefused(
      block(LISTED, { fence: { [wordedKey]: HARNESS_KNOBS[WORDED].fence.words[0] } }),
      AGENT,
      at(LISTED, 'fence', wordedKey),
      "another harness's fence key",
    );
    assertRefused(
      block(WORDED, { fence: { [listedKey]: HARNESS_KNOBS[LISTED].fence.words[0] } }),
      AGENT,
      at(WORDED, 'fence', listedKey),
      "another harness's fence key",
    );
    assertRefused(block(WORDED, { fence: { tools: ['Read'] } }), AGENT, at(WORDED, 'fence', 'tools'), "another harness's fence key");
    assertRefused(block(LISTED, { fence: { [listedKey]: 'everything' } }), AGENT, at(LISTED, 'fence', listedKey), 'no word');
    const contextless = Object.keys(HARNESS_KNOBS).find((h) => !HARNESS_KNOBS[h].context)!;
    assertRefused(block(contextless, { context: '200k' }), AGENT, at(contextless, 'context'), 'takes no context window');
    assert.deepEqual(block(LISTED, { context: '200k', effort: HARNESS_KNOBS[LISTED].effort[0] }), []);
  });
  test('an option that is a fence key, a key of the block, or one the runtime refuses to pass through is refused; a variable the same', () => {
    const options = (harness: string, opts: Record<string, unknown>) => refusalsOf((d) => (d[AGENT].spec[harness] = { options: opts }));
    const at = (harness: string, key: string) => ['spec', harness, 'options', key];
    const listedKey = HARNESS_KNOBS[LISTED].fence.key;
    assertRefused(options(LISTED, { [listedKey]: 'x' }), AGENT, at(LISTED, listedKey), 'is a fence key');
    assertRefused(options(LISTED, { model: 'x' }), AGENT, at(LISTED, 'model'), 'a key of the block');
    const flags = HARNESS_KNOBS[LISTED].flags;
    for (const name of [flags.owned[0], flags.fenced[0]]) assertRefused(options(LISTED, { [name]: true }), AGENT, at(LISTED, name), name);
    assert.deepEqual(options(LISTED, { maxTurns: 60 }), []);
    const only = Object.keys(HARNESS_KNOBS).find((h) => HARNESS_KNOBS[h].flags.only !== undefined)!;
    assertRefused(options(only, { maxTurns: 60 }), AGENT, at(only, 'maxTurns'), 'maxTurns');
    assertRefused(
      options(only, { [HARNESS_KNOBS[only].flags.only![0]]: '/repo' }),
      AGENT,
      at(only, HARNESS_KNOBS[only].flags.only![0]),
      'trustFrom',
    );
    const env = (harness: string, vars: Record<string, unknown>) => refusalsOf((d) => (d[AGENT].spec[harness] = { env: vars }));
    const atEnv = (harness: string, key: string) => ['spec', harness, 'env', key];
    for (const name of [HARNESS_KNOBS[LISTED].env.owned[0], 'WF_SESSION_TOKEN', 'OTEL_ANYTHING'])
      assertRefused(env(LISTED, { [name]: '1' }), AGENT, atEnv(LISTED, name), name);
    assert.deepEqual(env(LISTED, { SOME_HARNESS_SWITCH: '1' }), []);
  });
  test('a block named for no harness is refused, and so is a harness that is none', () => {
    assertRefused(
      refusalsOf((d) => (d[AGENT].spec.gemini = { model: 'x' })),
      AGENT,
      ['spec', 'gemini'],
      'no key of spec',
    );
    assertRefused(
      refusalsOf((d) => (d[AGENT].spec.harness = 'gemini')),
      AGENT,
      ['spec', 'harness'],
      'is no harness',
    );
  });
  test('an a2a: agent carrying a block is refused, and a step overriding onto one with a block', () => {
    const remote = refusalsOf((d) => (d[AGENT].spec.harness = 'a2a:remote'));
    assertRefused(remote, AGENT, ['spec', LISTED], 'a remote agent picks its own model');
    const unblocked = stepText('implement', (lines) => lines.filter((l) => !/^(claude:|\s)/.test(l)));
    const bare = refusalsOf(
      (d) => {
        d[AGENT].spec = { role: 'r', description: 'd', harness: 'a2a:remote', skills: ['implement-a-change'] };
      },
      undefined,
      undefined,
      unblocked,
    );
    assert.deepEqual(bare, []);
    const review = 'workflows/dev/review.md';
    const remoteStep = stepText('review', (lines) => [...lines.filter((l) => !l.startsWith('model:')), 'harness: a2a:remote', 'model: x']);
    const step = refusalsOf(undefined, undefined, undefined, remoteStep);
    assertRefused(step, review, [DEFAULT_HARNESS], 'a remote agent picks its own model');
  });
  test('a git or url source is refused as not yet, wherever it stands', () => {
    const at = (...keys: Array<string | number>) => keys;
    const manifest = (edit: (spec: any) => void) => refusalsOf((d) => edit(d['nemia.yaml'].spec));
    assertRefused(
      manifest((s) => (s.instruction = { git: 'https://x', ref: 'v1' })),
      'nemia.yaml',
      at('spec', 'instruction'),
      'not yet',
    );
    assertRefused(
      manifest((s) => (s.instruction = { url: 'https://x', digest: 'sha256:00' })),
      'nemia.yaml',
      at('spec', 'instruction'),
      'not yet',
    );
    const imports = manifest((s) => (s.imports = [{ kind: 'Agent', name: 'x', from: { git: 'g', ref: 'r' }, version: '^1' }]));
    assertRefused(imports, 'nemia.yaml', at('spec', 'imports', 0), 'not yet');
    const skill = 'skills/grilling/skill.yaml';
    const fetched = refusalsOf((d) => (d[skill] = doc('Skill', 'grilling', { fetch: { 'bin/probe': { url: 'u', digest: 'sha256:0' } } })));
    assertRefused(fetched, skill, at('spec', 'fetch', 'bin/probe'), 'not yet');
    const lock = (resolved: unknown[]) =>
      refusalsOf((d) => (d['nemia.lock.yaml'] = { apiVersion: 'nemia.dev/v1alpha1', kind: 'Lock', resolved }));
    assertRefused(lock([{ kind: 'Agent', name: 'x' }]), 'nemia.lock.yaml', at('resolved', 0), 'not yet');
    assert.deepEqual(lock([]), []);
  });
  test('a {path:} passes when the folder holds the file, and is refused when it does not, or leaves the folder', () => {
    const instructions = (path: string, files: (f: string[]) => string[] = (f) => f) =>
      refusalsOf((d) => (d[AGENT].spec.instructions = { path }), files);
    assert.deepEqual(
      instructions('agents/implementer/notes.md', (f) => [...f, 'agents/implementer/notes.md']),
      [],
    );
    assertRefused(instructions('agents/implementer/notes.md'), AGENT, ['spec', 'instructions'], 'is not in the template');
    assertRefused(instructions('../secrets.md'), AGENT, ['spec', 'instructions'], 'never through ..');
  });
  test('carried/ holds any file at any depth, and a folder the layout does not know is outside it', () => {
    assert.deepEqual(
      refusalsOf(undefined, (others) => [...others, 'carried/a/b.ts', 'carried/notes.md', 'carried/x.yaml']),
      [],
    );
    assertRefused(
      refusalsOf(undefined, (others) => [...others, 'stray/x.ts']),
      'stray/x.ts',
      [],
      'outside the template',
    );
  });
  test("a { path } item of an agent's fence list passes for a YAML list of strings, and is refused missing, outside, or not a list", () => {
    const FENCES = 'fences/read.yaml';
    const fenced = (path: string, text: string | undefined, files: (f: string[]) => string[] = (f) => [...f, FENCES]) =>
      refusalsOf(
        (d) => (d[AGENT].spec.claude.fence.disallowedTools = ['Bash(git push:*)', { path }]),
        files,
        ['git'],
        text === undefined ? {} : { [path]: text },
      );
    const at = ['spec', 'claude', 'fence', 'disallowedTools', 1];
    assert.deepEqual(fenced(FENCES, '# Each line is a rule.\n- Bash(rm:*)  # why it is refused\n- Edit\n'), []);
    assertRefused(
      fenced(FENCES, undefined, (f) => f),
      AGENT,
      at,
      'is not in the template',
    );
    assertRefused(fenced('../fences.yaml', '- Edit\n'), AGENT, at, 'never through ..');
    assertRefused(fenced(FENCES, 'Edit: refused\n'), FENCES, [], 'a YAML list of strings');
    assertRefused(fenced(FENCES, '- Edit\n- { a: 1 }\n'), FENCES, [], 'a YAML list of strings');
    assertRefused(fenced(FENCES, '- [unclosed\n'), FENCES, [], 'a YAML list of strings');
    assertRefused(
      refusalsOf((d) => (d[AGENT].spec.claude.fence.disallowedTools = ['Edit', { file: FENCES }])),
      AGENT,
      at.slice(0, -1),
      'a list of strings',
    );
  });
  test("a template's access: each holder's document is in the layout, and a stray file, a deeper path or an empty name is out", () => {
    const rule = { resources: ['runs'], resourceNames: [], verbs: ['get'] };
    const withAccess = (docs: Record<string, any>) => {
      docs['roles/reader/role.yaml'] = doc('Role', 'reader', { rules: [rule] });
      docs['rolebindings/readers/rolebinding.yaml'] = doc('RoleBinding', 'readers', {
        roleRef: { kind: 'Role', name: 'reader' },
        subjects: [{ kind: 'Agent', name: 'implementer' }],
      });
      docs['clusterrolebindings/viewers/clusterrolebinding.yaml'] = doc('ClusterRoleBinding', 'viewers', {
        roleRef: { kind: 'ClusterRole', name: 'view' },
        subjects: [{ kind: 'Program', name: 'land' }],
      });
    };
    assert.deepEqual(refusalsOf(withAccess), []);
    for (const holder of [
      'roles/reader/notes.md',
      'rolebindings/readers/extra.yaml',
      'clusterrolebindings/viewers/a/b.yaml',
      'roles/a/b/role.yaml',
    ]) {
      const refusals = refusalsOf(withAccess, (others) => [...others, holder]);
      assertRefused(refusals, holder, [], 'outside the template');
    }
    for (const stray of ['roles//role.yaml', 'rolebindings//rolebinding.yaml', 'clusterrolebindings//clusterrolebinding.yaml'])
      assert.ok(refusalsOf(withAccess, (others) => [...others, stray]).some((r) => r.file.startsWith(stray.split('/')[0] ?? '')));
  });
  test('a subject that names a namespace and a RoleBinding of a Role the template does not ship are refused', () => {
    const rule = { resources: ['runs'], resourceNames: [], verbs: ['get'] };
    const bound = refusalsOf((docs) => {
      docs['roles/reader/role.yaml'] = doc('Role', 'reader', { rules: [rule] });
      docs['rolebindings/readers/rolebinding.yaml'] = doc('RoleBinding', 'readers', {
        roleRef: { kind: 'Role', name: 'absent' },
        subjects: [{ kind: 'Agent', name: 'implementer', namespace: 'other' }],
      });
    });
    assertRefused(bound, 'rolebindings/readers/rolebinding.yaml', ['spec', 'subjects', 0, 'namespace'], 'names a namespace');
    assertRefused(bound, 'rolebindings/readers/rolebinding.yaml', ['spec', 'roleRef', 'name'], 'carry roles/absent/role.yaml');
  });
  test('a binding to a role that answers a gate is refused, and a gate that names a role no carried role answers for', () => {
    const signer = { rules: [{ resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] }] };
    const bound = refusalsOf((docs) => {
      docs['roles/signer/role.yaml'] = doc('Role', 'signer', signer);
      docs['rolebindings/signers/rolebinding.yaml'] = doc('RoleBinding', 'signers', {
        roleRef: { kind: 'Role', name: 'signer' },
        subjects: [{ kind: 'Agent', name: 'implementer' }],
      });
      docs['clusterrolebindings/all/clusterrolebinding.yaml'] = doc('ClusterRoleBinding', 'all', {
        roleRef: { kind: 'ClusterRole', name: 'system:gates' },
        subjects: [{ kind: 'Agent', name: 'implementer' }],
      });
      docs['rolebindings/kept/rolebinding.yaml'] = doc('RoleBinding', 'kept', {
        roleRef: { kind: 'ClusterRole', name: 'wider-access' },
        subjects: [{ kind: 'Agent', name: 'implementer' }],
      });
    });
    assertRefused(bound, 'rolebindings/signers/rolebinding.yaml', ['spec', 'roleRef', 'name'], 'signer');
    assertRefused(bound, 'clusterrolebindings/all/clusterrolebinding.yaml', ['spec', 'roleRef', 'name'], 'system:gates');
    assertRefused(bound, 'rolebindings/kept/rolebinding.yaml', ['spec', 'roleRef', 'name'], 'wider-access');
  });
  test('a duty of a program is taken as one of its writes: names it, and each that names nothing is refused where it stands', () => {
    const FILE = 'programs/keeper/program.yaml';
    const duty = (duties: unknown, more: Record<string, unknown> = {}) =>
      refusalsOf((docs) => {
        const held: Record<string, unknown> = docs;
        held[FILE] = doc('Program', 'keeper', { run: 'node keeper.ts', writes: ['ready', 'gone', 'worktree', 'dependencies'], duties });
        for (const [name, spec] of Object.entries(more)) held[`programs/${name}/program.yaml`] = doc('Program', name, spec as never);
      });
    const one = (condition: string, phase = 'setup', rest = {}) => [{ condition, phase, ...rest }];
    const at = (key: string, i = 0) => ['spec', 'duties', i, key];
    assert.deepEqual(duty([...one('ready', 'setup', { optional: true }), ...one('gone', 'teardown')]), []);
    assert.deepEqual(duty(one('${{ settings.check }}')), [], 'a condition a setting writes is read once rendered');
    assertRefused(duty(one(' ')), FILE, at('condition'), 'writes:');
    assertRefused(duty(one('other')), FILE, at('condition'), 'writes:');
    assertRefused(duty(one('ready', 'step')), FILE, at('phase'), 'teardown');
    assertRefused(duty(one('gone', 'teardown', { optional: true })), FILE, at('optional'), 'teardown');
    assertRefused(duty([...one('ready'), ...one('ready', 'teardown')]), FILE, at('condition', 1), 'keeper');
    for (const own of ['worktree', 'dependencies']) assertRefused(duty(one(own)), FILE, at('condition'), own);
    const second = { run: 'node other.ts', writes: ['ready'], duties: one('ready') };
    assertRefused(duty(one('ready'), { other: second }), 'programs/other/program.yaml', at('condition'), 'keeper');
  });
  test('a program may listen to events and write nothing, each entry heard by an event, a step, a label or refused where it stands', () => {
    const FILE = 'programs/keeper/program.yaml';
    const heard = (entry: Record<string, unknown>) =>
      refusalsOf((docs) => {
        const held: Record<string, unknown> = docs;
        held[FILE] = doc('Program', 'keeper', { run: 'node keeper.ts', listens: [entry] });
      });
    const at = (...keys: string[]) => ['spec', 'listens', 0, ...keys];
    const whole = { event: 'StepSignedOff', workflow: 'dev', step: 'land', labels: { 'team.example/area': 'web' } };
    assert.deepEqual(heard(whole), []);
    assert.deepEqual(heard({ event: '${{ settings.check }}', step: '${{ settings.check }}' }), [], 'read once rendered');
    assertRefused(heard({ event: 'StepDone' }), FILE, at('event'), 'StepDone');
    assertRefused(heard({ event: 'RunFailed', step: 'land' }), FILE, at('step'), 'RunFailed');
    assertRefused(heard({ ...whole, workflow: ' ' }), FILE, at('workflow'), 'workflow');
    assertRefused(heard({ ...whole, labels: { reason: 'x' } }), FILE, at('labels', 'reason'), 'reason');
    assertRefused(heard({ ...whole, labels: { team: '' } }), FILE, at('labels', 'team'), 'team');
  });
  test('the states a program declares are of conditions it writes, a word or more each, every one a CamelCase code; none is fine', () => {
    const FILE = 'programs/keeper/program.yaml';
    const states = (more: Record<string, unknown>) =>
      refusalsOf((docs) => {
        const held: Record<string, unknown> = docs;
        held[FILE] = doc('Program', 'keeper', { run: 'node keeper.ts', writes: ['ready', 'gone'], ...more });
      });
    assert.deepEqual(states({}), []);
    assert.deepEqual(states({ states: { ready: ['Queued', 'Ready'] } }), []);
    assertRefused(states({ states: { other: ['Queued'] } }), FILE, ['spec', 'states', 'other'], 'writes:');
    assertRefused(states({ states: { ready: ['Queued', 'ready now'] } }), FILE, ['spec', 'states', 'ready', 1], 'ready now');
    assertRefused(states({ states: { ready: [] } }), FILE, ['spec', 'states', 'ready'], 'states:');
  });
  test('a program is given variables, each a text, a setting or a key of a Secret, and one it cannot be given is refused where it stands', () => {
    const FILE = 'programs/keeper/program.yaml';
    const given = (env: unknown, more: object = {}) =>
      refusalsOf((docs) => {
        const held: Record<string, unknown> = docs;
        held[FILE] = doc('Program', 'keeper', { run: 'node keeper.ts', env, ...more });
      });
    const TOKEN = { valueFrom: { secretKeyRef: { name: '${{ settings.check }}', key: 'token' } } };
    assert.deepEqual(given({ LEVEL: 'info', CHECK: '${{ settings.check }}', TOKEN }), []);
    assert.deepEqual(given({ LEVEL: 'info' }, { shared: true }), []);
    for (const [name, value] of [
      ['PATH', '/bin'],
      ['STATE_DIRECTORY', '/tmp'],
      ['RUNTIME_DIRECTORY', '/tmp'],
      ['WF_TOKEN', 'x'],
      ['LD_PRELOAD', 'x.so'],
      ['A-B', 'x'],
      ['TOKEN', { valueFrom: { secretKeyRef: { name: 'github' } } }],
      ['TOKEN', 3],
    ] as const)
      assertRefused(given({ [name]: value }), FILE, ['spec', 'env', name], name);
    assertRefused(given({ LEVEL: 'info', TOKEN }, { shared: true }), FILE, ['spec', 'env', 'TOKEN'], 'shared');
  });
  test('a program may name the settings it reads as it runs, each one declared or refused where it stands', () => {
    const FILE = 'programs/keeper/program.yaml';
    const reads = (...settings: string[]) =>
      refusalsOf((docs) => {
        const held: Record<string, unknown> = docs;
        held[FILE] = doc('Program', 'keeper', { run: 'node keeper.ts', settings });
      });
    assert.deepEqual(reads('check'), []);
    assertRefused(reads('check', 'nothing'), FILE, ['spec', 'settings', 1], 'nothing');
  });
  test('every refusal comes back at once, sorted by file', () => {
    const refusals = refusalsOf(
      (d) => {
        d[AGENT].apiVersion = 'v0';
        d['nemia.yaml'].spec.hires['dev/nope'] = 'implementer';
      },
      undefined,
      undefined,
      stepText('land', (lines) => [...lines.filter((l) => !l.startsWith('after:')), 'after: nope']),
    );
    assert.deepEqual(
      refusals.map((r) => r.file),
      [AGENT, 'nemia.yaml', 'workflows/dev/land.md'],
    );
  });
});
