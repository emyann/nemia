/**
 * Revisions: the definition index's revision of each kind and name, the pins a run records of what it resolved, the drift between the
 * two, and `nemia refresh`.
 *
 * What is proven here, each at shipped defaults: a run that has filed nothing resolves the folder afresh on every pass, so an edit made
 * while it waits `--after` reaches its first step's prompt and its pins; a run that has filed keeps its freeze; a pin is the
 * definition's revision, which an edit moves; the verb re-pins and the next try is filed on the new revision with the prompt
 * re-rendered; a filing whose
 * closeout schema has moved starts a fresh session, and one whose schema has not still resumes; a try a pass filed and died before writing
 * down is adopted on the fields, schema and pins its filing wrote; a folder whose steps are a set
 * `nemia start` refuses is not taken, and a kind that stops reading between passes stops that run alone; and the verb's refusals.
 *
 * The place is the stand-in (`testPlace`): the subject is the pin, not git, and the steps work in the checkout itself. Each
 * team is given a folder, an agent and a skill named for itself, so no test's edit of a kind moves another's number.
 */
import {
  agentDirOf,
  askNames,
  askText,
  keepSteps,
  markerText,
  plantAsk,
  plantRun,
  rewriteRun,
  runRecord,
  runText,
  stepsOfRecord,
} from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import type { StoreRoot as Root } from '../src/config/root.store.ts';
import type { Kept, Resolved } from '../src/revisions/pin.verb.ts';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { digestOf, followedSteps, gatesKept, kindsDrift, stepsDrift, type Pin } from '../src/revisions/revisions.ts';
import { advanceRun, approveRun, driftNow, startRun, retryRun, runWith as runEngine } from '../src/runner.ts';
import { addFactoryAt, attachWorkflowAt, factoryText, plantFactory } from '../testing.ts';
import { frozenDir } from '../src/record/places.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';

import { stepTaskId } from '../src/record/record.ts';
import { stepsNow as stepsOf } from './steps-now.ts';
import { definitionRevisionsNow } from '../src/definition-index/definition-index.store.ts';
import type { StepSpec } from '../src/step/step.ts';
import { budgetOf } from '../src/budget/budget.ts';
import { behindNow, followPass, passRevisions, pinPass, resolvedNow } from '../src/revisions/pin.verb.ts';
import { refreshRun } from '../src/revisions/pin.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import { metered } from '../src/meter/tally.store.ts';
import { writeRules } from '../src/factory/rules/rules.store.ts';
import { followed } from './factory-planted.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { agentDoorMemory } from '../src/agents/agent-memory.store.ts';
import { AgentDoor } from '../src/agents/agent-door.store.ts';
import { AgentName } from '../src/agents/agents.model.ts';
import { SkillDoor, skillDoorOver, skillFiles } from '../src/skills/skill-door.store.ts';
import { Invalid } from '../src/refusal/refusal.ts';
import { anAgent } from './agent-walks.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-revisions-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const { runWith, runPlaced } = stage;

/** A program of the pin pass run to its end at this file's store, which the doors read the files of. */
const rooted = <A, E>(program: Effect.Effect<A, E, Root>) =>
  Effect.runSync(program.pipe(Effect.provideService(StoreRoot, ROOT))) satisfies A;
/** A pass's reader of what a resolve reads, made at this file's store: one per pass, shared by every resolve handed it. */
/** `program` run at this file's store to its end, for a program that reads the keyspace and so cannot be run at once. */
const rootedLater = <A, E>(program: Effect.Effect<A, E, Root>) =>
  Effect.runPromise(program.pipe(Effect.provideService(StoreRoot, ROOT))) satisfies Promise<A>;
const aPass = () => rooted(passRevisions());
/** What `resolvedNow` answers a run, at this file's store, read as the verb's own three answers. */
const resolve = async (...args: Parameters<typeof resolvedNow>) => {
  const made: Resolved | Kept | undefined = await rootedLater(resolvedNow(...args));
  return made;
};

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/** The engine's stand-in, with what each task was filed with: a filing is read off `tasks`, and settled by hand. */
const board = () => {
  const { e, tasks, end } = stage.board();
  return { e, tasks, settle: end };
};

/** A workflow folder, its agent and its skill, each named for the team: what a test edits, and the names its pins carry. */
type Team = { dir: string; name: string; agent: string; skill: string; agentFile: string; stepFile: string };

let teams = 0;

/** A team of one step `build` on `place: git`, with an agent of its own given one skill of its own. */
function team(note = "The step's own note.") {
  teams += 1;
  const name = `team-${teams}`;
  const [agent, skill] = [`builder-${teams}`, `build-a-thing-${teams}`];
  const root = ROOT;
  const dir = path.join(root, 'workflows', name);
  fs.mkdirSync(path.join(root, 'workflows', 'agents'), { recursive: true });
  fs.mkdirSync(path.join(root, 'workflows', 'skills', skill), { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  const [stepFile, agentFile] = [path.join(dir, 'build.md'), path.join(root, 'workflows', 'agents', `${agent}.md`)];
  fs.writeFileSync(stepFile, `---\nkind: step\nplace: git\nagent: ${agent}\n---\n${note}\n`);
  fs.writeFileSync(agentFile, `---\nskills: ${skill}\n---\nYou build.\n`);
  fs.writeFileSync(
    path.join(root, 'workflows', 'skills', skill, 'SKILL.md'),
    `---\nname: ${skill}\ndescription: Use this when a thing is to be built.\n---\nHow to build a thing.\n`,
  );
  {
    const made: Team = { dir, name, agent, skill, agentFile, stepFile };
    return made;
  }
}

/** A repository with one commit, so `nemia start` has a base to record and `--after` a branch to wait for. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

/** The step's rendered prompt, as the session is given it. */
const promptOf = (id: string, step: string) => fs.readFileSync(path.join(agentDirOf(ROOT, id, step), 'prompt.md'), 'utf8');

/** The pin of one kind and name on a record. */
const pinOf = (pinned: readonly Pin[] | undefined, kind: Pin['kind'], name: string) =>
  (pinned ?? []).find((p) => p.kind === kind && p.name === name) satisfies Pin | undefined;

const KINDS = { workflow: 'Workflow', agent: 'Agent', skill: 'Skill' } as const;

/** The revision the definition index numbers a definition at now, as a run's pin is numbered: the factory's rules by the factory's name. */
const revisionOf = (kind: Pin['kind'], name: string, namespace = 'default') =>
  rootedLater(
    Effect.map(definitionRevisionsNow(true), (table) => (kind === 'rules' ? table.words(name) : table.of(KINDS[kind], namespace, name))),
  );

const started = (dir: string, repo: string, how: { after?: string[]; isolate?: boolean; factory?: string } = {}) =>
  runPlaced(startRun({ brief: 'build a thing', repo, workflowDir: dir, isolate: false, ...how }));

/** A script a check runs: it prints `word`. */
const helperSaying = (word: string) => `console.log(${JSON.stringify(word)});\n`;

/** The team's step given the check `line`, and a `helper.ts` beside it printing `word`: the team, edited in place. */
function checked(t: Team, line: string, word: string) {
  fs.writeFileSync(t.stepFile, `---\nkind: step\nplace: git\nagent: ${t.agent}\ncheck: ${line}\n---\nBuild it.\n`);
  fs.writeFileSync(path.join(t.dir, 'helper.ts'), helperSaying(word));
  return t satisfies Team;
}

/** The run's copy of its workflow folder, as its record names it now. */
const frozenOf = (id: string) => frozenDir(ROOT, String(runRecord(ROOT, id).workflowFiles));

/** The environment the run's `build` check is filed with, once `build` is filed and has signed off. */
async function checkEnvAfterBuild(b: ReturnType<typeof board>, id: string) {
  await runWith(b.e, advanceRun(runRecord(ROOT, id)));
  b.settle(`${id}-build`, 'succeeded', { closeout: SIGNED });
  await runWith(b.e, advanceRun(runRecord(ROOT, id)));
  return (b.tasks.get(`${id}-build-check`)!.spec.config?.env ?? {}) satisfies Record<string, string>;
}

/** `branch` merged into `repo`'s checkout and committed, as a person lands a result by hand: what `--after` waits for. */
const shippedByHand = (repo: string, branch: string) => {
  stage.place().world.stage(repo, branch);
  stage.place().world.commit(repo, `merge ${branch}`);
};

describe('a folder edited around a run: what it pins, what the index numbers, and what `nemia refresh` takes', () => {
  const s = story(test);
  s.test(
    'a run that has filed nothing resolves the folder afresh: an edit made while it waits `--after` reaches its first step',
    async () => {
      const repo = aRepo();
      const first = team();
      const parent = await started(first.dir, repo, { isolate: true });
      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, parent.id)));
      b.settle(`${parent.id}-build`, 'succeeded', { closeout: SIGNED });
      const done = await runWith(b.e, advanceRun(runRecord(ROOT, parent.id)));
      assert.equal(done.status, 'succeeded', 'the parent is finished');
      shippedByHand(repo, runRecord(ROOT, parent.id).branch!);

      const t = team('Do it as asked.');
      const run = await started(t.dir, repo, { after: [parent.id], isolate: true });
      const before = runRecord(ROOT, run.id).pinned;
      assert.equal(
        pinOf(before, 'agent', t.agent)!.n,
        await revisionOf('agent', t.agent),
        'the run records the revision of each kind it resolved at the start',
      );

      fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
      fs.writeFileSync(t.stepFile, `---\nkind: step\nplace: git\nagent: ${t.agent}\n---\nDo it differently.\n`);

      const pass = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      assert.deepEqual(pass.filed, ['build'], 'the parent landed, so the first step is filed');
      const after = runRecord(ROOT, run.id);
      const agentNow = pinOf(after.pinned, 'agent', t.agent)!.n;
      assert.equal(agentNow, await revisionOf('agent', t.agent), 'the edited agent is pinned at its new revision');
      assert.ok(agentNow > pinOf(before, 'agent', t.agent)!.n, 'which is past the one it was pinned at');
      assert.equal(
        pinOf(after.pinned, 'workflow', t.name)!.n,
        await revisionOf('workflow', t.name),
        'and so is the folder, whose files and agents it digests',
      );
      assert.equal(
        pinOf(after.pinned, 'skill', t.skill)!.n,
        pinOf(before, 'skill', t.skill)!.n,
        'the skill nobody edited keeps its revision',
      );
      assert.match(promptOf(run.id, 'build'), /You build it differently/, 'the edit reaches the prompt the session reads');
      assert.match(b.tasks.get(`${run.id}-build`)!.spec.brief, /Do it differently/, 'and the edited step reaches the brief');
      assert.deepEqual(
        after.steps.build?.pinned?.map((p) => [p.kind, p.n]),
        [
          ['agent', agentNow],
          ['skill', pinOf(before, 'skill', t.skill)!.n],
        ],
        "the step's own record says which revisions its try ran on",
      );
    },
  );
  s.test(
    "the factory's rules are a kind of their own: a run in a factory pins their revision, and an edit while it waits is numbered",
    async () => {
      const t = team();
      const repo = aRepo();
      const factory = `factory-${t.name}`;
      addFactoryAt(ROOT, { name: factory, volumes: [repo].map((r) => `${r}:rw`) });
      attachWorkflowAt(ROOT, { factory, workflow: t.name });
      writeRules(ROOT, { name: factory }, 'Never push on a Friday.');
      const parent = await started(team().dir, repo, { isolate: true });
      const run = await started(t.dir, repo, { after: [parent.id], isolate: true, factory });

      const rulesAt = pinOf(runRecord(ROOT, run.id).pinned, 'rules', factory)!.n;
      assert.equal(rulesAt, await revisionOf('rules', factory), "the run records the revision of its factory's rules, beside the rest");

      writeRules(ROOT, { name: factory }, 'Never push on a Friday, nor on a Monday.');
      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

      const rulesNow = pinOf(runRecord(ROOT, run.id).pinned, 'rules', factory)!.n;
      assert.equal(rulesNow, await revisionOf('rules', factory), 'the rules edited while the run waits are pinned at their new revision');
      assert.ok(rulesNow > rulesAt, 'which is past the one the run was started on');
      assert.match(promptOf(run.id, 'build'), /nor on a Monday/, "and the new rules reach the prompt the step's session reads");
    },
  );
  s.test(
    'a run that has filed keeps its pins: the folder edited after its first filing reaches neither the record nor the prompt',
    async () => {
      const t = team();
      const run = await started(t.dir, aRepo());
      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      const pinned = runRecord(ROOT, run.id).pinned;

      fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nSomething else entirely.\n`);
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

      assert.deepEqual(runRecord(ROOT, run.id).pinned, pinned, 'the pins are the ones it filed on');
      assert.doesNotMatch(promptOf(run.id, 'build'), /Something else/, 'and the prompt is the one it was rendered with');
    },
  );
  s.test(
    'a run that has filed keeps the workflow it froze: the step after its first is filed from the freeze, never the folder edited since',
    async () => {
      const t = team();
      fs.writeFileSync(path.join(t.dir, 'review.md'), '---\nkind: step\nafter: build\nplace: git\n---\nreview it\n');
      const run = await started(t.dir, aRepo());
      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      fs.writeFileSync(path.join(t.dir, 'review.md'), '---\nkind: step\nafter: build\nplace: git\n---\nsomething else entirely\n');
      b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      const brief = b.tasks.get(`${run.id}-review`)!.spec.brief;
      assert.match(brief, /review it/, 'the step after it is filed from the freeze');
      assert.doesNotMatch(brief, /something else/);
      assert.deepEqual(
        stepsOfRecord(ROOT, run.id).map((step) => step.name),
        ['build', 'review'],
      );
    },
  );
  s.test(
    'a filed run in a factory that follows takes the folder edited after its first filing at its next try, and adds no step',
    async () => {
      const t = team();
      const repo = aRepo();
      const factory = `follows-${t.name}`;
      addFactoryAt(ROOT, { name: factory, volumes: [repo].map((r) => `${r}:rw`) });
      attachWorkflowAt(ROOT, { factory, workflow: t.name });
      followed(ROOT, factory, 'follow');
      const run = await started(t.dir, repo, { factory });
      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      b.settle(`${run.id}-build`, 'failed');
      const filedAt = pinOf(runRecord(ROOT, run.id).pinned, 'agent', t.agent)!.n;
      assert.equal(
        (await rootedLater(followPass(runRecord(ROOT, run.id), ['build']))).wrote,
        false,
        'a filing due with no edit re-pins nothing',
      );

      fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou follow the files.\n`);
      fs.writeFileSync(path.join(t.dir, 'extra.md'), `---\nkind: step\nplace: git\nagent: ${t.agent}\n---\nA step added since.\n`);
      await assert.rejects(
        runPlaced(refreshRun(run.id)),
        (err: Error & { _tag?: string; details?: { causes?: { field?: string }[] } }) =>
          err._tag === 'Conflict' && err.details?.causes?.[0]?.field === 'factory',
      );
      await runWith(b.e, retryRun(run.id, 'build', { mode: 'fresh' }));
      const repinned = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      assert.deepEqual(repinned.tried, [], 'the pass that re-pins files nothing');
      const followedTo = pinOf(runRecord(ROOT, run.id).pinned, 'agent', t.agent)!.n;
      assert.equal(followedTo, await revisionOf('agent', t.agent), 'the run takes the edited agent with no refresh asked');
      assert.ok(followedTo > filedAt, 'at a revision past the one it filed on');
      const filed = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      assert.deepEqual(filed.tried, ['build'], 'and the next pass files the retry');

      const after = runRecord(ROOT, run.id);
      assert.equal(pinOf(after.steps.build?.pinned, 'agent', t.agent)!.n, followedTo, 'and the retry is filed on it');
      assert.match(promptOf(run.id, 'build'), /You follow the files/, 'its prompt rendered again');
      assert.deepEqual(Object.keys(after.steps), ['build'], 'the step added to the folder is not added to the run');
      assert.equal(markerText(ROOT, run.id, 'refresh') !== undefined, false, 'and no refresh ask was written');
    },
  );
  s.test(
    'a finished run in a factory that follows keeps its pins, its workflow and its prompts through a full pass after an edit',
    async () => {
      const t = team();
      const repo = aRepo();
      const factory = `follows-done-${t.name}`;
      addFactoryAt(ROOT, { name: factory, volumes: [repo].map((r) => `${r}:rw`) });
      attachWorkflowAt(ROOT, { factory, workflow: t.name });
      followed(ROOT, factory, 'follow');
      const run = await started(t.dir, repo, { factory });
      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
      assert.equal((await runWith(b.e, advanceRun(runRecord(ROOT, run.id)))).status, 'succeeded', 'the run is finished');
      const { pinned, stepsFiles } = runRecord(ROOT, run.id);
      const prompt = promptOf(run.id, 'build');

      fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nWritten after it finished.\n`);
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      assert.deepEqual(
        [runRecord(ROOT, run.id).pinned, runRecord(ROOT, run.id).stepsFiles],
        [pinned, stepsFiles],
        'its pins and workflow are the ones it ran on',
      );
      assert.equal(promptOf(run.id, 'build'), prompt, 'and so is the prompt its step was given');
    },
  );
  s.test(
    "a run keeps the settings it started with: the factory's value changed after it started, its steps still read the old one",
    async () => {
      const t = team();
      const repo = aRepo();
      const factory = `keeps-${t.name}`;
      addFactoryAt(ROOT, { name: factory, volumes: [repo].map((r) => `${r}:rw`) });
      attachWorkflowAt(ROOT, { factory, workflow: t.name });
      fs.writeFileSync(
        path.join(t.dir, 'WORKFLOW.md'),
        '---\ndescription: keeps its settings\nsettings:\n  word:\n    type: string\n    description: what the step says\n    default: none\n---\n',
      );
      fs.writeFileSync(t.stepFile, `---\nkind: step\nplace: git\nagent: ${t.agent}\n---\nSay \${{ settings.word }}.\n`);
      const setWord = (word: string) =>
        plantFactory(ROOT, factory, JSON.stringify({ ...JSON.parse(factoryText(ROOT, factory) ?? '{}'), settings: { word } }));
      setWord('one');
      const run = await started(t.dir, repo, { factory });
      assert.deepEqual(runRecord(ROOT, run.id).settings, { word: 'one' });
      setWord('two');
      assert.match(stepsOf(runRecord(ROOT, run.id), ROOT)[0]?.body ?? '', /Say one\./);
    },
  );
  s.test("a pin's number is the definition's revision: an edit moves it, and the content back as it was takes a higher one", async () => {
    const t = team();
    const run = await started(t.dir, aRepo());
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const first = pinOf(runRecord(ROOT, run.id).pinned, 'agent', t.agent)!.n;
    assert.equal(
      first,
      await revisionOf('agent', t.agent),
      'resolved at the start and again on the pass, with no edit, the pin is the revision',
    );

    const was = fs.readFileSync(t.agentFile, 'utf8');
    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const edited = pinOf(runRecord(ROOT, run.id).pinned, 'agent', t.agent)!.n;
    assert.equal(edited, await revisionOf('agent', t.agent), 'the edit is pinned at the revision it stands at');
    assert.ok(edited > first, 'which is past the one before it');

    fs.writeFileSync(t.agentFile, was);
    const again = await started(t.dir, aRepo());
    const back = pinOf(runRecord(ROOT, again.id).pinned, 'agent', t.agent)!.n;
    assert.equal(back, await revisionOf('agent', t.agent), 'a run resolving the content as it was is pinned at the revision it stands at');
    assert.ok(back > edited, 'a revert is a new, higher revision, never the old number again');
  });
  s.test(
    'a step waiting at a gate that names a role keeps it through a refresh that edits the gate out, and only a holder answers',
    async () => {
      const t = team();
      const file = fs.readFileSync(t.stepFile, 'utf8');
      fs.writeFileSync(t.stepFile, file.replace('kind: step\n', 'kind: step\ngate: { role: signer }\n'));
      const later = path.join(t.dir, 'ship.md');
      const ship = `---\nkind: step\nplace: git\nafter: build\nagent: ${t.agent}\n---\nShip it.\n`;
      fs.writeFileSync(later, ship.replace('kind: step\n', 'kind: step\ngate: { role: signer }\n'));
      const run = await started(t.dir, aRepo());
      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
      fs.writeFileSync(t.stepFile, file);
      fs.writeFileSync(later, ship);
      await runPlaced(refreshRun(run.id));
      const passed = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      assert.equal(passed.status, 'awaiting approval', 'the run still waits at the gate');
      await assert.rejects(runWith(b.e, approveRun(run.id, 'build')), (err: { _tag?: string }) => err._tag === 'Forbidden');
      assert.equal(
        stepsOfRecord(ROOT, run.id).find((s) => s.name === 'ship')?.gateRole,
        'signer',
        'and a step not filed yet keeps its own',
      );
      await runWith(b.e, approveRun(run.id, 'build', undefined, [], OWNER));
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      b.settle(`${run.id}-ship`, 'succeeded', { closeout: SIGNED });
      assert.equal((await runWith(b.e, advanceRun(runRecord(ROOT, run.id)))).status, 'awaiting approval');
      await runWith(b.e, approveRun(run.id, 'ship', undefined, [], OWNER));
      assert.equal((await runWith(b.e, advanceRun(runRecord(ROOT, run.id)))).status, 'succeeded');
    },
  );

  s.test('`nemia refresh` re-pins, and the next try is filed on the new revision with its prompt rendered again', async () => {
    const t = team();
    const run = await started(t.dir, aRepo());
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.settle(`${run.id}-build`, 'failed');

    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
    const [workflowWas, agentWas] = [
      pinOf(runRecord(ROOT, run.id).pinned, 'workflow', t.name)!.n,
      pinOf(runRecord(ROOT, run.id).pinned, 'agent', t.agent)!.n,
    ];
    const drift = await runPlaced(refreshRun(run.id));
    assert.deepEqual(
      drift.map((d) => [d.kind, d.name, d.pinned, d.now]),
      [
        ['workflow', t.name, workflowWas, await revisionOf('workflow', t.name)],
        ['agent', t.agent, agentWas, await revisionOf('agent', t.agent)],
      ],
      'the verb answers with the drift it was asked on, per kind',
    );

    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const agentNow = pinOf(runRecord(ROOT, run.id).pinned, 'agent', t.agent)!.n;
    assert.equal(agentNow, await revisionOf('agent', t.agent), 'the pass takes the new revisions');
    assert.match(promptOf(run.id, 'build'), /You build it differently/, 'and renders the prompt again');
    assert.equal(markerText(ROOT, run.id, 'refresh') !== undefined, false, 'the ask is spent, its file taken off');
    assert.equal(
      pinOf(runRecord(ROOT, run.id).steps.build?.pinned, 'agent', t.agent)!.n,
      agentWas,
      'the try that already ran keeps the revision it ran on',
    );

    await runWith(b.e, retryRun(run.id, 'build', { mode: 'fresh' }));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.deepEqual(
      runRecord(ROOT, run.id).steps.build?.pinned?.map((p) => [p.kind, p.n]),
      [
        ['agent', agentNow],
        ['skill', pinOf(runRecord(ROOT, run.id).pinned, 'skill', t.skill)!.n],
      ],
      'and the retry is filed on them',
    );
  });
  s.test('a script changed in the workflow folder once the run filed its first step does not reach the run in flight', async () => {
    const t = checked(team(), 'node "$WF_WORKFLOW_FILES/helper.ts"', 'first');
    const run = await started(t.dir, aRepo());
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    fs.writeFileSync(path.join(t.dir, 'helper.ts'), helperSaying('second'));
    const env = await checkEnvAfterBuild(b, run.id);
    assert.ok(env.WF_WORKFLOW_FILES, "the check is told the run's copy of its workflow folder");
    assert.match(fs.readFileSync(path.join(env.WF_WORKFLOW_FILES, 'helper.ts'), 'utf8'), /first/, 'the script as it was at the start');
    assert.equal(env.WF_WORKFLOW_FILES, frozenOf(run.id), "the record's copy");
  });
  s.test('`nemia refresh` moves the check line and its scripts together, and leaves the old copy where it was', async () => {
    const t = checked(team(), 'node "$WF_WORKFLOW_FILES/helper.ts"', 'first');
    const run = await started(t.dir, aRepo());
    const before = frozenOf(run.id);
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    checked(t, 'node "$WF_WORKFLOW_FILES/helper.ts" --again', 'second');
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const after = frozenOf(run.id);
    assert.notEqual(after, before, 'the record names a new copy');
    assert.match(fs.readFileSync(path.join(after, 'helper.ts'), 'utf8'), /second/, 'holding the new script');
    assert.match(fs.readFileSync(path.join(before, 'helper.ts'), 'utf8'), /first/, 'and the old copy is still on disk, unchanged');
    b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const check = b.tasks.get(`${run.id}-build-check`)!.spec;
    assert.match(check.brief, /--again/, 'the new check line');
    assert.equal(check.config?.env?.WF_WORKFLOW_FILES, after, 'is told the new copy');
  });
  s.test('a check whose line names a script its folder never held is filed with a line that names it', async () => {
    const t = checked(team(), 'node "$WF_WORKFLOW_FILES/gone.ts"', 'first');
    const run = await started(t.dir, aRepo());
    const b = board();
    await checkEnvAfterBuild(b, run.id);
    const check = b.tasks.get(`${run.id}-build-check`)?.spec ?? assert.fail('the check is filed');
    const command = check.config?.command?.at(-1) ?? assert.fail('it runs a line');
    assert.equal(check.brief, 'node "$WF_WORKFLOW_FILES/gone.ts"', 'told as its own line');
    assert.ok(command.endsWith(check.brief) && command.includes('step build'), command);
  });
  s.test('the carried folder beside the workflows is frozen at the start, told to the check, and frozen again by a refresh', async () => {
    const t = checked(team(), 'node "$WF_CARRIED_FILES/shared.ts"', 'unused');
    const carried = path.join(path.dirname(t.dir), 'carried');
    fs.mkdirSync(path.join(carried, 'deep'), { recursive: true });
    fs.writeFileSync(path.join(carried, 'shared.ts'), helperSaying('first'));
    fs.writeFileSync(path.join(carried, 'deep', 'more.ts'), helperSaying('deep'));
    const run = await started(t.dir, aRepo());
    const before = runRecord(ROOT, run.id).carriedFiles;
    assert.equal(typeof before, 'string', 'the record names the copy');
    const copy = frozenDir(ROOT, String(before));
    assert.match(fs.readFileSync(path.join(copy, 'shared.ts'), 'utf8'), /first/);
    assert.match(fs.readFileSync(path.join(copy, 'deep', 'more.ts'), 'utf8'), /deep/, 'at any depth');
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const session = b.tasks.get(`${run.id}-build`)!.spec;
    assert.equal(session.config?.env?.WF_CARRIED_FILES, copy, 'the session is told the copy');
    assert.ok(
      session.config?.mounts?.some((m) => m.path === copy && m.readOnly),
      'mounted read-only',
    );
    assert.match(session.brief, /\$WF_CARRIED_FILES/, 'and its brief names it');
    fs.writeFileSync(path.join(carried, 'shared.ts'), helperSaying('second'));
    checked(t, 'node "$WF_CARRIED_FILES/shared.ts" --again', 'unused');
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const after = runRecord(ROOT, run.id).carriedFiles;
    assert.notEqual(after, before, 'the refresh froze the folder again');
    const again = frozenDir(ROOT, String(after));
    assert.match(fs.readFileSync(path.join(again, 'shared.ts'), 'utf8'), /second/);
    b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.equal(b.tasks.get(`${run.id}-build-check`)!.spec.config?.env?.WF_CARRIED_FILES, again, 'the check is told the new copy');
    fs.rmSync(carried, { recursive: true, force: true });
  });
  s.test('a run whose workflows hold no carried folder records none, and its check is told none', async () => {
    const t = checked(team(), 'node "$WF_WORKFLOW_FILES/helper.ts"', 'first');
    const run = await started(t.dir, aRepo());
    assert.equal('carriedFiles' in runRecord(ROOT, run.id), false);
    const env = await checkEnvAfterBuild(board(), run.id);
    assert.equal('WF_CARRIED_FILES' in env, false);
  });
  s.test('a refresh can no longer give a run a check its base cannot run: the scripts ride with the line', async () => {
    const t = team();
    const repo = aRepo();
    assert.equal(fs.existsSync(path.join(repo, 'workflows')), false, "the run's base holds no workflow folder");
    const run = await started(t.dir, repo);
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    checked(t, 'node "$WF_WORKFLOW_FILES/helper.ts"', 'ran');
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const check = b.tasks.get(`${run.id}-build-check`)!.spec;
    const env = check.config?.env ?? {};
    assert.equal(check.brief, 'node "$WF_WORKFLOW_FILES/helper.ts"', 'the line the refresh took');
    const read = check.brief.replace('"$WF_WORKFLOW_FILES/helper.ts"', path.join(String(env.WF_WORKFLOW_FILES), 'helper.ts')).slice(5);
    assert.match(fs.readFileSync(read, 'utf8'), /ran/, 'the script its line reads is in the copy it is told, beside no checkout');
    assert.equal(path.relative(repo, read).startsWith('..'), true, 'outside the repository its base has');
  });
  s.test('a step kept on its old definition while the run follows an edit is checked by its old line, told its old folder', async () => {
    const t = checked(team(), 'node "$WF_WORKFLOW_FILES/helper.ts"', 'first');
    fs.writeFileSync(path.join(t.dir, 'beside.md'), `---\nkind: step\nplace: git\nagent: ${t.agent}\n---\nBeside it.\n`);
    const repo = aRepo();
    const factory = `follows-${t.name}`;
    addFactoryAt(ROOT, { name: factory, volumes: [`${repo}:rw`] });
    attachWorkflowAt(ROOT, { factory, workflow: t.name });
    followed(ROOT, factory, 'follow');
    const run = await started(t.dir, repo, { factory, isolate: true });
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const before = frozenOf(run.id);
    b.settle(`${run.id}-beside`, 'failed');
    checked(t, 'node "$WF_WORKFLOW_FILES/renamed.ts"', 'second');
    fs.renameSync(path.join(t.dir, 'helper.ts'), path.join(t.dir, 'renamed.ts'));
    await runWith(b.e, retryRun(run.id, 'beside', { mode: 'fresh' }));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const after = frozenOf(run.id);
    assert.notEqual(after, before, 'the run took the edited folder for the retry');
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.equal(b.tasks.get(`${run.id}-beside-try2`)?.spec.config?.env?.WF_WORKFLOW_FILES, after, 'which the retry is told');
    b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const check = b.tasks.get(`${run.id}-build-check`)?.spec ?? assert.fail('the check is filed');
    assert.match(check.brief, /helper\.ts/, 'the line the step was filed with');
    assert.equal(check.config?.env?.WF_WORKFLOW_FILES, before, 'is told the folder its script is in');
  });
  const EDITS = {
    'a script its check runs is edited': (t: Team) => fs.writeFileSync(path.join(t.dir, 'helper.ts'), helperSaying('second')),
    'a skill of its agent is edited': (t: Team) =>
      fs.appendFileSync(path.join(ROOT, 'workflows', 'skills', t.skill, 'SKILL.md'), 'And how to build it again.\n'),
    'the folder no longer has it': (t: Team) => fs.rmSync(t.stepFile),
  };
  for (const [edited, edits] of Object.entries(EDITS))
    s.test(`a step kept while the run followed an edit, then retried, takes what the folder holds of it: ${edited}`, async () => {
      const t = checked(team(), 'node "$WF_WORKFLOW_FILES/helper.ts"', 'first');
      fs.writeFileSync(path.join(t.dir, 'beside.md'), `---\nkind: step\nplace: git\nagent: ${t.agent}\n---\nBeside it.\n`);
      const repo = aRepo();
      const factory = `follows-${t.name}`;
      addFactoryAt(ROOT, { name: factory, volumes: [`${repo}:rw`] });
      attachWorkflowAt(ROOT, { factory, workflow: t.name });
      followed(ROOT, factory, 'follow');
      const run = await started(t.dir, repo, { factory, isolate: true });
      const b = board();
      const pass = async () => runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      const rendered = () => runRecord(ROOT, run.id).agentFiles ?? {};
      await pass();
      const [before, agentBefore] = [frozenOf(run.id), rendered().build];
      b.settle(`${run.id}-beside`, 'failed');
      edits(t);
      await runWith(b.e, retryRun(run.id, 'beside', { mode: 'fresh' }));
      await pass();
      await pass();
      assert.ok(b.tasks.has(`${run.id}-beside-try2`), 'the run follows the edit for the other step');
      assert.equal(rendered().build, agentBefore, 'and keeps the agent of the one at work');
      b.settle(`${run.id}-build`, 'failed');
      await runWith(b.e, retryRun(run.id, 'build', { mode: 'fresh' }));
      await pass();
      await pass();
      const again = b.tasks.get(`${run.id}-build-try2`)?.spec ?? assert.fail('the retry is filed, the run moved at most once for it');
      const gone = !fs.existsSync(t.stepFile);
      assert.equal(again.config?.env?.WF_WORKFLOW_FILES, gone ? before : frozenOf(run.id), 'the folder it is told');
      const skill = fs
        .readdirSync(agentDirOf(ROOT, run.id, 'build'), { recursive: true, encoding: 'utf8' })
        .find((at) => at.endsWith('SKILL.md'));
      const held = fs.readFileSync(path.join(agentDirOf(ROOT, run.id, 'build'), skill ?? assert.fail('the skill is rendered')), 'utf8');
      const now = fs.readFileSync(path.join(ROOT, 'workflows', 'skills', t.skill, 'SKILL.md'), 'utf8');
      assert.equal(held, now, 'its agent holds the skill as it is');
    });
  s.test('`nemia refresh` once a step and the skill of its agent are gone takes the new revisions, and keeps that step whole', async () => {
    const [t, gone] = [team(), team()];
    fs.writeFileSync(path.join(t.dir, 'review.md'), `---\nkind: step\nplace: git\nafter: build\nagent: ${gone.agent}\n---\nReview it.\n`);
    const run = await started(t.dir, aRepo());
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const [before, rendered] = [frozenOf(run.id), runRecord(ROOT, run.id).agentFiles?.review];
    assert.ok(rendered, "the step's agent is rendered at the start");
    fs.rmSync(path.join(t.dir, 'review.md'));
    fs.rmSync(path.join(ROOT, 'workflows', 'skills', gone.skill), { recursive: true });
    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.notEqual(frozenOf(run.id), before, 'the run takes the folder as it is now');
    assert.match(promptOf(run.id, 'build'), /You build it differently/, 'and the edited agent');
    assert.equal(runRecord(ROOT, run.id).agentFiles?.review, rendered, 'the step that is gone keeps its rendered agent');
    b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const review = b.tasks.get(`${run.id}-review`)?.spec ?? assert.fail('the step is filed');
    assert.equal(review.config?.env?.WF_WORKFLOW_FILES, before, 'and reads the folder it was read from');
  });
  s.test('a filing whose closeout schema has moved starts a fresh session; one whose schema has not resumes', async () => {
    const schema = { type: 'object', properties: { verdict: { type: 'string' } }, required: ['verdict'], additionalProperties: false };
    const declared = (t: Team) => `---\nkind: step\nplace: git\nagent: ${t.agent}\noutput: build.schema.json\n---\nBuild it.\n`;

    const kept = team();
    fs.writeFileSync(path.join(kept.dir, 'build.schema.json'), JSON.stringify(schema));
    fs.writeFileSync(kept.stepFile, declared(kept));
    const run = await started(kept.dir, aRepo());
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.settle(`${run.id}-build`, 'failed');
    fs.writeFileSync(kept.agentFile, `---\nskills: ${kept.skill}\n---\nYou build it differently.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, retryRun(run.id, 'build', { mode: 'continue' }));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.equal(
      b.tasks.get(`${run.id}-build-try2`)!.spec.resumeFrom,
      `native-${run.id}-build`,
      'a refresh that leaves the closeout schema alone still continues the session',
    );

    const moved = team();
    fs.writeFileSync(path.join(moved.dir, 'build.schema.json'), JSON.stringify(schema));
    fs.writeFileSync(moved.stepFile, declared(moved));
    const other = await started(moved.dir, aRepo());
    const b2 = board();
    await runWith(b2.e, advanceRun(runRecord(ROOT, other.id)));
    b2.settle(`${other.id}-build`, 'failed');
    fs.writeFileSync(
      path.join(moved.dir, 'build.schema.json'),
      JSON.stringify({ ...schema, properties: { ...schema.properties, why: { type: 'string' } }, required: ['verdict', 'why'] }),
    );
    await runPlaced(refreshRun(other.id));
    await runWith(b2.e, retryRun(other.id, 'build', { mode: 'continue' }));
    await runWith(b2.e, advanceRun(runRecord(ROOT, other.id)));
    assert.equal(
      b2.tasks.get(`${other.id}-build-try2`)!.spec.resumeFrom,
      undefined,
      'the schema moved, so try 2 is a fresh session rather than one asked in the wrong shape',
    );
  });
  describe("`driftNow` is what the run's next filing would take against its pins, by digest, and writes nothing to the index", () => {
    let b!: ReturnType<typeof board>;
    beforeAll(() => {
      b = board();
    });
    const filed = async (on: Team) => {
      const run = await started(on.dir, aRepo());
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      return runRecord(ROOT, run.id);
    };
    const agentDrift = async (run: Parameters<typeof driftNow>[0], name: string) =>
      (await rootedLater(driftNow(run))).filter((d) => d.kind === 'agent' && d.name === name && d.step === undefined);
    test('an edit later reverted is no drift, though another start numbered the edit', async () => {
      const on = team();
      const run = await filed(on);
      const first = fs.readFileSync(on.agentFile, 'utf8');
      fs.writeFileSync(on.agentFile, `---\nskills: ${on.skill}\n---\nAn edit someone took back.\n`);
      await started(on.dir, aRepo());
      assert.notEqual(await revisionOf('agent', on.agent), pinOf(run.pinned, 'agent', on.agent)!.n, 'another start numbered the edit');
      fs.writeFileSync(on.agentFile, first);
      assert.deepEqual(await rootedLater(driftNow(run)), [], 'the files hold the bytes the run pins: nothing is behind');
    });
    test('content reverted to an older content is drift, its `now` a revision past the pin', async () => {
      const on = team();
      const first = fs.readFileSync(on.agentFile, 'utf8');
      await started(on.dir, aRepo());
      fs.writeFileSync(on.agentFile, `---\nskills: ${on.skill}\n---\nThe second content.\n`);
      const run = await filed(on);
      const pinned = pinOf(run.pinned, 'agent', on.agent)!.n;
      assert.equal(pinned, await revisionOf('agent', on.agent), 'the run pins the second content');
      fs.writeFileSync(on.agentFile, first);
      const [drift] = await agentDrift(run, on.agent);
      assert.deepEqual(drift, { kind: 'agent', name: on.agent, pinned, now: await revisionOf('agent', on.agent) });
      assert.ok(drift.now > pinned, 'a revert is a new, higher revision');
    });
    test('content nobody resolved reads as the next revision, and the index stays as it was', async () => {
      const on = team();
      const run = await filed(on);
      const pinned = pinOf(run.pinned, 'agent', on.agent)!.n;
      fs.writeFileSync(on.agentFile, `---\nskills: ${on.skill}\n---\nNever resolved.\n`);
      const head = () => rootedLater(Effect.map(definitionRevisionsNow(), (table) => table.head));
      const before = await head();
      const [drift] = await agentDrift(run, on.agent);
      assert.deepEqual(drift, { kind: 'agent', name: on.agent, pinned, now: await revisionOf('agent', on.agent) });
      assert.ok(drift.now > pinned, 'the edit stands past the pin');
      assert.equal(await head(), before, 'nothing was written');
    });
  });
  s.test(
    '`nemia refresh` refuses a run that has filed nothing, one already on the newest revision, and no such run — at shipped defaults',
    async () => {
      const t = team();
      const run = await started(t.dir, aRepo());
      await assert.rejects(
        () => runPlaced(refreshRun(run.id)),
        (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
          assert.deepEqual([err._tag, err.exitCode], ['Conflict', 2]);
          assert.deepEqual(err.details, { kind: 'Run', name: run.id, causes: [{ reason: 'FieldValueRequired', field: 'pinned' }] });
          return true;
        },
      );

      const b = board();
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      await assert.rejects(
        () => runPlaced(refreshRun(run.id)),
        (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
          assert.deepEqual([err._tag, err.exitCode], ['Conflict', 2]);
          assert.deepEqual(err.details, { kind: 'Run', name: run.id, causes: [{ reason: 'FieldValueDuplicate', field: 'pinned' }] });
          return true;
        },
      );

      await assert.rejects(
        () => runPlaced(refreshRun('no-such-run')),
        (err: Error & { exitCode?: number; _tag?: string }) => err._tag === 'NotFound' && err.exitCode === 2,
      );
    },
  );
  s.test("`nemia refresh` adds and removes no step, and a run that has filed nothing takes the folder's step set whole", async () => {
    const t = team();
    const repo = aRepo();
    const run = await started(t.dir, repo);
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

    fs.writeFileSync(path.join(t.dir, 'review.md'), `---\nkind: step\nplace: git\nafter: build\nagent: ${t.agent}\n---\nReview it.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.deepEqual(Object.keys(runRecord(ROOT, run.id).steps), ['build'], 'the verb re-pins content, never a step set');

    const held = team();
    const parent = await started(held.dir, repo, { isolate: true });
    const waiting = await started(t.dir, repo, { after: [parent.id], isolate: true });
    await runWith(b.e, advanceRun(runRecord(ROOT, waiting.id)));
    assert.deepEqual(
      Object.keys(runRecord(ROOT, waiting.id).steps),
      ['build', 'review'],
      'a run that has filed nothing takes the folder as it stands, the added step included',
    );

    fs.rmSync(path.join(t.dir, 'review.md'));
    await runWith(b.e, advanceRun(runRecord(ROOT, waiting.id)));
    assert.deepEqual(
      Object.keys(runRecord(ROOT, waiting.id).steps),
      ['build'],
      'and the step the folder has since dropped goes with it: the step set is the one the folder holds now',
    );
  });
  s.test('`nemia refresh` keeps a step the folder has lost since the run filed, with its whole record', async () => {
    const t = team();
    fs.writeFileSync(path.join(t.dir, 'review.md'), `---\nkind: step\nplace: git\nafter: build\nagent: ${t.agent}\n---\nReview it.\n`);
    const run = await started(t.dir, aRepo());
    const b = board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.settle(`${run.id}-review`, 'failed');
    await runWith(b.e, retryRun(run.id, 'review', { mode: 'fresh' }));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const before = runRecord(ROOT, run.id).steps.review;
    assert.equal(before?.taskId, `${run.id}-review-try2`, 'the removed-to-be step has filed a second try');
    assert.equal(before?.tries?.length, 1, 'so its record holds the try it already ran');
    assert.ok(before?.pinned?.length, 'and the revisions that try was filed on');

    fs.rmSync(path.join(t.dir, 'review.md'));
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

    const after = runRecord(ROOT, run.id);
    assert.deepEqual(
      stepsOf(after, ROOT).map((s) => s.name),
      ['build', 'review'],
      'the verb takes new content, never a new step set: the step the folder lost after the run filed is kept',
    );
    assert.deepEqual(after.steps.review, before, "and the kept step's whole record — its task, its tries, its pins — is untouched");
  });
});

/** A run of `t` that waits `--after` a run that never settles: one that has filed nothing, and will not file while the test edits. */
const waiting = async (t: Team, repo: string) => {
  const parent = await started(team().dir, repo, { isolate: true });
  return await started(t.dir, repo, { after: [parent.id], isolate: true });
};

test('a run that has filed nothing keeps the step set it froze where the folder holds a set `nemia start` refuses', async () => {
  const repo = aRepo();
  const t = team();
  fs.writeFileSync(t.stepFile, `---\nkind: step\nplace: git\nagent: ${t.agent}\ncheck: echo ok\n---\nBuild it.\n`);
  const run = await waiting(t, repo);
  const b = board();
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

  fs.writeFileSync(path.join(t.dir, 'build-check.md'), `---\nkind: step\nplace: git\nafter: build\nagent: ${t.agent}\n---\nCheck it.\n`);
  const pass = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

  assert.deepEqual(
    Object.keys(runRecord(ROOT, run.id).steps),
    ['build'],
    "a step named for build's check is no step set to file: the run keeps the one it froze",
  );
  assert.match(
    pass.notes.join('\n'),
    /keeps the step set it froze: build-check: a step may not be named for another step's check/,
    'and the pass says why, in the words `nemia start` refuses that folder with',
  );
});

/** What a loop's target owes from round 2 on: an answer to each finding it was handed. */
const ANSWERED = [{ finding: 'build.md:1', answer: 'fixed', why: 'built it again' }];

/** A closeout schema of one required field, as a step's `output:` names one beside the folder. */
const schemaOf = (field: string) =>
  ({
    type: 'object',
    properties: { [field]: { type: 'string' } },
    required: [field],
    additionalProperties: false,
  }) satisfies object;

test("a step that continues another step's session is judged by its own closeout schema, never by the schema of the step it resumes", async () => {
  const t = team();
  fs.writeFileSync(
    path.join(t.dir, 'write.md'),
    `---\nkind: step\nplace: git\nafter: build\nresume: build\noutput: write.schema.json\n---\nWrite it up.\n`,
  );
  fs.writeFileSync(path.join(t.dir, 'write.schema.json'), JSON.stringify(schemaOf('wrote')));
  const run = await started(t.dir, aRepo());
  const b = board();
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  b.settle(`${run.id}-build`, 'succeeded', { closeout: SIGNED });
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

  const filed = runRecord(ROOT, run.id);
  assert.notEqual(
    filed.steps.build?.closeoutHash,
    filed.steps.write?.closeoutHash,
    'build declares no closeout schema and write declares one, so their digests differ',
  );
  assert.equal(
    b.tasks.get(`${run.id}-write`)!.spec.resumeFrom,
    b.tasks.get(`${run.id}-build`)!.attempt?.nativeId,
    "write continues build's session all the same: what is compared is the schema write itself was last filed with, and it has none yet",
  );
});

test('a round files its target on the closeout schema the folder declares now: continued where it has not moved, fresh where it has', async () => {
  const t = team();
  fs.writeFileSync(t.stepFile, `---\nkind: step\nplace: git\nagent: ${t.agent}\noutput: build.schema.json\n---\nBuild it.\n`);
  fs.writeFileSync(path.join(t.dir, 'build.schema.json'), JSON.stringify(schemaOf('built')));
  fs.writeFileSync(
    path.join(t.dir, 'review.md'),
    `---\nkind: step\nplace: git\nafter: build\nloop: build\nrounds: 3\noutput: review.schema.json\n---\nReview it.\n`,
  );
  fs.writeFileSync(
    path.join(t.dir, 'review.schema.json'),
    JSON.stringify({ type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false }),
  );
  const run = await started(t.dir, aRepo());
  const b = board();

  const filed = async (step: string) => {
    for (let passes = 0; passes < 6; passes += 1) {
      const taskId = runRecord(ROOT, run.id).steps[step]?.taskId;
      if (taskId) return taskId;
      await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    }
    throw new Error(`${step} was never filed: ${JSON.stringify(runRecord(ROOT, run.id).steps)}`);
  };

  const first = await filed('build');
  b.settle(first, 'succeeded', { closeout: { ...SIGNED, built: 'once' } });
  b.settle(await filed('review'), 'succeeded', { closeout: { ...SIGNED, again: true } });
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

  const second = await filed('build');
  assert.notEqual(second, first, 'the round files build again, under its next try');
  assert.equal(
    b.tasks.get(second)!.spec.resumeFrom,
    b.tasks.get(first)!.attempt?.nativeId,
    'it continues the session it ran, its own closeout schema unmoved',
  );

  b.settle(second, 'succeeded', { closeout: { ...SIGNED, built: 'twice', replies: ANSWERED } });
  const reviewing = await filed('review');
  fs.writeFileSync(path.join(t.dir, 'build.schema.json'), JSON.stringify(schemaOf('builtAgain')));
  const drift = await runPlaced(refreshRun(run.id));
  assert.ok(drift.length, 'the schema beside the step moves the folder on, which the refresh takes');
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  b.settle(reviewing, 'succeeded', { closeout: { ...SIGNED, again: true } });
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));

  const third = await filed('build');
  assert.notEqual(third, second, 'the second round files build again');
  assert.equal(
    b.tasks.get(third)!.spec.resumeFrom,
    undefined,
    'and asks a fresh session, since the schema it is now given is not the one its last try answered in',
  );
});

test('a try a pass filed and died before writing down is adopted on what filing it records: the fields, the schema and the pins of now, never of the try before it', async () => {
  const t = team();
  fs.writeFileSync(t.stepFile, `---\nkind: step\nplace: git\nagent: ${t.agent}\noutput: build.schema.json\n---\nBuild it.\n`);
  fs.writeFileSync(path.join(t.dir, 'build.schema.json'), JSON.stringify(schemaOf('a')));
  const run = await started(t.dir, aRepo());
  const b = board();
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  const first = runRecord(ROOT, run.id).steps.build;
  assert.deepEqual(first?.declared, ['a'], 'try 1 is filed declaring `a`');
  b.settle(`${run.id}-build`, 'failed');

  fs.writeFileSync(path.join(t.dir, 'build.schema.json'), JSON.stringify(schemaOf('b')));
  fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
  await runPlaced(refreshRun(run.id));
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  assert.equal(
    pinOf(runRecord(ROOT, run.id).pinned, 'agent', t.agent)!.n,
    await revisionOf('agent', t.agent),
    'a pass takes the refresh, with nothing yet to file',
  );
  await runWith(b.e, retryRun(run.id, 'build', { mode: 'continue' }));
  const beforeFiling = runRecord(ROOT, run.id);
  const asked = askNames(ROOT, run.id).map((name) => [name, askText(ROOT, run.id, name) ?? ''] as const);

  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  const filed = runRecord(ROOT, run.id).steps.build;
  const try2 = stepTaskId(run, 'build', 2);
  assert.equal(filed?.taskId, try2);
  rewriteRun(ROOT, beforeFiling);
  for (const [name, text] of asked) plantAsk(ROOT, run.id, name, text);
  assert.ok(b.tasks.get(try2)?.spec.brief, 'the pass filed try 2 and died: the engine holds it briefed, the record does not name it');

  const adopted = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  assert.deepEqual(adopted.tried, [], 'adopted, not filed again');
  const build = runRecord(ROOT, run.id).steps.build;
  assert.equal(build?.taskId, try2);
  assert.deepEqual(
    [build?.declared, build?.closeoutHash, build?.pinned],
    [['b'], filed?.closeoutHash, filed?.pinned],
    'the record reads what filing try 2 wrote',
  );
  assert.notEqual(build?.closeoutHash, first?.closeoutHash, "never try 1's schema");
  assert.notDeepEqual(build?.pinned, first?.pinned, "nor try 1's pins");
});

describe('a step that ended is judged by the fields it was filed with: a run that follows a schema gaining a field never unsigns it', () => {
  let team0!: Team;
  let agentSchema!: string;
  let repo!: string;
  let factory!: string;
  let run!: import('../src/start/start.verb.ts').StartedRun;
  let b!: ReturnType<typeof board>;
  beforeAll(async () => {
    const t = teardowns();
    team0 = team();
    agentSchema = path.join(path.dirname(team0.agentFile), `${team0.agent}.schema.json`);
    fs.writeFileSync(team0.agentFile, `---\nskills: ${team0.skill}\noutput: ${team0.agent}.schema.json\n---\nYou build.\n`);
    fs.writeFileSync(agentSchema, JSON.stringify(schemaOf('goal')));
    fs.writeFileSync(team0.stepFile, `---\nkind: step\nplace: git\nagent: ${team0.agent}\ngate: true\n---\nBuild it.\n`);
    fs.writeFileSync(
      path.join(team0.dir, 'review.md'),
      `---\nkind: step\nplace: git\nagent: ${team0.agent}\nafter: build\n---\nReview it.\n`,
    );
    repo = aRepo();
    factory = `follows-filed-${team0.name}`;
    addFactoryAt(ROOT, { name: factory, volumes: [repo].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory, workflow: team0.name });
    followed(ROOT, factory, 'follow');
    run = await started(team0.dir, repo, { factory });
    b = board();
    return t.end;
  });
  const s = story(test);
  s.test('build is filed, signs off with the one field its schema asks, and is approved at its gate', async () => {
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.settle(`${run.id}-build`, 'succeeded', { closeout: { ...SIGNED, goal: 'a thing' } });
    const held = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.equal(held.status, 'awaiting approval', JSON.stringify(held.waiting));
    await runWith(b.e, approveRun(run.id, 'build'));
  });
  s.test('the agent schema gains a required field, and the next pass re-pins the run and files nothing', async () => {
    fs.writeFileSync(
      agentSchema,
      JSON.stringify({
        type: 'object',
        properties: { goal: { type: 'string' }, why: { type: 'string' } },
        required: ['goal', 'why'],
        additionalProperties: false,
      }),
    );
    const repinned = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.deepEqual(repinned.tried, [], 'the pass that re-pins files nothing');
    assert.equal(
      pinOf(runRecord(ROOT, run.id).pinned, 'agent', team0.agent)?.n,
      await revisionOf('agent', team0.agent),
      'the run follows the edited agent',
    );
    const build = stepsOfRecord(ROOT, run.id).find((w) => w.name === 'build');
    assert.deepEqual(
      Object.keys(build?.output?.schema.properties ?? {}),
      ['goal'],
      'and its frozen build, filed and approved, declares what it was filed on',
    );
    const review = stepsOfRecord(ROOT, run.id).find((w) => w.name === 'review');
    assert.deepEqual(Object.keys(review?.output?.schema.properties ?? {}), ['goal', 'why'], 'while review, not filed yet, declares both');
  });
  s.test('on the pass after, build still reads signed and review is filed', async () => {
    const pass = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.doesNotMatch(pass.feed.steps.find((x) => x.name === 'build')?.word ?? '', /^unsigned/, JSON.stringify(pass.feed.steps));
    assert.ok(!pass.waiting.some((w) => JSON.stringify(w).includes('build')), JSON.stringify(pass.waiting));
    assert.ok(runRecord(ROOT, run.id).steps.review?.taskId, `review is filed: ${JSON.stringify(pass.feed.steps)}`);
  });
  s.test('each record keeps the fields its own try was filed with', () => {
    const { steps } = runRecord(ROOT, run.id);
    assert.deepEqual(steps.build?.declared, ['goal'], 'build was filed before the move');
    assert.deepEqual(steps.review?.declared, ['goal', 'why'], 'review after it');
  });
  s.test('a record written before the fields were kept reads them where its schema has not moved, and build still signed', async () => {
    const record = JSON.parse(runText(ROOT, run.id) ?? '');
    for (const name of ['build', 'review']) delete record.steps[name].declared;
    const moved = stepsOfRecord(ROOT, run.id).map((w) => {
      if (w.name !== 'build') return w;
      const output = w.output as { schema: { properties: Record<string, unknown> } };
      return {
        ...w,
        output: { ...output, schema: { ...output.schema, properties: { ...output.schema.properties, why: { type: 'string' } } } },
      };
    });
    record.stepsFiles = keepSteps(ROOT, moved);
    plantRun(ROOT, run.id, JSON.stringify(record, null, 2));
    const { steps } = runRecord(ROOT, run.id);
    assert.equal(steps.build?.declared, undefined, 'build, filed on a schema that has moved since, is given none');
    assert.deepEqual(steps.review?.declared, ['goal', 'why'], 'review, whose schema has not moved, is given what it declares');
    const pass = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.doesNotMatch(pass.feed.steps.find((x) => x.name === 'build')?.word ?? '', /^unsigned/, JSON.stringify(pass.feed.steps));
  });
  s.test('review, filed after the move, owes the new field', async () => {
    b.settle(`${run.id}-review`, 'succeeded', { closeout: { ...SIGNED, goal: 'reviewed' } });
    const pass = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.match(pass.feed.steps.find((x) => x.name === 'review')?.word ?? '', /^unsigned/, JSON.stringify(pass.feed.steps));
  });
});

describe('a run that follows a factory change keeps what it already did: its gate stays approved, its caps stand, and no step is added', () => {
  let t!: Team;
  let schema!: string;
  let run!: import('../src/start/start.verb.ts').StartedRun;
  const budgeted = (...more: string[]) => ({
    type: 'object',
    properties: {
      goal: { type: 'string' },
      budgets: { 'x-shape': 'budgets', description: 'd' },
      ...Object.fromEntries(more.map((k) => [k, { type: 'string' }])),
    },
    required: ['goal', 'budgets', ...more],
    additionalProperties: false,
  });
  let b!: ReturnType<typeof board>;
  beforeAll(async () => {
    const end = teardowns();
    t = team();
    schema = path.join(path.dirname(t.agentFile), `${t.agent}.schema.json`);
    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\noutput: ${t.agent}.schema.json\n---\nYou build.\n`);
    fs.writeFileSync(schema, JSON.stringify(budgeted()));
    fs.writeFileSync(t.stepFile, `---\nkind: step\nplace: git\nagent: ${t.agent}\ngate: true\n---\nBuild it.\n`);
    fs.writeFileSync(
      path.join(t.dir, 'review.md'),
      `---\nkind: step\nplace: git\nagent: ${t.agent}\nafter: build\nbudget: 20\n---\nReview it.\n`,
    );
    const repo = aRepo();
    const factory = `follows-gated-${t.name}`;
    addFactoryAt(ROOT, { name: factory, volumes: [repo].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory, workflow: t.name });
    followed(ROOT, factory, 'follow');
    run = await started(t.dir, repo, { factory });
    b = board();
    return end.end;
  });
  const s = story(test);
  s.test('build signs off proposing review at $5, waits at its gate and is approved', async () => {
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.settle(`${run.id}-build`, 'succeeded', {
      closeout: { ...SIGNED, goal: 'a thing', budgets: [{ step: 'review', usd: 5, why: 'the p90' }] },
    });
    const held = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    assert.equal(held.status, 'awaiting approval', JSON.stringify(held.waiting));
    await runWith(b.e, approveRun(run.id, 'build'));
  });
  s.test(
    'the folder gains a node the review waits on, and the agent a required field: the next pass re-pins and files nothing',
    async () => {
      fs.writeFileSync(path.join(t.dir, 'next.md'), `---\nkind: step\nplace: git\nagent: ${t.agent}\nafter: build\n---\nNext.\n`);
      fs.writeFileSync(
        path.join(t.dir, 'review.md'),
        `---\nkind: step\nplace: git\nagent: ${t.agent}\nafter: next\nbudget: 20\n---\nReview it.\n`,
      );
      fs.writeFileSync(schema, JSON.stringify(budgeted('why')));
      const repinned = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      assert.deepEqual(repinned.tried, [], 'the pass that re-pins files nothing');
    },
  );
  s.test(
    'on the pass after, build is not asked again, review waits on build alone and holds the approved cap, and no step is added',
    async () => {
      const pass = await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
      const record = runRecord(ROOT, run.id);
      const word = pass.feed.steps.find((x) => x.name === 'build')?.word;
      assert.ok(word, 'build is on the feed');
      assert.doesNotMatch(word, /^unsigned/, JSON.stringify(pass.feed.steps));
      assert.deepEqual(record.steps.build?.tries ?? [], [], 'build has no second try');
      assert.ok(record.steps.review?.taskId, 'review is filed');
      assert.deepEqual(
        stepsOfRecord(ROOT, run.id).map((w) => w.name),
        ['build', 'review'],
        'the run holds no next',
      );
      assert.deepEqual(stepsOfRecord(ROOT, run.id).find((w) => w.name === 'review')?.after, ['build']);
      assert.deepEqual(Object.keys(stepsOfRecord(ROOT, run.id).find((w) => w.name === 'build')?.output?.schema.properties ?? {}), [
        'goal',
        'budgets',
      ]);
      assert.equal(
        budgetOf(
          stepsOfRecord(ROOT, run.id).find((w) => w.name === 'review')!,
          record,
        ),
        5,
        'the approved cap stands',
      );
    },
  );
});

test('gatesKept keeps the role of a table condition, which is never filed, and leaves a gate that names none to the new content', () => {
  const table = {
    name: 'pick',
    kind: 'condition' as const,
    body: '',
    after: ['plan'],
    routes: { yes: ['ship'], no: [] },
    route: { kind: 'table', from: 'scope.go', table: { yes: 'yes', no: 'no' } },
  } satisfies StepSpec;
  const plain = { ...table, name: 'other' };
  const kept = gatesKept(
    [
      { ...table, gate: true, gateRole: 'signer' },
      { ...plain, gate: true },
    ],
    [table, plain],
  );
  assert.deepEqual(kept, [{ ...table, gate: true, gateRole: 'signer' }, plain]);
});

test('gatesKept keeps the files a gate that names a role was frozen with, whether the edit adds, changes or removes them', () => {
  const sign = { name: 'sign', kind: 'step', body: '', after: [], gate: true, gateRole: 'signer' } satisfies StepSpec;
  const files = (path: string) => ({ gateFiles: { paths: [path], changes: ['modified' as const] } });
  const plain = { name: 'plain', kind: 'step', body: '', after: [], gate: true } satisfies StepSpec;
  assert.deepEqual(gatesKept([sign], [{ ...sign, ...files('docs/**') }]), [sign], 'files added would open the gate with no answer');
  for (const next of [{ ...sign, ...files('none/**') }, sign, plain])
    assert.deepEqual(gatesKept([{ ...sign, ...files('docs/**') }], [{ ...next, name: 'sign' }]), [{ ...sign, ...files('docs/**') }]);
  assert.deepEqual(gatesKept([plain], [{ ...plain, ...files('docs/**') }]), [{ ...plain, ...files('docs/**') }], 'no role, no hold');
});

test("followedSteps hands back the frozen step itself where a step takes nothing or the folder lacks it, and the folder's content with the frozen links where it takes", () => {
  const step = (name: string, body: string, after: string[]) => ({ name, kind: 'step' as const, body, after }) satisfies StepSpec;
  const frozen = [step('a', 'old a', []), step('b', 'old b', ['a']), step('c', 'old c', ['b'])];
  const folder = [step('a', 'new a', []), step('b', 'new b', ['c']), step('z', 'new z', [])];
  const held = followedSteps(frozen, folder, ['b', 'c']);
  assert.equal(held[0], frozen[0], 'a step that takes nothing is the frozen one');
  assert.equal(held[2], frozen[2], 'a step the folder lacks is the frozen one');
  assert.deepEqual(held[1], step('b', 'new b', ['a']), 'a taken step reads the folder and keeps its links');
  const judge = (routes: Record<string, string[]>) =>
    ({ ...step('j', 'judge', []), kind: 'condition' as const, routes }) satisfies StepSpec;
  assert.deepEqual(
    followedSteps([judge({ web: ['a'], docs: [] })], [judge({ web: ['z'], docs: ['a'], more: [] })], ['j'])[0]?.routes,
    { web: ['a'], docs: [] },
    'a condition keeps the routes it was frozen with, whatever the folder says now',
  );
});

/** What the `revisions` phase counted while `f` ran as one metered pass: the reads of the world a resolve made. */
const resolveCalls = async (f: () => Promise<void>) => {
  const { tallies } = await metered(async () => f());
  assert.ok(tallies, 'the work was metered');
  return tallies.kinds.revisions.calls;
};

/** Two runs that have filed nothing on one workflow folder in one repository: what a pass resolves once for both. */
const twoOnOneFolder = async () => {
  const repo = aRepo();
  const t = team();
  const [one, two] = [await started(t.dir, repo, { isolate: true }), await started(t.dir, repo, { isolate: true })];
  return { repo, t, one: runRecord(ROOT, one.id), two: runRecord(ROOT, two.id) };
};

test('a pass resolves one workflow folder once for every run on it, and each run is given the pins it would be given alone', async () => {
  const { one, two } = await twoOnOneFolder();
  const alone = await resolveCalls(async () => void (await resolve(one, aPass())));
  assert.ok(alone > 0, 'resolving a run reads the world');

  const shared = aPass();
  let pins: Pin[][] = [];
  const together = await resolveCalls(async () => {
    pins = await Promise.all(
      [one, two].map(async (run) => {
        const resolved = await resolve(run, shared);
        assert.ok(resolved && 'pins' in resolved, 'each run resolved');
        return resolved.pins;
      }),
    );
  });
  assert.equal(
    together,
    alone,
    'the second run on the folder costs no read of its own: the folder, its digests and its revisions are shared',
  );

  const apart = await resolveCalls(async () => {
    for (const run of [one, two]) await resolve(run, aPass());
  });
  assert.equal(apart, alone * 2, 'a reader each — a one-off verb, which is handed no pass — pays for each run, as it did before');
  assert.deepEqual(pins[0], pins[1], 'and the pins the two runs are given are the same');
  assert.deepEqual(
    pins[0].map((p) => p.kind),
    ['workflow', 'agent', 'skill'],
    'each kind the folder names pinned once',
  );
});

test('a memo is keyed by what it reads: one folder read once, and again for another repository or another factory', async () => {
  const { one, t } = await twoOnOneFolder();
  const alone = await resolveCalls(async () => void (await resolve(one, aPass())));
  const elsewhere = { ...one, repo: aRepo() };
  const factory = `factory-${t.name}`;
  addFactoryAt(ROOT, { name: factory, volumes: [one.repo!].map((r) => `${r}:rw`) });
  attachWorkflowAt(ROOT, { factory, workflow: t.name });
  writeRules(ROOT, { name: factory }, 'Never push on a Friday.');
  const hired = { ...one, factory };

  const read = aPass();
  assert.equal(rooted(read.steps(one)), rooted(read.steps(one)), 'the folder of one run is loaded once, and the one load answered again');
  assert.equal(rooted(read.skills(one)), rooted(read.skills(one)), 'and the skills beside it found once');
  assert.notEqual(
    rooted(read.steps(one)),
    rooted(read.steps(elsewhere)),
    'the repository is in the key: it is where the folder looks for its agents',
  );
  assert.notEqual(rooted(read.skills(one)), rooted(read.skills(elsewhere)), 'and where it looks for its skills');
  assert.notEqual(rooted(read.steps(one)), rooted(read.steps(hired)), "the factory is in the key: it fills the folder's hires and rules");
  assert.equal(rooted(read.digest({ kind: 'rules', name: factory }, one)), null, 'a run in no factory has no rules to digest');
  assert.equal(
    typeof rooted(read.digest({ kind: 'rules', name: factory }, hired)),
    'string',
    "and a digest is keyed by the factory it was taken of, so the hired run's rules are digested rather than answered as none",
  );

  const twoRepos = await resolveCalls(async () => {
    const apart = aPass();
    for (const run of [one, elsewhere]) await resolve(run, apart);
  });
  assert.ok(
    twoRepos > alone,
    `two repositories cost a second read of the folder and its digests, the revisions of one content apart — ${twoRepos} reads against ${alone}`,
  );
});

test('a run with no repository is keyed apart, never as the ticking process\u2019s own directory', () => {
  const t = team();
  const folderRun = { workflowDir: t.dir, repo: undefined, factory: undefined };
  const atCwd = { workflowDir: t.dir, repo: process.cwd(), factory: undefined };
  const read = aPass();
  assert.notEqual(
    rooted(read.skills(folderRun)),
    rooted(read.skills(atCwd)),
    "a run on a folder place looks for its skills beside the store alone; a run whose repository is the daemon's own directory looks beside that repository too, and the two are not one read",
  );
  assert.notEqual(
    rooted(read.steps(folderRun)),
    rooted(read.steps(atCwd)),
    'and the folder is loaded with the places each was given, never with the other\u2019s',
  );
  assert.equal(
    rooted(read.skills(folderRun)),
    rooted(read.skills({ ...folderRun })),
    'a second run with no repository shares the first\u2019s read, as two runs on one folder do',
  );
});

test('a workflow folder that has stopped reading is read once a pass, and every run on it keeps what it froze', async () => {
  const { one, two, t } = await twoOnOneFolder();
  const read = aPass();
  const alone = await resolveCalls(async () => void (await resolve(one, read)));
  fs.rmSync(t.dir, { recursive: true, force: true });

  const gone = aPass();
  let answers: unknown[] = [];
  const both = await resolveCalls(async () => {
    answers = await Promise.all([one, two].map((run) => resolve(run, gone)));
  });
  assert.deepEqual(answers, [undefined, undefined], 'each run keeps the workflow and the revisions it froze');
  assert.ok(both < alone, `the folder that does not load costs less than one that does — ${both} reads against ${alone}`);

  const apart = await resolveCalls(async () => {
    for (const run of [one, two]) await resolve(run, aPass());
  });
  assert.equal(both * 2, apart, 'and the throw is kept, so the second run on it reads nothing: one read a pass, not one a run');

  const took = await rootedLater(pinPass(two, gone));
  assert.deepEqual(took, { wrote: false, notes: [], lift: false }, 'the pass writes nothing for it, and judges every other run');
});

test('each run on one folder is handed its own steps, so a write onto one run’s record leaves the other’s alone', async () => {
  const { one, two } = await twoOnOneFolder();
  const read = aPass();
  const [first, second] = await Promise.all([one, two].map((run) => resolve(run, read)));
  assert.ok(first && 'steps' in first && second && 'steps' in second, 'both resolved');
  assert.notEqual(first.steps, second.steps, 'not the one array');
  assert.notEqual(first.steps[0], second.steps[0], 'nor the one step object');
  assert.deepEqual(first.steps, second.steps, 'the same steps all the same');
  first.steps[0].after = ['nothing of the other run'];
  assert.deepEqual(second.steps[0].after, [], "a write onto one run's steps leaves the other's as the folder holds them");
});

test('the pure parts: the drift reads per kind and per step', () => {
  const pinned: Pin[] = [{ kind: 'agent', name: 'coder', n: 5, hash: 'e' }];
  const moved: Pin[] = [{ kind: 'agent', name: 'coder', n: 5, hash: 'f' }];
  assert.deepEqual(
    kindsDrift(pinned, moved),
    [{ kind: 'agent', name: 'coder', pinned: 5, now: 5 }],
    'other bytes are drift whatever their number: the digest decides, never the number',
  );
  assert.deepEqual(kindsDrift(pinned, [{ ...pinned[0], n: 6 }]), [], 'the same bytes are no drift whatever their number');
  assert.deepEqual(kindsDrift(undefined, moved), [], 'a record written before revisions pinned nothing, and drifts not at all');
  assert.deepEqual(
    stepsDrift([['build', pinned]], moved, moved),
    [{ kind: 'agent', name: 'coder', pinned: 5, now: 5, step: 'build' }],
    'a filed step on other bytes than the files, where the run has moved past it, says which step ran on it',
  );
  assert.deepEqual(
    stepsDrift([['build', pinned]], [{ ...pinned[0], n: 9 }], moved),
    [],
    "a step on the run's bytes is left out: the run's line says it",
  );
  assert.notEqual(digestOf([{ a: 1 }]), digestOf([{ a: 2 }]));
  assert.equal(digestOf([{ a: 1 }]), digestOf([{ a: 1 }]), 'the digest is of the content alone');
  assert.equal(digestOf([{ a: 1 }]).length, 16);
});

test('a folder edited while a run waits to give a step a tool nothing allows keeps the set it froze, says why, and stops no other run', async () => {
  const { one, two, t } = await twoOnOneFolder();
  const read = aPass();
  const before = await resolve(one, read);
  assert.ok(before && 'pins' in before, 'the folder resolves while its agent can call what it is given');

  fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\npermissionMode: dontAsk\ntools: Read, Grep, Skill, WebFetch\n---\nYou build.\n`);
  const after = aPass();
  const kept = await resolve(one, after);
  assert.ok(kept && 'kept' in kept, 'the run keeps the step set it froze');
  assert.match(kept.kept, /^build: /);
  assert.match(kept.kept, /gives its session `WebFetch`/);
  assert.equal(kept.kept.includes('\n'), false, 'the note is the refusal’s first line');
  const other = await resolve(two, after);
  assert.ok(other && 'kept' in other, 'the other run on the folder is judged too, and kept for the same reason');

  const allowed = aPass();
  fs.mkdirSync(path.join(one.repo!, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(one.repo!, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['WebFetch'] } }));
  const now = await resolve(one, allowed);
  assert.ok(now && 'pins' in now, "the repository's own rule makes the call reachable, and the run takes the folder again");
});

test("the allow rules of a run's repository are read once a pass for every run on it, as the folder and its digests are", async () => {
  const { one, two } = await twoOnOneFolder();
  const read = aPass();
  assert.equal(read.allows(one), read.allows(one), 'one repository read once, and the one read answered again');
  assert.equal(read.allows(one), read.allows(two), 'and shared between two runs on it');
  assert.notEqual(read.allows(one), read.allows({ ...one, repo: aRepo() }), 'the repository is the key: its own settings are what is read');
});

test('the pin pass reads through the doors: an agent the Agent door holds in memory alone is pinned at the version that door gives it', async () => {
  const holder = fs.mkdtempSync(path.join(ROOT, 'doors-'));
  const dir = path.join(holder, 'through-doors');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'build.md'), '---\nkind: step\nplace: folder\nagent: door-agent\n---\nDo it through the doors.\n');
  const agents = path.join(holder, 'agents');
  const memory = agentDoorMemory();
  const there = Effect.gen(function* () {
    const door = yield* AgentDoor;
    yield* door.agents.write(AgentName.read('door-agent'), anAgent('door-agent'), undefined, { dir: agents, anywhere: true });
    return yield* door.agents.there(AgentName.read('door-agent'), { dir: agents });
  });
  const run = { workflowDir: dir, isolate: true };
  const { held, resolved } = await Effect.runPromise(
    Effect.gen(function* () {
      const held = yield* there;
      const resolved: Resolved | Kept | undefined = yield* resolvedNow(run, yield* passRevisions());
      return { held, resolved };
    }).pipe(Effect.provide(memory), Effect.provideService(StoreRoot, ROOT)),
  );
  assert.equal(fs.existsSync(path.join(agents, 'door-agent.md')), false, 'the agent is on no disk: the memory holds it alone');
  assert.equal(held.kind, 'held', 'the Agent door holds the agent');
  assert.ok(resolved && 'pins' in resolved, 'the folder resolves, its agent found through the Agent door');
  assert.equal(
    pinOf(resolved.pins, 'agent', 'door-agent')?.hash,
    held.kind === 'held' ? held.version : undefined,
    "the agent's pin carries the version the Agent door gives it",
  );
});

test('a read that fails is kept for the pass: asked again it fails again with no second look, and the pass says `unread` in its first line', async () => {
  const { one } = await twoOnOneFolder();
  const files = skillFiles(ROOT);
  let failing = false;
  let looked = 0;
  const unreadable = Layer.succeed(SkillDoor)(
    skillDoorOver({
      skills: {
        ...files.skills,
        found: (at) => {
          if (!failing) return files.skills.found(at);
          looked += 1;
          throw new Invalid({ message: 'the skills beside the folder did not read\na second line the note leaves out' });
        },
      },
    }),
  );
  const { first, second, lookedThen, took, kept } = await Effect.runPromise(
    Effect.gen(function* () {
      const read = yield* passRevisions();
      yield* read.steps(one);
      failing = true;
      const first = yield* Effect.result(read.skills(one));
      const second = yield* Effect.result(read.skills(one));
      const lookedThen = looked;
      const [pinned, steps] = [structuredClone(one.pinned), Object.keys(one.steps)];
      const took = yield* pinPass(one, read);
      return { first, second, lookedThen, took, kept: isDeepStrictEqual([pinned, steps], [one.pinned, Object.keys(one.steps)]) };
    }).pipe(Effect.provide(unreadable), Effect.provideService(StoreRoot, ROOT)),
  );
  assert.equal(first._tag, 'Failure', 'the lookup fails');
  assert.equal(second._tag, 'Failure', 'and asked again within the pass, fails again');
  assert.equal(lookedThen, 1, 'the Skill door was asked once: the failure is kept, not looked up again');
  assert.equal(took.wrote, false, 'the pass writes nothing for the run');
  assert.ok(kept, 'and the run keeps the revisions it had and the step set it froze: a kind that stops reading stops that run alone');
  assert.equal(took.notes.length, 1, 'and says one note');
  const note = took.notes[0] ?? '';
  assert.ok(note.includes('the skills beside the folder did not read'), 'the note names the failure');
  assert.equal(note.includes('a second line'), false, 'by its first line alone');
});

test('a held run is read and pinned as one that files again once the hold lifts; a run called off or pruned is left as it is', async () => {
  const HOLD = { at: '2026-11-09T00:00:00.000Z', until: [] };
  const CALLED_OFF = { cancelledAt: '2026-11-09T00:00:00.000Z' };
  const PRUNED = { pruned: { at: '2026-11-09T00:00:00.000Z', worktrees: [] } };
  const t = team();
  const repo = aRepo();
  const factory = `held-${t.name}`;
  addFactoryAt(ROOT, { name: factory, volumes: [repo].map((r) => `${r}:rw`) });
  attachWorkflowAt(ROOT, { factory, workflow: t.name });
  followed(ROOT, factory, 'follow');
  const run = await started(t.dir, repo, { factory });
  const b = board();
  await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
  b.settle(`${run.id}-build`, 'failed');
  fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build, held.\n`);
  const follow = async (marks: object) => (await rootedLater(followPass({ ...runRecord(ROOT, run.id), ...marks }, ['build']))).wrote;
  assert.equal(await follow(CALLED_OFF), false, 'a run called off takes no edit');
  assert.equal(await follow(PRUNED), false, 'nor does a pruned one');
  assert.equal(await follow({ hold: HOLD }), true, 'a held run with a filing due takes the edit, for the filing after the lift');

  const still = team();
  const pinned = await started(still.dir, aRepo());
  await runWith(b.e, advanceRun(runRecord(ROOT, pinned.id)));
  b.settle(`${pinned.id}-build`, 'failed');
  fs.writeFileSync(still.agentFile, `---\nskills: ${still.skill}\n---\nYou build, edited since.\n`);
  const behind = async (marks: object) => (await rootedLater(behindNow({ ...runRecord(ROOT, pinned.id), ...marks }, false))).length;
  assert.equal(await behind(CALLED_OFF), 0, 'a run called off is behind nothing: it files nothing again');
  assert.equal(await behind(PRUNED), 0, 'nor is a pruned one');
  assert.ok((await behind({ hold: HOLD })) > 0, 'a held run is behind the edited agent: it files again once the hold lifts');
  const pin = (marks: object) => rootedLater(pinPass({ ...runRecord(ROOT, pinned.id), ...marks }));
  assert.deepEqual(await pin(CALLED_OFF), { wrote: false, notes: [], lift: false }, 'a run called off is never resolved');
});
