/**
 * Proposals on a scratch store, over a templated factory whose tree is rendered by hand: an agent proposes a factory's Workflow at the
 * version it read, the person approves, and it is applied into the tree with what it held before; an undo applies that back as a new
 * revision; a Workflow's proposal carries its folder's scripts, written whole and put back by its undo; an Agent's carries its result
 * schema, written beside it; a Skill's carries its folder's other text files, written whole, a picture left. Then one fixture per rule:
 * stale, a run-end proposal and its run, a role binding taken back, an agent's own proposal, a widening, a confirm
 * past the agent's roles, an approval that reaches past them, a Factory read before its rules, its instruction or its status moved, and
 * the Proposal door's own refusals. Kinds
 * and `_tag`s are asserted, never a sentence. The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../place/memory/index.ts';
import { eachTest, runOver } from './placed.ts';
import { objectLines, type ProposedObject, type StatusDetails } from 'objects';
import { runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { proposeProgram, undoProgram } from '../src/propose/propose.verb.ts';
import { approveProgram, declineProgram, proposalGet } from '../src/approval/approve.verb.ts';
import { ProposalLines, proposalsCounted } from '../src/approval/lines.verb.ts';
import { applyProgram } from '../src/apply/apply.verb.ts';
import { objectWritten } from '../src/apply/write.verb.ts';
import { proposalsPass } from '../src/apply/pass.verb.ts';
import { thisProcess } from '../src/daemon/daemon.store.ts';
import { storeKeyspace } from '../src/keyspace/keyspace.store.ts';
import { ProposalDoor } from '../src/proposal/proposal.store.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import {
  clusterRoleBindingPut,
  roleBindingGet,
  roleBindingPut,
  roleBindingRemove,
  roleBindingsList,
  roleGet,
  rolePut,
} from '../src/role/role.verb.ts';
import type { KeptRole } from '../src/role/index.ts';
import { keepSteps, plantFactory, writeStatus } from '../testing.ts';
import { confirmedFile, writeProposed } from '../src/auto/auto.store.ts';
import { POLICY_CONFIRM, policyListOf } from '../src/auto/auto.verb.ts';
import { ruleWords } from '../src/auto/auto.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { FactoryDoor } from '../src/factory/door/factories.store.ts';
import { FactoryName } from '../src/factory/factory.model.ts';
import { FACTORY_WORDS } from '../src/factory/words.verb.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-proposals-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
type Caller = import('../src/caller/caller.ts').ProposalCaller;
type Rule = import('../src/auto/auto.ts').ProposalPolicyRule;

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const e = () => engineOf(engine().layer);
const PLACE = { home: ROOT, repo: ROOT };

/** A program run over this test's engine, place and store. */
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(e(), program) satisfies Promise<A>;

/** The refusal a program fails with: `_tag`, `exitCode` and, for `Forbidden`, its reason, the first cause of its `details`. */
const refusalOf = async (program: Effect.Effect<unknown, unknown, any>) => {
  const err = (await run(Effect.flip(program))) as {
    _tag: string;
    exitCode?: number;
    reason?: string;
    details?: StatusDetails;
  };
  return {
    _tag: err._tag,
    exitCode: err.exitCode,
    details: err.details,
    reason: err.reason ?? err.details?.causes?.[0]?.reason,
  };
};

const STEP = '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n';

/**
 * A factory `name` made from a template, its tree rendered: one workflow `dev` with a step `plan`, and an agent `implementer` beside it.
 */
function factory(name: string) {
  const repo = scratch(`wf-proposals-repo-${name}-`);
  const factories = path.join(ROOT, 'factories');
  fs.mkdirSync(factories, { recursive: true });
  plantFactory(
    ROOT,
    name,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(factories, name, 'tree');
  fs.mkdirSync(path.join(tree, 'workflows', 'dev'), { recursive: true });
  fs.mkdirSync(path.join(tree, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), STEP);
  fs.writeFileSync(
    path.join(tree, 'workflows', 'agents', 'implementer.md'),
    '---\nrole: Architect\nallowedTools: Read\n---\nDesign the change.\n',
  );
  return tree;
}

/** The run `id`'s record, started in `factoryName`, planted through the Run door: a proposal's run need only be there. */
const plantRun = (id: string, factoryName: string) =>
  run(
    Effect.flatMap(RunDoor, (d) =>
      d.runs.create({
        id,
        workspace: ROOT,
        brief: `The brief of ${id}`,
        createdAt: '2026-11-01T08:00:00.000Z',
        workflowDir: path.join(ROOT, 'no-such-workflow'),
        place: { kind: 'folder' },
        stepsFiles: keepSteps(ROOT, [{ name: 'design', kind: 'step' as const, after: [], body: 'Design it.' }]),
        steps: {},
        factory: factoryName,
      } as never),
    ),
  );

/** The text of the plan step in `tree`. */
const planIn = (tree: string) => fs.readFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), 'utf8');

/** A caller as `sessionCaller` answers a live token: what the api hands the programs as it is, with no mapping. */
type FromToken = Exclude<import('../src/token/caller.verb.ts').CallerOf, { kind: 'refused' }>;

/** An agent's session of `agent` in `factory`, a run's step where `run` is given, as `sessionCaller` answers its token. */
const agentOf = (agent: string, factoryName: string, runId?: string) => {
  const answered: FromToken = {
    kind: 'agent',
    agent,
    holds: 'agent',
    factory: factoryName,
    run: runId ?? null,
    workflow: null,
    step: runId === undefined ? null : 'design',
    asks: false,
  };
  return answered satisfies Caller;
};

/** The `dev` workflow of `factory` as it is, its plan step's body replaced by `body`, at the version it was read. */
async function devChanged(factoryName: string, body: string) {
  const now = await run(currentOf(PLACE, factoryName, 'Workflow', 'dev'));
  const spec = now.spec as { nodes: { name: string; keys: Record<string, unknown>; body: string }[] };
  return {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
    spec: { ...spec, nodes: spec.nodes.map((s) => (s.name === 'plan' ? { ...s, body } : s)) },
  } satisfies ProposedObject;
}

/** A Role of `factory` for `agent`, written by the person and bound to it: the approval of proposals, and `resources` with `verbs`. */
const bound = async (factoryName: string, agent: string, resources: string[], verbs: ('create' | 'update' | 'delete')[]) => {
  await run(
    rolePut(OWNER, factoryName, `${agent}-approves`, {
      rules: [
        { resources: ['proposals/approve'], resourceNames: [], verbs: ['create'] },
        { resources, resourceNames: [], verbs },
      ],
    }),
  );
  await run(
    roleBindingPut(OWNER, factoryName, `${agent}-approves`, {
      roleRef: { kind: 'Role', name: `${agent}-approves` },
      subjects: [{ kind: 'Agent', name: agent }],
    }),
  );
};

/** `agent`'s proposal rule over `factory`, proposed and confirmed as the person reads it. */
async function ruleConfirmed(agent: string, rule: Omit<Rule, 'answer' | 'id'>) {
  const full: Rule = { id: `take-${rule.factory}`, answer: 'approve-proposal', ...rule };
  writeProposed(ROOT, agent, { at: new Date().toISOString(), rules: [full], guidance: [], digest: null });
  await run(POLICY_CONFIRM.handler({ name: agent, id: full.id, words: ruleWords(full) }));
}

describe('the proposal story: an agent proposes, the person approves, it is applied as a new revision, and undone by proposing it back', () => {
  let tree!: string;
  let was!: string;
  let proposed!: Effect.Success<ReturnType<typeof proposeProgram>>;
  let applied!: Effect.Success<ReturnType<typeof approveProgram>>;
  beforeAll(async () => {
    tree = factory('story');
    was = planIn(tree);
    proposed = await run(
      proposeProgram(
        agentOf('implementer', 'story'),
        'story',
        { title: 'A change', objects: [await devChanged('story', 'Plan it twice.\n')] },
        PLACE,
      ),
    );
  });
  test('proposed: waiting, named from its title, proposed by the caller, its change an update of workflows/dev', () => {
    assert.equal(proposed.status.phase, 'waiting');
    assert.match(proposed.metadata.name, /^a-change-[a-z0-9]{4}$/);
    assert.deepEqual(proposed.status.proposedBy, { agent: 'implementer' });
    assert.deepEqual(
      proposed.status.changes.map(({ resource, name, verb }) => [resource, name, verb]),
      [['workflows', 'dev', 'update']],
    );
    assert.equal(planIn(tree), was, 'nothing is written while it waits');
  });
  test('approved by the person: applied at once, the tree written, a revision named, and what the workflow held before kept', async () => {
    applied = await run(approveProgram(OWNER, 'story', proposed.metadata.name, PLACE));
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal(applied.status.approvedBy?.by, 'person');
    assert.match(planIn(tree), /Plan it twice\./);
    assert.equal(applied.status.revisions?.length, 1);
    assert.match(applied.status.revisions?.[0] ?? '', /^workflows\/dev#\d+$/);
    const before = applied.status.before?.[0]?.spec as { nodes: { name: string; body: string }[] };
    assert.equal(before.nodes.find((s) => s.name === 'plan')?.body.trim(), 'Plan the change.');
  });
  test('undone: a new proposal of the workflow as it stood, approved and applied, the tree back as it was', async () => {
    const undo = await run(undoProgram(OWNER, 'story', applied.metadata.name, PLACE));
    assert.equal(undo.status.phase, 'waiting');
    assert.equal(undo.spec.title, `Undo ${applied.metadata.name}`);
    assert.notEqual(undo.metadata.name, applied.metadata.name);
    const back = await run(approveProgram(OWNER, 'story', undo.metadata.name, PLACE));
    assert.equal(back.status.phase, 'applied');
    assert.equal(planIn(tree), was);
  });
  test('REFUSED: a proposal with a body and no title, or a title of two lines or past 120 characters, is Invalid, and the message names the title', async () => {
    const objects = [await devChanged('story', 'Again.\n')];
    for (const spec of [
      { objects, body: 'Why.' },
      { objects, title: 'a\nb' },
      { objects, title: 'x'.repeat(121) },
    ]) {
      const refused = await refusalOf(proposeProgram(OWNER, 'story', spec, PLACE));
      assert.equal(refused._tag, 'Invalid');
      assert.deepEqual(refused.details, { kind: 'Proposal', causes: [{ reason: 'FieldValueInvalid', field: 'spec' }] });
    }
  });
  test('REFUSED: an undo of what was not applied (Conflict), a decline of what is applied (Conflict)', async () => {
    const waiting = await run(
      proposeProgram(OWNER, 'story', { title: 'A change', objects: [await devChanged('story', 'Again.\n')] }, PLACE),
    );
    const notApplied = await refusalOf(undoProgram(OWNER, 'story', waiting.metadata.name, PLACE));
    assert.equal(notApplied._tag, 'Conflict');
    assert.deepEqual(notApplied.details, {
      kind: 'Proposal',
      name: waiting.metadata.name,
      causes: [{ reason: 'FieldValueInvalid', field: 'status.phase' }],
    });
    assert.equal((await refusalOf(declineProgram(OWNER, 'story', applied.metadata.name)))._tag, 'Conflict');
    const declined = await run(declineProgram(OWNER, 'story', waiting.metadata.name));
    assert.equal(declined.status.phase, 'declined');
    assert.equal(declined.status.declinedBy?.user, 'owner');
    assert.match(declined.status.declinedBy?.at ?? '', /^\d{4}-\d\d-\d\dT/);
    assert.ok(declined.status.declinedBy !== undefined && !('message' in declined.status.declinedBy));
  });
  test('a decline with words keeps them, trimmed, beside who declined and when', async () => {
    const waiting = await run(
      proposeProgram(OWNER, 'story', { title: 'A change', objects: [await devChanged('story', 'Again.\n')] }, PLACE),
    );
    const declined = await run(declineProgram(OWNER, 'story', waiting.metadata.name, '  Not now.\nAsk again.\n '));
    const { at, ...said } = declined.status.declinedBy ?? {};
    assert.deepEqual(said, { user: 'owner', message: 'Not now.\nAsk again.' });
    assert.ok(at);
  });
});

test('approving one proposal reads that one: with the objects of the other nineteen gone, it applies', async () => {
  const tree = factory('many');
  const names: string[] = [];
  for (let at = 0; at < 20; at += 1) {
    const p = await run(
      proposeProgram(
        agentOf('implementer', 'many'),
        'many',
        { title: 'A change', objects: [await devChanged('many', `Body ${at}.\n`)] },
        PLACE,
      ),
    );
    names.push(p.metadata.name);
  }
  const last = names[19] ?? '';
  const keyspace = await Effect.runPromise(storeKeyspace(ROOT));
  const others = await Effect.runPromise(
    keyspace.rows.all<{ readonly objects_file: string }>("SELECT objects_file FROM proposals WHERE namespace = 'many' AND name != ?", [
      last,
    ]),
  );
  assert.equal(others.length, 19);
  for (const row of others) fs.rmSync(path.join(ROOT, 'files', 'many', row.objects_file));
  const applied = await run(approveProgram(OWNER, 'many', last, PLACE));
  assert.equal(applied.status.phase, 'applied', applied.status.message);
  assert.match(planIn(tree), /Body 19\./);
});

test('REFUSED stale: the workflow written between propose and approve leaves the proposal stale and the tree as the other write left it', async () => {
  const tree = factory('stale');
  const proposed = await run(
    proposeProgram(agentOf('implementer', 'stale'), 'stale', { title: 'A change', objects: [await devChanged('stale', 'Mine.\n')] }, PLACE),
  );
  fs.writeFileSync(
    path.join(tree, 'workflows', 'dev', 'plan.md'),
    '---\nkind: step\nplace: folder\nbudget: 5\n---\nSomeone else wrote this.\n',
  );
  const after = await run(approveProgram(OWNER, 'stale', proposed.metadata.name, PLACE));
  assert.equal(after.status.phase, 'stale');
  assert.match(planIn(tree), /Someone else wrote this\./);
  assert.equal((await refusalOf(approveProgram(OWNER, 'stale', proposed.metadata.name, PLACE))).reason, 'NotWaiting');
});

/** A file of the `dev` workflow of `tree`, by its name, or undefined where it is not there. */
const devFile = (tree: string, name: string) => {
  try {
    return fs.readFileSync(path.join(tree, 'workflows', 'dev', name), 'utf8') satisfies string | undefined;
  } catch {
    return undefined satisfies string | undefined;
  }
};

/** The `dev` workflow of `factory` as it is, its other files replaced by `files`, at the version it was read. */
async function devFiles(factoryName: string, files: { path: string; text: string }[]) {
  const now = await run(currentOf(PLACE, factoryName, 'Workflow', 'dev'));
  return {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
    spec: { ...(now.spec as object), files },
  } satisfies ProposedObject;
}

describe("a Workflow proposal carries its folder's scripts: applied whole, undone back, and stale once a script moved after the read", () => {
  let tree!: string;
  let picture!: Uint8Array<ArrayBuffer>;
  let proposed!: Effect.Success<ReturnType<typeof proposeProgram>>;
  let applied!: Effect.Success<ReturnType<typeof approveProgram>>;
  beforeAll(async () => {
    tree = factory('scripts');
    picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1]);
    fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'check.ts'), 'process.exit(0);\n');
    fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'old.ts'), 'export {};\n');
    fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'logo.png'), picture);
    proposed = await run(
      proposeProgram(
        OWNER,
        'scripts',
        { title: 'A change', objects: [await devFiles('scripts', [{ path: 'check.ts', text: 'process.exit(1);\n' }])] },
        PLACE,
      ),
    );
    applied = await run(approveProgram(OWNER, 'scripts', proposed.metadata.name, PLACE));
  });
  test("applied: the tree's script holds the proposal's text, one the spec leaves out is gone, a picture is left", () => {
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal(devFile(tree, 'check.ts'), 'process.exit(1);\n');
    assert.equal(devFile(tree, 'old.ts'), undefined);
    assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(tree, 'workflows', 'dev', 'logo.png'))), picture);
  });
  test('before holds the old files, and the undo puts them back', async () => {
    const before = applied.status.before?.[0]?.spec as { files?: { path: string; text: string }[] };
    assert.deepEqual(before.files, [
      { path: 'check.ts', text: 'process.exit(0);\n' },
      { path: 'old.ts', text: 'export {};\n' },
    ]);
    const undo = await run(undoProgram(OWNER, 'scripts', applied.metadata.name, PLACE));
    const back = await run(approveProgram(OWNER, 'scripts', undo.metadata.name, PLACE));
    assert.equal(back.status.phase, 'applied', back.status.message);
    assert.equal(devFile(tree, 'check.ts'), 'process.exit(0);\n');
    assert.equal(devFile(tree, 'old.ts'), 'export {};\n');
  });
  test('REFUSED stale: a script edited after the read leaves the proposal stale at approval, and is refused Conflict at propose', async () => {
    const read = await devFiles('scripts', [{ path: 'check.ts', text: 'process.exit(2);\n' }]);
    const waiting = await run(proposeProgram(OWNER, 'scripts', { title: 'A change', objects: [read] }, PLACE));
    fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'check.ts'), 'process.exit(3);\n');
    const after = await run(approveProgram(OWNER, 'scripts', waiting.metadata.name, PLACE));
    assert.equal(after.status.phase, 'stale');
    assert.equal(devFile(tree, 'check.ts'), 'process.exit(3);\n');
    assert.equal((await refusalOf(proposeProgram(OWNER, 'scripts', { title: 'A change', objects: [read] }, PLACE)))._tag, 'Conflict');
  });
});

/** A result schema strict enough for every harness: one field, required, nothing else. */
const GRADES = JSON.stringify({
  type: 'object',
  properties: { grade: { type: 'string' } },
  required: ['grade'],
  additionalProperties: false,
});

test('an Agent proposal carries its result schema: accepted, applied with the schema written beside it, and read back in its spec', async () => {
  const tree = factory('graded');
  const output = { file: 'grader.schema.json', text: GRADES };
  const object: ProposedObject = {
    kind: 'Agent',
    metadata: { name: 'grader' },
    spec: { keys: { output: output.file }, output, instructions: 'Grade the change.\n' },
  };
  const proposed = await run(proposeProgram(OWNER, 'graded', { title: 'A change', objects: [object] }, PLACE));
  assert.equal(proposed.status.phase, 'waiting');
  const applied = await run(approveProgram(OWNER, 'graded', proposed.metadata.name, PLACE));
  assert.equal(applied.status.phase, 'applied', applied.status.message);
  assert.equal(fs.readFileSync(path.join(tree, 'workflows', 'agents', output.file), 'utf8'), GRADES);
  const now = await run(currentOf(PLACE, 'graded', 'Agent', 'grader'));
  assert.deepEqual((now.spec as { output?: unknown }).output, output);
  const plain = await run(currentOf(PLACE, 'graded', 'Agent', 'implementer'));
  assert.equal('output' in (plain.spec as object), false, 'an agent with no output: line carries none');
});

test('the undo of a proposal that made an Agent removes it: a delete at the version served now, and its approval leaves none served', async () => {
  factory('made');
  const object: ProposedObject = { kind: 'Agent', metadata: { name: 'grader' }, spec: { keys: {}, instructions: 'Grade the change.\n' } };
  const proposed = await run(proposeProgram(OWNER, 'made', { title: 'A change', objects: [object] }, PLACE));
  assert.equal((await run(approveProgram(OWNER, 'made', proposed.metadata.name, PLACE))).status.phase, 'applied');
  const now = await run(currentOf(PLACE, 'made', 'Agent', 'grader'));
  const undo = await run(undoProgram(OWNER, 'made', proposed.metadata.name, PLACE, { title: 'Take it out', body: 'Why.' }));
  assert.deepEqual(
    undo.spec.objects.map((o) => ({ kind: o.kind, name: o.metadata.name, version: o.metadata.resourceVersion, verb: o.verb })),
    [{ kind: 'Agent', name: 'grader', version: now.version ?? undefined, verb: 'delete' }],
  );
  assert.equal(undo.spec.title, 'Take it out');
  assert.equal(undo.spec.body, 'Why.');
  assert.equal((await run(approveProgram(OWNER, 'made', undo.metadata.name, PLACE))).status.phase, 'applied');
  assert.equal((await run(currentOf(PLACE, 'made', 'Agent', 'grader'))).version, null);
});

test("an Agent's `overridable:` line is served in its spec and written by a proposal, null takes it out, and an unread key is refused", async () => {
  const tree = factory('offered');
  const file = path.join(tree, 'workflows', 'agents', 'implementer.md');
  const read = await run(currentOf(PLACE, 'offered', 'Agent', 'implementer'));
  assert.equal((read.spec as { overridable?: unknown }).overridable, null, 'no line, served as none');
  const offering = (now: typeof read, overridable: string | null) =>
    ({
      kind: 'Agent',
      metadata: { name: 'implementer', resourceVersion: now.version ?? undefined },
      spec: { ...(now.spec as object), overridable },
    }) satisfies ProposedObject;

  const offered = await run(proposeProgram(OWNER, 'offered', { title: 'A change', objects: [offering(read, 'output, fence')] }, PLACE));
  assert.equal((await run(approveProgram(OWNER, 'offered', offered.metadata.name, PLACE))).status.phase, 'applied');
  assert.match(fs.readFileSync(file, 'utf8'), /^overridable: output, fence$/m);
  const now = await run(currentOf(PLACE, 'offered', 'Agent', 'implementer'));
  assert.equal((now.spec as { overridable?: unknown }).overridable, 'output, fence');

  const kept = await run(currentOf(PLACE, 'offered', 'Agent', 'implementer'));
  const without = Object.fromEntries(Object.entries(kept.spec as object).filter(([key]) => key !== 'overridable'));
  const instructed: ProposedObject = {
    kind: 'Agent',
    metadata: { name: 'implementer', resourceVersion: kept.version ?? undefined },
    spec: { ...without, instructions: 'Design it well.\n' },
  };
  const left = await run(proposeProgram(OWNER, 'offered', { title: 'A change', objects: [instructed] }, PLACE));
  assert.equal((await run(approveProgram(OWNER, 'offered', left.metadata.name, PLACE))).status.phase, 'applied');
  assert.match(fs.readFileSync(file, 'utf8'), /^overridable: output, fence$/m, 'a spec that leaves it out keeps the line');

  const undone = await run(undoProgram(OWNER, 'offered', offered.metadata.name, PLACE));
  assert.equal((await run(approveProgram(OWNER, 'offered', undone.metadata.name, PLACE))).status.phase, 'applied');
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /^overridable:/m, 'the undo puts back no line, as it was');

  const misspelt: ProposedObject = {
    kind: 'Agent',
    metadata: {
      name: 'implementer',
      resourceVersion: (await run(currentOf(PLACE, 'offered', 'Agent', 'implementer'))).version ?? undefined,
    },
    spec: { overrideable: 'output' },
  };
  const refused = await refusalOf(proposeProgram(OWNER, 'offered', { title: 'A change', objects: [misspelt] }, PLACE));
  assert.equal(refused._tag, 'Invalid');
  assert.deepEqual(refused.details, {
    kind: 'Proposal',
    causes: [{ reason: 'FieldValueInvalid', field: 'spec.objects[Agent/implementer]' }],
  });
});

/** A file of the skill `tidy` of `tree`, by its path in it, or undefined where it is not there. */
const tidyFile = (tree: string, file: string) => {
  try {
    return fs.readFileSync(path.join(tree, 'workflows', 'skills', 'tidy', file), 'utf8') satisfies string | undefined;
  } catch {
    return undefined satisfies string | undefined;
  }
};

describe("a Skill proposal carries its folder's other text files: read at any depth, applied whole, a picture left, and undone back", () => {
  let tree!: string;
  let dir!: string;
  let picture!: Uint8Array<ArrayBuffer>;
  let now!: import('../src/propose/current.verb.ts').Current;
  let object!: ProposedObject;
  let applied!: Effect.Success<ReturnType<typeof approveProgram>>;
  beforeAll(async () => {
    tree = factory('skilled');
    dir = path.join(tree, 'workflows', 'skills', 'tidy');
    picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1]);
    fs.mkdirSync(path.join(dir, 'notes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'SKILL.md'), '---\nname: tidy\ndescription: Tidy a change.\n---\nTidy it.\n');
    fs.writeFileSync(path.join(dir, 'notes', 'old.md'), 'Old.\n');
    fs.writeFileSync(path.join(dir, 'run.sh'), 'echo one\n');
    fs.writeFileSync(path.join(dir, 'logo.png'), picture);
    now = await run(currentOf(PLACE, 'skilled', 'Skill', 'tidy'));
  });
  test('read: its other text files by their path, sorted, the picture not among them', () => {
    assert.deepEqual((now.spec as { files?: unknown }).files, [
      { path: 'notes/old.md', text: 'Old.\n' },
      { path: 'run.sh', text: 'echo one\n' },
    ]);
  });
  const files = [
    { path: 'ref/new.md', text: 'New.\n' },
    { path: 'run.sh', text: 'echo two\n' },
  ];
  test('applied: the given written, one left out gone, the picture as it was', async () => {
    object = {
      kind: 'Skill',
      metadata: { name: 'tidy', resourceVersion: now.version ?? undefined },
      spec: { ...(now.spec as object), files },
    };
    applied = await run(
      approveProgram(
        OWNER,
        'skilled',
        (await run(proposeProgram(OWNER, 'skilled', { title: 'A change', objects: [object] }, PLACE))).metadata.name,
        PLACE,
      ),
    );
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal(tidyFile(tree, 'ref/new.md'), 'New.\n');
    assert.equal(tidyFile(tree, 'run.sh'), 'echo two\n');
    assert.equal(tidyFile(tree, 'notes/old.md'), undefined);
    assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(dir, 'logo.png'))), picture);
  });
  test('undone: the files as they stood', async () => {
    const undo = await run(undoProgram(OWNER, 'skilled', applied.metadata.name, PLACE));
    const back = await run(approveProgram(OWNER, 'skilled', undo.metadata.name, PLACE));
    assert.equal(back.status.phase, 'applied', back.status.message);
    assert.equal(tidyFile(tree, 'notes/old.md'), 'Old.\n');
    assert.equal(tidyFile(tree, 'run.sh'), 'echo one\n');
    assert.equal(tidyFile(tree, 'ref/new.md'), undefined);
  });
  test('REFUSED at propose: a file at a path that climbs out of the skill, Invalid', async () => {
    const read = await run(currentOf(PLACE, 'skilled', 'Skill', 'tidy'));
    const out: ProposedObject = {
      kind: 'Skill',
      metadata: { name: 'tidy', resourceVersion: read.version ?? undefined },
      spec: { ...(read.spec as object), files: [{ path: '../escape.md', text: 'x' }] },
    };
    assert.equal((await refusalOf(proposeProgram(OWNER, 'skilled', { title: 'A change', objects: [out] }, PLACE)))._tag, 'Invalid');
    assert.equal(fs.existsSync(path.join(tree, 'workflows', 'skills', 'escape.md')), false);
  });
});

describe("a Skill of the factory's home is read, proposed, approved and undone where the home holds it", () => {
  let tree!: string;
  let home!: string;
  let applied!: Effect.Success<ReturnType<typeof approveProgram>>;
  const treeFile = () => path.join(tree, 'workflows', 'skills', 'board', 'SKILL.md');
  const text = (description: string) => `---\nname: board\ndescription: ${description}\n---\nBody.\n`;
  beforeAll(() => {
    tree = factory('homed');
    home = path.join(tree, 'home', '.claude', 'skills', 'board');
    fs.mkdirSync(home, { recursive: true });
    fs.mkdirSync(path.dirname(treeFile()), { recursive: true });
    fs.writeFileSync(path.join(home, 'SKILL.md'), text('Home one.'));
    fs.writeFileSync(treeFile(), text('Tree one.'));
  });
  test("read: the home's spec at a version; update applies in the home, the tree's copy untouched", async () => {
    const now = await run(currentOf(PLACE, 'homed', 'Skill', 'board'));
    assert.notEqual(now.version, null);
    assert.match(JSON.stringify(now.spec), /Home one/);
    const object: ProposedObject = {
      kind: 'Skill',
      metadata: { name: 'board', resourceVersion: now.version ?? undefined },
      spec: { ...(now.spec as object), description: 'Home two.' },
    };
    applied = await run(
      approveProgram(
        OWNER,
        'homed',
        (await run(proposeProgram(OWNER, 'homed', { title: 'A change', objects: [object] }, PLACE))).metadata.name,
        PLACE,
      ),
    );
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.match(fs.readFileSync(path.join(home, 'SKILL.md'), 'utf8'), /Home two\./);
    assert.equal(fs.readFileSync(treeFile(), 'utf8'), text('Tree one.'));
  });
  test('a skill only the home holds is numbered, and a hand edit of it makes a read before it stale, Conflict', async () => {
    const solo = path.join(tree, 'home', '.claude', 'skills', 'solo');
    fs.mkdirSync(solo, { recursive: true });
    fs.writeFileSync(path.join(solo, 'SKILL.md'), text('Solo one.').replace('board', 'solo'));
    const read = await run(currentOf(PLACE, 'homed', 'Skill', 'solo'));
    assert.match(read.version ?? '', /^[1-9]\d*$/);
    fs.appendFileSync(path.join(solo, 'SKILL.md'), 'Edited by hand.\n');
    const object: ProposedObject = {
      kind: 'Skill',
      metadata: { name: 'solo', resourceVersion: read.version ?? undefined },
      spec: { ...(read.spec as object), description: 'Solo two.' },
    };
    const stale = await refusalOf(proposeProgram(OWNER, 'homed', { title: 'A change', objects: [object] }, PLACE));
    assert.equal(stale._tag, 'Conflict');
    const { remedies, ...said } = stale.details ?? {};
    assert.equal(remedies?.length, 1, 'it says the way out');
    assert.deepEqual(said, {
      kind: 'Skill',
      name: 'solo',
      causes: [{ reason: 'FieldValueInvalid', field: 'metadata.resourceVersion' }],
    });
  });
  test("a create of a name the home holds is AlreadyExists, and of a name neither holds lands in the tree's skills", async () => {
    const create = (name: string) =>
      ({
        kind: 'Skill',
        metadata: { name },
        spec: { name, description: 'New one.', body: 'Body.\n' },
      }) satisfies ProposedObject;
    const taken = await refusalOf(proposeProgram(OWNER, 'homed', { title: 'A change', objects: [create('board')] }, PLACE));
    assert.equal(taken._tag, 'AlreadyExists');
    assert.deepEqual(taken.details, {
      kind: 'Skill',
      name: 'board',
      causes: [{ reason: 'FieldValueDuplicate', field: 'metadata.name' }],
    });
    const made = await run(
      approveProgram(
        OWNER,
        'homed',
        (await run(proposeProgram(OWNER, 'homed', { title: 'A change', objects: [create('fresh')] }, PLACE))).metadata.name,
        PLACE,
      ),
    );
    assert.equal(made.status.phase, 'applied', made.status.message);
    assert.ok(fs.existsSync(path.join(tree, 'workflows', 'skills', 'fresh', 'SKILL.md')));
    assert.equal(fs.existsSync(path.join(tree, 'home', '.claude', 'skills', 'fresh')), false);
  });
  test("undone: the home's skill as it stood", async () => {
    const undo = await run(undoProgram(OWNER, 'homed', applied.metadata.name, PLACE));
    const back = await run(approveProgram(OWNER, 'homed', undo.metadata.name, PLACE));
    assert.equal(back.status.phase, 'applied', back.status.message);
    assert.match(fs.readFileSync(path.join(home, 'SKILL.md'), 'utf8'), /Home one\./);
  });
});

/** The Factory `name` read now, proposed with its parts `spec` names over it, at the version it was read. */
async function factoryChanged(name: string, spec: { rules?: string; instruction?: string; workflows?: string[] }) {
  const now = await run(currentOf(PLACE, name, 'Factory', name));
  return { kind: 'Factory', metadata: { name, resourceVersion: now.version ?? undefined }, spec } satisfies ProposedObject;
}

/** The person's rules of the factory `name` written, as `nemia factory words --rules` writes them. */
const personRules = (name: string, words: string) => run(Effect.flatMap(FactoryDoor, (d) => d.rules.write(FactoryName.read(name), words)));

/** The person's instruction of the factory `name` written, as `nemia factory words --instruction` writes it. */
const personInstruction = (name: string, words: string) => run(FACTORY_WORDS.handler({ factory: name, instruction: words }));

/** What the factory `name` keeps of its rules and its instruction, each read off its tree. */
const factoryParts = (tree: string) => ({
  rules: fs.readFileSync(path.join(tree, 'RULES.md'), 'utf8').trim(),
  instruction: fs.readFileSync(path.join(tree, 'NEMIA.md'), 'utf8').trim(),
});

test('a Factory proposal read and approved with nothing moved between applies its rules; one read before the rules moved is refused at filing', async () => {
  const tree = factory('wired');
  const object = await factoryChanged('wired', { rules: 'Ours.' });
  const proposed = await run(proposeProgram(agentOf('implementer', 'wired'), 'wired', { title: 'A change', objects: [object] }, PLACE));
  assert.equal((await run(approveProgram(OWNER, 'wired', proposed.metadata.name, PLACE))).status.phase, 'applied');
  assert.equal(fs.readFileSync(path.join(tree, 'RULES.md'), 'utf8').trim(), 'Ours.');
  const before = await factoryChanged('wired', { rules: 'Theirs.' });
  await personRules('wired', 'The person wrote these.');
  const late = await refusalOf(proposeProgram(agentOf('implementer', 'wired'), 'wired', { title: 'A change', objects: [before] }, PLACE));
  assert.equal(late._tag, 'Conflict');
});

test("REFUSED stale: the rules or the instruction written after the Factory was read leave its proposal stale and the person's words standing", async () => {
  const tree = factory('edited');
  await personRules('edited', 'First rules.');
  await personInstruction('edited', 'First instruction.');
  for (const [part, write] of [
    ['rules', () => personRules('edited', 'The person wrote these.')],
    ['instruction', () => personInstruction('edited', 'The person wrote this.')],
  ] as const) {
    const object = await factoryChanged('edited', { [part]: 'Mine.' });
    const proposed = await run(proposeProgram(agentOf('implementer', 'edited'), 'edited', { title: 'A change', objects: [object] }, PLACE));
    const was = factoryParts(tree);
    await write();
    const written = factoryParts(tree);
    assert.notDeepEqual(written, was, part);
    const after = await run(approveProgram(OWNER, 'edited', proposed.metadata.name, PLACE));
    assert.equal(after.status.phase, 'stale', part);
    assert.deepEqual(factoryParts(tree), written, `the person's ${part} stands`);
  }
});

test("a status move alone leaves a Factory proposal fresh: its version is its generation's, spec, rules and instruction, never the status", async () => {
  factory('moving');
  const object = await factoryChanged('moving', { rules: 'Mine.' });
  const proposed = await run(proposeProgram(agentOf('implementer', 'moving'), 'moving', { title: 'A change', objects: [object] }, PLACE));
  writeStatus(ROOT, 'moving', {
    version: '0.1.0',
    digest: null,
    params: {},
    conditions: [{ type: 'Applied', status: 'True', reason: 'Rendered', message: 'ok', lastTransitionTime: '2026-11-09T00:00:00.000Z' }],
    observedGeneration: 1,
  });
  assert.equal((await run(approveProgram(OWNER, 'moving', proposed.metadata.name, PLACE))).status.phase, 'applied');
});

test('REFUSED as it is filed: a workflow the Workflow door refuses is Invalid at once, no proposal filed and the tree as it was', async () => {
  const tree = factory('failing');
  const was = planIn(tree);
  const object = await devChanged('failing', 'x\n');
  const spec = object.spec;
  const placeless = { ...object, spec: { ...spec, nodes: spec.nodes.map((st) => ({ ...st, keys: { budget: 5 } })) } };
  assert.equal((await refusalOf(proposeProgram(OWNER, 'failing', { title: 'A change', objects: [placeless] }, PLACE)))._tag, 'Invalid');
  assert.deepEqual(await run(Effect.flatMap(ProposalDoor, (d) => d.proposals.list('failing'))), []);
  assert.equal(planIn(tree), was);
});

/** A view of the agent `surveyor` that draws `field` of its closeout. */
const VIEW = (field: string) => ({
  file: 'surveyor.view.json',
  text: JSON.stringify({
    root: 'all',
    elements: {
      all: { type: 'Stack', props: {}, children: ['words'] },
      words: { type: 'Prose', props: { text: { $state: `/output/${field}` } }, children: [] },
    },
  }),
});

/** The schema of the report `surveyor` hands on. */
const SCHEMA = {
  type: 'object',
  properties: { report: { type: 'string', description: 'The report.' } },
  required: ['report'],
  additionalProperties: false,
};

/** A new agent `surveyor` that hands on a report, its closeout drawn by a view of `field`, its schema's text `schema`. */
const surveyor = (field = 'report', schema = JSON.stringify(SCHEMA)) =>
  ({
    kind: 'Agent',
    metadata: { name: 'surveyor' },
    spec: {
      role: 'Surveyor',
      instructions: 'Survey the place.\n',
      keys: { allowedTools: 'Read', output: 'surveyor.schema.json', view: 'surveyor.view.json' },
      output: { file: 'surveyor.schema.json', text: schema },
      view: VIEW(field),
    },
  }) satisfies ProposedObject;

/** A new workflow `survey` of one step, given `keys` over a step that names `surveyor`. */
const survey = (keys: Record<string, unknown> = {}) =>
  ({
    kind: 'Workflow',
    metadata: { name: 'survey' },
    spec: {
      description: 'Survey.',
      nodes: [{ name: 'look', keys: { kind: 'step', place: 'folder', agent: 'surveyor', ...keys }, body: 'Look.\n' }],
    },
  }) satisfies ProposedObject;

test('attaching a workflow of the store whose step and check name a Secret says each key as a line', async () => {
  factory('attaching');
  const dir = path.join(ROOT, 'workflows', 'print');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: Prints.\n---\n');
  const env = (as: string) => `env: { ${as}: { valueFrom: { secretKeyRef: { name: github, key: read } } } }`;
  const checks = `checks:\n  - name: lint\n    run: npm test\n    ${env('LINT')}`;
  fs.writeFileSync(path.join(dir, 'draw.md'), `---\nkind: step\nplace: folder\n${env('READ')}\n${checks}\n---\nDraw.\n`);
  const object = await factoryChanged('attaching', { workflows: ['dev', 'print'] });
  const { status } = await run(proposeProgram(OWNER, 'attaching', { title: 'Attach print', objects: [object] }, PLACE));
  fs.rmSync(dir, { recursive: true });
  assert.deepEqual(
    status.changes[0]?.widenedBy?.filter((line) => line.includes('secret')),
    ['print/draw: secret github/read as READ', 'print/draw: check lint: secret github/read as LINT'],
  );
});

/** The proposal of `objects` in the factory `name`, by the person; judged alone where `dryRun`. */
const proposing = (name: string, objects: readonly ProposedObject[], dryRun = false) =>
  proposeProgram(OWNER, name, { title: 'A step', objects }, PLACE, dryRun);

/** The proposals `name` holds. */
const filedIn = (name: string) => run(Effect.flatMap(ProposalDoor, (d) => d.proposals.list(name)));

describe('an Agent is judged as it is proposed, and a Workflow against the agents proposed before it', () => {
  test('proposed together, the agent then the workflow that names it, they are filed and applied', async () => {
    const tree = factory('built');
    const attach = {
      kind: 'Factory',
      metadata: { name: 'built', resourceVersion: (await run(currentOf(PLACE, 'built', 'Factory', 'built'))).version ?? undefined },
      verb: 'update',
      spec: { workflows: ['dev', 'survey'] },
    } satisfies ProposedObject;
    const proposed = await run(proposing('built', [surveyor(), survey(), attach]));
    assert.equal(fs.existsSync(path.join(tree, 'workflows', 'agents', 'surveyor.md')), false, 'filing writes nothing in the tree');
    const applied = await run(approveProgram(OWNER, 'built', proposed.metadata.name, PLACE));
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.ok(fs.existsSync(path.join(tree, 'workflows', 'survey', 'look.md')));
  });

  test("REFUSED: an agent its write would refuse, by a dry run too, the cause on the agent's key and nothing filed", async () => {
    factory('unfit');
    for (const [object, field] of [
      [surveyor('nothing'), 'view'],
      [surveyor('report', '{ no schema'), 'output'],
    ] as const)
      for (const dryRun of [true, false]) {
        const refused = await refusalOf(proposing('unfit', [object, survey()], dryRun));
        assert.deepEqual(
          [refused._tag, refused.details?.kind, refused.details?.name, refused.details?.causes?.[0]?.field],
          ['Invalid', 'Agent', 'surveyor', field],
        );
      }
    assert.deepEqual(await filedIn('unfit'), []);
  });

  test('REFUSED: a workflow its agent as proposed does not allow, or that comes before it, or that names an agent removed before it', async () => {
    const tree = factory('unallowed');
    const now = await run(currentOf(PLACE, 'unallowed', 'Agent', 'implementer'));
    const gone = {
      kind: 'Agent',
      metadata: { name: 'implementer', resourceVersion: now.version ?? undefined },
      verb: 'delete',
    } satisfies ProposedObject;
    for (const [objects, field, why] of [
      [[surveyor(), survey({ allowedTools: ['Read', 'Write'] })], 'steps[look].allowedTools', 'a step wider than its agent'],
      [[survey(), surveyor()], 'steps[look].agent', 'the apply writes the workflow first, where the agent is not there'],
      [[gone, survey({ agent: 'implementer' })], 'steps[look].agent', 'the agent is removed first'],
    ] as const) {
      const refused = await refusalOf(proposing('unallowed', objects));
      assert.deepEqual(
        [refused._tag, refused.details?.kind, refused.details?.name, refused.details?.causes?.[0]?.field],
        ['Invalid', 'Workflow', 'survey', field],
        why,
      );
    }
    assert.deepEqual(await filedIn('unallowed'), []);
    assert.ok(fs.existsSync(path.join(tree, 'workflows', 'agents', 'implementer.md')));
  });

  test('REFUSED: an agent removed while a step names it, by a dry run too; removed after the workflow that lets it go, it is filed and applied', async () => {
    const tree = factory('letgo');
    const plan = path.join(tree, 'workflows', 'dev', 'plan.md');
    fs.writeFileSync(plan, STEP.replace('kind: step\n', 'kind: step\nagent: implementer\n'));
    const read = await run(currentOf(PLACE, 'letgo', 'Agent', 'implementer'));
    const gone = {
      kind: 'Agent',
      metadata: { name: 'implementer', resourceVersion: read.version ?? undefined },
      verb: 'delete',
    } satisfies ProposedObject;
    const dev = await devChanged('letgo', 'Plan.\n');
    const freed = { ...dev, spec: { ...dev.spec, nodes: [{ name: 'plan', file: STEP }] } } satisfies ProposedObject;
    const removed = { kind: 'Workflow', metadata: dev.metadata, verb: 'delete' } satisfies ProposedObject;
    for (const objects of [[gone], [gone, freed], [dev, gone]])
      for (const dryRun of [true, false]) {
        const refused = await refusalOf(proposing('letgo', objects, dryRun));
        assert.deepEqual(
          [refused._tag, refused.details?.kind, refused.details?.name, refused.details?.users],
          ['Conflict', 'Agent', 'implementer', ['dev/plan']],
        );
      }
    assert.deepEqual(await filedIn('letgo'), []);
    await run(proposing('letgo', [removed, gone], true));
    const proposed = await run(proposing('letgo', [freed, gone]));
    const applied = await run(approveProgram(OWNER, 'letgo', proposed.metadata.name, PLACE));
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal(fs.existsSync(path.join(tree, 'workflows', 'agents', 'implementer.md')), false);
  });

  test("while the factory holds an upgrade's resolutions a workflow beside an agent is left to the apply, and the agent is judged", async () => {
    factory('resolves');
    fs.writeFileSync(path.join(ROOT, 'factories', 'resolves', 'resolutions.json'), JSON.stringify({ to: '0.2.0', choices: {} }));
    const upgraded = survey({ agent: 'brought-by-the-upgrade' });
    assert.equal((await run(proposing('resolves', [surveyor(), upgraded]))).status.phase, 'waiting');
    assert.equal((await refusalOf(proposing('resolves', [surveyor('nothing'), upgraded]))).details?.causes?.[0]?.field, 'view');
  });

  test('an undo files, though what it puts back would be refused as a change', async () => {
    const tree = factory('undone');
    const agents = path.join(tree, 'workflows', 'agents');
    const held = '---\nrole: Surveyor\noutput: surveyor.schema.json\nview: surveyor.view.json\n---\nSurvey.\n';
    fs.writeFileSync(path.join(agents, 'surveyor.md'), held);
    fs.writeFileSync(path.join(agents, 'surveyor.schema.json'), JSON.stringify(SCHEMA));
    fs.writeFileSync(path.join(agents, 'surveyor.view.json'), VIEW('nothing').text);
    const now = await run(currentOf(PLACE, 'undone', 'Agent', 'surveyor'));
    const mended = { ...surveyor(), metadata: { name: 'surveyor', resourceVersion: now.version ?? undefined } };
    const proposed = await run(proposing('undone', [mended, survey()]));
    const applied = await run(approveProgram(OWNER, 'undone', proposed.metadata.name, PLACE));
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal((await run(undoProgram(OWNER, 'undone', proposed.metadata.name, PLACE))).status.phase, 'waiting');
  });
});

test('a run-end proposal stays approved while its run goes or sits failed, applies on the pass after it succeeds, and is dropped once its run is called off', async () => {
  const tree = factory('runend');
  await plantRun('r1', 'runend');
  const make = async (body: string) =>
    run(
      proposeProgram(
        agentOf('implementer', 'runend', 'r1'),
        'runend',
        { title: 'A change', objects: [await devChanged('runend', body)], applyAt: 'run-end' },
        PLACE,
      ),
    );
  const p = await make('At the end.\n');
  assert.deepEqual(p.status.proposedBy, { agent: 'implementer', run: 'r1', step: 'design' });
  const approved = await run(approveProgram(OWNER, 'runend', p.metadata.name, PLACE));
  assert.equal(approved.status.phase, 'approved', 'its run is read on a pass, not at approval');
  for (const state of ['running', 'waiting', 'failed', undefined] as const) {
    assert.deepEqual(await run(proposalsPass(PLACE, () => Effect.succeed(state))), [], `${state ?? 'unread'}: nothing moves`);
    assert.equal((await run(proposalGet(OWNER, 'runend', p.metadata.name, PLACE))).status.phase, 'approved');
  }
  assert.doesNotMatch(planIn(tree), /At the end/);
  assert.deepEqual(await run(proposalsPass(PLACE, () => Effect.succeed('succeeded'))), [`runend/${p.metadata.name}`]);
  assert.equal((await run(proposalGet(OWNER, 'runend', p.metadata.name, PLACE))).status.phase, 'applied');
  assert.match(planIn(tree), /At the end\./);

  const q = await make('Never.\n');
  await run(approveProgram(OWNER, 'runend', q.metadata.name, PLACE));
  await run(proposalsPass(PLACE, () => Effect.succeed('cancelled')));
  assert.equal((await run(proposalGet(OWNER, 'runend', q.metadata.name, PLACE))).status.phase, 'dropped');
  assert.doesNotMatch(planIn(tree), /Never/);
});

/** A run-end proposal of one Workflow update of `factoryName`, approved by the person: its name. */
async function approvedRunEnd(factoryName: string, runId: string) {
  await plantRun(runId, factoryName);
  const p = await run(
    proposeProgram(
      agentOf('implementer', factoryName, runId),
      factoryName,
      { title: 'A change', objects: [await devChanged(factoryName, 'Never.\n')], applyAt: 'run-end' },
      PLACE,
    ),
  );
  await run(approveProgram(OWNER, factoryName, p.metadata.name, PLACE));
  return p.metadata.name;
}

test('a decline made while an apply is under way leaves the proposal declined with no object written', async () => {
  const tree = factory('racing');
  const was = planIn(tree);
  const name = await approvedRunEnd('racing', 'r-race');
  const after = await run(
    applyProgram(
      'racing',
      name,
      PLACE,
      () => Effect.flatMap(declineProgram(OWNER, 'racing', name), () => Effect.succeed('succeeded' as const)) as Effect.Effect<'succeeded'>,
    ),
  );
  assert.equal(after?.status.phase, 'declined');
  assert.equal((await run(proposalGet(OWNER, 'racing', name, PLACE))).status.phase, 'declined');
  assert.equal(planIn(tree), was);
});

test('a proposal an apply claimed is refused a decline, and a pass fails the claim whose process ended and leaves one that is held', async () => {
  const tree = factory('claimed');
  const was = planIn(tree);
  const name = await approvedRunEnd('claimed', 'r-claim');
  const read = await run(proposalGet(OWNER, 'claimed', name, PLACE));
  const { phase: _phase, ...status } = read.status;
  const claimed = await run(Effect.flatMap(ProposalDoor, (d) => d.proposals.move(read, 'claim', status, thisProcess())));
  assert.equal(claimed.status.phase, 'applying');
  assert.equal((await refusalOf(declineProgram(OWNER, 'claimed', name)))._tag, 'Conflict');
  assert.equal((await run(proposalGet(OWNER, 'claimed', name, PLACE))).status.phase, 'applying');
  for (const held of ['same', 'unknown'] as const) {
    assert.deepEqual(
      await run(
        proposalsPass(
          PLACE,
          () => Effect.succeed('succeeded'),
          () => held,
        ),
      ),
      [],
      held,
    );
    assert.equal((await run(proposalGet(OWNER, 'claimed', name, PLACE))).status.phase, 'applying');
  }
  assert.deepEqual(
    await run(
      proposalsPass(
        PLACE,
        () => Effect.succeed('succeeded'),
        () => 'gone',
      ),
    ),
    [`claimed/${name}`],
  );
  const failed = await run(proposalGet(OWNER, 'claimed', name, PLACE));
  assert.equal(failed.status.phase, 'failed');
  assert.equal(failed.status.applyingBy, undefined);
  assert.equal(planIn(tree), was);
});

test('a claim that names no holder is failed by the next pass', async () => {
  const tree = factory('unheld');
  const was = planIn(tree);
  const name = await approvedRunEnd('unheld', 'r-unheld');
  const read = await run(proposalGet(OWNER, 'unheld', name, PLACE));
  const { phase: _phase, ...status } = read.status;
  await run(Effect.flatMap(ProposalDoor, (d) => d.proposals.move(read, 'claim', status, thisProcess())));
  const keyspace = await Effect.runPromise(storeKeyspace(ROOT));
  await Effect.runPromise(
    keyspace.within((tx) =>
      tx.rows.run("UPDATE proposals SET doc = json_remove(doc, '$.status.applyingBy') WHERE namespace = 'unheld' AND name = ?", [name]),
    ),
  );
  assert.equal((await run(proposalGet(OWNER, 'unheld', name, PLACE))).status.applyingBy, undefined);
  assert.deepEqual(
    await run(
      proposalsPass(
        PLACE,
        () => Effect.succeed('succeeded'),
        () => 'same',
      ),
    ),
    [`unheld/${name}`],
  );
  assert.equal((await run(proposalGet(OWNER, 'unheld', name, PLACE))).status.phase, 'failed');
  assert.equal(planIn(tree), was);
});

test('an agent approves where its roles grant the approval and the change, under a confirmed rule; its binding taken back sends the proposal back to the person', async () => {
  const tree = factory('deleg');
  await plantRun('r2', 'deleg');
  await bound('deleg', 'reviewer', ['workflows'], ['update']);
  await ruleConfirmed('reviewer', {
    factory: 'deleg',
    resources: ['workflows'],
    resourceNames: [],
    verbs: ['update'],
    widens: false,
    proposedBy: [],
  });
  const make = async (body: string) =>
    run(
      proposeProgram(
        agentOf('implementer', 'deleg', 'r2'),
        'deleg',
        { title: 'A change', objects: [await devChanged('deleg', body)], applyAt: 'run-end' },
        PLACE,
      ),
    );
  const p = await make('Approved by reviewer.\n');
  const approved = await run(approveProgram(agentOf('reviewer', 'deleg'), 'deleg', p.metadata.name, PLACE));
  assert.equal(approved.status.phase, 'approved');
  assert.deepEqual([approved.status.approvedBy?.by, approved.status.approvedBy?.agent], ['rule', 'reviewer']);
  await run(roleBindingRemove(OWNER, 'deleg', 'reviewer-approves'));
  await run(proposalsPass(PLACE, () => Effect.succeed('succeeded')));
  const back = await run(proposalGet(OWNER, 'deleg', p.metadata.name, PLACE));
  assert.equal(back.status.phase, 'waiting');
  assert.equal(back.status.approvedBy, undefined);
  assert.doesNotMatch(planIn(tree), /Approved by reviewer/);
  assert.equal((await refusalOf(approveProgram(agentOf('reviewer', 'deleg'), 'deleg', p.metadata.name, PLACE))).reason, 'Ungranted');
});

test('a user other than the owner approving is judged by the bindings that name it alone, and the approval holds only while its binding does', async () => {
  const tree = factory('tokapp');
  await plantRun('r6', 'tokapp');
  await run(
    rolePut(OWNER, 'tokapp', 'approver', {
      rules: [
        { resources: ['proposals/approve'], resourceNames: [], verbs: ['create'] },
        { resources: ['workflows'], resourceNames: [], verbs: ['update'] },
      ],
    }),
  );
  await bound('tokapp', 'reviewer-ops', ['workflows'], ['update']);
  await ruleConfirmed('reviewer-ops', {
    factory: 'tokapp',
    resources: ['workflows'],
    resourceNames: [],
    verbs: ['update'],
    widens: false,
    proposedBy: [],
  });
  const asUser = (name: string) => ({ kind: 'user', name, token: name }) satisfies Caller;
  const p = await run(
    proposeProgram(
      agentOf('implementer', 'tokapp', 'r6'),
      'tokapp',
      { title: 'A change', objects: [await devChanged('tokapp', 'Approved by a user.\n')], applyAt: 'run-end' },
      PLACE,
    ),
  );
  assert.equal(
    (await refusalOf(approveProgram(asUser('reviewer-ops'), 'tokapp', p.metadata.name, PLACE))).reason,
    'Ungranted',
    'a user no binding names holds nothing',
  );
  await run(
    roleBindingPut(OWNER, 'tokapp', 'reviewer-ops-as-user', {
      roleRef: { kind: 'Role', name: 'approver' },
      subjects: [{ kind: 'User', name: 'reviewer-ops' }],
    }),
  );
  const approved = await run(approveProgram(asUser('reviewer-ops'), 'tokapp', p.metadata.name, PLACE));
  assert.deepEqual([approved.status.phase, approved.status.approvedBy?.user], ['approved', 'reviewer-ops']);
  await run(proposalsPass(PLACE, () => Effect.succeed('succeeded')));
  assert.equal((await run(proposalGet(OWNER, 'tokapp', p.metadata.name, PLACE))).status.phase, 'applied', 'the binding still holds');
  assert.match(planIn(tree), /Approved by a user/);
  const q = await run(
    proposeProgram(
      agentOf('implementer', 'tokapp', 'r6'),
      'tokapp',
      { title: 'A change', objects: [await devChanged('tokapp', 'Second.\n')], applyAt: 'run-end' },
      PLACE,
    ),
  );
  await run(approveProgram(asUser('reviewer-ops'), 'tokapp', q.metadata.name, PLACE));
  await run(roleBindingRemove(OWNER, 'tokapp', 'reviewer-ops-as-user'));
  await run(proposalsPass(PLACE, () => Effect.succeed('succeeded')));
  const back = await run(proposalGet(OWNER, 'tokapp', q.metadata.name, PLACE));
  assert.equal(back.status.phase, 'waiting', 'the binding taken back, the approval goes back to the owner');
  assert.doesNotMatch(planIn(tree), /Second/);
});

test('REFUSED ungranted: an agent whose roles grant the approval and workflows alone is refused a proposal that also updates agents, and one with no approval grant is refused too', async () => {
  const tree = factory('reach');
  await bound('reach', 'reviewer', ['workflows'], ['update']);
  await ruleConfirmed('reviewer', {
    factory: 'reach',
    resources: ['workflows'],
    resourceNames: [],
    verbs: ['update'],
    widens: false,
    proposedBy: [],
  });
  const now = await run(currentOf(PLACE, 'reach', 'Agent', 'implementer'));
  const agent: ProposedObject = {
    kind: 'Agent',
    metadata: { name: 'implementer', resourceVersion: now.version ?? undefined },
    spec: { ...(now.spec as object), instructions: 'Reach.\n' },
  };
  const both = await run(
    proposeProgram(
      agentOf('shipper', 'reach'),
      'reach',
      { title: 'A change', objects: [await devChanged('reach', 'Reach.\n'), agent] },
      PLACE,
    ),
  );
  const refused = await refusalOf(approveProgram(agentOf('reviewer', 'reach'), 'reach', both.metadata.name, PLACE));
  assert.deepEqual([refused._tag, refused.reason], ['Forbidden', 'Ungranted']);
  assert.deepEqual(refused.details, { kind: 'Proposal', name: both.metadata.name, causes: [{ reason: 'Ungranted' }] });
  assert.equal((await run(proposalGet(OWNER, 'reach', both.metadata.name, PLACE))).status.phase, 'waiting');
  assert.doesNotMatch(planIn(tree), /Reach/);

  await run(rolePut(OWNER, 'reach', 'updates-only', { rules: [{ resources: ['workflows'], resourceNames: [], verbs: ['update'] }] }));
  await run(
    roleBindingPut(OWNER, 'reach', 'updates-only', {
      roleRef: { kind: 'Role', name: 'updates-only' },
      subjects: [{ kind: 'Agent', name: 'closer' }],
    }),
  );
  const one = await run(
    proposeProgram(agentOf('shipper', 'reach'), 'reach', { title: 'A change', objects: [await devChanged('reach', 'One.\n')] }, PLACE),
  );
  const noApproval = await refusalOf(approveProgram(agentOf('closer', 'reach'), 'reach', one.metadata.name, PLACE));
  assert.deepEqual([noApproval._tag, noApproval.reason], ['Forbidden', 'Ungranted']);
});

test("REFUSED OwnAgent: a session of an agent approving its own agent's proposal, even with roles and a rule that cover it", async () => {
  factory('own');
  await bound('own', 'implementer', ['workflows'], ['update']);
  await ruleConfirmed('implementer', {
    factory: 'own',
    resources: ['workflows'],
    resourceNames: [],
    verbs: ['update'],
    widens: true,
    proposedBy: [],
  });
  const p = await run(
    proposeProgram(agentOf('implementer', 'own', 'r3'), 'own', { title: 'A change', objects: [await devChanged('own', 'Mine.\n')] }, PLACE),
  );
  const refused = await refusalOf(approveProgram(agentOf('implementer', 'own', 'r4'), 'own', p.metadata.name, PLACE));
  assert.deepEqual([refused._tag, refused.reason, refused.exitCode], ['Forbidden', 'OwnAgent', 2]);
  assert.equal((await run(proposalGet(OWNER, 'own', p.metadata.name, PLACE))).status.phase, 'waiting');
});

test('widening: an Agent proposal adding an allowedTools rule widens, a rule that takes no widening does not approve it, and the person still does', async () => {
  const tree = factory('widen');
  await bound('widen', 'reviewer', ['agents'], ['update']);
  await ruleConfirmed('reviewer', {
    factory: 'widen',
    resources: ['agents'],
    resourceNames: [],
    verbs: ['update'],
    widens: false,
    proposedBy: [],
  });
  const now = await run(currentOf(PLACE, 'widen', 'Agent', 'implementer'));
  const spec = now.spec as { keys: Record<string, unknown> };
  const wider: ProposedObject = {
    kind: 'Agent',
    metadata: { name: 'implementer', resourceVersion: now.version ?? undefined },
    spec: { ...spec, keys: { ...spec.keys, allowedTools: 'Read, Bash(git diff *)' } },
  };
  const p = await run(proposeProgram(agentOf('shipper', 'widen'), 'widen', { title: 'A change', objects: [wider] }, PLACE));
  assert.equal(p.status.widens, true);
  assert.deepEqual(
    p.status.changes.map((c) => [c.resource, c.access]),
    [['agents', 'widens']],
  );
  assert.ok(p.status.changes[0]?.widenedBy?.includes('allow Bash(git diff *)'), 'the change says what it widens by, a line for each rule');
  assert.equal((await refusalOf(approveProgram(agentOf('reviewer', 'widen'), 'widen', p.metadata.name, PLACE))).reason, 'NoRule');
  const applied = await run(approveProgram(OWNER, 'widen', p.metadata.name, PLACE));
  assert.equal(applied.status.phase, 'applied');
  assert.match(fs.readFileSync(path.join(tree, 'workflows', 'agents', 'implementer.md'), 'utf8'), /git diff/);

  const narrower = await run(currentOf(PLACE, 'widen', 'Agent', 'implementer'));
  const same: ProposedObject = {
    kind: 'Agent',
    metadata: { name: 'implementer', resourceVersion: narrower.version ?? undefined },
    spec: { ...(narrower.spec as object), instructions: 'Design it well.\n' },
  };
  const q = await run(proposeProgram(agentOf('shipper', 'widen'), 'widen', { title: 'A change', objects: [same] }, PLACE));
  assert.equal(q.status.widens, false);
  assert.equal(q.status.changes[0]?.widenedBy, undefined, 'a change that widens nothing says nothing');
  assert.equal((await run(approveProgram(agentOf('reviewer', 'widen'), 'widen', q.metadata.name, PLACE))).status.phase, 'applied');
});

describe('a Workflow proposal that changes a command or a script widens, and a rule that takes no widening leaves it to the person', () => {
  const NAME = 'commands';
  const NEED = {
    name: 'gh',
    message: 'gh is there.',
    check: 'gh --version',
    fixes: [{ command: 'brew install gh', message: 'Install it.' }],
  };
  type Spec = {
    nodes: { name: string; keys: Record<string, unknown>; body: string }[];
    needs?: (typeof NEED)[];
    files?: { path: string; text: string }[];
  };
  const withPlan = (spec: Spec, keys: Record<string, unknown>, body?: string) => ({
    ...spec,
    nodes: spec.nodes.map((s) => (s.name === 'plan' ? { ...s, keys: { ...s.keys, ...keys }, body: body ?? s.body } : s)),
  });
  const withFile = (spec: Spec, file: string, text: string) => ({
    ...spec,
    files: spec.files?.map((f) => (f.path === file ? { ...f, text } : f)),
  });
  const SCHEMA = (title: string) =>
    `${JSON.stringify({ type: 'object', title, properties: { plan: { type: 'string' } }, required: ['plan'], additionalProperties: false })}\n`;
  const VIEW = (title: string) =>
    `${JSON.stringify({
      root: 'all',
      elements: {
        all: { type: 'Stack', props: {}, children: ['said'] },
        said: { type: 'Group', props: { title }, children: ['field:plan'] },
      },
    })}\n`;
  const proposedOver = async (change: (spec: Spec) => unknown) => {
    const now = await run(currentOf(PLACE, NAME, 'Workflow', 'dev'));
    const object: ProposedObject = {
      kind: 'Workflow',
      metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
      spec: change(now.spec as Spec),
    };
    return run(proposeProgram(agentOf('shipper', NAME), NAME, { title: 'A change', objects: [object] }, PLACE));
  };
  beforeAll(async () => {
    const dev = path.join(factory(NAME), 'workflows', 'dev');
    fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), `---\ndescription: Plan.\nneeds: ${JSON.stringify([NEED])}\n---\n# dev\n`);
    fs.writeFileSync(
      path.join(dev, 'plan.md'),
      STEP.replace('budget: 5', 'budget: 5\ncheck: node check.ts\noutput: plan.json\nview: plan.view.json'),
    );
    fs.writeFileSync(path.join(dev, 'check.ts'), 'process.exit(1);\n');
    fs.writeFileSync(path.join(dev, 'plan.json'), SCHEMA('A plan'));
    fs.writeFileSync(path.join(dev, 'plan.view.json'), VIEW('A plan'));
    await bound(NAME, 'reviewer', ['workflows'], ['update']);
    await ruleConfirmed('reviewer', {
      factory: NAME,
      resources: ['workflows'],
      resourceNames: [],
      verbs: ['update'],
      widens: false,
      proposedBy: [],
    });
  });
  for (const [what, change, said] of [
    ['only a script', (spec: Spec) => withFile(spec, 'check.ts', 'process.exit(0);\n'), 'script check.ts changes'],
    ["only a check's command", (spec: Spec) => withPlan(spec, { check: 'true' }), 'plan: its check command changes'],
    [
      "only a need's fix",
      (spec: Spec) => ({ ...spec, needs: [{ ...NEED, fixes: [{ command: 'sh x', message: 'Install it.' }] }] }),
      'need gh: its fix command changes',
    ],
  ] as const)
    test(`${what}: widens, named, and the rule does not take it`, async () => {
      const p = await proposedOver(change);
      assert.deepEqual(
        p.status.changes.map((c) => [c.access, c.widenedBy]),
        [['widens', [said]]],
      );
      assert.equal((await refusalOf(approveProgram(agentOf('reviewer', NAME), NAME, p.metadata.name, PLACE))).reason, 'NoRule');
    });
  for (const [what, change] of [
    ["only a step's text", (spec: Spec) => withPlan(spec, {}, 'Plan it well.\n')],
    ['only a schema', (spec: Spec) => withFile(spec, 'plan.json', SCHEMA('The plan'))],
    ['only a view', (spec: Spec) => withFile(spec, 'plan.view.json', VIEW('The plan'))],
    ["a step's text, its files left out of the spec", ({ files: _files, ...spec }: Spec) => withPlan(spec, {}, 'Plan it twice.\n')],
  ] as const)
    test(`${what}: same, and the rule takes it`, async () => {
      const p = await proposedOver(change);
      assert.deepEqual(
        p.status.changes.map((c) => [c.access, c.widenedBy]),
        [['same', undefined]],
      );
      assert.equal((await run(approveProgram(agentOf('reviewer', NAME), NAME, p.metadata.name, PLACE))).status.phase, 'applied');
    });
  test('REFUSED as it is filed: a check failure policy that ignores a failing check, which no step may have', async () => {
    const rules = [{ action: 'Ignore', onExitCodes: { operator: 'NotIn', values: ['78'] } }];
    const refused = await refusalOf(
      Effect.flatMap(
        Effect.promise(() => run(currentOf(PLACE, NAME, 'Workflow', 'dev'))),
        (now) =>
          proposeProgram(
            agentOf('shipper', NAME),
            NAME,
            {
              title: 'A change',
              objects: [
                {
                  kind: 'Workflow',
                  metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
                  spec: withPlan(now.spec as Spec, { checkFailurePolicy: JSON.stringify({ rules }) }),
                },
              ],
            },
            PLACE,
          ),
      ),
    );
    assert.deepEqual([refused._tag, refused.reason], ['Invalid', 'FieldValueInvalid']);
    assert.match(refused.details?.causes?.[0]?.field ?? '', /checkFailurePolicy$/);
  });
});

test("REFUSED at confirm: a proposal rule past the agent's roles (Invalid), one of an agent with no approval granted (Invalid), and one within them goes on", async () => {
  factory('confirm');
  await bound('confirm', 'shipper', ['workflows'], ['update']);
  const past: Rule = {
    id: 'too-far',
    answer: 'approve-proposal',
    factory: 'confirm',
    resources: ['workflows', 'agents'],
    resourceNames: [],
    verbs: ['update'],
    widens: false,
    proposedBy: [],
  };
  writeProposed(ROOT, 'shipper', { at: new Date().toISOString(), rules: [past], guidance: [], digest: null });
  const refused = await refusalOf(POLICY_CONFIRM.handler({ name: 'shipper', id: 'too-far', words: ruleWords(past) }));
  assert.deepEqual([refused._tag, refused.exitCode], ['Invalid', 2]);
  assert.equal(fs.existsSync(confirmedFile(ROOT, 'shipper')), false, 'nothing is confirmed');
  await run(rolePut(OWNER, 'confirm', 'updates-only', { rules: [{ resources: ['workflows'], resourceNames: [], verbs: ['update'] }] }));
  await run(
    roleBindingPut(OWNER, 'confirm', 'drifter-updates', {
      roleRef: { kind: 'Role', name: 'updates-only' },
      subjects: [{ kind: 'Agent', name: 'drifter' }],
    }),
  );
  const noApproval = { ...past, id: 'no-approval', resources: ['workflows'] };
  writeProposed(ROOT, 'drifter', { at: new Date().toISOString(), rules: [noApproval], guidance: [], digest: null });
  const ungranted = await refusalOf(POLICY_CONFIRM.handler({ name: 'drifter', id: 'no-approval', words: ruleWords(noApproval) }));
  assert.equal(ungranted._tag, 'Invalid');
  assert.deepEqual(ungranted.details, {
    kind: 'Agent',
    name: 'drifter',
    causes: [{ reason: 'FieldValueInvalid', field: 'policy.rules[no-approval]' }],
  });
  const within = { ...past, id: 'workflows-only', resources: ['workflows'] };
  writeProposed(ROOT, 'shipper', { at: new Date().toISOString(), rules: [within], guidance: [], digest: null });
  await run(POLICY_CONFIRM.handler({ name: 'shipper', id: 'workflows-only', words: ruleWords(within) }));
  assert.equal(fs.existsSync(confirmedFile(ROOT, 'shipper')), true);
  const list = policyListOf(ROOT, 'shipper', undefined);
  assert.deepEqual(
    list.proposalRules.map((r) => r.id),
    ['workflows-only'],
    'said apart from the gate rules, which a reader of a gate reads alone',
  );
  assert.equal(
    list.rules.some((r) => r.id === 'workflows-only'),
    false,
  );
});

test("REFUSED at propose: another factory's session (Forbidden), the person's settings, a spec its kind does not read, or a stale read", async () => {
  factory('refuse');
  factory('other');
  const object = await devChanged('refuse', 'x\n');
  const elsewhere = await refusalOf(
    proposeProgram(agentOf('implementer', 'other'), 'refuse', { title: 'A change', objects: [object] }, PLACE),
  );
  assert.deepEqual([elsewhere._tag, elsewhere.reason], ['Forbidden', 'OtherFactory']);
  assert.deepEqual(elsewhere.details, { kind: 'Proposal', causes: [{ reason: 'OtherFactory', field: 'metadata.namespace' }] });
  const settings: ProposedObject = {
    kind: 'Factory',
    metadata: { name: 'refuse', resourceVersion: 'x' },
    spec: { volumes: [{ path: '/x', readOnly: false }] },
    verb: 'update',
  };
  assert.equal((await refusalOf(proposeProgram(OWNER, 'refuse', { title: 'A change', objects: [settings] }, PLACE)))._tag, 'Invalid');
  const lined: ProposedObject = { ...settings, spec: { costLines: { build: 80 } } };
  const costLines = await refusalOf(proposeProgram(OWNER, 'refuse', { title: 'A change', objects: [lined] }, PLACE));
  assert.equal(costLines._tag, 'Invalid');
  assert.deepEqual(costLines.details, {
    kind: 'Proposal',
    causes: [{ reason: 'FieldValueInvalid', field: 'spec.objects[Factory/refuse]' }],
  });
  const hired = await refusalOf(
    proposeProgram(OWNER, 'refuse', { title: 'A change', objects: [{ ...settings, spec: { hires: { 'dev/work': 'surveyor' } } }] }, PLACE),
  );
  assert.deepEqual([hired._tag, hired.details], ['Invalid', costLines.details], 'a hire is an object of its own');
  const shapeless: ProposedObject = { ...object, spec: { nodes: 'none' } };
  assert.equal((await refusalOf(proposeProgram(OWNER, 'refuse', { title: 'A change', objects: [shapeless] }, PLACE)))._tag, 'Invalid');
  for (const apart of [{ readme: '# dev\n' }, { description: 'one\ntwo' }]) {
    const resolved: ProposedObject = { ...object, spec: { ...(object.spec as object), ...apart } };
    const refused = await refusalOf(proposeProgram(OWNER, 'refuse', { title: 'A change', objects: [resolved] }, PLACE));
    assert.equal(refused._tag, 'Invalid', `a Workflow's spec with ${Object.keys(apart).join()}, which its page does not take so`);
    assert.deepEqual(refused.details, {
      kind: 'Proposal',
      causes: [{ reason: 'FieldValueInvalid', field: 'spec.objects[Workflow/dev]' }],
    });
  }
  const brokenStep: ProposedObject = {
    ...object,
    spec: {
      ...(object.spec as { nodes: { name: string; keys: Record<string, unknown> }[] }),
      nodes: (object.spec as { nodes: { name: string; keys: Record<string, unknown> }[] }).nodes.map((n) => ({
        ...n,
        keys: { ...n.keys, bogus: 1 },
      })),
    },
  };
  const checked = await refusalOf(proposeProgram(OWNER, 'refuse', { title: 'A change', objects: [brokenStep] }, PLACE));
  assert.deepEqual(
    [checked._tag, checked.reason],
    ['Invalid', 'FieldValueNotSupported'],
    'a step that does not check is refused when filed',
  );
  assert.deepEqual(await run(Effect.flatMap(ProposalDoor, (d) => d.proposals.list('refuse'))), [], 'and nothing is filed');
  const moved: ProposedObject = { ...object, metadata: { ...object.metadata, resourceVersion: 'not-it' } };
  assert.equal((await refusalOf(proposeProgram(OWNER, 'refuse', { title: 'A change', objects: [moved] }, PLACE)))._tag, 'Conflict');
  assert.equal((await refusalOf(proposeProgram(OWNER, 'default', { title: 'A change', objects: [object] }, PLACE)))._tag, 'Invalid');
  plantFactory(ROOT, 'plain', JSON.stringify({ volumes: [{ path: scratch('wf-proposals-plain-'), readOnly: false }] }));
  const untemplated = await refusalOf(
    proposeProgram(OWNER, 'plain', { title: 'A change', objects: [{ ...object, metadata: { name: 'dev' }, verb: 'create' }] }, PLACE),
  );
  assert.equal(untemplated._tag, 'Invalid', 'a factory made from no template has no tree a proposal writes');
  assert.deepEqual(untemplated.details, {
    kind: 'Proposal',
    causes: [{ reason: 'FieldValueNotSupported', field: 'metadata.namespace' }],
  });
  assert.equal(
    await run(applyProgram('refuse', 'no-such-1', PLACE, () => Effect.succeed(undefined))),
    undefined,
    'no proposal: none acted on',
  );
});

/** The built-in ClusterRole `role`, for an act admin does not give, handed by the owner to the user `user` in `factoryName`. */
const keptHanded = (factoryName: string, role: KeptRole, user: string) =>
  run(roleBindingPut(OWNER, factoryName, role, { roleRef: { kind: 'ClusterRole', name: role }, subjects: [{ kind: 'User', name: user }] }));

test('a widening a user approved while holding wider-access applies while they hold it, and waits again once it is taken back', async () => {
  factory('lapsing');
  await plantRun('r-lapsing', 'lapsing');
  const kim: Caller = { kind: 'user', name: 'lapsing-kim' };
  const subjects = [{ kind: 'User' as const, name: 'lapsing-kim' }];
  await run(clusterRoleBindingPut(OWNER, 'lapsing-kim', { roleRef: { kind: 'ClusterRole', name: 'admin' }, subjects }));
  await keptHanded('lapsing', 'wider-access', 'lapsing-kim');
  const approvedAtRunEnd = async (name: string) => {
    const spec = { roleRef: { kind: 'ClusterRole' as const, name: 'view' }, subjects: [{ kind: 'User' as const, name: 'lapsing-lee' }] };
    const objects: ProposedObject[] = [{ kind: 'RoleBinding', metadata: { name }, spec }];
    const caller = agentOf('implementer', 'lapsing', 'r-lapsing');
    const made = await run(proposeProgram(caller, 'lapsing', { title: 'Access', objects, applyAt: 'run-end' }, PLACE));
    assert.equal((await run(approveProgram(kim, 'lapsing', made.metadata.name, PLACE))).status.phase, 'approved');
    return made.metadata.name;
  };
  const phaseAfterPass = async (name: string) => {
    await run(proposalsPass(PLACE, () => Effect.succeed('succeeded')));
    return (await run(proposalGet(OWNER, 'lapsing', name, PLACE))).status.phase;
  };
  assert.equal(await phaseAfterPass(await approvedAtRunEnd('held')), 'applied');
  const name = await approvedAtRunEnd('taken-back');
  await run(roleBindingRemove(OWNER, 'lapsing', 'wider-access'));
  assert.equal(await phaseAfterPass(name), 'waiting');
});

test('a Role and a RoleBinding are proposed, and approved by a caller that holds every rule they grant: an agent bound to write them but not to read runs is refused escalates, a user bound to admin and wider-access applies both and each is then read', async () => {
  factory('access');
  const role: ProposedObject = {
    kind: 'Role',
    metadata: { name: 'reader' },
    spec: { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get', 'list'] }] },
  };
  const binding: ProposedObject = {
    kind: 'RoleBinding',
    metadata: { name: 'readers' },
    spec: { roleRef: { kind: 'Role', name: 'reader' }, subjects: [{ kind: 'Agent', name: 'reviewer' }] },
  };
  const filed = await run(
    proposeProgram(agentOf('implementer', 'access'), 'access', { title: 'A change', objects: [role, binding] }, PLACE),
  );
  assert.deepEqual(
    filed.status.changes.map(({ resource, name, verb }) => [resource, name, verb]),
    [
      ['roles', 'reader', 'create'],
      ['rolebindings', 'readers', 'create'],
    ],
  );
  const absent = await refusalOf(roleGet('access', 'reader'));
  assert.equal(absent._tag, 'NotFound', 'nothing is written while it waits');
  assert.deepEqual(absent.details, { kind: 'Role', name: 'reader' });
  await bound('access', 'reviewer', ['roles', 'rolebindings'], ['update']);
  const refused = await refusalOf(approveProgram(agentOf('reviewer', 'access'), 'access', filed.metadata.name, PLACE));
  assert.deepEqual([refused._tag, refused.reason], ['Forbidden', 'Escalates']);
  assert.deepEqual(refused.details?.kind, 'Proposal');
  await run(
    clusterRoleBindingPut(OWNER, 'ops-admin', {
      roleRef: { kind: 'ClusterRole', name: 'admin' },
      subjects: [{ kind: 'User', name: 'ops' }],
    }),
  );
  await keptHanded('access', 'wider-access', 'ops');
  const applied = await run(approveProgram({ kind: 'user', name: 'ops', token: null }, 'access', filed.metadata.name, PLACE));
  assert.deepEqual(applied.status.approvedBy?.by === 'person' ? applied.status.approvedBy.user : undefined, 'ops');
  assert.equal(applied.status.phase, 'applied', applied.status.message);
  assert.deepEqual((await run(roleGet('access', 'reader'))).spec, role.spec);
  assert.deepEqual((await run(roleBindingGet('access', 'readers'))).spec, binding.spec);
});

test("every factory's role bindings list Nemia's own, which a write over it or a removal of it refuses", async () => {
  factory('statsbound');
  const named = 'system:stats-review';
  const listed = (await run(roleBindingsList('statsbound'))).find((one) => one.metadata.name === named);
  assert.equal(listed?.status.origin, 'builtin');
  assert.equal(listed?.metadata.namespace, 'statsbound');
  assert.deepEqual(listed?.spec.subjects, [{ kind: 'Agent', name: 'argus' }]);
  assert.equal((await run(roleBindingGet('statsbound', named))).status.origin, 'builtin');
  const spec = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'User', name: 'ops' }] } as const;
  const put = await refusalOf(roleBindingPut(OWNER, 'statsbound', named, spec));
  assert.equal(put._tag, 'Invalid');
  assert.deepEqual(put.details, {
    kind: 'RoleBinding',
    name: named,
    causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }],
  });
  const removed = await refusalOf(roleBindingRemove(OWNER, 'statsbound', named));
  assert.equal(removed._tag, 'Invalid');
  assert.deepEqual(removed.details?.causes, [{ reason: 'FieldValueInvalid', field: 'metadata.name' }]);
});

test('a proposal is named from its title as a card is, two of one title apart, and a title with no letter or digit still names one', async () => {
  factory('titled');
  const objects = [await devChanged('titled', 'Plan it twice.\n')];
  const nameOf = async (title: string) =>
    (await run(proposeProgram(agentOf('implementer', 'titled'), 'titled', { title, objects }, PLACE))).metadata.name;
  const [first, second] = [await nameOf('team: Steps redraw pictures in place'), await nameOf('team: Steps redraw pictures in place')];
  for (const name of [first, second]) assert.match(name, /^team-steps-redraw-pictures-i-[a-z0-9]{4}$/);
  assert.notEqual(first, second);
  assert.match(await nameOf('…'), /^run-[a-z0-9]{4}$/);
});

test('REFUSED: a proposal of no objects is Invalid, required at spec.objects', async () => {
  factory('empty');
  const refused = await refusalOf(proposeProgram(OWNER, 'empty', { title: 'A change', objects: [] }, PLACE));
  assert.equal(refused._tag, 'Invalid');
  assert.deepEqual(refused.details, { kind: 'Proposal', causes: [{ reason: 'FieldValueRequired', field: 'spec.objects' }] });
});

test('REFUSED: a binding to a role not there is Invalid at its roleRef, and a role that grants more than the writer holds is Forbidden, each naming its object', async () => {
  factory('roleref');
  const none = await refusalOf(
    roleBindingPut(OWNER, 'roleref', 'ghosts', {
      roleRef: { kind: 'Role', name: 'nowhere' },
      subjects: [{ kind: 'User', name: 'ops' }],
    }),
  );
  assert.equal(none._tag, 'Invalid');
  assert.deepEqual(none.details, {
    kind: 'RoleBinding',
    name: 'ghosts',
    causes: [{ reason: 'FieldValueNotFound', field: 'spec.roleRef' }],
  });
  const escalating = await refusalOf(
    rolePut(agentOf('reviewer', 'roleref'), 'roleref', 'wide', {
      rules: [{ resources: ['workflows'], resourceNames: [], verbs: ['delete'] }],
    }),
  );
  assert.deepEqual([escalating._tag, escalating.reason], ['Forbidden', 'Escalates']);
  assert.deepEqual(escalating.details, { kind: 'Role', name: 'wide', causes: [{ reason: 'Escalates' }] });
});

test("a waiting proposal's lines are counted against the definition as it stands now, from the memo until its file moves", async () => {
  const tree = factory('counted');
  const proposed = await run(
    proposeProgram(
      agentOf('implementer', 'counted'),
      'counted',
      { title: 'A change', objects: [await devChanged('counted', 'Mine.\n')] },
      PLACE,
    ),
  );
  const memo = new Map();
  const key = 'counted/' + proposed.metadata.name;
  const counted = async () => {
    const [one] = await run(proposalsCounted(PLACE, 'counted', [proposed]).pipe(Effect.provideService(ProposalLines, memo)));
    return (one?.status.changes[0] as { lines?: unknown } | undefined)?.lines;
  };
  const expected = async () => {
    const now = await run(currentOf(PLACE, 'counted', 'Workflow', 'dev'));
    return objectLines('Workflow', 'dev', 'update', now.spec, proposed.spec.objects[0]?.spec);
  };
  const first = await expected();
  assert.ok(first.added > 0 && first.removed > 0);
  assert.deepEqual(await counted(), first);
  const row = memo.get(key);
  assert.deepEqual(await counted(), first);
  assert.equal(memo.get(key), row);
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), '---\nkind: step\nplace: folder\nbudget: 5\n---\nMine.\n');
  const moved = await expected();
  assert.notDeepEqual(moved, first);
  assert.deepEqual(await counted(), moved);
  assert.notEqual(memo.get(key), row);
});

test('REFUSED: an admin user approves no proposal that hands a gate its role, nor one that takes a holder’s binding away; the owner does', async () => {
  factory('gated');
  await plantRun('r-gated', 'gated');
  const signs = { resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] } as const;
  const plain = { resources: ['runs'], resourceNames: [], verbs: ['get'] } as const;
  const kim: Caller = { kind: 'user', name: 'gated-kim' };
  await run(
    clusterRoleBindingPut(OWNER, 'gated-kim', {
      roleRef: { kind: 'ClusterRole', name: 'admin' },
      subjects: [{ kind: 'User', name: 'gated-kim' }],
    }),
  );
  await run(rolePut(OWNER, 'gated', 'signer', { rules: [signs] }));
  await run(rolePut(OWNER, 'gated', 'plain', { rules: [plain] }));
  const to = (name: string, user: string) => ({
    roleRef: { kind: 'Role' as const, name },
    subjects: [{ kind: 'User' as const, name: user }],
  });
  await run(roleBindingPut(OWNER, 'gated', 'signers', to('signer', 'gated-lee')));
  const made = (object: ProposedObject) =>
    run(
      proposeProgram(
        agentOf('implementer', 'gated', 'r-gated'),
        'gated',
        { title: 'Access', objects: [object], applyAt: 'run-end' },
        PLACE,
      ),
    );
  const hand = await made({ kind: 'RoleBinding', metadata: { name: 'kim-signs' }, spec: to('signer', 'gated-kim') });
  assert.equal((await refusalOf(approveProgram(kim, 'gated', hand.metadata.name, PLACE))).reason, 'Escalates');
  const held = await run(roleBindingGet('gated', 'signers'));
  const take = await made({
    kind: 'RoleBinding',
    metadata: { name: 'signers', resourceVersion: held.metadata.resourceVersion },
    verb: 'delete',
  });
  assert.equal((await refusalOf(approveProgram(kim, 'gated', take.metadata.name, PLACE))).reason, 'Escalates');
  assert.equal((await run(approveProgram(OWNER, 'gated', take.metadata.name, PLACE))).status.phase, 'approved');

  const widened = await made({ kind: 'RoleBinding', metadata: { name: 'kim-plain' }, spec: to('plain', 'gated-kim') });
  await keptHanded('gated', 'wider-access', 'gated-kim');
  assert.equal((await run(approveProgram(kim, 'gated', widened.metadata.name, PLACE))).status.phase, 'approved');
  await run(rolePut(OWNER, 'gated', 'plain', { rules: [plain, signs] }));
  await run(proposalsPass(PLACE, () => Effect.succeed('succeeded')));
  assert.notEqual((await run(proposalGet(OWNER, 'gated', widened.metadata.name, PLACE))).status.phase, 'applied');
  const names = (await run(roleBindingsList('gated'))).map((b) => b.metadata.name);
  assert.ok(!names.includes('kim-plain') && !names.includes('signers'), names.join(', '));
});

test('REFUSED: an approver whose hold ends approves no binding that lasts longer, as proposed or as the hold it changes; one until then they do', async () => {
  factory('lent');
  await plantRun('r-lent', 'lent');
  const signs = { resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] } as const;
  const kim: Caller = { kind: 'user', name: 'lent-kim' };
  const admin = { roleRef: { kind: 'ClusterRole' as const, name: 'admin' }, subjects: [{ kind: 'User' as const, name: 'lent-kim' }] };
  await run(clusterRoleBindingPut(OWNER, 'lent-kim', admin));
  await run(rolePut(OWNER, 'lent', 'signer', { rules: [signs] }));
  const end = '2099-01-01T06:00:00.000Z';
  const to = (name: string, expiresAt?: string) => ({
    roleRef: { kind: 'Role' as const, name: 'signer' },
    subjects: [{ kind: 'User' as const, name, ...(expiresAt === undefined ? {} : { expiresAt }) }],
  });
  await run(roleBindingPut(OWNER, 'lent', 'kim-signs', to('lent-kim', end)));
  const { resourceVersion } = (await run(roleBindingGet('lent', 'kim-signs'))).metadata;
  const made = (metadata: ProposedObject['metadata'], spec: ReturnType<typeof to>) =>
    run(
      proposeProgram(
        agentOf('implementer', 'lent', 'r-lent'),
        'lent',
        { title: 'Access', objects: [{ kind: 'RoleBinding', metadata, spec }], applyAt: 'run-end' },
        PLACE,
      ),
    );
  const endless = await made({ name: 'kim-signs', resourceVersion }, to('lent-kim'));
  assert.equal(endless.status.widens, true, 'an end taken off reads as widening');
  for (const { metadata } of [endless, await made({ name: 'sam-signs' }, to('lent-sam'))])
    assert.equal((await refusalOf(approveProgram(kim, 'lent', metadata.name, PLACE))).reason, 'Escalates');
  const short = await made({ name: 'lee-signs' }, to('lent-lee', end));
  await keptHanded('lent', 'wider-access', 'lent-kim');
  assert.equal((await run(approveProgram(kim, 'lent', short.metadata.name, PLACE))).status.phase, 'approved');
});

test('REFUSED: an approver whose only role over the factory has ended approves nothing, with no write between; just before the end they do', async (t) => {
  factory('ended');
  await plantRun('r-ended', 'ended');
  const kim: Caller = { kind: 'user', name: 'ended-kim' };
  const end = '2099-01-01T06:00:00.000Z';
  const subjects = [{ kind: 'User' as const, name: 'ended-kim', expiresAt: end }];
  await run(clusterRoleBindingPut(OWNER, 'ended-kim', { roleRef: { kind: 'ClusterRole', name: 'admin' }, subjects }));
  const made = async (body: string) => {
    const spec = { title: 'A change', objects: [await devChanged('ended', body)], applyAt: 'run-end' as const };
    return (await run(proposeProgram(agentOf('implementer', 'ended', 'r-ended'), 'ended', spec, PLACE))).metadata.name;
  };
  const [before, after] = [await made('Before.\n'), await made('After.\n')];
  t.onTestFinished(() => void vi.useRealTimers());
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(end) - 1000 });
  assert.equal((await run(approveProgram(kim, 'ended', before, PLACE))).status.phase, 'approved');
  vi.setSystemTime(Date.parse(end));
  assert.equal((await refusalOf(approveProgram(kim, 'ended', after, PLACE))).reason, 'Ungranted');
});

test('REFUSED: a write of access that touches a gate’s role with nobody known to have approved it, and a gate that names no role there is', async () => {
  factory('known');
  const signs = { resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] } as const;
  const role: ProposedObject = { kind: 'Role', metadata: { name: 'signer' }, spec: { rules: [signs] } };
  assert.equal((await refusalOf(objectWritten(PLACE, 'known', role))).reason, 'Escalates');
  const now = await run(currentOf(PLACE, 'known', 'Workflow', 'dev'));
  const spec = now.spec as { nodes: { name: string; keys: Record<string, unknown>; body: string }[] };
  const dev = {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
    spec: { ...spec, nodes: spec.nodes.map((s) => (s.name === 'plan' ? { ...s, keys: { ...s.keys, gate: { role: 'signer' } } } : s)) },
  } satisfies ProposedObject;
  assert.equal((await refusalOf(objectWritten(PLACE, 'known', dev))).reason, 'FieldValueNotFound');
  await run(objectWritten(PLACE, 'known', dev, { beside: [{ rules: [signs] }] }));
  const kept = (await run(currentOf(PLACE, 'known', 'Workflow', 'dev'))).spec as typeof spec;
  assert.deepEqual(kept.nodes.find((s) => s.name === 'plan')?.keys.gate, { role: 'signer' }, 'read back as it was sent');
});
