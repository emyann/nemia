/**
 * A step whose check waits on a condition, walked pass by pass on the stand-ins (`implement → review`, `implement` judged by the
 * condition `ci-green`, one `retries:`): with nothing written it is checking and files no check, and its row says what it waits on; a
 * True written for its try files the check that passes it and the pass after files the review; a False files the check that refuses it,
 * the next try is filed and handed the writer's message, and once the retries are spent the run waits on a person; and a condition written
 * for an earlier try never decides a later one. A False is said by the row as soon as it is written, whatever room the check's task has;
 * the
 * task asks no memory; and a condition written again after its False is judged again on a new try. The store is the file's own, at `ROOT`.
 */
import { addFactoryAt, attachWorkflowAt, factoryText, plantFactory, runRecord } from '../testing.ts';
import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Effect, Schema } from 'effect';
import { ConditionReason } from 'objects';
import path from 'node:path';
import { Conflict, Forbidden, Invalid } from '../src/refusal/refusal.ts';
import { testPlace } from '../place/memory/index.ts';
import { testEngine } from 'agent-runtime/testing';
import { eachTest, runGiven, runOver } from './placed.ts';
import { scratch } from 'test-kit/scratch';
import { teamCopy } from './team.ts';
import { OWNER, advanceRun, CONDITION, decideRun, runObject, startRun, tickRun, runWith as runEngine } from '../src/runner.ts';
import { runsListed } from '../src/list/list.verb.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { engineOf } from '../src/runtime-client.ts';
import { isRunLine } from '../src/feed/feed.ts';
import { programsOnce } from '../src/program/program.verb.ts';
import { retriesSpent } from '../src/retry/retry-ask.ts';
import type { Env } from '../src/config/config.store.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { treeDir, writeTreeWiring } from '../src/factory/applied/applied.store.ts';
import { readFeed } from './feed-sync.ts';

const ROOT = scratch('wf-condition-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_CHECK_MEMORY_REQUEST: '3Gi',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
};

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);

/** The steps of the planted workflow: implement, whose check waits on `ci-green` and may be tried twice, then a review. */
const STEPS: Readonly<Record<string, string>> = {
  'implement.md': '---\nkind: step\nplace: git\nagent: implementer\nretries: 1\nchecks:\n  - name: ci\n    condition: ci-green\n---\n',
  'review.md': '---\nkind: step\nafter: implement\nplace: git\nagent: reviewer\n---\n',
};

/** What implement signs off with where a test has it ask: one question, in its field `open`. */
const ONE_QUESTION = {
  open: [{ title: 'Which?', body: '', options: [{ label: 'now', meaning: 'Today.' }], recommended: 'now', multiple: false }],
};

/** What names `open` a field of questions, and the step that signs off with it. */
const ASKING: Readonly<Record<string, string>> = {
  'implement.md': `${STEPS['implement.md'].replace('agent: implementer\n', 'output: implement.schema.json\n')}Build it.\n`,
  'implement.schema.json': JSON.stringify({
    type: 'object',
    properties: { open: { 'x-shape': 'questions' } },
    required: ['open'],
    additionalProperties: false,
  }),
};

/**
 * A copy of the tests' team with the workflow planted beside its `dev/`: its folder.
 * @param asks Whether its implement signs off with questions.
 */
const folder = (asks: boolean) => {
  const dir = path.join(teamCopy('wf-condition-team-'), 'waits');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [file, text] of Object.entries(asks ? { ...STEPS, ...ASKING } : STEPS)) fs.writeFileSync(path.join(dir, file), text);
  return dir;
};

/**
 * A run of the workflow with its implement signed off: its id, the engine's stand-in and its client.
 * @param within The factory the run is started in and the repository it works on; left out, none and one of its own.
 * @param asked What its closeout asks; left out, nothing.
 */
async function signedOff(within?: { factory: string; repo: string }, asked?: typeof ONE_QUESTION) {
  const b = engine();
  const e = engineOf(b.layer);
  const repo = within?.repo ?? fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stand().world.repository(repo, { 'a.ts': 'export const a = 1;\n' });
  const run = await runPlaced(
    startRun({ brief: 'wait on ci', repo, workflowDir: folder(asked !== undefined), ...(within ? { factory: within.factory } : {}) }),
  );
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['implement']);
  const work = runRecord(ROOT, run.id).steps.implement.workspace!;
  fs.appendFileSync(path.join(work, 'a.ts'), 'export const b = 2;\n');
  stand().world.commit(work, 'add b');
  b.settle(`${run.id}-implement`, 'succeeded', { closeout: { outcome: 'done', summary: 'done', artifacts: [], needs: null, ...asked } });
  return { id: run.id, b, e };
}

type Walk = Awaited<ReturnType<typeof signedOff>>;

/** One pass over the run. */
const pass = ({ id, e }: Walk) => runWith(e, advanceRun(runRecord(ROOT, id)));

/** The tasks filed for a check of the run. */
const checks = ({ b }: Walk) => b.filings.filter((f) => f.includes('-check'));

/** What the writer says of the condition `ci-green` for the try `n` of implement, through the verb a person or a program writes by. */
const write = (
  { id, e }: Walk,
  status: 'True' | 'False' | 'Unknown',
  n: number,
  message: string,
  unblock?: 'recheck' | 'retry' | 'person',
) =>
  runWith(
    e,
    CONDITION.handler({
      runId: id,
      step: 'implement',
      condition: 'ci-green',
      status,
      try: n,
      message,
      caller: OWNER,
      ...(unblock ? { unblock } : {}),
    }),
  );

/** The check of `implement` as the run's object serves it. */
const checkOf = async ({ id, e }: Walk) => {
  const object = await runWith(e, Effect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), StoreRoot, ROOT));
  assert.ok('status' in object, JSON.stringify(object));
  return object.status.steps.find((s) => s.name === 'implement')?.check;
};

/** The row `nemia get runs` gives the step `implement`. */
const rowOf = async ({ id, e }: Walk) => {
  const { runs } = await runWith(e, runsListed(id));
  return runs[0]?.listed && 'steps' in runs[0].listed ? runs[0].listed.steps.find((s) => s.name === 'implement') : undefined;
};

test('with nothing written the step is checking and files no check, its row naming the condition beside its note', async () => {
  const w = await signedOff();
  await pass(w);
  assert.deepEqual(checks(w), []);
  const row = await rowOf(w);
  assert.equal(row?.message, 'checking');
  const awaited = row && 'awaited' in row ? row.awaited : undefined;
  assert.match(awaited?.words ?? '', /ci-green/);
  await write(w, 'Unknown', 1, 'queued');
  await pass(w);
  assert.deepEqual(checks(w), [], 'Unknown decides nothing');
});

test('a pass that only waits on the condition writes nothing: the run keeps its stamp, so the wait wakes no pass of its own', async () => {
  const w = await signedOff();
  await write(w, 'Unknown', 1, 'queued');
  await pass(w);
  const stamp = () =>
    runWith(
      w.e,
      Effect.flatMap(RunDoor, ({ runs }) => runs.stamp(RunId.read(w.id))),
    );
  const waiting = await stamp();
  assert.ok(waiting);
  for (const _ of [1, 2, 3]) assert.deepEqual((await pass(w)).checked, []);
  assert.equal(await stamp(), waiting);
  await write(w, 'True', 1, 'green');
  assert.deepEqual((await pass(w)).checked, ['implement'], 'the verdict is still filed by the pass that reads it');
  assert.notEqual(await stamp(), waiting);
});

afterEach(() => vi.useRealTimers());

/** The reason a listed row carries, where it carries one. */
const reasonOf = (row: Awaited<ReturnType<typeof rowOf>>) => (row && 'reason' in row ? row.reason : undefined);

test('a condition left Unknown for an hour makes the row awaiting condition, a wait on a person, with its words and the check still waiting', async () => {
  const w = await signedOff();
  await write(w, 'Unknown', 1, 'queued');
  await pass(w);
  assert.equal(reasonOf(await rowOf(w)), 'Checking', 'fresh, the row is checking');
  const start = Date.now();
  vi.useFakeTimers({ toFake: ['Date'], now: start + 59 * 60_000 });
  assert.equal(reasonOf(await rowOf(w)), 'Checking', 'under the patience, still checking');
  vi.setSystemTime(start + 61 * 60_000);
  const row = await rowOf(w);
  assert.equal(reasonOf(row), 'AwaitingCondition');
  assert.equal(row && 'phase' in row ? row.phase : undefined, 'waiting');
  assert.match(row && 'awaited' in row ? (row.awaited?.words ?? '') : '', /ci-green.*queued/);
  assert.deepEqual(checks(w), [], 'the check keeps waiting');
  Object.assign(w.e, { tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }), tallied: undefined });
  await runWith(w.e, tickRun());
  const line = readFeed(ROOT, 0)
    .lines.filter(isRunLine)
    .find((l) => l.step === 'implement' && l.reason === 'AwaitingCondition');
  assert.equal(line?.waits, 'person', 'the feed says it and waits on a person');
  await write(w, 'True', 1, 'green');
  await pass(w);
  assert.equal(checks(w).length, 1, 'a verdict written late still decides it');
});

test('a True written for the try files the check that passes the step, and the next pass files the review', async () => {
  const w = await signedOff();
  await write(w, 'True', 1, 'green');
  await pass(w);
  assert.equal(checks(w).length, 1);
  const spec = w.b.tasks.get(checks(w)[0] ?? '')?.spec;
  assert.deepEqual(
    [spec?.priority, spec?.resources],
    [2, { requests: { memory: '0' } }],
    'a condition check goes at the checks’ priority and asks no memory, so no lack of room holds a decided condition',
  );
  w.b.settle(checks(w)[0] ?? '', 'succeeded', { exitCode: 0 });
  assert.deepEqual((await pass(w)).filed, ['review']);
});

test('a False written for the try is said by the row at once, its check not run yet: failed, naming the condition and its first sentence', async () => {
  const w = await signedOff();
  await write(w, 'False', 1, 'the build is red at abc. Its log is long.', 'person');
  await pass(w);
  assert.equal(checks(w).length, 1, 'the check is filed, and has not run');
  const row = await rowOf(w);
  assert.ok(row && 'reason' in row, JSON.stringify(row));
  assert.deepEqual([row.message, row.reason, row.phase], ['failed ✗ check (exit 1)', 'CheckFailed', 'failed']);
  assert.match(row.note ?? '', /ci-green.*the build is red at abc$/);
});

test('a False with a fix is one line of the feed, whole with the fix’s name: another fix is one more, and its check’s task ending is none', async () => {
  const w = await signedOff(undefined, ONE_QUESTION);
  const message = 'No release label.\n\nThe release notes are built from it:\n- minor\n- patch';
  const refuse = (name: string) =>
    runWith(
      w.e,
      CONDITION.handler({
        runId: w.id,
        step: 'implement',
        condition: 'ci-green',
        status: 'False',
        try: 1,
        message,
        reason: Schema.decodeUnknownSync(ConditionReason)('NoLabel'),
        unblock: 'person',
        remedies: [
          { name, acts: [{ command: 'label', args: { resource: { value: `runs/${w.id}` }, labels: { value: ['release=minor'] } } }] },
        ],
        caller: OWNER,
      }),
    );
  Object.assign(w.e, { tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }), tallied: undefined });
  const saidAfter = async (passes: number) => {
    for (let n = 0; n < passes; n += 1) await runWith(w.e, tickRun());
    return readFeed(ROOT, 0).lines.filter((l) => isRunLine(l) && l.run === w.id && l.step === 'implement' && l.reason === 'CheckFailed');
  };
  await refuse('Label it');
  const [line, ...more] = await saidAfter(2);
  assert.deepEqual(more, []);
  assert.equal(line?.waits, 'person');
  assert.deepEqual(line?.blockers, [{ reason: 'NoLabel', message, remedy: 'Label it' }]);
  assert.deepEqual([line?.questions, line?.toDo], [1, 0], 'counted off the closeout, its check not ended yet');
  const served = (await checkOf(w))?.blocker?.remedies.map(({ name }) => name);
  assert.deepEqual(served, ['Label it'], 'the run’s object, which the printed line names, says what blocks already');
  await refuse('Say its release');
  const again = await saidAfter(2);
  assert.deepEqual(
    again.map((l) => l.blockers?.map((b) => b.remedy)),
    [['Label it'], ['Say its release']],
  );
  w.b.settle(checks(w)[0] ?? '', 'failed', { exitCode: 1 });
  const ended = await saidAfter(2);
  assert.match((await rowOf(w))?.message ?? '', /failed/);
  assert.equal(ended.length, 2, 'the check’s task ending words the note anew, and the stop is the same one');
});

test('a condition written again after its False refused the step is judged again: one new try, no retries spent, no session filed', async () => {
  const w = await signedOff();
  await write(w, 'False', 1, 'the build is red', 'person');
  await pass(w);
  w.b.settle(checks(w)[0] ?? '', 'failed', { exitCode: 1 });
  assert.deepEqual((await pass(w)).tried, []);
  await write(w, 'Unknown', 1, 'the head moved');
  assert.deepEqual((await pass(w)).tried, ['implement']);
  const { tries, taskId } = runRecord(ROOT, w.id).steps.implement;
  assert.deepEqual([tries?.map((t) => t.cause), taskId], [['condition'], `${w.id}-implement`]);
  assert.equal(retriesSpent(runRecord(ROOT, w.id).steps.implement), 0);
  assert.equal((await rowOf(w))?.message, 'checking', 'the False of the try before says nothing of this one');
  await write(w, 'Unknown', 2, 'the build runs. It is watched.');
  const object = await runWith(w.e, runObject(runRecord(ROOT, w.id), { memo: { said: new Map() } }));
  assert.ok('status' in object, 'the run is judged');
  const said = object.status.steps.find((s) => s.name === 'implement')?.now ?? '';
  assert.ok(said.endsWith(': the build runs'), `the step says the first sentence its writer says: ${said}`);
  assert.deepEqual((await pass(w)).tried, [], 'a second pass files none');
});

test('a False files the check that refuses the step, the next try is filed, and once the retries are spent the run waits on a person', async () => {
  const w = await signedOff();
  await write(w, 'False', 1, 'the build is red');
  await pass(w);
  w.b.settle(checks(w)[0] ?? '', 'failed', { exitCode: 1, printed: { stdout: 'the build is red\n' } });
  assert.deepEqual((await pass(w)).tried, ['implement']);
  const second = w.b.specs.find((s) => s.id === `${w.id}-implement-try2`);
  assert.ok(second, `try 2 is filed: ${w.b.filings.join(', ')}`);
  assert.match(second.brief, /the build is red/, 'and handed the writer’s message as the check’s refusal');

  const before = checks(w).length;
  await pass(w);
  assert.equal(checks(w).length, before, 'the False of try 1 decides nothing of try 2');
  const work = runRecord(ROOT, w.id).steps.implement.workspace!;
  stand().world.commit(work, 'again');
  w.b.settle(`${w.id}-implement-try2`, 'succeeded', { closeout: { outcome: 'done', summary: 'again', artifacts: [], needs: null } });
  await pass(w);
  await write(w, 'False', 2, 'still red');
  await pass(w);
  w.b.settle(checks(w).at(-1) ?? '', 'failed', { exitCode: 1 });
  assert.deepEqual((await pass(w)).tried, [], 'no try is left');
  const { decision } = await runWith(w.e, decideRun(w.id));
  assert.equal(decision.kind, 'awaiting');
});

test('a False written with --unblock person files no try though a retry is left, and the run waits on a person', async () => {
  const w = await signedOff();
  await write(w, 'False', 1, 'a merge is left unfinished. Abort it.', 'person');
  await pass(w);
  w.b.settle(checks(w)[0] ?? '', 'failed', { exitCode: 1 });
  assert.deepEqual((await pass(w)).tried, [], 'a person’s fix is no try spent');
  const { decision } = await runWith(w.e, decideRun(w.id));
  assert.equal(decision.kind, 'awaiting');
});

test('a False written with --unblock recheck runs the check again by retries, the step’s session left alone', async () => {
  const w = await signedOff();
  await write(w, 'False', 1, 'the runner was lost', 'recheck');
  await pass(w);
  w.b.settle(checks(w)[0] ?? '', 'failed', { exitCode: 1 });
  assert.deepEqual((await pass(w)).tried, ['implement']);
  assert.equal(
    w.b.specs.find((s) => s.id === `${w.id}-implement-try2`),
    undefined,
    'no session is filed for it',
  );
});

test('--unblock is refused with any status but False', async () => {
  const w = await signedOff();
  await assert.rejects(write(w, 'True', 1, 'green', 'person'), (err) => err instanceof Invalid);
});

test('remedies go with a False alone, each act one its command takes, and nothing refused is written', async () => {
  const w = await signedOff();
  const v = (value: string) => ({ value });
  const act = (command: string, args: Record<string, unknown>) => [{ name: 'Mend it', acts: [{ command, args }] }];
  const label = act('label', { resource: v(`runs/${w.id}`), labels: { choice: ['release=minor', 'release=patch'] } });
  const writes = (status: string, remedies: unknown) =>
    runWith(
      w.e,
      CONDITION.handler({
        runId: w.id,
        step: 'implement',
        condition: 'ci-green',
        status,
        try: 1,
        message: 'no label',
        caller: OWNER,
        remedies,
      } as never),
    );
  for (const [status, remedies, reason, field] of [
    ['True', label, 'FieldValueInvalid', 'payload.remedies'],
    ['Unknown', label, 'FieldValueInvalid', 'payload.remedies'],
    ['False', act('no-such-command', {}), 'FieldValueNotSupported', 'payload.remedies[0].acts[0].command'],
    [
      'False',
      act('label', { ...label[0]?.acts[0]?.args, colour: v('red') }),
      'FieldValueNotSupported',
      'payload.remedies[0].acts[0].args.colour',
    ],
    ['False', act('label', { labels: v('a=b') }), 'FieldValueRequired', 'payload.remedies[0].acts[0].args.resource'],
    ['False', act('retry', { runId: v(w.id) }), 'FieldValueInvalid', 'payload.remedies[0].acts[0].args'],
  ] as const)
    await assert.rejects(writes(status, remedies), (err) => {
      assert.ok(err instanceof Invalid);
      const { details } = err as { details?: { causes?: readonly { reason: string; field?: string }[] } };
      assert.deepEqual(details?.causes, [{ reason, field }]);
      return true;
    });
  assert.equal((await checkOf(w))?.condition?.status, null, 'nothing refused is written');
  await writes('False', label);
  assert.deepEqual((await checkOf(w))?.condition?.remedies, label);
});

test("a write is refused naming the run and the step, by why: a condition the step waits on nothing of, another try, the step's own session", async () => {
  const w = await signedOff();
  const writes = (over: Record<string, unknown>) =>
    runWith(
      w.e,
      CONDITION.handler({
        runId: w.id,
        step: 'implement',
        condition: 'ci-green',
        status: 'True',
        try: 1,
        message: 'green',
        caller: OWNER,
        ...over,
      } as never),
    );
  const about = (reason: string) => (err: unknown) => {
    const { details } = err as { details?: { kind?: string; name?: string; causes?: { reason: string; field?: string }[] } };
    assert.deepEqual(details, { kind: 'Run', name: w.id, causes: [{ reason, field: 'steps[implement]' }] });
    return true;
  };
  await assert.rejects(writes({ condition: 'not-awaited' }), (err) => err instanceof Invalid && about('Undeclared')(err));
  await assert.rejects(writes({ try: 2 }), (err) => err instanceof Conflict && about('OtherTry')(err));
  await assert.rejects(
    writes({ caller: { kind: 'agent', agent: 'implementer', run: w.id, step: 'implement' } }),
    (err) => err instanceof Forbidden && about('OwnStep')(err),
  );
});

test('a program is held to the states it declares, a person to none; a subject and a link are held to their forms, and nothing refused is written', async () => {
  const w = await signedOff();
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stand().world.repository(repo, { 'README.md': 'readme\n' });
  addFactoryAt(ROOT, { name: 'mill', volumes: [`${repo}:rw`] });
  const { workflows: _w, hires: _h, ...rest } = JSON.parse(factoryText(ROOT, 'mill') ?? '{}') as Record<string, unknown>;
  fs.mkdirSync(treeDir(ROOT, 'mill'), { recursive: true });
  const states = Schema.decodeSync(Schema.Record(Schema.String, Schema.Array(ConditionReason)))({ 'ci-green': ['Queued', 'Passed'] });
  writeTreeWiring(ROOT, 'mill', {
    workflows: ['waits'],
    hires: {},
    programs: {
      strict: { run: 'node strict.ts', writes: ['ci-green'], states },
      loose: { run: 'node loose.ts', writes: ['ci-green'] },
    },
  });
  plantFactory(ROOT, 'mill', JSON.stringify({ ...rest, template: { source: path.join(ROOT, 'template'), version: '1.0.0', params: {} } }));
  const by = (agent: string) => ({ kind: 'agent', agent, holds: 'program', factory: 'mill', run: null, step: null });
  const says = (over: Record<string, unknown>) =>
    runWith(
      w.e,
      CONDITION.handler({
        runId: w.id,
        step: 'implement',
        condition: 'ci-green',
        status: 'Unknown',
        try: 1,
        message: 'position 3',
        caller: OWNER,
        ...over,
      } as never),
    );
  const kept = async () => (await checkOf(w))?.condition;
  for (const [over, reason, field] of [
    [{ caller: by('strict') }, 'FieldValueRequired', 'reason'],
    [{ caller: by('strict'), reason: 'Testing' }, 'FieldValueNotSupported', 'reason'],
    [{ subject: 'two\nlines' }, 'FieldValueInvalid', 'subject'],
    [{ subject: '#12', link: 'javascript:alert(1)' }, 'FieldValueInvalid', 'link'],
    [{ link: 'https://example.com/12' }, 'FieldValueRequired', 'subject'],
  ] as const)
    await assert.rejects(says(over), (err) => {
      assert.ok(err instanceof Invalid);
      assert.deepEqual(err.details, { kind: 'Run', name: w.id, causes: [{ reason, field: `payload.${field}` }] });
      return true;
    });
  assert.equal((await kept())?.status, null, 'nothing refused was written');

  await says({ caller: by('strict'), reason: 'Queued', subject: '#12', link: 'https://example.com/12' });
  const { reason, subject, link } = (await kept()) ?? {};
  assert.deepEqual([reason, subject, link], ['Queued', '#12', 'https://example.com/12']);
  await says({ caller: by('loose') });
  await says({ caller: by('loose'), reason: 'Testing' });
  await says({ reason: 'Whatever' });
  await says({});
  assert.deepEqual([(await kept())?.reason, (await kept())?.subject], [null, null], 'a write without them clears the ones before');
});

/** The step `implement` as the run's object serves it. */
const stepOf = async ({ id, e }: Walk) => {
  const object = await runWith(e, runObject(runRecord(ROOT, id), { memo: { said: new Map() } }));
  assert.ok('status' in object, JSON.stringify(object));
  return object.status.steps.find((s) => s.name === 'implement');
};

test('the command that writes a condition by hand is served on it alone, and only where its program is absent or down, or its hour is past', async () => {
  const given = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  addFactoryAt(ROOT, { name: 'forge', volumes: [`${given}:rw`] });
  attachWorkflowAt(ROOT, { factory: 'forge', workflow: 'waits' });
  const w = await signedOff({ factory: 'forge', repo: given });
  await write(w, 'Unknown', 1, 'queued');
  await pass(w);
  assert.equal((await checkOf(w))?.condition?.byHand?.reason, 'Absent', 'no program of its factory writes it');

  const { workflows: _w, hires: _h, ...rest } = JSON.parse(factoryText(ROOT, 'forge') ?? '{}') as Record<string, unknown>;
  fs.mkdirSync(treeDir(ROOT, 'forge'), { recursive: true });
  const programs = { watcher: { run: 'node watcher.ts', writes: ['ci-green'] } };
  writeTreeWiring(ROOT, 'forge', { workflows: ['waits'], hires: {}, programs });
  const template = { source: path.join(ROOT, 'template'), version: '1.0.0', params: {} };
  plantFactory(ROOT, 'forge', JSON.stringify({ ...rest, template }));
  assert.equal((await checkOf(w))?.condition?.byHand?.reason, 'Pending', 'its program is declared and not started');

  await runWith(w.e, programsOnce());
  const program = w.b.specs.find((s) => s.id.startsWith('program-forge-'))?.id ?? '';
  w.b.settle(program, 'working');
  const running = await checkOf(w);
  assert.equal(running?.condition?.status, 'Unknown');
  assert.equal(running?.condition?.byHand, undefined, 'its program runs: nothing is offered');

  const start = Date.now();
  vi.useFakeTimers({ toFake: ['Date'], now: start + 61 * 60_000 });
  assert.equal((await checkOf(w))?.condition?.byHand?.reason, 'Overdue', 'it runs, and the hour is past');
  vi.useRealTimers();

  w.b.settle(program, 'failed');
  const step = await stepOf(w);
  const byHand = step?.check?.condition?.byHand;
  assert.deepEqual([byHand?.reason, byHand?.program], ['Down', 'watcher']);
  assert.ok(byHand?.command.startsWith(`nemia condition ${w.id} implement ci-green `), byHand?.command);
  assert.match(step?.now ?? '', /ci-green.*queued/);

  Object.assign(w.e, { tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }), tallied: undefined });
  await runWith(w.e, tickRun());
  const line = readFeed(ROOT, 0)
    .lines.filter(isRunLine)
    .filter((l) => l.run === w.id && l.step === 'implement' && l.reason === 'Checking')
    .at(-1);
  assert.match(line?.note ?? '', /ci-green.*queued/, 'the feed says the wait');
  for (const said of [step?.note, step?.now, line?.note]) assert.doesNotMatch(said ?? '', /nemia condition|watcher/);
  assert.doesNotMatch(step?.note ?? '', /ci-green/, 'the note leaves the wait to now');
});
