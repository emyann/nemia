/**
 * What a step asks around its gate (`x-shape: asks`), told on the stage (`story.ts`): an approval with a wait still open holds what comes
 * after the gate while the changes it accepted are filed at once, and the pass that reads the wait met files the rest; a wait on a card,
 * whose work is followed through its resend; what the store refuses at sign-off; who ticks a thing to do; an approval taken back; and
 * what every door says of an ask. Each act is followed by a pass that reads the store alone, so a restart changes nothing. The laws of
 * the pure decisions are `contracts/step-asks.contract.ts`'s and `contracts/hold.contract.ts`'s.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { cardNames, rewriteRun, runRecord, runsNow } from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { readFeed } from './feed-sync.ts';
import { isRunLine } from '../src/feed/feed.ts';
import { askingWords } from 'objects';
import { onYouWords } from '../src/run.ts';
import { decisionOn } from './screens.ts';
import {
  advanceRun,
  approveRun,
  cancelRun,
  forgetRun,
  hold,
  inboxDir,
  release,
  runWith,
  startFromInbox,
  startRun,
  retryRun,
  tickRun,
  unhold,
} from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { CONDITION } from '../src/condition/condition.verb.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { asksRefusals } from '../src/step-asks/step-asks.ts';
import { expandShapes } from '../src/question/question.ts';
import { stepAsksServed } from '../src/step-asks/served.verb.ts';
import { takeBackRun } from '../src/gate/gate.verb.ts';
import { stepsOf } from '../src/steps/steps.verb.ts';
import { closeoutReader, taskPhasesRead } from '../src/views/views.verb.ts';
import { howOf } from '../src/summary/how.verb.ts';
import { resendCard } from '../src/inbox/resend.verb.ts';
import { resentCardName } from '../src/inbox/resend.ts';
import { WaitPoint } from '../src/wait-point/wait-point.store.ts';
import { freshWorkingSet } from '../src/tick/working-set.verb.ts';
import { gateWait, holdOf } from '../src/wait-point/wait-point.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-step-asks-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
};
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main, engineOf, env: ENV });

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { asks: { 'x-shape': 'asks' }, changes: { 'x-shape': 'changes' } },
  required: ['asks', 'changes'],
  additionalProperties: false,
});

/** A repository with the workflow `work`: `plan`, gated where `gate`, the card node `act` on its changes, and `build` after it. */
const aRepo = (gate: boolean) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'work');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'plan.md'),
    `---\nkind: step\nplace: git\n${gate ? 'gate: true\n' : ''}produces: plan\noutput: plan.schema.json\n---\nplan it\n`,
  );
  fs.writeFileSync(path.join(dir, 'plan.schema.json'), SCHEMA);
  fs.writeFileSync(path.join(dir, 'act.md'), '---\nkind: card\nplace: git\nforEach: plan.changes\n---\nact on them\n');
  fs.writeFileSync(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\nafter: plan\n---\nbuild it\n');
  return repo;
};

/** Files the card `name` for the workflow `work`. */
const filed = (name: string) => {
  fs.mkdirSync(inboxDir(ROOT), { recursive: true });
  fs.writeFileSync(path.join(inboxDir(ROOT), `${name}.md`), '---\nworkflow: work\n---\nDo the other work.\n');
  return name;
};

const e = () => stage.board().e;
const pass = (id: string) => stage.runWith(e(), advanceRun(runRecord(ROOT, id)));
const step = (id: string, name: string) => runRecord(ROOT, id).steps[name];
const held = (id: string) => holdOf(runRecord(ROOT, id));

const started = async (gate = true, repo = aRepo(gate)) => {
  const run = await stage.runPlaced(startRun({ brief: 'The work', repo, workflowDir: path.join(repo, 'workflows', 'work') }));
  return run.id;
};

const card = (name: string) => ({
  kind: 'Card',
  action: 'create',
  name,
  resourceVersion: null,
  body: `Do ${name}.\n`,
  labels: [],
  files: [],
});
const onRun = (name: string, run: string) => ({ kind: 'wait', name, on: { kind: 'Run', name: run }, why: 'the other work comes first' });
const onCard = (name: string, on: string) => ({ kind: 'wait', name, on: { kind: 'Card', name: on }, why: 'that card comes first' });
const toDo = (name: string) => ({ kind: 'do', name, what: 'Set the secret', why: 'the build reads it' });

/** The steps a pass filed, but the card node, which reads as filed where it had nothing to act on. */
const files = async (id: string) => (await pass(id)).filed.filter((name) => name !== 'act');

/** Signs a step's task off with these asks and changes. */
const signs = (task: string, asks: unknown, changes: unknown[] = []) =>
  stage.board().settle(task, 'succeeded', { outcome: 'done', summary: 'did it', artifacts: [], needs: null, asks, changes });

/** A run whose plan signed off with `asks` and `changes`, and the pass that read it. */
const planned = async (asks: unknown[] | ((id: string) => unknown[]), changes: unknown[] = [], gate = true) => {
  const id = await started(gate);
  assert.deepEqual((await pass(id)).filed, ['plan']);
  signs(`${id}-plan`, typeof asks === 'function' ? asks(id) : asks, changes);
  await pass(id);
  return id;
};

/** The whole of a run done: its plan and its build signed off, approved where gated. */
const succeeds = async (id: string) => {
  if (!step(id, 'plan')?.taskId) await pass(id);
  signs(`${id}-plan`, []);
  await pass(id);
  if (!step(id, 'build')?.taskId) {
    await stage.runWith(e(), approveRun(id, 'plan'));
    await pass(id);
  }
  signs(`${id}-build`, []);
  await pass(id);
};

const approved = (id: string, declined: { node: string; name: string }[] = []) =>
  stage.runWith(e(), approveRun(id, 'plan', undefined, [], { kind: 'user', name: 'kim' }, { accepted: [], declined }));

/** The asks of a run's plan as every door serves them. */
const served = (id: string) =>
  stage.runWith(
    e(),
    Effect.gen(function* () {
      const run = runRecord(ROOT, id);
      const steps = yield* stepsOf(run);
      const plan = steps.find((s) => s.name === 'plan');
      assert.ok(plan);
      const { views } = yield* taskPhasesRead(run);
      return yield* stepAsksServed(run, plan, steps, closeoutReader(views, run, steps)('plan'), undefined, true);
    }),
  );

const ticks = (id: string, name: string, over: Partial<Parameters<typeof CONDITION.handler>[0]> = {}) =>
  stage.runWith(
    e(),
    CONDITION.handler({
      runId: id,
      step: 'plan',
      condition: name,
      status: 'True',
      try: 1,
      message: '',
      caller: { kind: 'user', name: 'kim' },
      ...over,
    }),
  );

/** A pass over the whole store by a daemon just started, which holds nothing of the passes before it. */
const restarted = async () => {
  const b = stage.board();
  Object.assign(b.e, { tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }), tallied: undefined });
  await stage.runWith(b.e, tickRun({ workingSet: freshWorkingSet() }));
};

/** The reasons a verb's refusal carries. */
const refusedBy = async (act: Promise<unknown>) => {
  const thrown: unknown = await act.then(
    () => undefined,
    (error: unknown) => error,
  );
  const { details } = thrown as { details?: { causes?: readonly { reason: string }[] } };
  return (details?.causes ?? []).map((c) => c.reason);
};

describe('an approval with an open wait files the accepted card at once and holds the next step until the awaited run succeeds', () => {
  let id!: string;
  let other!: string;
  beforeAll(async () => {
    const t = teardowns();
    other = await started();
    id = await planned([onRun('other', other), toDo('secret')], [card('a'), card('b')]);
    return t.end;
  });
  const s = story(test);
  s.test('at the gate, the decision says each ask, and the list counts them', async () => {
    const decided = await decisionOn(stage, id);
    assert.ok('asks' in decided.decision);
    assert.deepEqual(
      decided.decision.asks?.flatMap((at) => at.asks.map((a) => [at.step, a.kind, a.state, a.command])),
      [
        ['plan', 'wait', 'open', `nemia release ${other}`],
        ['plan', 'do', 'open', `nemia condition ${id} plan secret --status True`],
      ],
    );
  });
  s.test('approved, the run is held by that approval, with the wait and who approved', async () => {
    const { hold: put } = await approved(id, [{ node: 'act', name: 'b' }]);
    assert.deepEqual(put?.until, [other]);
    assert.deepEqual(
      [held(id)?.until, held(id)?.gate, held(id)?.actor],
      [[other], { step: 'plan', try: 1 }, { kind: 'user', user: 'kim' }],
    );
  });
  s.test('the next pass files the accepted card, not the declined one, and not the next step', async () => {
    await pass(id);
    assert.deepEqual(
      cardNames(ROOT).filter((name) => name.startsWith(id)),
      [`${id}-act-a`],
    );
    assert.equal(step(id, 'build')?.taskId ?? null, null);
    assert.ok(held(id));
  });
  s.test('a second pass files the card no second time, and the next step still waits', async () => {
    await pass(id);
    assert.equal(cardNames(ROOT).filter((name) => name.startsWith(id)).length, 1);
    assert.equal(step(id, 'build')?.taskId ?? null, null);
    assert.equal((await served(id))[0]?.holds, true);
  });
  s.test('once the awaited run succeeds, the pass lifts the hold and files the next step', async () => {
    await succeeds(other);
    assert.deepEqual(await files(id), ['build']);
    assert.equal(held(id), undefined);
    assert.deepEqual(
      (await served(id)).map((a) => [a.state, a.holds]),
      [
        ['met', false],
        ['open', false],
      ],
    );
  });
});

describe('a wait on a card holds until its work succeeds, whichever run of it that is', () => {
  let id!: string;
  let work!: string;
  beforeAll(async () => {
    const t = teardowns();
    filed('other-a1');
    id = await planned([onCard('other', 'other-a1')]);
    return t.end;
  });
  const s = story(test);
  s.test('approved while no run was started from it, the run waits on the card', async () => {
    await approved(id);
    await pass(id);
    assert.deepEqual([held(id)?.until, held(id)?.cards], [[], ['other-a1']]);
    assert.equal(step(id, 'build')?.taskId ?? null, null);
  });
  s.test('its run at work holds it still, named beside the card', async () => {
    work = (await stage.runPlaced(startFromInbox({ name: 'other-a1', callerRepo: aRepo(true) }))).run.id;
    await pass(work);
    await pass(id);
    assert.deepEqual(
      (await served(id)).map((a) => [a.state, a.on?.run, a.on?.step]),
      [['open', work, 'plan']],
    );
    assert.equal(step(id, 'build')?.taskId ?? null, null);
  });
  s.test('sent on as a card of its own, the wait follows it there', async () => {
    stage.board().settle(`${work}-plan`, 'succeeded', {
      outcome: 'blocked',
      summary: 'stuck',
      artifacts: [],
      needs: 'another way',
      asks: [],
      changes: [],
    });
    await pass(work);
    const how = await stage.runWith(e(), howOf());
    await stage.runWith(e(), resendCard({ name: 'other-a1' }, how));
    await pass(id);
    assert.equal(step(id, 'build')?.taskId ?? null, null);
    work = (await stage.runPlaced(startFromInbox({ name: resentCardName(work), workflow: 'work', callerRepo: aRepo(true) }))).run.id;
    await pass(work);
    assert.deepEqual(
      (await served(id)).map((a) => [a.state, a.on?.run]),
      [['open', work]],
    );
  });
  s.test('once that work succeeds, the next step is filed', async () => {
    await succeeds(work);
    assert.deepEqual(await files(id), ['build']);
  });
});

describe('what the store refuses of a wait leaves the step unsigned, continued in its own session', () => {
  const circled = async () => {
    const back = await started();
    const id = await started();
    await pass(id);
    await stage.runWith(e(), hold(back, [id]));
    signs(`${id}-plan`, [onRun('other', back)]);
    await pass(id);
    return id;
  };
  const askedBack = async () => {
    const id = await started();
    const back = await planned([onRun('other', id)]);
    await pass(id);
    signs(`${id}-plan`, [onRun('other', back)]);
    await pass(id);
    return id;
  };
  const startedAfter = async () => {
    const id = await started();
    const repo = aRepo(true);
    const back = await stage.runPlaced(startRun({ brief: 'After', repo, workflowDir: path.join(repo, 'workflows', 'work'), after: [id] }));
    await pass(id);
    signs(`${id}-plan`, [onRun('other', back.id)]);
    await pass(id);
    return id;
  };
  const secondPartAfter = async () => {
    const id = await started();
    await pass(id);
    filed('parts-c1');
    const { run } = await stage.runPlaced(startFromInbox({ name: 'parts-c1', callerRepo: aRepo(true) }));
    await succeeds(run.id);
    const repo = aRepo(true);
    const first = await started();
    const second = await stage.runPlaced(startRun({ brief: 'Part', repo, workflowDir: path.join(repo, 'workflows', 'work'), after: [id] }));
    const parent = runRecord(ROOT, run.id);
    const at = new Date().toISOString();
    const runs = [
      { part: 'one', run: first, at },
      { part: 'two', run: second.id, at },
    ];
    rewriteRun(ROOT, {
      ...parent,
      steps: { ...parent.steps, act: { ...parent.steps.act, taskId: null, sent: { runs } } },
    });
    signs(`${id}-plan`, [onCard('other', 'parts-c1')]);
    await pass(id);
    return id;
  };
  const cancelled = async () => {
    const gone = await started();
    await stage.runWith(e(), cancelRun(gone));
    return planned([onRun('other', gone)]);
  };
  const ownCard = async () => {
    filed('own-c1');
    const { run } = await stage.runPlaced(startFromInbox({ name: 'own-c1', callerRepo: aRepo(true) }));
    await pass(run.id);
    signs(`${run.id}-plan`, [onCard('other', 'own-c1')]);
    await pass(run.id);
    return run.id;
  };
  test.each([
    { what: 'a run the store has not', made: () => planned([onRun('other', 'no-such-run')]) },
    { what: 'a card the store has not', made: () => planned([onCard('other', 'no-such-card')]) },
    { what: 'the run itself', made: () => planned((id) => [onRun('other', id)]) },
    { what: 'the run’s own card', made: ownCard },
    { what: 'a cancelled run', made: cancelled },
    { what: 'a run started after this one', made: startedAfter },
    { what: 'a run held until this one', made: circled },
    { what: 'a card whose second part starts after this one', made: secondPartAfter },
    { what: 'a run whose own plan asks to wait on this one', made: askedBack },
  ])('$what', async ({ made }) => {
    const id = await made();
    const { tries = [], taskId } = step(id, 'plan') ?? {};
    assert.equal(tries.length, 1, 'continued once, as an unsigned closeout is');
    assert.notEqual(taskId, `${id}-plan`);
  });
});

describe('a wait met or never to be met is taken at sign-off', () => {
  test('one met already puts no hold, and the next step is filed on the next pass', async () => {
    const other = await started();
    await succeeds(other);
    const id = await planned([onRun('other', other)]);
    const [ask] = await served(id);
    assert.equal(ask?.state, 'met');
    assert.ok(ask.metAt, 'when that run ended');
    assert.equal((await approved(id)).hold, null);
    assert.deepEqual(await files(id), ['build']);
  });
  test('one on a run that failed is held until, and is a person’s from the start', async () => {
    const other = await started();
    await pass(other);
    stage.board().settle(`${other}-plan`, 'failed');
    const id = await planned([onRun('other', other)]);
    await approved(id);
    const [ask] = await served(id);
    assert.deepEqual([ask?.state, ask?.holds, ask?.on?.needsYou, ask?.on?.never], ['open', true, true, true]);
    assert.match(ask?.command ?? '', new RegExp(`^nemia retry ${other}`));
  });
});

/** `plan`'s repository with `files` over its workflow's (null takes one away), and a `surface` its plan says beside its asks. */
const repoWith = (over: Readonly<Record<string, string | null>>) => {
  const repo = aRepo(true);
  const dir = path.join(repo, 'workflows', 'work');
  const { properties, required, ...rest } = JSON.parse(SCHEMA) as { properties: object; required: string[] };
  const schema = {
    ...rest,
    properties: { ...properties, surface: { type: 'string', enum: ['web', 'backend'] } },
    required: [...required, 'surface'],
  };
  for (const [file, text] of Object.entries({ 'plan.schema.json': JSON.stringify(schema), ...over })) {
    if (text === null) fs.rmSync(path.join(dir, file));
    else fs.writeFileSync(path.join(dir, file), text);
  }
  return repo;
};

const STEP = '---\nkind: step\nplace: git\n---\nbuild it\n';
const TRIAGED = {
  'build.md': null,
  'triage.md':
    '---\nkind: condition\nplace: git\nroutes: { web: web, backend: backend }\nroute: { from: plan.surface, table: { web: web, backend: backend } }\n---\nroute it\n',
  'web.md': STEP,
  'backend.md': STEP,
};
const SCRIPTED = {
  ...TRIAGED,
  'triage.md':
    '---\nkind: condition\nplace: git\nafter: plan\nroutes: { web: web, backend: backend }\nroute: { script: pick.ts }\n---\nroute it\n',
  'pick.ts': 'export {};\n',
};

const NESTED = {
  'triage.md':
    '---\nkind: condition\nplace: git\nroutes: { web: inner, backend: build }\nroute: { from: plan.surface, table: { web: web, backend: backend } }\n---\nroute it\n',
  'build.md': STEP,
  'inner.md': '---\nkind: condition\nplace: git\nroutes: { x: x, y: y }\nroute: { script: pick.ts }\n---\nroute it again\n',
  'x.md': STEP,
  'y.md': STEP,
  'pick.ts': 'export {};\n',
};

describe('a wait names the steps an approval holds first, exactly where the approval puts a hold', () => {
  test.each<{ what: string; over: Readonly<Record<string, string | null>>; surface: string; before: string[] }>([
    { what: 'the step after a card node beside it', over: {}, surface: 'web', before: ['build'] },
    { what: 'the one step of the route the closeout takes', over: TRIAGED, surface: 'web', before: ['web'] },
    { what: 'each first step where the route is not known', over: SCRIPTED, surface: 'web', before: ['backend', 'web'] },
    { what: 'no step of a condition the closeout routes past', over: NESTED, surface: 'backend', before: ['build'] },
    { what: 'each first step of a condition the closeout routes to', over: NESTED, surface: 'web', before: ['x', 'y'] },
    {
      what: 'nothing where only the accepted changes follow',
      over: { 'build.md': null, 'WORKFLOW.md': '---\ndescription: A test workflow.\nhandsBack: [plan]\n---\n' },
      surface: 'web',
      before: [],
    },
  ])('$what', async ({ over, surface, before }) => {
    const other = await started();
    const id = await started(true, repoWith(over));
    await pass(id);
    stage.board().settle(`${id}-plan`, 'succeeded', {
      outcome: 'done',
      summary: 'did it',
      artifacts: [],
      needs: null,
      asks: [onRun('other', other), toDo('secret')],
      changes: [],
      surface,
    });
    await pass(id);
    const [wait, thing] = await served(id);
    assert.deepEqual([[...(wait?.before ?? [])].sort(), thing?.before], [before, []]);
    assert.equal((await approved(id)).hold !== null, before.length > 0);
  });
});

describe('a wait says whether its work can succeed without a person', () => {
  test('a run at its own gate asks one, and may still succeed', async () => {
    const other = await planned([]);
    const [ask] = await served(await planned([onRun('other', other)]));
    assert.deepEqual([ask?.on?.never, ask?.on?.needsYou], [false, true]);
  });
  test('a run the store no longer has never does, and no command meets it', async () => {
    const other = await started();
    const id = await planned([onRun('other', other)]);
    await stage.runWith(e(), cancelRun(other));
    await stage.runWith(e(), forgetRun(other));
    const [ask] = await served(id);
    assert.deepEqual([ask?.on?.never, ask?.command], [true, null]);
  });
});

describe('a wait is let go by hand as any hold is', () => {
  const heldRun = async () => {
    const other = await started();
    const id = await planned([onRun('other', other)]);
    await approved(id);
    await pass(id);
    return { id, other };
  };
  test('the awaited run released by a person meets it, with who and when', async () => {
    const { id, other } = await heldRun();
    await stage.runWith(e(), release(other, { kind: 'user', user: 'bo' }));
    assert.deepEqual(await files(id), ['build']);
    const [ask] = await served(id);
    assert.deepEqual([ask?.state, ask?.metBy], ['met', { kind: 'user', user: 'bo' }]);
    assert.ok(ask?.metAt);
  });
  test('the hold taken off lets the next step go, the wait still open and holding nothing', async () => {
    const { id } = await heldRun();
    await stage.runWith(e(), unhold(id));
    assert.deepEqual(await files(id), ['build']);
    const [ask] = await served(id);
    assert.deepEqual([ask?.state, ask?.holds], ['open', false]);
  });
});

describe('an approval taken back takes its hold with it, and no other', () => {
  test('while nothing after the gate is filed, held or not yet ticked', async () => {
    const id = await planned([onRun('other', await started())]);
    await approved(id);
    await pass(id);
    await stage.runWith(e(), takeBackRun(id, 'plan'));
    assert.equal(held(id), undefined);
    assert.deepEqual(await files(id), []);
    assert.ok('asks' in (await decisionOn(stage, id)).decision, 'it waits at its gate again');
  });
  test('once an accepted card is filed it has handed on', async () => {
    const id = await planned([onRun('other', await started())], [card('a')]);
    await approved(id);
    await pass(id);
    assert.deepEqual(await refusedBy(stage.runWith(e(), takeBackRun(id, 'plan'))), ['HandedOn']);
    assert.ok(held(id));
  });
  test('a hold a person put since stays', async () => {
    const id = await planned([]);
    await approved(id);
    await stage.runWith(e(), hold(id, []));
    await stage.runWith(e(), takeBackRun(id, 'plan'));
    assert.ok(held(id));
  });
});

describe('the approval and its hold are one write', () => {
  test('on a run a person held since the look, neither is written', async () => {
    const other = await started();
    const id = await planned([onRun('other', other)]);
    const run = runRecord(ROOT, id);
    await stage.runWith(e(), hold(id, []));
    const wrote = await stage.runWith(
      e(),
      Effect.gen(function* () {
        const gate = { step: 'plan', try: 1 };
        return yield* (yield* WaitPoint).approve(gateWait(run, 'plan', 1), { at: new Date().toISOString() }, { until: [other], gate });
      }),
    );
    assert.equal(wrote.written, false);
    assert.equal(held(id)?.gate, undefined);
    await stage.runWith(e(), unhold(id));
    assert.equal((await approved(id)).approval.step, 'plan', 'no approval was left behind');
  });
  test('on a torn-down run its prune is taken back in the same write, and not where the hold is refused', async () => {
    const other = await started();
    const id = await planned([onRun('other', other)]);
    const run = runRecord(ROOT, id);
    const write = () =>
      stage.runWith(
        e(),
        Effect.gen(function* () {
          const gate = { step: 'plan', try: 1 };
          const at = new Date().toISOString();
          return yield* (yield* WaitPoint).approve(gateWait(run, 'plan', 1), { at }, { until: [other], gate }, { unprune: true });
        }),
      );
    await stage.runWith(e(), hold(id, []));
    runsNow(ROOT).runs.prune(id, { at: new Date().toISOString(), worktrees: [] });
    assert.equal((await write()).written, false);
    assert.ok(runRecord(ROOT, id).pruned, 'the run stays pruned with no approval on it');
    await stage.runWith(e(), unhold(id));
    assert.equal((await write()).written, true);
    assert.deepEqual([runRecord(ROOT, id).pruned, held(id)?.gate?.step], [undefined, 'plan']);
  });
  test('a hold a person puts in place of it, while a pass is at work, stops the accepted card', async () => {
    const id = await planned([onRun('other', await started())], [card('a')]);
    await approved(id);
    const read = held(id);
    assert.ok(read);
    await stage.runWith(e(), unhold(id));
    await stage.runWith(e(), hold(id, []));
    const offs = await stage.runWith(
      e(),
      Effect.gen(function* () {
        const { runs } = yield* RunDoor;
        return [yield* runs.calledOff(RunId.read(id), read), yield* runs.calledOff(RunId.read(id), held(id))];
      }),
    );
    assert.deepEqual(offs, [true, true]);
  });
});

describe('a thing to do is ticked by a person, on the try the step is on', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned([toDo('secret'), onRun('other', await started())]);
    return t.end;
  });
  const s = story(test);
  s.test('an agent, a wait and another try are each refused, and nothing is written', async () => {
    const agent = { kind: 'agent', agent: 'implementer', factory: null } as const;
    assert.deepEqual(await refusedBy(ticks(id, 'secret', { caller: agent })), ['PersonOnly']);
    assert.deepEqual(await refusedBy(ticks(id, 'other')), ['FieldValueNotSupported']);
    assert.deepEqual(await refusedBy(ticks(id, 'secret', { try: 2 })), ['OtherTry']);
    await assert.rejects(ticks(id, 'secret', { status: 'False', remedies: [{ name: 'Ask', hint: 'Ask who holds it.' }] }), (err) => {
      const { details } = err as { details?: { causes?: readonly { reason: string; field?: string }[] } };
      assert.deepEqual(details?.causes, [{ reason: 'FieldValueInvalid', field: 'payload.remedies' }]);
      return true;
    });
    assert.deepEqual(
      (await served(id)).map((a) => a.state),
      ['open', 'open'],
    );
  });
  s.test('ticked at the gate, it is met, with who and when', async () => {
    await ticks(id, 'secret');
    const [ask] = await served(id);
    assert.deepEqual([ask?.state, ask?.metBy, ask?.command], ['met', { kind: 'user', user: 'kim' }, null]);
    assert.ok(ask?.metAt);
  });
  s.test('taken back it is open again, and ticked once more on the held run it is met', async () => {
    await ticks(id, 'secret', { status: 'Unknown' });
    assert.equal((await served(id))[0]?.state, 'open');
    await approved(id);
    await pass(id);
    await ticks(id, 'secret');
    assert.equal((await served(id))[0]?.state, 'met');
  });
});

test('a step with no gate serves what it asks, and holds nothing', async () => {
  const other = await started();
  const id = await planned([onRun('other', other), toDo('secret')], [], false);
  assert.ok(step(id, 'build')?.taskId);
  assert.equal(held(id), undefined);
  assert.deepEqual(
    (await served(id)).map((a) => [a.kind, a.state, a.holds, a.before]),
    [
      ['wait', 'open', false, []],
      ['do', 'open', false, []],
    ],
  );
});

describe('what a gate asks besides a yes is said by every door with the command that meets it', () => {
  let id!: string;
  let commands!: string[];
  const gateLines = () =>
    readFeed(ROOT, 0)
      .lines.filter(isRunLine)
      .filter((l) => l.run === id && 'step' in l && l.step === 'plan' && l.reason === 'AwaitingApproval');
  beforeAll(async () => {
    const t = teardowns();
    const other = await started();
    id = await planned([onRun('other', other), toDo('secret')], [card('a'), card('b')]);
    commands = [`nemia release ${other}`, `nemia condition ${id} plan secret --status True`];
    await restarted();
    return t.end;
  });
  test('the step, as one run is read', async () => {
    assert.deepEqual(
      (await served(id)).map((a) => a.command),
      commands,
    );
  });
  test('nemia decide', async () => {
    const { decision } = await decisionOn(stage, id);
    assert.ok('asks' in decision);
    assert.deepEqual(
      decision.asks?.flatMap((gate) => gate.asks.map((a) => a.command)),
      commands,
    );
  });
  test('the feed, once, whatever the passes after it find unmoved', async () => {
    const [line] = gateLines();
    assert.deepEqual(
      commands.filter((command) => !JSON.stringify(line).includes(command)),
      [],
    );
    await restarted();
    assert.equal(gateLines().length, 1);
  });
  test('the runs list, by the counts that are not zero', () => {
    const counts = { waits: 1, toDo: 0, toFile: 2 };
    const asking = { asks: [], ...counts, words: askingWords(counts) };
    assert.deepEqual(onYouWords({ steps: [{ name: 'plan', reason: 'AwaitingApproval', asking }], waitingOnYou: ['plan'] }), [
      'approve plan · 1 wait, 2 to file',
    ]);
  });
});

test.each([
  { what: 'an ask of no kind', asks: [{ kind: 'file', name: 'a', why: 'it is due' }] },
  { what: 'a name given twice', asks: [toDo('a'), toDo('a')] },
  { what: 'a thing waited on twice', asks: [onRun('a', 'same'), onRun('b', 'same')] },
])('a closeout with $what is unsigned, and its step continued', async ({ asks }) => {
  const id = await planned(asks);
  assert.equal(step(id, 'plan')?.tries?.length, 1);
  assert.notEqual(step(id, 'plan')?.taskId, `${id}-plan`);
});

test('a daemon restarted between every two acts ends in the same place, the accepted card filed once', async () => {
  const other = await started();
  const id = await planned([onRun('other', other)], [card('a')]);
  await restarted();
  await approved(id);
  await restarted();
  await restarted();
  assert.equal(cardNames(ROOT).filter((name) => name.startsWith(id)).length, 1);
  assert.equal(step(id, 'build')?.taskId ?? null, null);
  await succeeds(other);
  await restarted();
  await restarted();
  assert.equal(held(id), undefined);
  assert.ok(step(id, 'build')?.taskId);
  assert.equal(cardNames(ROOT).filter((name) => name.startsWith(id)).length, 1);
});

test('a new try of the step starts with its things to do open', async () => {
  const id = await planned([toDo('secret')]);
  await ticks(id, 'secret');
  await stage.runWith(e(), retryRun(id, 'plan', { mode: 'fresh', message: 'once more' }));
  await pass(id);
  signs(step(id, 'plan')?.taskId ?? '', [toDo('secret')]);
  await pass(id);
  assert.deepEqual(
    (await served(id)).map((a) => a.state),
    ['open'],
  );
});

test('a thing to do under a name a check of the step waits on is refused, and under any other taken', () => {
  const { properties } = expandShapes({ asks: { 'x-shape': 'asks' } }) as { properties: Record<string, unknown> };
  const refusals = (condition: string) =>
    asksRefusals(
      {
        name: 'plan',
        after: [],
        body: '',
        output: { file: 'plan.schema.json', schema: { type: 'object', properties } },
        checks: [{ name: 'ci', condition, after: [] }],
      } as unknown as Parameters<typeof asksRefusals>[0],
      { outcome: 'done', output: { asks: [toDo('secret')] } } as unknown as Parameters<typeof asksRefusals>[1],
    ).length;
  assert.deepEqual([refusals('secret'), refusals('ci-green')], [1, 0]);
});

test('approved before a pass judged its waits, a wait that cannot hold refuses the approval, and the step is continued', async () => {
  const id = await started();
  await pass(id);
  signs(`${id}-plan`, [onRun('other', id)]);
  assert.deepEqual(await refusedBy(approved(id)), ['NotWaiting']);
  assert.equal(held(id), undefined);
  await pass(id);
  assert.equal(step(id, 'plan')?.tries?.length, 1);
});

test('the approval of a gate with nothing after it let the run end, so it is not taken back', async () => {
  const repo = aRepo(true);
  const dir = path.join(repo, 'workflows', 'work');
  for (const after of ['act.md', 'build.md']) fs.rmSync(path.join(dir, after));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\nhandsBack: [plan]\n---\n');
  const id = await started(true, repo);
  await pass(id);
  signs(`${id}-plan`, []);
  await pass(id);
  await approved(id);
  assert.deepEqual(await refusedBy(stage.runWith(e(), takeBackRun(id, 'plan'))), ['HandedOn']);
});

test('a hold on a card alone waits on a run in the feed, and a release of its failed run by a person is served as one', async () => {
  const name = filed('freed-c1');
  const id = await planned([onCard('other', name)]);
  await approved(id);
  await restarted();
  const line = readFeed(ROOT, 0)
    .lines.filter(isRunLine)
    .filter((l) => l.run === id && l.reason === 'Waiting')
    .at(-1);
  assert.equal(line?.on, 'run');
  const work = (await stage.runPlaced(startFromInbox({ name, callerRepo: aRepo(true) }))).run.id;
  await pass(work);
  stage.board().settle(`${work}-plan`, 'failed');
  await pass(work);
  await stage.runWith(e(), release(work));
  const [ask] = await served(id);
  assert.deepEqual([ask?.state, ask?.on?.run, ask?.on?.status], ['met', work, null]);
  assert.ok(ask?.metAt);
});
