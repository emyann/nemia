/**
 * An add-on checked by itself and assembled into a template, on a small team held in memory: where an inserted step goes, what an
 * extension adds, two add-ons at one place, and each refusal, which names the add-on and leaves the template as it was.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { describe, test } from 'vitest';
import { typed } from '../../test/typed.ts';
import { refusedFor } from '../../test/assessed.ts';
import { splitFrontmatter } from '../step/step.ts';
import { insertedInto, settled, type Node } from './insert.ts';
import { inRange, rangeRefusal } from './range.ts';
import { keysIn, namesIn } from './step-text.ts';
import { assembledTree, checkedTree, packageSkillNames } from './template.store.ts';

/** A folder's files by path, as a tree read from it. */
const tree = (name: string, files: Readonly<Record<string, string | Buffer>>) => ({
  name,
  files: Object.entries(files).map(([path, text]) => ({ path, mode: 0o644, bytes: typeof text === 'string' ? Buffer.from(text) : text })),
  problems: [],
  digest: undefined,
});

/** A closeout schema with one field. */
const schema = (field: string) =>
  JSON.stringify({ type: 'object', properties: { [field]: { type: 'string' } }, required: [field], additionalProperties: false });

/** An agent's document. */
const agent = (name: string, more = '') =>
  `apiVersion: nemia.dev/v1alpha1\nkind: Agent\nmetadata:\n  name: ${name}\nspec:\n  role: Engineer\n  description: Works.\n${more}`;

/** A team whose one workflow designs, builds, reviews in a loop and lands. */
const team = () =>
  tree('team', {
    'nemia.yaml':
      'apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: team\nspec:\n  version: 2.1.0\n  # who works where\n  hires:\n    dev/design: maker\n    dev/implement: maker\n    dev/review: judge\n    dev/land: maker\n',
    'workflows/dev/WORKFLOW.md': '---\ndescription: Builds a change.\n---\nThe page.\n',
    'workflows/dev/design.md': '---\nkind: step\nproduces: spec\nplace: folder\noutput: design.schema.json\n---\nDesign it.\n',
    'workflows/dev/design.schema.json': schema('spec'),
    'workflows/dev/implement.md':
      '---\nkind: step\nconsumes: spec\nproduces: change\nplace: folder\noutput: implement.schema.json\ncheck: npm test\n---\nBuild it.\n',
    'workflows/dev/implement.schema.json': schema('change'),
    'workflows/dev/review.md': '---\n# reads both\nkind: step\nconsumes: [spec, change]\nplace: folder\nloop: implement\n---\nReview it.\n',
    'workflows/dev/land.md': '---\nkind: command\nafter: review\nplace: folder\nrun: ./land\n---\n',
    'agents/maker/agent.yaml': agent('maker'),
    'agents/maker/instructions.md': 'You build.\n',
    'agents/judge/agent.yaml': agent('judge', '  output:\n    path: agents/judge/output.schema.json\n'),
    'agents/judge/instructions.md': 'You review.\n',
    'agents/judge/output.schema.json': JSON.stringify({
      type: 'object',
      properties: { again: { type: 'boolean' } },
      required: ['again'],
      additionalProperties: false,
    }),
  });

/** An add-on's manifest, its `spec` the YAML lines given, at two spaces. */
const manifest = (name: string, spec: string, needs = '    template:\n      name: team\n      version: ">=2 <3"\n') =>
  `apiVersion: nemia.dev/v1alpha1\nkind: AddOn\nmetadata:\n  name: ${name}\n  description: Adds.\nspec:\n  version: 1.0.0\n  needs:\n${needs}${spec}`;

/** An add-on that inserts a step `node` of its own agent in dev, at `where`. */
const inserting = (name: string, node: string, where: string, step = `---\nkind: step\nplace: folder\n---\nWork.\n`) =>
  tree(name, {
    'nemia.yaml': manifest(
      name,
      `  hires:\n    dev/${node}: ${name}\n  insert:\n    - workflow: [dev]\n      node: ${node}\n      ${where}\n`,
    ),
    [`steps/${node}.md`]: step,
    [`agents/${name}/agent.yaml`]: agent(name),
    [`agents/${name}/instructions.md`]: 'You work.\n',
  });

/** A picture an add-on may name as its icon. */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>';

/** A PNG's first bytes: its signature, then an IHDR of `w` by `h`. */
const png = (w: number, h: number) => {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};

/** A closeout view that places no field. */
const VIEW = '{ "root": "root", "elements": { "root": { "type": "Stack", "props": {}, "children": [] } } }\n';

/** An add-on that only extends dev's review with the YAML lines given, at six spaces. */
const extending = (name: string, lines: string, files: Readonly<Record<string, string>> = {}) =>
  tree(name, { 'nemia.yaml': manifest(name, `  extend:\n    dev/review:\n${lines}`), ...files });

const assemble = (...addOns: ReturnType<typeof tree>[]) =>
  assembledTree(team(), addOns, '1.88.0', (one) => checkedTree(one, packageSkillNames()));

/** The words of a file of `made`. */
const textOf = (made: ReturnType<typeof assemble>, path: string) =>
  Buffer.from(made.files.find((file) => file.path === path)?.bytes ?? []).toString('utf8');

/** What the step `step` of dev waits on by its `after:`. */
const afterOf = (made: ReturnType<typeof assemble>, step: string) =>
  namesIn(keysIn(step, textOf(made, `workflows/dev/${step}.md`)).get('after'));

/** Asserts `made` refuses, naming the add-on `addOn` and saying `words`, and leaves the template's files as they were. */
function assertRefused(made: ReturnType<typeof assemble>, addOn: string, words: string) {
  const said = made.problems.map((p) => `${p.file}: ${p.message}`);
  assert.ok(
    said.some((line) => line.startsWith(`${addOn}/`) && line.includes(words)),
    said.join('\n') || 'nothing refused',
  );
  assert.deepEqual(
    made.files.map((f) => f.path),
    team().files.map((f) => f.path),
  );
}

describe('a template assembled with add-ons is a template: each step in its place, each extension added, and what cannot go in refused', () => {
  test('the team passes by itself, and with no add-on is itself', () => {
    assert.deepEqual(assemble().problems, []);
    assert.deepEqual(textOf(assemble(), 'nemia.yaml'), textOf(team() as never, 'nemia.yaml'));
  });
  test('a step after another takes its followers, and the template around it keeps its words', () => {
    const made = assemble(inserting('notes', 'write-notes', 'after: review'));
    assert.deepEqual(made.problems, []);
    assert.deepEqual([afterOf(made, 'write-notes'), afterOf(made, 'land')], [['review'], ['write-notes']]);
    assert.match(textOf(made, 'nemia.yaml'), /# who works where\n[\s\S]*dev\/write-notes: notes/);
    assert.equal(textOf(made, 'workflows/dev/review.md'), textOf(team() as never, 'workflows/dev/review.md'));
  });
  test('a step before another waits on what it waited on, by what it consumes where it does', () => {
    const made = assemble(inserting('audit', 'security', 'before: review'));
    assert.deepEqual(made.problems, []);
    assert.deepEqual([afterOf(made, 'security'), afterOf(made, 'review')], [['implement'], ['security']]);
    const reads = assemble(
      inserting('audit', 'security', 'before: review', '---\nkind: step\nconsumes: change\nplace: folder\n---\nWork.\n'),
    );
    assert.deepEqual(afterOf(reads, 'security'), [], 'the producer of what it consumes is its wait already');
  });
  test('two add-ons at one place run in the order the factory lists them, after a step and before one', () => {
    const [one, two] = ['one', 'two'].map((name) => inserting(name, `${name}-step`, 'after: review'));
    const made = assemble(one, two);
    assert.deepEqual(made.problems, []);
    assert.deepEqual(
      ['one-step', 'two-step', 'land'].map((s) => afterOf(made, s)),
      [['review'], ['one-step'], ['two-step']],
    );
    const [first, second] = ['one', 'two'].map((name) => inserting(name, `${name}-step`, 'before: review'));
    const before = assemble(first, second);
    assert.deepEqual(
      ['one-step', 'two-step', 'review'].map((s) => afterOf(before, s)),
      [['implement'], ['one-step'], ['two-step']],
    );
  });
  test('a step it inserts hands what it produces to the step it extends', () => {
    const audit = inserting(
      'audit',
      'security',
      'before: review',
      '---\nkind: step\nconsumes: change\nproduces: risks\nplace: folder\noutput: security.schema.json\nview: security.view.json\ngateView: security.gate-view.json\n---\nWork.\n',
    );
    const text = textOf(audit as never, 'nemia.yaml');
    const files = audit.files.filter((f) => f.path !== 'nemia.yaml');
    const whole = {
      ...audit,
      files: [
        ...files,
        ...tree('audit', {
          'nemia.yaml': `${text}  extend:\n    dev/review:\n      consumes: [risks]\n`,
          'steps/security.schema.json': schema('risks'),
          'steps/security.view.json': VIEW,
          'steps/security.gate-view.json': `${VIEW}\n`,
        }).files,
      ],
    };
    const made = assemble(whole);
    assert.deepEqual(made.problems, []);
    assert.deepEqual(keysIn('review', textOf(made, 'workflows/dev/review.md')).get('consumes'), ['spec', 'change', 'risks']);
    assert.deepEqual(afterOf(made, 'review'), [], 'what it consumes says it waits on security');
    assert.equal(textOf(made, 'workflows/dev/security.schema.json'), schema('risks'));
    assert.equal(textOf(made, 'workflows/dev/security.view.json'), VIEW);
    assert.equal(textOf(made, 'workflows/dev/security.gate-view.json'), `${VIEW}\n`);
  });
  test("a setting read by a check's memoryRequest: alone is declared on the page of the step it is added to, as one its run: reads is", () => {
    const made = assemble(
      extending(
        'heavy',
        '      checks: [ { name: heavy, memoryRequest: "${{ settings.heavyMemory }}", run: ./heavy } ]\n  settings:\n    heavyMemory: { type: string, description: What it asks., default: 2560Mi }\n',
      ),
    );
    assert.deepEqual(made.problems, []);
    const { block } = splitFrontmatter('WORKFLOW', textOf(made, 'workflows/dev/WORKFLOW.md'));
    assert.match(block ?? '', /settings:\n +heavyMemory:/);
  });
  test("an extension adds a closeout field, words, a check, a deny and a setting, beside the step's own", () => {
    const made = assemble(
      extending(
        'pictures',
        '      output: { path: approved.schema.json }\n      instructions: { path: review.md }\n      checks: [ { name: drawn, run: "./drawn ${{ settings.pictures }}" } ]\n      deny: ["Bash(rm:*)"]\n  settings:\n    pictures: { type: string, description: Where they are., default: test }\n',
        { 'approved.schema.json': schema('approved'), 'review.md': 'Name each picture you approve in ${{ settings.pictures }}.\n' },
      ),
    );
    assert.deepEqual(made.problems, []);
    const text = textOf(made, 'workflows/dev/review.md');
    const keys = keysIn('review', text);
    assert.equal(splitFrontmatter('review', text).body, 'Review it.\n\nName each picture you approve in ${{ settings.pictures }}.');
    assert.match(text, /^---\n# reads both\n/);
    assert.equal(keys.get('output'), 'review.schema.json');
    assert.deepEqual(keys.get('checks'), [{ name: 'drawn', run: './drawn ${{ settings.pictures }}' }]);
    assert.deepEqual(keys.get('claude'), { fence: { disallowedTools: ['Bash(rm:*)'] } });
    assert.match(textOf(made, 'workflows/dev/WORKFLOW.md'), /pictures:/);
    assert.equal(
      made.files.some((f) => f.path === 'review.md' || f.path === 'approved.schema.json'),
      false,
      'its own files stay its own',
    );
  });
  test('an extension adds MCP servers to the step, and refuses one it has already', () => {
    const added = assemble(extending('servers', '      mcp: [github]\n'));
    assert.deepEqual(added.problems, []);
    assert.deepEqual(keysIn('review', textOf(added, 'workflows/dev/review.md')).get('mcp'), ['github']);
    const twice = assemble(extending('servers', '      mcp: [github]\n'), extending('again', '      mcp: [github]\n'));
    assert.notDeepEqual(twice.problems, []);
  });
  test('a check is added after the one line the step is checked by', () => {
    const name = 'lint';
    const made = assemble(
      tree(name, {
        'nemia.yaml': manifest(name, '  extend:\n    dev/implement:\n      checks: [ { name: lint, run: npm run lint } ]\n'),
      }),
    );
    assert.deepEqual(made.problems, []);
    const keys = keysIn('implement', textOf(made, 'workflows/dev/implement.md'));
    assert.deepEqual(
      [keys.get('check'), keys.get('checks')],
      [
        undefined,
        [
          { name: 'check', run: 'npm test' },
          { name: 'lint', run: 'npm run lint' },
        ],
      ],
    );
  });
  test('what has no place, or is there already, is refused in the name of the add-on', () => {
    assertRefused(assemble(inserting('a', 'x', 'after: reviw')), 'a', 'it has no step reviw');
    assertRefused(assemble(inserting('a', 'review', 'after: design')), 'a', 'has a step review already, from the template');
    assertRefused(assemble(inserting('a', 'x', 'after: review'), inserting('b', 'x', 'after: review')), 'b', 'already, from a');
    assertRefused(
      assemble(extending('a', '      output: { path: f.json }\n', { 'f.json': schema('again') })),
      'a',
      'a field again already',
    );
    assertRefused(assemble(extending('a', '      consumes: [change]\n')), 'a', 'holds change already');
    assertRefused(
      assemble(tree('a', { 'nemia.yaml': manifest('a', '  hires:\n    dev/review: maker\n') })),
      'a',
      'hires only into its own',
    );
    assertRefused(
      assemble(tree('a', { 'nemia.yaml': manifest('a', '  extend:\n    dev/land:\n      instructions: Wait.\n') })),
      'a',
      'no agent works',
    );
    const carrying = tree('maker', { 'nemia.yaml': manifest('maker', ''), 'agents/maker/agent.yaml': agent('maker') });
    assertRefused(assemble(carrying), 'maker', 'agents/maker is there already, from the template');
  });
  test('a block two add-ons list goes in once, each filling its steps, and is refused where its files differ or its step has two agents', () => {
    const listing = (name: string, page = 'Reports.', hired = 'writer') =>
      tree(name, {
        'nemia.yaml': manifest(name, `  blocks:\n    workflows: [report]\n    agents: [writer]\n  hires:\n    report/write: ${hired}\n`),
        'workflows/report/WORKFLOW.md': `---\ndescription: ${page}\n---\nThe page.\n`,
        'workflows/report/write.md': '---\nkind: step\nplace: folder\n---\nWrite.\n',
        'agents/writer/agent.yaml': agent('writer'),
        'agents/writer/instructions.md': 'You write.\n',
      });
    const made = assemble(listing('one'), listing('two'));
    assert.deepEqual(made.problems, []);
    assert.equal(made.files.filter((file) => file.path === 'agents/writer/agent.yaml').length, 1);
    assert.match(textOf(made, 'nemia.yaml'), /report\/write: writer/);
    assertRefused(assemble(listing('one'), listing('two', 'Other.')), 'two', 'workflows/report is there from one with other files');
    assertRefused(assemble(listing('one'), listing('two', 'Reports.', 'maker')), 'two', 'report/write has writer hired into it');
  });
  test("an add-on's icon stays with its manifest, and never reaches the assembled tree", () => {
    const made = assemble(tree('drawn', { 'nemia.yaml': manifest('drawn', '  icon: { path: icon.svg }\n'), 'icon.svg': SVG }));
    assert.deepEqual(made.problems, []);
    assert.equal(
      made.files.some((file) => file.path === 'icon.svg'),
      false,
    );
  });
  test('a template or a Nemia of another version is refused', () => {
    const needing = (needs: string) => assemble(tree('a', { 'nemia.yaml': manifest('a', '', needs) }));
    assertRefused(needing('    template: { name: team, version: ">=3" }\n'), 'a', "needs team >=3, and this factory's is 2.1.0");
    assertRefused(needing('    template: { name: other }\n'), 'a', 'goes into the template other');
    assertRefused(needing('    nemia: ">=900"\n'), 'a', 'needs nemia >=900');
  });
});

describe('an add-on is checked by itself: its files, its version, what it needs and each step it names', () => {
  const problemsOf = (files: Readonly<Record<string, string | Buffer>>) =>
    checkedTree(tree('a', files), packageSkillNames()).problems.map((p) => `${p.file}:${p.line ?? 0}: ${p.message}`);
  const refused = (files: Readonly<Record<string, string>>, words: string) => {
    const said = problemsOf(files);
    assert.ok(
      said.some((line) => line.includes(words)),
      said.join('\n') || 'nothing refused',
    );
  };
  test('one that inserts a step passes, and each file or name it lacks is refused', () => {
    const whole = Object.fromEntries(inserting('a', 'x', 'after: review').files.map((f) => [f.path, Buffer.from(f.bytes).toString()]));
    assert.deepEqual(problemsOf(whole), []);
    refused({ ...whole, 'RULES.md': 'Rules.\n' }, "RULES.md is the template's to write");
    refused({ ...whole, 'notes.txt': 'Notes.\n' }, "outside an add-on's layout");
    refused({ ...whole, 'steps/y.md': 'Work.\n' }, 'steps/y.md is inserted nowhere');
    refused({ 'nemia.yaml': whole['nemia.yaml'] ?? '' }, 'steps/x.md is not there');
    refused(
      { ...whole, 'nemia.yaml': (whole['nemia.yaml'] ?? '').replace('after: review', 'after: review\n      before: land') },
      'where it goes once',
    );
    refused({ ...whole, 'nemia.yaml': (whole['nemia.yaml'] ?? '').replace('version: 1.0.0', 'version: "1"') }, 'is not x.y.z');
    refused({ ...whole, 'nemia.yaml': (whole['nemia.yaml'] ?? '').replace('">=2 <3"', '"~2"') }, 'no range of versions');
    const listed = (names: string) => ({ ...whole, 'nemia.yaml': `${whole['nemia.yaml'] ?? ''}  blocks:\n    agents: ${names}\n` });
    assert.deepEqual(problemsOf(listed('[a]')), []);
    refused(listed('[b]'), 'agents/b is not beside the add-ons/ folder');
    refused(listed('[a, a]'), 'listed twice');
    refused(listed('[../a]'), 'is no name of a block');
    refused({ ...whole, 'nemia.yaml': manifest('a', '  remove: [dev/review]\n') }, 'spec.remove is no key of spec');
    const sharing = (workflow: string) =>
      (whole['nemia.yaml'] ?? '').replace(
        /    template:\n.*\n.*\n/,
        `    workflow:\n      name: ${workflow}\n      source: https://github.com/alice/workflows\n`,
      );
    assert.deepEqual(problemsOf({ ...whole, 'nemia.yaml': sharing('dev') }), []);
    refused({ ...whole, 'nemia.yaml': sharing('release-notes') }, 'plugs into the shared workflow release-notes alone');
    refused({ ...whole, 'nemia.yaml': sharing('dev').replace('      source: https://github.com/alice/workflows\n', '') }, 'source');
  });
  test('an icon passes as a still SVG or PNG that is what its name says, and each other is refused where the manifest names it', () => {
    const naming = (icon: string, files: Readonly<Record<string, string | Buffer>>) =>
      problemsOf({ 'nemia.yaml': manifest('a', `  icon: { path: ${icon} }\n`), ...files }).filter((line) => line.startsWith('nemia.yaml:'));
    for (const whole of [SVG, `<?xml version="1.0"?>\n<!-- a > b -->\n<!DOCTYPE svg>\n${SVG}`])
      assert.deepEqual(naming('icon.svg', { 'icon.svg': whole }), []);
    assert.deepEqual(naming('icon.png', { 'icon.png': png(64, 32) }), []);
    const heavy = SVG.replace('</svg>', `<!--${'x'.repeat(64 * 1024 + 1 - SVG.length - 7)}--></svg>`);
    assert.equal(heavy.length, 64 * 1024 + 1);
    const at = (icon: string, file: string | Buffer) => naming(icon, { [icon]: file });
    for (const [why, said] of [
      ['one byte past the most', at('icon.svg', heavy)],
      ['a PNG named .svg', at('icon.svg', png(64, 32))],
      ['a page', at('icon.svg', `<html>${SVG}</html>`)],
      ['an SVG in no namespace, which no <img> draws', at('icon.svg', '<svg viewBox="0 0 1 1"/>')],
      ['a PNG with a side past the bound', at('icon.png', png(64, 1025))],
      ['a file in a folder', at('carried/icon.svg', SVG)],
      ['a file that is not there', naming('icon.svg', {})],
      ['an SVG with an animation element', at('icon.svg', SVG.replace('</svg>', '<animate attributeName="x"/></svg>'))],
      ['an SVG with an animated style', at('icon.svg', SVG.replace('</svg>', '<style>path{animation: turn 1s infinite}</style></svg>'))],
      ['an animated PNG', at('icon.png', Buffer.concat([png(64, 32), Buffer.from('acTL'), Buffer.from('IDAT')]))],
    ] as const) {
      assert.equal(said.length, 1, `${why}: ${said.join('\n') || 'nothing refused'}`);
      assert.match(said[0] ?? '', /^nemia\.yaml:12: /, why);
    }
  });
  test("a step's file that says where it goes is refused, since its manifest does", () => {
    const step = inserting('a', 'x', 'after: review', '---\nkind: step\nafter: design\nplace: folder\n---\nWork.\n');
    assert.ok(checkedTree(step, packageSkillNames()).problems.some((p) => p.file === 'steps/x.md' && p.message.includes('after')));
  });
});

test("the lint's `--template` checks an add-on in that template, and refuses a place that is not there at its line, and a workflow that would not start", async () => {
  const at = scratch('add-on-lint-');
  const laid = (one: ReturnType<typeof tree>) => {
    for (const { path: file, bytes } of one.files) {
      fs.mkdirSync(path.dirname(path.join(at, one.name, file)), { recursive: true });
      fs.writeFileSync(path.join(at, one.name, file), bytes);
    }
    return path.join(at, one.name);
  };
  const into = laid(team());
  const placed = laid(inserting('notes', 'write-notes', 'after: review'));
  const lost = laid(inserting('lost', 'x', 'after: reviw'));
  await typed(['template', 'lint', placed, '--template', into]);
  await typed(['template', 'lint', lost]);
  await assert.rejects(
    typed(['template', 'lint', lost, '--template', into]),
    refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'lost' }),
  );
  const unread = laid(inserting('unread', 'list', 'after: review', '---\nkind: step\nproduces: names\nplace: folder\n---\nList them.\n'));
  fs.writeFileSync(path.join(unread, 'agents/unread/output.schema.json'), schema('names'));
  await typed(['template', 'lint', unread]);
  await assert.rejects(
    typed(['template', 'lint', unread, '--template', into]),
    refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'unread' }),
  );
  const [problem] = assemble(inserting('lost', 'x', 'after: reviw')).problems;
  assert.deepEqual([problem?.file, problem?.line], ['lost/nemia.yaml', 15]);
});

test('a range is comparisons that all hold, or one whole version', () => {
  const held = [
    ['17.2.0', '>=17 <18', true],
    ['18.0.0', '>=17 <18', false],
    ['1.10.0', '>1.9', true],
    ['1.4.0', '1.4.0', true],
    ['1.4.1', '1.4.0', false],
  ] as const;
  for (const [version, range, holds] of held) assert.equal(inRange(version, range), holds, `${version} in ${range}`);
  for (const range of ['', '1.4', '^1.4.0', '>= 17']) assert.notEqual(rangeRefusal(range), undefined, range);
});

test('a step before one that waits on two lines of work waits on both', () => {
  const node = (name: string, after: string[]) => ({ name, after, consumes: [], starts: [] }) satisfies Node;
  const nodes = [node('a', []), node('b', []), node('c', ['a', 'b'])];
  const made = insertedInto(nodes, node('x', []), { before: 'c' }).map((n) => settled(n, nodes));
  assert.deepEqual(
    made.map((n) => [n.name, n.after]),
    [
      ['a', []],
      ['b', []],
      ['c', ['x']],
      ['x', ['a', 'b']],
    ],
  );
});
