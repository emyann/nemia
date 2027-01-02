/**
 * A definition change at a gate: a step behind a gate signs off a `Proposal` item of its `changes`, and a yes at the gate is the
 * approval of its proposal through the proposal machinery, applied at once, with no second approval asked. An item that widens access
 * starts unanswered: a bare approve is refused before anything is written (the board, `nemia approve` and the MCP port all reach
 * `approveRun`), and only a person accepts it. A no files nothing; an object written since the step read it is recorded stale and nothing
 * is filed. The laws of the choice and of the move are proved (`contracts/change-choice.contract.ts`,
 * `contracts/gate-proposal.contract.ts`); this holds the wiring they cannot see: the Proposal door, the apply and the actor.
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { plantFactory, rewriteRun, runRecord } from '../testing.ts';
import { staged, story } from './story.ts';
import { advanceRun, approveRun, runWith, startRun, tickRun } from '../src/runner.ts';
import { withProposalsPass } from '../src/apply/pass.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import type { Proposal } from 'objects';
import type { ProposalCaller } from '../src/caller/index.ts';
import { eventList } from '../src/event-object/event.verb.ts';
import { ProposalDoor } from '../src/proposal/proposal.store.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { runObject } from '../src/object/run.verb.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { putSkillUse } from '../src/skills/skill-list.store.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-gate-proposal-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main, engineOf, env: ENV });
const PLACE = { home: ROOT };

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { changes: { 'x-shape': 'changes', description: 'The changes to carry out.' } },
  required: ['changes'],
  additionalProperties: false,
});

/** The factory `name`, its tree rendered by hand: an agent `implementer` beside no workflow. */
const factory = (name: string) => {
  const repo = scratch(`wf-gate-proposal-repo-${name}-`);
  plantFactory(
    ROOT,
    name,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(ROOT, 'factories', name, 'tree');
  fs.mkdirSync(path.join(tree, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [], hires: {} }));
  const file = path.join(tree, 'workflows', 'agents', 'implementer.md');
  fs.writeFileSync(file, '---\nrole: Architect\nallowedTools: Read\n---\nDesign the change.\n');
  return file;
};

/** The workflow `act` of a repository: plan, gated, then the card node `act` on plan's `changes`. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'act');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'plan.md'),
    '---\nkind: step\nplace: git\ngate: true\nproduces: plan\noutput: plan.schema.json\n---\nplan it\n',
  );
  fs.writeFileSync(path.join(dir, 'plan.schema.json'), SCHEMA);
  fs.writeFileSync(path.join(dir, 'act.md'), '---\nkind: card\nplace: git\nforEach: plan.changes\n---\nact on them\n');
  return repo;
};

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
/** One pass of the tick over the store with the proposals pass the daemon gives it: it applies what the node approved. */
const applying = () => {
  const b = stage.board();
  Object.assign(b.e, { tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }), tallied: undefined });
  return stage.runWith(b.e, withProposalsPass(tickRun()));
};
const approve = (
  id: string,
  accepted: { node: string; name: string }[] = [],
  declined: { node: string; name: string }[] = [],
  caller?: ProposalCaller,
) => stage.runWith(stage.board().e, approveRun(id, 'plan', undefined, [], caller, { accepted, declined }));
const proposalOf = (factoryName: string, name: string) =>
  stage.runWith(
    stage.board().e,
    Effect.flatMap(ProposalDoor, (d) => d.proposals.read(factoryName, name)),
  );

/** The reasons of the feed's lines about `proposal`, in order. */
const saidOf = async (proposal: Proposal | undefined) =>
  (await stage.runWith(stage.board().e, eventList({ namespace: proposal?.metadata.namespace }))).items
    .filter((event) => event.involved.name === proposal?.metadata.name)
    .map((event) => event.reason);

/** The Agent `implementer` of `factoryName` as it is now, and an item of a gated plan that updates it by `over` of its spec. */
const agentItem = async (factoryName: string, name: string, over: (spec: { keys: Record<string, unknown> }) => object) => {
  const now = await stage.runWith(stage.board().e, currentOf(PLACE, factoryName, 'Agent', 'implementer'));
  const spec = now.spec as { keys: Record<string, unknown> };
  return {
    kind: 'Proposal',
    action: 'create',
    name,
    title: `Change ${name}`,
    body: null,
    applyAt: 'approval',
    objects: [{ kind: 'Agent', name: 'implementer', resourceVersion: now.version, verb: 'update', spec: JSON.stringify(over(spec)) }],
  };
};

/** A run of `act` in `factoryName`, its gated plan signed off with `changes`, waiting at its gate. */
const planned = async (factoryName: string, changes: unknown[]) => {
  const repo = aRepo();
  const run = await stage.runPlaced(startRun({ brief: 'act on them', repo, workflowDir: path.join(repo, 'workflows', 'act') }));
  assert.deepEqual((await pass(run.id)).filed, ['plan']);
  rewriteRun(ROOT, { ...runRecord(ROOT, run.id), factory: factoryName });
  stage.board().settle(`${run.id}-plan`, 'succeeded', { outcome: 'done', summary: 'planned', artifacts: [], needs: null, changes });
  return run.id;
};

/** The changes the gate of `plan` lists for the run `id`, as a read of the run alone serves them: its definition items judged. */
const gateChangesOf = async (id: string) => {
  const e = stage.board().e;
  const inRequest = ((program: Effect.Effect<unknown, unknown>) =>
    stage.runWith(e, Effect.provideService(program, StoreRoot, ROOT))) as never;
  const object = await stage.runWith(
    e,
    Effect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() }, inRequest }), StoreRoot, ROOT),
  );
  return 'status' in object ? (object.status.steps.find((step) => step.name === 'plan')?.gate?.changes ?? []) : [];
};

const sentOf = (id: string) => runRecord(ROOT, id).steps.act?.sent;

describe('a yes at a gate applies a definition change through the proposal machinery', () => {
  const s = story(test);
  s.test('a bare approve files the item as a proposal, approves it as the person who approved the gate, and applies it', async () => {
    const file = factory('plain');
    const id = await planned('plain', [await agentItem('plain', 'wording', (spec) => ({ ...spec, instructions: 'Design it well.\n' }))]);
    await approve(id);
    await pass(id);
    await applying();
    const proposal = await proposalOf('plain', `${id}-act-wording`);
    assert.equal(proposal?.status.phase, 'applied');
    assert.equal(proposal?.status.approvedBy?.by, 'person');
    assert.match(fs.readFileSync(file, 'utf8'), /Design it well/);
    assert.deepEqual(
      sent(id).map((p) => p.act),
      ['approved'],
    );
    assert.deepEqual(await saidOf(proposal), ['Approved', 'Applied'], 'the yes at the gate is the one answer asked of a person');
  });
  for (const decided of [{ how: 'relayed', of: 'ann' } as const, undefined])
    s.test(
      `the proposal a yes approves keeps whose decision the yes was: ${decided === undefined ? 'not said' : decided.how}`,
      async () => {
        const name = decided === undefined ? 'unsaid' : 'passed-on';
        factory(name);
        const id = await planned(name, [await agentItem(name, 'wording', (spec) => ({ ...spec, instructions: 'Design it well.\n' }))]);
        await stage.runWith(stage.board().e, approveRun(id, 'plan', undefined, [], undefined, { accepted: [], declined: [], decided }));
        await pass(id);
        const proposal = await proposalOf(name, `${id}-act-wording`);
        assert.equal(proposal?.status.approvedBy?.by, 'person');
        assert.deepEqual(proposal.status.approvedBy.decided, decided);
      },
    );
  s.test('a yes from one whose roles do not grant the change files it waiting, and the feed says it waits for approval', async () => {
    const file = factory('ungranted');
    const id = await planned('ungranted', [
      await agentItem('ungranted', 'wording', (spec) => ({ ...spec, instructions: 'Design it well.\n' })),
    ]);
    await approve(id, [], [], { kind: 'user', name: 'guest', token: null });
    await pass(id);
    await applying();
    const proposal = await proposalOf('ungranted', `${id}-act-wording`);
    assert.equal(proposal?.status.phase, 'waiting');
    assert.equal(proposal.status.approvedBy, undefined);
    assert.deepEqual(
      sent(id).map((p) => p.act),
      ['waiting'],
    );
    assert.deepEqual(await saidOf(proposal), ['AwaitingApproval']);
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /Design it well/);
  });
  s.test('the gate serves each definition the item changes with its fields diffed, before anyone answers', async () => {
    factory('shown');
    const id = await planned('shown', [await agentItem('shown', 'wording', (spec) => ({ ...spec, instructions: 'Design it well.\n' }))]);
    const [change] = await gateChangesOf(id);
    const [object] = change?.objects ?? [];
    assert.deepEqual([object?.kind, object?.name, object?.verb, object?.access], ['Agent', 'implementer', 'update', 'same']);
    const lines = (object?.fields ?? []).flatMap((field) => field.lines);
    assert.ok(
      lines.some((line) => line.kind === 'added' && line.words.some((word) => word.text.includes('Design it well'))),
      'the line the item adds is served as added',
    );
    assert.ok(
      lines.some((line) => line.kind === 'removed' && line.words.some((word) => word.text.includes('Design the change'))),
      'the line it replaces is served as removed',
    );
    assert.equal(await proposalOf('shown', `${id}-act-wording`), undefined, 'the judgement files nothing');
  });
  s.test('the gate says what the approver should know of an item', async () => {
    const skill = path.join(path.dirname(path.dirname(factory('warned'))), 'skills', 'charts', 'SKILL.md');
    fs.mkdirSync(path.dirname(skill), { recursive: true });
    fs.writeFileSync(skill, '---\nname: charts\ndescription: Draw a chart.\n---\nDraw it.\n');
    putSkillUse(ROOT, 'warned', 'charts', { gets: 'named' });
    const { version } = await stage.runWith(stage.board().e, currentOf(PLACE, 'warned', 'Skill', 'charts'));
    const gone = { kind: 'Skill', name: 'charts', resourceVersion: version, verb: 'delete', spec: null };
    const id = await planned('warned', [{ ...(await agentItem('warned', 'gone', (spec) => spec)), objects: [gone] }]);
    const [change] = await gateChangesOf(id);
    assert.match(change?.warnings?.join() ?? '', /who gets charts/);
  });
  s.test('a no files nothing and is recorded declined', async () => {
    const file = factory('declined');
    const id = await planned('declined', [
      await agentItem('declined', 'wording', (spec) => ({ ...spec, instructions: 'Design it well.\n' })),
    ]);
    await approve(id, [], [{ node: 'act', name: 'wording' }]);
    await pass(id);
    assert.equal(await proposalOf('declined', `${id}-act-wording`), undefined);
    assert.deepEqual(
      sent(id).map((p) => p.act),
      ['declined'],
    );
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /Design it well/);
  });
  s.test('an object written between sign-off and the yes is recorded stale and nothing is filed', async () => {
    const file = factory('moved');
    const id = await planned('moved', [await agentItem('moved', 'wording', (spec) => ({ ...spec, instructions: 'Design it well.\n' }))]);
    fs.writeFileSync(file, '---\nrole: Architect\nallowedTools: Read\n---\nWritten by hand.\n');
    await approve(id);
    await pass(id);
    assert.equal(await proposalOf('moved', `${id}-act-wording`), undefined);
    assert.deepEqual(
      sent(id).map((p) => p.act),
      ['stale'],
    );
  });
});

describe('an item that widens access starts unanswered', () => {
  const s = story(test);
  const widening = (factoryName: string) =>
    agentItem(factoryName, 'wider', (spec) => ({ ...spec, keys: { ...spec.keys, allowedTools: 'Read, Bash(git diff *)' } }));
  s.test('the gate lists what it widens, and a bare approve is refused with nothing written', async () => {
    factory('wide');
    const id = await planned('wide', [await widening('wide')]);
    await assert.rejects(approve(id), (err: Error & { exitCode?: number; _tag?: string }) => {
      assert.equal(err._tag, 'Invalid');
      assert.equal(err.exitCode, 2);
      return true;
    });
    assert.equal(runRecord(ROOT, id).approvals?.length ?? 0, 0);
  });
  s.test('an approval an agent gives may not accept it: Forbidden, nothing written', async () => {
    factory('agentic');
    const id = await planned('agentic', [await widening('agentic')]);
    await assert.rejects(
      stage.runWith(
        stage.board().e,
        approveRun(
          id,
          'plan',
          undefined,
          [],
          { kind: 'agent', agent: 'reviewer', factory: null },
          { accepted: [{ node: 'act', name: 'wider' }], declined: [] },
        ),
      ),
      (err: Error & { _tag?: string }) => {
        assert.equal(err._tag, 'Forbidden');
        return true;
      },
    );
    assert.equal(runRecord(ROOT, id).approvals?.length ?? 0, 0);
  });
  s.test('accepted by name, it applies', async () => {
    const file = factory('taken');
    const id = await planned('taken', [await widening('taken')]);
    await approve(id, [{ node: 'act', name: 'wider' }]);
    await pass(id);
    await applying();
    assert.equal((await proposalOf('taken', `${id}-act-wider`))?.status.phase, 'applied');
    assert.match(fs.readFileSync(file, 'utf8'), /git diff/);
  });
  s.test('declined by name, no proposal exists', async () => {
    factory('refused');
    const id = await planned('refused', [await widening('refused')]);
    await approve(id, [], [{ node: 'act', name: 'wider' }]);
    await pass(id);
    assert.equal(await proposalOf('refused', `${id}-act-wider`), undefined);
    assert.deepEqual(
      sent(id).map((p) => p.act),
      ['declined'],
    );
  });
});

/** What the node recorded for each definition item of the run `id`. */
function sent(id: string) {
  const at = sentOf(id);
  return at !== undefined && 'cards' in at ? (at.proposals ?? []) : [];
}
