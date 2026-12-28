/**
 * A definition proposed by its edits (`objectsWhole`, through `proposeProgram`), on a scratch store over a templated factory whose tree is
 * written by hand: what is stored is the whole object those edits make, whichever text of a Workflow, an Agent or a Skill they are of,
 * the text of 200 KB with one line changed diffed as that line alone; each refusal, by its reason and the field it names, leaves no
 * proposal and the tree as it was; and an edit that widens access is filed as widening. What one edit makes of one text is proved
 * (`contracts/definition-edit.contract.ts`); here is what reads the texts and what is done with the answer.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { type DefinitionEdit, objectLines, type ProposedChange, type StatusDetails } from 'objects';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { plantFactory } from '../../testing.ts';
import { approveProgram, proposalGet } from '../approval/approve.verb.ts';
import { OWNER } from '../caller/index.ts';
import type { Env } from '../config/config.store.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';
import { runWith as runEngine } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';
import { currentOf } from './current.verb.ts';
import { proposeProgram } from './propose.verb.ts';

const ROOT = scratch('wf-edited-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const PLACE = { home: ROOT, repo: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(engine().layer), program) satisfies Promise<A>;

/** Past the 200,000 characters a tool's answer or its call may hold: a line of its own for each number. */
const LONG = Array.from({ length: 4_000 }, (_, i) => `Line ${i}: read the code this change is about, then plan.`).join('\n');

/** The texts of the tree each factory here is given, by their path in it. */
const TREE: Readonly<Record<string, string>> = {
  'factory.json': JSON.stringify({ workflows: ['dev'], hires: {} }),
  'workflows/dev/WORKFLOW.md':
    '---\ndescription: Plan.\nneeds:\n  - name: tool\n    message: the tool\n    check: command -v tool\nowner: ops\n---\n# dev\n',
  'workflows/dev/plan.md': `---\nkind: step\nplace: folder\nbudget: 5\n---\n${LONG}\n`,
  'workflows/dev/ship.md': '---\nkind: step\nplace: folder\nafter: [plan]\n# why after\n---\nShip it. Ship it.\n',
  'workflows/dev/judge.sh': 'echo judged\n',
  'workflows/agents/drafter.md': '---\nharness: claude\nclaude:\n  fence:\n    allowedTools: Read\n---\nYou draft.\n',
  'workflows/agents/painter.md': '---\nharness: claude\ncolor: blue\n---\nYou paint.\n',
  'workflows/skills/outline/SKILL.md': '---\nname: outline\ndescription: Outline.\n---\nOutline it.\n',
  'workflows/skills/outline/notes/more.md': 'Three parts.\n',
  'home/.claude/skills/ship/SKILL.md': '---\nname: ship\ndescription: Ship.\n---\nShip it.\n',
};

/** A factory `name` made from a template, holding `TREE`, `texts` in place of its own; its tree's folder. */
function factory(name: string, texts: Readonly<Record<string, string>> = {}) {
  const repo = scratch(`wf-edited-repo-${name}-`);
  plantFactory(
    ROOT,
    name,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(ROOT, 'factories', name, 'tree');
  for (const [file, text] of Object.entries({ ...TREE, ...texts })) {
    fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
    fs.writeFileSync(path.join(tree, file), text);
  }
  return tree;
}

type Kind = 'Workflow' | 'Agent' | 'Skill';

/** The definition of `factoryName` as it is served now. */
const servedOf = (factoryName: string, kind: Kind, name: string) => run(currentOf(PLACE, factoryName, kind, name));

/** The object that edits `name` at the version served now. */
async function edited(factoryName: string, kind: Kind, name: string, edits: readonly DefinitionEdit[]) {
  const { version } = await servedOf(factoryName, kind, name);
  return { kind, metadata: { name, resourceVersion: version ?? '' }, edits } satisfies ProposedChange;
}

/** The proposal of `object` in `factoryName`. */
const proposing = (factoryName: string, object: ProposedChange) =>
  proposeProgram(OWNER, factoryName, { title: 'A change', objects: [object] }, PLACE);

/** The one object the proposal of these edits holds in the store. */
async function stored(factoryName: string, kind: Kind, name: string, edits: readonly DefinitionEdit[]) {
  const made = await run(proposing(factoryName, await edited(factoryName, kind, name, edits)));
  const [object] = (await run(proposalGet(factoryName, made.metadata.name))).spec.objects;
  assert.ok(object !== undefined);
  assert.equal('edits' in object, false, 'what is stored is the whole object alone');
  return { made, object };
}

/** A workflow's spec, as far as these tests read it. */
type Nodes = { readonly nodes: readonly { readonly name: string; readonly body?: string }[] };

describe('MADE: the proposal holds the whole object its edits make', () => {
  test('one line of a step of 200 KB: every other word as served, the diff that line alone, and approved the file is that line apart', async () => {
    const tree = factory('long');
    const now = await servedOf('long', 'Workflow', 'dev');
    const change = { old: 'Line 2000: read', new: 'Line 2000: read twice' };
    const { made, object } = await stored('long', 'Workflow', 'dev', [{ step: 'plan', ...change }]);
    const spec = now.spec as Nodes;
    assert.ok(JSON.stringify(spec).length > 200_000);
    assert.deepEqual(object.spec, {
      ...spec,
      nodes: spec.nodes.map((n) => (n.name === 'plan' ? { ...n, body: n.body?.replace(change.old, change.new) } : n)),
    });
    assert.deepEqual(objectLines('Workflow', 'dev', 'update', now.spec, object.spec), { added: 1, removed: 1 });
    const done = await run(approveProgram(OWNER, 'long', made.metadata.name, PLACE));
    assert.equal(done.status.phase, 'applied', done.status.message);
    for (const [file, text] of Object.entries(TREE).filter(([at]) => at.startsWith('workflows/')))
      assert.equal(
        fs.readFileSync(path.join(tree, file), 'utf8'),
        file.endsWith('plan.md') ? text.replace(change.old, change.new) : text,
        file,
      );
  });

  test('edits are made in their order, one matching what the one before it wrote', async () => {
    factory('ordered');
    const { object } = await stored('ordered', 'Workflow', 'dev', [
      { step: 'ship', old: 'Ship it. Ship it.', new: 'Ship the draft.' },
      { step: 'ship', old: 'the draft', new: 'the page' },
    ]);
    assert.equal((object.spec as Nodes).nodes.find((n) => n.name === 'ship')?.body, 'Ship the page.');
  });

  test("a part taken out of a workflow's page is given empty, so that applying it takes it out, and what no spec carries is kept", async () => {
    const tree = factory('emptied');
    const { made, object } = await stored('emptied', 'Workflow', 'dev', [
      { old: 'needs:\n  - name: tool\n    message: the tool\n    check: command -v tool\n', new: '' },
    ]);
    assert.deepEqual((object.spec as { needs?: unknown }).needs, []);
    await run(approveProgram(OWNER, 'emptied', made.metadata.name, PLACE));
    const page = fs.readFileSync(path.join(tree, 'workflows/dev/WORKFLOW.md'), 'utf8');
    assert.equal(/^needs:/m.test(page), false, page);
    assert.match(page, /^owner: ops$/m);
  });

  test('needs that do not read, and a line beside them, are taken out of the page once applied', async () => {
    const tree = factory('mended', {
      'workflows/dev/WORKFLOW.md': '---\ndescription: Plan.\nneeds:\n  - name: tool\nowner: ops\n---\n# dev\n',
    });
    const { made } = await stored('mended', 'Workflow', 'dev', [
      { old: 'needs:\n  - name: tool\n', new: '' },
      { old: '# dev\n', new: '' },
    ]);
    const done = await run(approveProgram(OWNER, 'mended', made.metadata.name, PLACE));
    assert.equal(done.status.phase, 'applied', done.status.message);
    assert.equal(fs.readFileSync(path.join(tree, 'workflows/dev/WORKFLOW.md'), 'utf8'), '---\ndescription: Plan.\nowner: ops\n---\n');
  });

  test.for([
    ['a script beside a workflow', 'Workflow', 'dev', { file: 'judge.sh', old: 'judged', new: 'passed' }, 'workflows/dev/judge.sh'],
    ["an agent's instructions", 'Agent', 'drafter', { old: 'You draft.', new: 'You draft once.' }, 'workflows/agents/drafter.md'],
    ["a skill of the factory's home", 'Skill', 'ship', { old: 'Ship it.', new: 'Ship it now.' }, 'home/.claude/skills/ship/SKILL.md'],
    [
      "a skill's other file",
      'Skill',
      'outline',
      { file: 'notes/more.md', old: 'Three', new: 'Four' },
      'workflows/skills/outline/notes/more.md',
    ],
  ] as const)('%s: approved, its file differs by the edit alone', async ([, kind, name, edit, file]) => {
    const named = `one-${name}`;
    const tree = factory(named);
    const { made } = await stored(named, kind, name, [edit]);
    const done = await run(approveProgram(OWNER, named, made.metadata.name, PLACE));
    assert.equal(done.status.phase, 'applied', done.status.message);
    assert.equal(fs.readFileSync(path.join(tree, file), 'utf8'), TREE[file]?.replace(edit.old, edit.new));
  });
});

/** Where a refusal of an object's edits points. */
const at = (object: string, field: string) => `spec.objects[${object}].${field}`;

describe('REFUSED: naming what to change, with nothing proposed', () => {
  const FIRST = { step: 'ship', old: 'Ship it. Ship it.', new: 'Ship once.' };
  test.for([
    ['old text that is not there', 'Workflow', 'dev', { step: 'plan', old: 'No such', new: 'x' }, 'edits[1].old', 'FieldValueNotFound'],
    ['old text there twice', 'Workflow', 'dev', { step: 'plan', old: 'read the', new: 'x' }, 'edits[1].old', 'FieldValueDuplicate'],
    ['empty old text', 'Workflow', 'dev', { step: 'plan', old: '', new: 'x' }, 'edits[1].old', 'FieldValueRequired'],
    ['a step that is not there', 'Workflow', 'dev', { step: 'none', old: 'a', new: 'b' }, 'edits[1].step', 'FieldValueNotFound'],
    ['a file that is not there', 'Workflow', 'dev', { file: 'none.sh', old: 'a', new: 'b' }, 'edits[1].file', 'FieldValueNotFound'],
    ['a step and a file', 'Workflow', 'dev', { step: 'plan', file: 'judge.sh', old: 'a', new: 'b' }, 'edits[1]', 'FieldValueInvalid'],
    ['a comment alone', 'Workflow', 'dev', { step: 'ship', old: 'why after', new: 'why not' }, 'edits[1]', 'FieldValueInvalid'],
    ['a key no spec carries', 'Workflow', 'dev', { old: 'owner: ops', new: 'owner: us' }, 'edits[1]', 'FieldValueInvalid'],
    ['the same text again', 'Workflow', 'dev', { step: 'ship', old: 'once', new: 'once' }, 'edits[1]', 'FieldValueInvalid'],
    ['a step undone', 'Workflow', 'dev', { step: 'ship', old: 'Ship once.', new: 'Ship it. Ship it.' }, 'edits', 'FieldValueInvalid'],
    [
      'frontmatter that no longer reads',
      'Workflow',
      'dev',
      { step: 'plan', old: 'budget: 5', new: 'budget: [5' },
      'edits',
      'FieldValueInvalid',
    ],
  ] as const)('%s, in the second of two edits', async ([, kind, name, edit, field, reason], { task }) => {
    const named = `refused-${task.id.replace(/[^a-z0-9]+/gi, '-')}`;
    const tree = factory(named);
    await refusedAs(named, tree, await edited(named, kind, name, [FIRST, edit]), 'Invalid', at(`${kind}/${name}`, field), reason);
  });

  test.for([
    ['a step of an agent', 'Agent', 'drafter', { step: 'plan', old: 'You', new: 'I' }, 'edits[0].step'],
    ["an agent's key its spec does not carry", 'Agent', 'painter', { old: 'color: blue', new: 'color: red' }, 'edits[0]'],
    ["a skill's name", 'Skill', 'outline', { old: 'name: outline', new: 'name: sketch' }, 'edits[0]'],
  ] as const)('%s', async ([, kind, name, edit, field]) => {
    const named = `kept-${field.length}-${name}`;
    const tree = factory(named);
    await refusedAs(named, tree, await edited(named, kind, name, [edit]), 'Invalid', at(`${kind}/${name}`, field), 'FieldValueInvalid');
  });

  test.for([
    ['broken YAML mended above keys no spec carries', 'description: [Plan\nowner: ops', [{ old: '[Plan', new: 'Plan' }], 'edits'],
    [
      'a key no spec carries, changed as a page one edit broke is mended',
      'description: Plan.\nowner: ops',
      [
        { old: 'Plan.', new: '[Plan' },
        { old: '[Plan\nowner: ops', new: 'Plan again.\nowner: us' },
      ],
      'edits',
    ],
    [
      'a setting that does not read, taken out beside another change',
      'description: Plan.\nsettings:\n  pace: fast',
      [
        { old: 'settings:\n  pace: fast\n', new: '' },
        { old: '# dev', new: '# plan' },
      ],
      'edits',
    ],
    [
      'a comment alone, on a page that does not read',
      'description: Plan.\nneeds:\n  - name: tool # why',
      [{ old: '# why', new: '# why not' }],
      'edits[0]',
    ],
  ] as const)('%s', async ([, head, edits, field], { task }) => {
    const named = `page-${task.id.replace(/[^a-z0-9]+/gi, '-')}`;
    const tree = factory(named, { 'workflows/dev/WORKFLOW.md': `---\n${head}\n---\n# dev\n` });
    await refusedAs(named, tree, await edited(named, 'Workflow', 'dev', edits), 'Invalid', at('Workflow/dev', field), 'FieldValueInvalid');
  });

  test('an agent that no longer reads, in words that name no file of the tree', async () => {
    factory('unread');
    const refusal = await refusalOf(
      'unread',
      await edited('unread', 'Agent', 'drafter', [{ old: 'harness: claude', new: 'harness: claude\ncolour: red' }]),
    );
    assert.deepEqual(refusal.details?.causes, [{ reason: 'FieldValueInvalid', field: at('Agent/drafter', 'edits') }]);
    assert.equal(refusal.message.includes('drafter.md'), false, refusal.message);
  });

  test('edits beside a spec, under another verb, none given, or with no version', async () => {
    const tree = factory('shaped');
    const sound = await edited('shaped', 'Workflow', 'dev', [FIRST]);
    const rows: readonly (readonly [ProposedChange, string, string])[] = [
      [{ ...sound, spec: { nodes: [] } }, 'edits', 'FieldValueInvalid'],
      [{ ...sound, verb: 'delete' }, 'verb', 'FieldValueInvalid'],
      [{ ...sound, edits: [] }, 'edits', 'FieldValueRequired'],
      [{ ...sound, metadata: { name: 'dev' } }, 'metadata.resourceVersion', 'FieldValueRequired'],
    ];
    for (const [object, field, reason] of rows) await refusedAs('shaped', tree, object, 'Invalid', at('Workflow/dev', field), reason);
    const hire = { kind: 'Hire', metadata: { name: 'dev.plan', resourceVersion: '1' }, edits: [FIRST] } as const;
    await refusedAs('shaped', tree, hire, 'Invalid', at('Hire/dev.plan', 'edits'), 'FieldValueNotSupported');
  });

  test('a version the workflow has moved past is a Conflict, and a name nothing is at NotFound', async () => {
    const tree = factory('stale');
    const read = await edited('stale', 'Workflow', 'dev', [{ step: 'ship', old: 'Ship it. Ship it.', new: 'Ship once.' }]);
    fs.appendFileSync(path.join(tree, 'workflows/dev/plan.md'), 'And one more line, by hand.\n');
    await refusedAs('stale', tree, read, 'Conflict', 'metadata.resourceVersion', 'FieldValueInvalid');
    const none = { ...read, metadata: { name: 'none', resourceVersion: '1' } };
    assert.equal((await refusalOf('stale', none))._tag, 'NotFound');
  });
});

/** The refusal of `object` proposed in `factoryName`. */
const refusalOf = async (factoryName: string, object: ProposedChange) =>
  (await run(Effect.flip(proposing(factoryName, object)))) as {
    readonly _tag: string;
    readonly message: string;
    readonly details?: StatusDetails;
  };

/** The words of every text in the folder `dir`. */
const wordsIn = (dir: string) =>
  Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .map((file) => [file, fs.readFileSync(file, 'utf8')]),
  );

/** Asserts that `object` is refused as `tag`, its cause at `field` for `reason`, no proposal filed and `tree` as it was. */
async function refusedAs(factoryName: string, tree: string, object: ProposedChange, tag: string, field: string, reason: string) {
  const before = wordsIn(tree);
  const refusal = await refusalOf(factoryName, object);
  assert.deepEqual([refusal._tag, refusal.details?.causes], [tag, [{ reason, field }]]);
  assert.deepEqual(await run(Effect.flatMap(ProposalDoor, (d) => d.proposals.list(factoryName))), []);
  assert.deepEqual(wordsIn(tree), before);
}

test('ACCESS: an edit that lets an agent run a command is filed as widening, by that rule, and one of its words as not', async () => {
  factory('wider');
  const wider = await stored('wider', 'Agent', 'drafter', [{ old: 'allowedTools: Read', new: 'allowedTools: Read, Bash(git diff *)' }]);
  assert.equal(wider.made.status.widens, true);
  assert.ok(wider.made.status.changes[0]?.widenedBy?.includes('allow Bash(git diff *)'));
  const same = await stored('wider', 'Agent', 'drafter', [{ old: 'You draft.', new: 'You write.' }]);
  assert.equal(same.made.status.widens, false);
});
