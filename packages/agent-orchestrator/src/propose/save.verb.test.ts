/**
 * A factory's Workflow or Agent saved in one call (`saveProgram`), on a scratch store over a templated factory whose tree is rendered by
 * hand: a step
 * sent as its file is written byte for byte and recorded as one applied proposal approved by its caller; every refusal — a step file
 * with problems, a stale version, a caller whose roles grant no approval, an agent saving its own agent's proposal — leaves no proposal
 * behind and the file as it was; a dry run writes nothing; and `saveApprovedFor` says which callers' saves would be approved.
 * Kinds and reasons are asserted, never a sentence.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { runWith as runEngine } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';
import { plantFactory } from '../../testing.ts';
import type { Env } from '../config/config.store.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';
import { currentOf } from './current.verb.ts';
import { undoProgram } from './propose.verb.ts';
import { approveProgram } from '../approval/approve.verb.ts';
import { eventList } from '../event-object/event.verb.ts';
import { saveApprovedFor, saveProgram } from './save.verb.ts';
import { OWNER, type ProposalCaller } from '../caller/index.ts';
import { RoleDoor } from '../role/role.store.ts';

const ROOT = scratch('wf-save-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(engine().layer), program) satisfies Promise<A>;
const PLACE = { home: ROOT, repo: ROOT };
const STEP = '---\nkind: step\nplace: folder\n---\nPlan the change.\n';

/** A factory `name` made from a template, its tree rendered: one workflow `dev` with a step `plan`; its tree's folder. */
function factory(name: string) {
  const repo = scratch(`wf-save-repo-${name}-`);
  plantFactory(
    ROOT,
    name,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(ROOT, 'factories', name, 'tree');
  fs.mkdirSync(path.join(tree, 'workflows', 'dev'), { recursive: true });
  fs.mkdirSync(path.join(tree, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), STEP);
  return path.join(tree, 'workflows', 'dev', 'plan.md');
}

/** The save body of `dev` with its plan step sent as `file`, at `version`. */
const saved = (version: string | undefined, file: string) => ({
  title: 'Save dev',
  objects: [
    { kind: 'Workflow', verb: 'update', metadata: { name: 'dev', resourceVersion: version }, spec: { nodes: [{ name: 'plan', file }] } },
  ],
});

/** The factory `name` with an agent of its own, `drafter`; its file. */
function agentIn(name: string) {
  const file = path.join(path.dirname(factory(name)), '..', 'agents', 'drafter.md');
  fs.writeFileSync(file, '---\nharness: claude\nskills: [outline]\n---\nYou draft.\n');
  return file;
}

/** The save body of `name`'s `drafter` as it reads now, its `skills:` line `skills`. */
const agentSaved = async (name: string, skills: string) => {
  const now = await run(currentOf(PLACE, name, 'Agent', 'drafter'));
  return {
    title: 'Save drafter',
    objects: [
      {
        kind: 'Agent',
        verb: 'update',
        metadata: { name: 'drafter', resourceVersion: now.version },
        spec: { ...(now.spec as object), skills },
      },
    ],
  };
};

/** The version `dev` of `name` is read at now. */
const versionOf = async (name: string) => (await run(currentOf(PLACE, name, 'Workflow', 'dev'))).version ?? undefined;

/** The proposals `name` holds. */
const proposalsOf = (name: string) => run(Effect.flatMap(ProposalDoor, (d) => d.proposals.list(name)));

/** The refusal a program fails with: its `_tag` and the reason of its first cause. */
const refusalOf = async (program: Effect.Effect<unknown, unknown, any>) => {
  const err = (await run(Effect.flip(program))) as {
    _tag: string;
    details?: { causes?: readonly { reason?: string; line?: number; column?: number }[] };
  };
  return { _tag: err._tag, reason: err.details?.causes?.[0]?.reason, causes: err.details?.causes ?? [] };
};

const GUEST: ProposalCaller = { kind: 'user', name: 'guest', token: null };
const AGENT: ProposalCaller = {
  kind: 'agent',
  agent: 'implementer',
  holds: 'agent',
  factory: 'agented',
  run: null,
  workflow: null,
  step: null,
  asks: false,
};

describe('a save files a proposal and approves it in one call', () => {
  test('a step sent as its file is written byte for byte and recorded as one applied proposal approved by the person', async () => {
    const file = factory('ok');
    const sent = `${STEP}# a comment, kept\n`;
    const answered = await run(saveProgram(OWNER, 'ok', saved(await versionOf('ok'), sent), PLACE, false));
    assert.equal(fs.readFileSync(file, 'utf8'), sent);
    const filed = await proposalsOf('ok');
    assert.deepEqual(
      filed.map((p) => [p.metadata.name, p.status.phase, p.status.approvedBy?.by]),
      [[answered.metadata.name, 'applied', 'person']],
    );
    assert.deepEqual(
      (await run(eventList({ namespace: 'ok' }))).items.map((e) => e.reason),
      ['Approved', 'Applied'],
      'the feed says no proposal waited on a person',
    );
    const undo = await run(undoProgram(OWNER, 'ok', answered.metadata.name, PLACE));
    const back = await run(approveProgram(OWNER, 'ok', undo.metadata.name, PLACE));
    assert.equal(back.status.phase, 'applied', back.status.message);
    assert.equal(fs.readFileSync(file, 'utf8'), STEP, 'the undo puts the old bytes back');
  });

  test('REFUSED Invalid: a step file with problems is refused with positioned causes, the file left and no proposal filed', async () => {
    const file = factory('bad');
    const refused = await refusalOf(
      saveProgram(
        OWNER,
        'bad',
        saved(await versionOf('bad'), '---\nkind: step\nplace: folder\nbogus: 1\nworse: 2\n---\nPlan.\n'),
        PLACE,
        false,
      ),
    );
    assert.equal(refused._tag, 'Invalid');
    assert.deepEqual(
      refused.causes.map((c) => [c.line, c.column]),
      [
        [4, 1],
        [5, 1],
      ],
      'one cause for each problem, each placed',
    );
    assert.equal(fs.readFileSync(file, 'utf8'), STEP);
    assert.deepEqual(await proposalsOf('bad'), []);
  });

  test("REFUSED Invalid: a save is checked when filed even where the factory holds an upgrade's resolutions, and nothing is filed", async () => {
    const file = factory('resolving');
    fs.writeFileSync(path.join(ROOT, 'factories', 'resolving', 'resolutions.json'), JSON.stringify({ to: '0.2.0', choices: {} }));
    const refused = await refusalOf(
      saveProgram(
        OWNER,
        'resolving',
        saved(await versionOf('resolving'), '---\nkind: step\nplace: folder\nbogus: 1\n---\nPlan.\n'),
        PLACE,
        false,
      ),
    );
    assert.equal(refused._tag, 'Invalid');
    assert.equal(refused.causes.length, 1);
    assert.equal(fs.readFileSync(file, 'utf8'), STEP);
    assert.deepEqual(await proposalsOf('resolving'), []);
  });

  test('REFUSED Conflict: a stale version writes nothing and files nothing', async () => {
    const file = factory('stale');
    const was = await versionOf('stale');
    const refused = await refusalOf(saveProgram(OWNER, 'stale', saved(`${Number(was) - 1}`, `${STEP}x\n`), PLACE, false));
    assert.equal(refused._tag, 'Conflict');
    assert.equal(fs.readFileSync(file, 'utf8'), STEP);
    assert.deepEqual(await proposalsOf('stale'), []);
  });

  test('REFUSED Forbidden Ungranted: a caller whose roles grant no approval files nothing, where two calls would have left a proposal waiting', async () => {
    const file = factory('guarded');
    const refused = await refusalOf(saveProgram(GUEST, 'guarded', saved(await versionOf('guarded'), `${STEP}x\n`), PLACE, false));
    assert.deepEqual([refused._tag, refused.reason], ['Forbidden', 'Ungranted']);
    assert.equal(fs.readFileSync(file, 'utf8'), STEP);
    assert.deepEqual(await proposalsOf('guarded'), []);
  });

  test('REFUSED Forbidden OwnAgent: an agent saving in its own factory is never its own approver, and nothing is filed', async () => {
    const file = factory('agented');
    const refused = await refusalOf(saveProgram(AGENT, 'agented', saved(await versionOf('agented'), `${STEP}x\n`), PLACE, false));
    assert.deepEqual([refused._tag, refused.reason], ['Forbidden', 'OwnAgent']);
    assert.equal(fs.readFileSync(file, 'utf8'), STEP);
    assert.deepEqual(await proposalsOf('agented'), []);
  });

  test('a dry run judges everything and writes nothing: the file is as it was and no proposal is filed', async () => {
    const file = factory('dry');
    const answered = await run(saveProgram(OWNER, 'dry', saved(await versionOf('dry'), `${STEP}x\n`), PLACE, true));
    assert.deepEqual(
      answered.status.changes.map((c) => [c.resource, c.name, c.verb]),
      [['workflows', 'dev', 'update']],
      'the answer is the proposal as it would be filed',
    );
    assert.equal(fs.readFileSync(file, 'utf8'), STEP);
    assert.deepEqual(await proposalsOf('dry'), []);
  });

  test('a user bound to admin saves only while it holds own-proposals, since a save is a proposal it files and approves', async () => {
    const file = factory('kept');
    const kim: ProposalCaller = { kind: 'user', name: 'kim', token: null };
    const handed = (role: string) =>
      run(
        Effect.flatMap(RoleDoor, (door) =>
          door.bindings.write({
            namespace: 'kept',
            name: role,
            since: new Date().toISOString(),
            spec: { roleRef: { kind: 'ClusterRole', name: role }, subjects: [{ kind: 'User', name: 'kim' }] },
          }),
        ),
      );
    const savedByKim = async () => saveProgram(kim, 'kept', saved(await versionOf('kept'), `${STEP}More.\n`), PLACE, false);
    await handed('admin');
    const refused = await refusalOf(await savedByKim());
    assert.deepEqual([refused._tag, refused.reason], ['Forbidden', 'Ungranted']);
    assert.equal(await run(saveApprovedFor(kim, 'kept', 'Workflow', 'dev', PLACE)), false);
    assert.equal(fs.readFileSync(file, 'utf8'), STEP);
    assert.deepEqual(await proposalsOf('kept'), []);
    await handed('own-proposals');
    assert.equal(await run(saveApprovedFor(kim, 'kept', 'Workflow', 'dev', PLACE)), true);
    await run(await savedByKim());
    assert.equal(fs.readFileSync(file, 'utf8'), `${STEP}More.\n`);
  });

  test('saveApprovedFor is true for the person and false for a caller with no approval and for an agent', async () => {
    factory('says');
    assert.equal(await run(saveApprovedFor(OWNER, 'says', 'Workflow', 'dev', PLACE)), true);
    assert.equal(await run(saveApprovedFor(GUEST, 'says', 'Workflow', 'dev', PLACE)), false);
    assert.equal(await run(saveApprovedFor({ ...AGENT, factory: 'says' }, 'says', 'Workflow', 'dev', PLACE)), false);
    assert.equal(await run(saveApprovedFor(OWNER, 'says', 'Factory', 'says', PLACE)), true);
    assert.equal(await run(saveApprovedFor(GUEST, 'says', 'Factory', 'says', PLACE)), false);
    assert.equal(await run(saveApprovedFor({ ...AGENT, factory: 'says' }, 'says', 'Factory', 'says', PLACE)), false);
  });

  test("a factory's own agent is saved the same way: one applied proposal, its file written with the skill, and its approval judged as an agent's", async () => {
    const file = agentIn('drafts');
    const answered = await run(saveProgram(OWNER, 'drafts', await agentSaved('drafts', 'outline, tidy'), PLACE, false));
    assert.match(fs.readFileSync(file, 'utf8'), /^skills:.*tidy/m);
    assert.deepEqual(
      (await proposalsOf('drafts')).map((p) => [p.metadata.name, p.status.phase, p.status.changes.map((c) => c.resource)]),
      [[answered.metadata.name, 'applied', ['agents']]],
    );
    assert.equal(await run(saveApprovedFor(OWNER, 'drafts', 'Agent', 'drafter', PLACE)), true);
    assert.equal(await run(saveApprovedFor(GUEST, 'drafts', 'Agent', 'drafter', PLACE)), false);
  });

  test('REFUSED: an agent its own door refuses, and a caller with no approval, file nothing and leave the file', async () => {
    const file = agentIn('undrafted');
    const was = fs.readFileSync(file, 'utf8');
    const door = await refusalOf(saveProgram(OWNER, 'undrafted', await agentSaved('undrafted', '../out'), PLACE, false));
    assert.equal(door._tag, 'Invalid');
    const guest = await refusalOf(saveProgram(GUEST, 'undrafted', await agentSaved('undrafted', 'tidy'), PLACE, false));
    assert.deepEqual([guest._tag, guest.reason], ['Forbidden', 'Ungranted']);
    assert.equal(fs.readFileSync(file, 'utf8'), was);
    assert.deepEqual(await proposalsOf('undrafted'), []);
  });
});
