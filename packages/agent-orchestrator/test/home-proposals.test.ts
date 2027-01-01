/**
 * What a proposal does to a factory's home and its skills, on a store of its own: the files of the home nobody owns removed, their text
 * kept in the proposal for who may approve it, and never written back; a skill made in the home or in the factory's files; one removed,
 * refused while an agent or a step names it and would find none, allowed where the same proposal takes the name off first, and put back by
 * its undo where it was.
 */
import { assert, beforeAll, describe, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { ProposedObject, StatusDetails } from 'objects';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../place/memory/index.ts';
import { eachTest, runOver } from './placed.ts';
import { approveProgram, proposalGet, proposeProgram, runWith as runEngine, undoProgram } from '../src/runner.ts';
import { proposalMade } from '../src/propose/propose.verb.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { OWNER } from '../src/caller/caller.ts';
import { readSkillList, writeSkillList } from '../src/skills/skill-list.store.ts';
import type { Env } from '../src/config/config.store.ts';
import { plantFactory } from '../testing.ts';

const ROOT = scratch('wf-home-proposals-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const PLACE = { home: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(engine().layer), program) satisfies Promise<A>;

/** The refusal a program fails with: its tag and the first cause of its details. */
const refusalOf = async (program: Effect.Effect<unknown, unknown, any>) => {
  const err = (await run(Effect.flip(program))) as { _tag: string; details?: StatusDetails };
  return { tag: err._tag, field: err.details?.causes?.[0]?.field };
};

const SETTINGS = JSON.stringify({ permissions: { allow: ['Read'], deny: ['Bash(rm *)'] } });
const SERVERS = '{ "mcpServers": { "docs": { "headers": { "X-Key": "hunter2" } } } }\n';

/** The files of the tree of a factory `name`, each by its path in it, `more` over them. */
const TREE: Readonly<Record<string, string>> = {
  'factory.json': JSON.stringify({ workflows: ['dev'], hires: {} }),
  'workflows/dev/WORKFLOW.md': '---\ndescription: Plan.\n---\n# dev\n',
  'workflows/dev/plan.md': '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n',
  'workflows/agents/planner.md': '---\nrole: Planner\nskills: charts\n---\nPlan.\n',
  'workflows/skills/charts/SKILL.md': '---\nname: charts\ndescription: Draw a chart.\n---\nDraw it.\n',
  'home/CLAUDE.md': '# Where you stand\n',
  'home/.claude/skills/board/SKILL.md': '---\nname: board\ndescription: Change the board.\n---\nRead it first.\n',
  'home/.claude/settings.json': SETTINGS,
  'home/.mcp.json': SERVERS,
  'home/.claude/rules/old/style.md': 'Write plainly.\n',
};

/** A factory `name` made from a template, its tree holding `TREE` but what `without` names: the tree's folder. */
const factory = (name: string, without: (file: string) => boolean = () => false) => {
  const repo = scratch(`wf-home-proposals-${name}-`);
  plantFactory(
    ROOT,
    name,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(ROOT, 'factories', name, 'tree');
  for (const [file, text] of Object.entries(TREE).filter(([at]) => !without(at))) {
    fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
    fs.writeFileSync(path.join(tree, file), text);
  }
  return tree;
};

/** The object `kind` `name` of the factory at the version it is read at, changed to `spec`, or removed where there is none. */
const at = async (factoryName: string, kind: ProposedObject['kind'], name: string, spec?: unknown) => {
  const now = await run(currentOf(PLACE, factoryName, kind, name));
  const metadata = { name, resourceVersion: now.version ?? undefined };
  return (spec === undefined ? { kind, metadata, verb: 'delete' } : { kind, metadata, spec }) satisfies ProposedObject as ProposedObject;
};

const proposing = (factoryName: string, objects: readonly ProposedObject[]) =>
  proposeProgram(OWNER, factoryName, { title: 'A change', objects }, PLACE);

/** `objects` proposed and approved by the person: the proposal, applied. */
const applied = async (factoryName: string, objects: readonly ProposedObject[]) => {
  const made = await run(proposing(factoryName, objects));
  const done = await run(approveProgram(OWNER, factoryName, made.metadata.name, PLACE));
  assert.equal(done.status.phase, 'applied', done.status.message);
  return done;
};

describe('a proposal removes files of the home nobody owns, and keeps their text for who may approve it', () => {
  let tree!: string;
  let name!: string;
  const removes = (...files: string[]) => at('homed', 'Factory', 'homed', { homeFiles: Object.fromEntries(files.map((f) => [f, null])) });
  beforeAll(() => {
    tree = factory('homed');
  });
  test('the change says what the approver should know, and the deny it loses widens', async () => {
    const made = await run(proposing('homed', [await removes('.claude/settings.json')]));
    assert.deepEqual(made.status.changes[0]?.widenedBy, ['home .claude/settings.json: no longer denies Bash(rm *)']);
    assert.equal(made.status.changes[0]?.warnings?.length, 1);
    const [plain] = (await run(proposing('homed', [await removes('.mcp.json')]))).status.changes;
    assert.equal(plain?.access, 'same');
  });
  test('REFUSED: the page and a skill, which have an owner, a file not there, a text in place of null, and a run’s list', async () => {
    const field = (file: string) => `spec.homeFiles[${file}]`;
    const skill = '.claude/skills/board/SKILL.md';
    assert.deepEqual(await refusalOf(proposing('homed', [await removes('CLAUDE.md')])), { tag: 'Invalid', field: field('CLAUDE.md') });
    assert.deepEqual(await refusalOf(proposing('homed', [await removes(skill)])), { tag: 'Invalid', field: field(skill) });
    assert.deepEqual(await refusalOf(proposing('homed', [await removes('gone.md')])), { tag: 'NotFound', field: field('gone.md') });
    const written = await at('homed', 'Factory', 'homed', { homeFiles: { '.mcp.json': '{}' } });
    assert.equal((await refusalOf(proposing('homed', [written]))).tag, 'Invalid');
    const listed = proposalMade(
      OWNER,
      'homed',
      { title: 'A change', objects: [await removes('.mcp.json')] },
      PLACE,
      false,
      'run-node-item',
    );
    assert.deepEqual(await refusalOf(listed), { tag: 'Invalid', field: 'spec.homeFiles' });
  });
  test('a proposal of another object, while the home holds them, is filed and applied as any other', async () => {
    const skill = await at('homed', 'Skill', 'charts', { description: 'Draw a chart well.', body: 'Draw it.\n' });
    await applied('homed', [skill, await at('homed', 'Agent', 'planner', { role: 'Planner', instructions: 'Plan well.' })]);
    assert.equal(fs.readFileSync(path.join(tree, 'home', '.mcp.json'), 'utf8'), SERVERS);
  });
  test('a file edited after the proposal read it leaves the proposal stale, and the file there', async () => {
    const made = await run(proposing('homed', [await removes('.mcp.json')]));
    fs.appendFileSync(path.join(tree, 'home', '.mcp.json'), '\n');
    const back = await run(approveProgram(OWNER, 'homed', made.metadata.name, PLACE));
    assert.equal(back.status.phase, 'stale');
    assert.ok(fs.existsSync(path.join(tree, 'home', '.mcp.json')));
    fs.writeFileSync(path.join(tree, 'home', '.mcp.json'), SERVERS);
  });
  test('approved: the files and the folders they empty are gone, all else stays, and their text alone is kept', async () => {
    const done = await applied('homed', [await removes('.mcp.json', '.claude/rules/old/style.md')]);
    ({ name } = done.metadata);
    assert.equal(fs.existsSync(path.join(tree, 'home', '.mcp.json')), false);
    assert.equal(fs.existsSync(path.join(tree, 'home', '.claude', 'rules')), false);
    for (const kept of ['CLAUDE.md', '.claude/settings.json', '.claude/skills/board/SKILL.md'])
      assert.equal(fs.readFileSync(path.join(tree, 'home', kept), 'utf8'), TREE[`home/${kept}`]);
    const spec = done.status.before?.[0]?.spec as { homeFiles: Record<string, string> };
    assert.deepEqual(spec.homeFiles, { '.mcp.json': SERVERS, '.claude/rules/old/style.md': 'Write plainly.\n' });
  });
  test('read: whoever may approve it reads the text, and an agent that may not reads that it is kept back', async () => {
    const agent = { kind: 'agent', agent: 'planner', factory: 'homed', run: null, step: null } as const;
    const read = async (caller: Parameters<typeof proposalGet>[0]) => JSON.stringify(await run(proposalGet(caller, 'homed', name, PLACE)));
    assert.include(await read(OWNER), 'hunter2');
    const kept = await read(agent);
    assert.notInclude(kept, 'hunter2');
    assert.include(kept, '.mcp.json');
  });
  test('REFUSED: its undo, since no proposal writes a file of the home', async () => {
    assert.deepEqual(await refusalOf(undoProgram(OWNER, 'homed', name, PLACE)), { tag: 'Invalid', field: 'spec.homeFiles' });
  });
});

describe("a skill is made in the home or in the factory's files, and stays where it is stored", () => {
  const skill = (name: string, storedIn?: string) =>
    ({
      kind: 'Skill',
      metadata: { name },
      spec: { description: 'New one.', body: 'Body.\n', ...(storedIn && { storedIn }) },
    }) satisfies ProposedObject;
  test("made in the home, it widens, since every step is offered it, and its file is the home's", async () => {
    const tree = factory('makes');
    const done = await applied('makes', [skill('fresh', 'home')]);
    assert.equal(done.status.widens, true);
    assert.ok(fs.existsSync(path.join(tree, 'home', '.claude', 'skills', 'fresh', 'SKILL.md')));
    assert.notInclude(fs.readFileSync(path.join(tree, 'home', '.claude', 'skills', 'fresh', 'SKILL.md'), 'utf8'), 'storedIn');
    assert.equal(fs.existsSync(path.join(tree, 'workflows', 'skills', 'fresh')), false);
    const moves = await at('makes', 'Skill', 'fresh', { description: 'New one.', body: 'Body.\n', storedIn: 'factory' });
    assert.deepEqual(await refusalOf(proposing('makes', [moves])), { tag: 'Invalid', field: 'spec.storedIn' });
    const back = await run(undoProgram(OWNER, 'makes', done.metadata.name, PLACE));
    await run(approveProgram(OWNER, 'makes', back.metadata.name, PLACE));
    assert.equal(fs.existsSync(path.join(tree, 'home', '.claude', 'skills', 'fresh')), false);
  });
  test('REFUSED: in the home of a factory that has none; in its files it is made there', async () => {
    const tree = factory('homeless', (file) => file.startsWith('home/'));
    assert.deepEqual(await refusalOf(proposing('homeless', [skill('fresh', 'home')])), { tag: 'Invalid', field: 'spec.storedIn' });
    assert.equal((await applied('homeless', [skill('fresh', 'factory')])).status.widens, false);
    assert.ok(fs.existsSync(path.join(tree, 'workflows', 'skills', 'fresh', 'SKILL.md')));
  });
});

describe('a skill is removed, and put back by its undo', () => {
  const unnamed = async (factoryName: string) => {
    const { spec } = await run(currentOf(PLACE, factoryName, 'Agent', 'planner'));
    return at(factoryName, 'Agent', 'planner', { ...(spec as object), skills: null });
  };
  test('REFUSED: while an agent names it, even one no step is filled by, and while the name is taken off only after it', async () => {
    const tree = factory('names');
    const removal = await at('names', 'Skill', 'charts');
    const refused = { tag: 'Conflict', field: 'agent planner' };
    const kept = await at('names', 'Agent', 'planner', { role: 'Planner', instructions: 'Plan well.' });
    assert.deepEqual(await refusalOf(proposing('names', [kept, removal])), refused, 'a change that says nothing of its skills keeps them');
    assert.deepEqual(await refusalOf(proposing('names', [removal])), refused);
    assert.deepEqual(await refusalOf(proposing('names', [removal, await unnamed('names')])), refused);
    fs.writeFileSync(path.join(tree, 'workflows', 'agents', 'planner.md'), '---\nrole: Planner\n---\nPlan.\n');
    fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), '---\nkind: step\nplace: folder\nskills: charts\n---\nPlan.\n');
    assert.deepEqual(await refusalOf(proposing('names', [await at('names', 'Skill', 'charts')])), {
      tag: 'Conflict',
      field: 'step dev/plan',
    });
  });
  test('the name taken off first in the same proposal, both are applied, its row of the list goes, and the undo puts back both', async () => {
    const tree = factory('frees');
    writeSkillList(ROOT, 'frees', { charts: { gets: 'named' } } as never);
    const done = await applied('frees', [await unnamed('frees'), await at('frees', 'Skill', 'charts')]);
    const file = path.join(tree, 'workflows', 'skills', 'charts', 'SKILL.md');
    assert.equal(fs.existsSync(path.dirname(file)), false);
    assert.deepEqual(readSkillList(ROOT, 'frees'), {});
    const removal = done.status.changes.find((change) => change.name === 'charts');
    assert.match(removal?.warnings?.join() ?? '', /choice of who gets charts/, 'the gate says the choice goes');
    const undo = await run(undoProgram(OWNER, 'frees', done.metadata.name, PLACE));
    const back = await run(approveProgram(OWNER, 'frees', undo.metadata.name, PLACE));
    assert.equal(back.status.phase, 'applied', back.status.message);
    assert.include(fs.readFileSync(file, 'utf8'), 'Draw it.');
    assert.include(fs.readFileSync(path.join(tree, 'workflows', 'agents', 'planner.md'), 'utf8'), 'charts');
  });
  test('named and found elsewhere, in the library, it is removed, and the approver is told who names it', async () => {
    const tree = factory('elsewhere');
    const library = path.join(ROOT, 'workflows', 'skills', 'charts', 'SKILL.md');
    fs.mkdirSync(path.dirname(library), { recursive: true });
    fs.writeFileSync(library, TREE['workflows/skills/charts/SKILL.md'] ?? '');
    const done = await applied('elsewhere', [await at('elsewhere', 'Skill', 'charts')]);
    assert.include(done.status.changes[0]?.warnings?.join(), 'agent planner');
    assert.equal(fs.existsSync(path.join(tree, 'workflows', 'skills', 'charts')), false);
    fs.rmSync(path.dirname(library), { recursive: true });
  });
  test('a skill of the home is removed there, and its undo puts it back in the home', async () => {
    const tree = factory('homeskill');
    const file = path.join(tree, 'home', '.claude', 'skills', 'board', 'SKILL.md');
    const done = await applied('homeskill', [await at('homeskill', 'Skill', 'board')]);
    assert.equal(fs.existsSync(path.dirname(file)), false);
    assert.equal(done.status.changes[0]?.warnings, undefined, 'the list held no choice of it');
    const undo = await run(undoProgram(OWNER, 'homeskill', done.metadata.name, PLACE));
    await run(approveProgram(OWNER, 'homeskill', undo.metadata.name, PLACE));
    assert.include(fs.readFileSync(file, 'utf8'), 'Read it first.');
    assert.equal(fs.existsSync(path.join(tree, 'workflows', 'skills', 'board')), false);
  });
});
