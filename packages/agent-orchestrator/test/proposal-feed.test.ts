/**
 * What the feed says of a proposal, as walks on a scratch store: filed, approved and applied, three lines in order; declined, naming who,
 * and why where they said;
 * an object moved before the yes, a Warning that waits on a person with the proposal's own words; one that applies at its run's end, said
 * so at its approval and applied once the run succeeds; one whose run is called off, a Warning that waits on nobody; an agent's approval
 * taken back, said lapsed; and nothing said twice by a daemon started again. Which move has which reason is proved
 * (`contracts/proposal-news.contract.ts`); this holds the wiring: the Proposal door writes the line, the Event serves it, the table
 * says how serious it is. The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../place/memory/index.ts';
import { eachTest, runOver } from './placed.ts';
import type { ProposedObject } from 'objects';
import { runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { proposeProgram } from '../src/propose/propose.verb.ts';
import { approveProgram, declineProgram, proposalGet } from '../src/approval/approve.verb.ts';
import { proposalsPass } from '../src/apply/pass.verb.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { OWNER, type ProposalCaller } from '../src/caller/index.ts';
import { roleBindingPut, roleBindingRemove, rolePut } from '../src/role/role.verb.ts';
import { keepSteps, plantFactory } from '../testing.ts';
import { writeProposed } from '../src/auto/auto.store.ts';
import { POLICY_CONFIRM } from '../src/auto/auto.verb.ts';
import { ruleWords, type ProposalPolicyRule } from '../src/auto/auto.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { eventList } from '../src/event-object/event.verb.ts';
import { emitFeed } from '../src/feed/feed.verb.ts';
import { freshMemo } from '../src/feed/feed.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-proposal-feed-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const PLACE = { home: ROOT, repo: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(engine().layer), program) satisfies Promise<A>;

/** A factory `name` with a rendered tree of one workflow, `dev`, of one step, `plan`; that step's file. */
function factory(name: string) {
  const repo = scratch(`wf-proposal-feed-repo-${name}-`);
  plantFactory(
    ROOT,
    name,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(ROOT, 'factories', name, 'tree');
  fs.mkdirSync(path.join(tree, 'workflows', 'dev'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  const plan = path.join(tree, 'workflows', 'dev', 'plan.md');
  fs.writeFileSync(plan, '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n');
  return plan;
}

/** The agent `agent` of `factoryName` as a session calls: a step `design` of the run `runId` where one is given. */
const agentOf = (agent: string, factoryName: string, runId?: string) =>
  ({
    kind: 'agent',
    agent,
    holds: 'agent',
    factory: factoryName,
    run: runId ?? null,
    workflow: null,
    step: runId === undefined ? null : 'design',
    asks: false,
  }) satisfies ProposalCaller;

/** A proposal titled `Plan it twice` that changes the plan step of `factoryName`, filed by its agent `implementer`; at the end of the run
 * `runId` where one is given, its record planted. */
async function filed(factoryName: string, runId?: string) {
  if (runId !== undefined)
    await run(
      Effect.flatMap(RunDoor, (d) =>
        d.runs.create({
          id: runId,
          workspace: ROOT,
          brief: `The brief of ${runId}`,
          createdAt: '2026-11-01T08:00:00.000Z',
          workflowDir: path.join(ROOT, 'no-such-workflow'),
          place: { kind: 'folder' },
          stepsFiles: keepSteps(ROOT, [{ name: 'design', kind: 'step' as const, after: [], body: 'Design it.' }]),
          steps: {},
          factory: factoryName,
        } as never),
      ),
    );
  const now = await run(currentOf(PLACE, factoryName, 'Workflow', 'dev'));
  const spec = now.spec as { nodes: { name: string }[] };
  const object = {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
    spec: { ...spec, nodes: spec.nodes.map((s) => ({ ...s, body: 'Plan it twice.\n' })) },
  } satisfies ProposedObject;
  const body = { title: 'Plan it twice', objects: [object], ...(runId === undefined ? {} : { applyAt: 'run-end' }) };
  return (await run(proposeProgram(agentOf('implementer', factoryName, runId), factoryName, body, PLACE))).metadata.name;
}

/** The Events of `factoryName`, in the order they were written. */
const eventsOf = async (factoryName: string) => (await run(eventList({ namespace: factoryName }))).items;

/** What a machine selects each Event by: what it is about, its reason, its type and who it waits on. */
const codesIn = async (factoryName: string) =>
  (await eventsOf(factoryName)).map((e) => [`${e.involved.kind}/${e.involved.name}`, e.reason, e.type, e.waits]);

/** A pass over the proposals, each run in `state`. */
const passAt = (state: 'succeeded' | 'cancelled') => run(proposalsPass(PLACE, () => Effect.succeed(state)));

test('filed, approved and applied: three lines in order, each about the proposal, and a daemon started again adds none', async () => {
  factory('story');
  const name = await filed('story');
  const about = `Proposal/${name}`;
  assert.deepEqual(await codesIn('story'), [[about, 'AwaitingApproval', 'Normal', 'person']]);
  await run(approveProgram(OWNER, 'story', name, PLACE));
  const three = [
    [about, 'AwaitingApproval', 'Normal', 'person'],
    [about, 'Approved', 'Normal', undefined],
    [about, 'Applied', 'Normal', undefined],
  ];
  assert.deepEqual(await codesIn('story'), three);
  const [asked, approved] = await eventsOf('story');
  assert.ok(asked?.message.includes(`nemia proposals approve ${name} -n story`), 'the line that waits names the command that answers it');
  assert.deepEqual(approved?.actor, { kind: 'user', user: 'owner' });
  assert.ok(approved?.message.includes('owner'));
  assert.deepEqual(approved?.metadata.labels, { factory: 'story', agent: 'implementer' });
  await passAt('succeeded');
  await run(emitFeed(new Map(), { memo: freshMemo() }));
  assert.deepEqual(await codesIn('story'), three);
});

test('declined: the second line says so and names who', async () => {
  factory('declines');
  const name = await filed('declines');
  await run(declineProgram({ kind: 'user', name: 'ann', token: null }, 'declines', name));
  const about = `Proposal/${name}`;
  assert.deepEqual(await codesIn('declines'), [
    [about, 'AwaitingApproval', 'Normal', 'person'],
    [about, 'Declined', 'Normal', undefined],
  ]);
  const last = (await eventsOf('declines')).at(-1);
  assert.deepEqual(last?.actor, { kind: 'user', user: 'ann' });
  assert.ok(last?.message.includes('ann'));
});

test("an answer's line says whose decision it was, where who answered said, and nothing where they did not", async () => {
  factory('decides');
  const ann = { kind: 'user', name: 'ann', token: null } as const;
  const own = { how: 'own' } as const;
  const relayed = { how: 'relayed', of: 'bo' } as const;
  await run(approveProgram(OWNER, 'decides', await filed('decides'), PLACE, own));
  await run(declineProgram(ann, 'decides', await filed('decides'), undefined, relayed));
  await run(declineProgram(ann, 'decides', await filed('decides')));
  assert.deepEqual(
    (await eventsOf('decides')).filter((e) => e.reason === 'Approved' || e.reason === 'Declined').map((e) => [e.reason, e.decided]),
    [
      ['Approved', own],
      ['Declined', relayed],
      ['Declined', undefined],
    ],
  );
});

test('declined with words on two lines: the line says them on one, after who', async () => {
  factory('says');
  const name = await filed('says');
  await run(declineProgram({ kind: 'user', name: 'ann', token: null }, 'says', name, 'The step is fine.\nChange its budget.'));
  const last = (await eventsOf('says')).at(-1);
  assert.equal(last?.reason, 'Declined');
  assert.match(last?.message ?? '', /ann · The step is fine\. Change its budget\.$/);
});

test('an object written before the yes: the last line is a Warning that waits on a person, with why the proposal itself says', async () => {
  const plan = factory('moves');
  const name = await filed('moves');
  fs.appendFileSync(plan, 'And once more.\n');
  const after = await run(approveProgram(OWNER, 'moves', name, PLACE));
  assert.equal(after.status.phase, 'stale');
  assert.deepEqual((await codesIn('moves')).slice(1), [
    [`Proposal/${name}`, 'Approved', 'Normal', undefined],
    [`Proposal/${name}`, 'NotApplied', 'Warning', 'person'],
  ]);
  assert.ok(after.status.message);
  assert.ok((await eventsOf('moves')).at(-1)?.message.includes(after.status.message));
});

test("at its run's end: the approved line names the run it waits for, and the pass after the run succeeds adds the applied line alone", async () => {
  factory('ends');
  const name = await filed('ends', 'r-ends');
  await run(approveProgram(OWNER, 'ends', name, PLACE));
  const approved = (await eventsOf('ends')).at(-1);
  assert.equal(approved?.reason, 'Approved');
  assert.ok(approved?.message.includes('r-ends'));
  assert.deepEqual(approved?.metadata.labels, { factory: 'ends', run: 'r-ends', step: 'design', agent: 'implementer' });
  await passAt('succeeded');
  assert.deepEqual((await codesIn('ends')).slice(2), [[`Proposal/${name}`, 'Applied', 'Normal', undefined]]);
});

test('its run called off: a Warning that it was not applied, which waits on nobody', async () => {
  factory('drops');
  const name = await filed('drops', 'r-drops');
  await run(approveProgram(OWNER, 'drops', name, PLACE));
  await passAt('cancelled');
  assert.equal((await run(proposalGet(OWNER, 'drops', name, PLACE))).status.phase, 'dropped');
  assert.deepEqual((await codesIn('drops')).slice(2), [[`Proposal/${name}`, 'NotApplied', 'Warning', undefined]]);
});

test("an agent's approval whose binding is taken back: a Warning that it lapsed, which waits on a person", async () => {
  factory('lapses');
  const name = await filed('lapses', 'r-lapses');
  const rules = [
    { resources: ['proposals/approve'], resourceNames: [], verbs: ['create' as const] },
    { resources: ['workflows'], resourceNames: [], verbs: ['update' as const] },
  ];
  await run(rolePut(OWNER, 'lapses', 'approves', { rules }));
  const subjects = [{ kind: 'Agent' as const, name: 'reviewer' }];
  await run(roleBindingPut(OWNER, 'lapses', 'approves', { roleRef: { kind: 'Role', name: 'approves' }, subjects }));
  const rule: ProposalPolicyRule = {
    id: 'take-lapses',
    answer: 'approve-proposal',
    factory: 'lapses',
    resources: ['workflows'],
    resourceNames: [],
    verbs: ['update'],
    widens: false,
    proposedBy: [],
  };
  writeProposed(ROOT, 'reviewer', { at: new Date().toISOString(), rules: [rule], guidance: [], digest: null });
  await run(POLICY_CONFIRM.handler({ name: 'reviewer', id: rule.id, words: ruleWords(rule) }));
  await run(approveProgram(agentOf('reviewer', 'lapses'), 'lapses', name, PLACE));
  assert.deepEqual((await eventsOf('lapses')).at(-1)?.actor, { kind: 'agent', agent: 'reviewer' });
  await run(roleBindingRemove(OWNER, 'lapses', 'approves'));
  await passAt('succeeded');
  assert.deepEqual((await codesIn('lapses')).slice(2), [[`Proposal/${name}`, 'ApprovalLapsed', 'Warning', 'person']]);
});
