/**
 * A run's lifecycle events, told as a person's stories on the stage (`story.ts`): each of the ten seen once, in a list and in a watch
 * that names them, over a run whose check is refused, retried, sent round its loop, sent back from its gate and approved, and a run
 * cancelled; passes that find nothing new write nothing; a store of before events were told tells nothing of what already happened.
 *
 * Which occurrence is due is `contracts/run-events-due.contract.ts`'s, what a run shows `src/run-events/run-events.test.ts`'s, and a kill
 * between two writes `run-events-kills.test.ts`'s. The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Stream } from 'effect';
import { LIFECYCLE_EVENTS, STEP_EVENTS } from 'objects';
import { scratch } from 'test-kit/scratch';
import { addFactoryAt, attachWorkflowAt, runDoorAt, RunId, runRecord } from '../testing.ts';
import { parseSelectors, selects } from '../src/watch/selector.ts';
import { eventList } from '../src/event-object/event.verb.ts';
import { followFeed } from '../src/feed/feed.verb.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { advanceRun, approveRun, cancelRun, hold, retryRun, runWith, startRun, unhold } from '../src/runner.ts';
import { main } from '../src/cli/main.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';
import { feedEnd } from './feed-sync.ts';
import { staged, story } from './story.ts';

const ROOT = scratch('wf-lifecycle-events-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
};
const stage = staged({ runWith, main, engineOf, env: ENV });
const over = <A, E>(program: Parameters<typeof stage.runWith<A, E>>[1]) => stage.runWith(stage.board().e, program);

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const AGAIN = {
  type: 'object',
  properties: { again: { type: 'boolean' } },
  required: ['again'],
  additionalProperties: false,
};

/** implement, checked, then review, looping back to it, then ship behind a person's gate: in the store, for a factory to offer. */
const looped = () => {
  const dir = path.join(ROOT, 'workflows', 'looped');
  const agents = path.join(ROOT, 'workflows', 'agents');
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(agents, { recursive: true });
  fs.writeFileSync(path.join(agents, 'worker.md'), '---\ndescription: works\n---\nYou work.\n');
  const step = (name: string, keys: string) =>
    fs.writeFileSync(path.join(dir, `${name}.md`), `---\nkind: step\nplace: git\nagent: worker\n${keys}---\n${name} it\n`);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'review.schema.json'), JSON.stringify(AGAIN));
  step('implement', 'check: npm test\n');
  step('review', 'after: implement\noutput: review.schema.json\nloop: implement\n');
  step('ship', 'after: review\ngate: true\n');
  return dir;
};

/** One step behind a person's gate. */
const gated = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'ship.md'), '---\nkind: step\nplace: git\ngate: true\n---\nship it\n');
  return dir;
};

/** A run of `workflowDir` in a repository of its own, in the factory `myapp` and labelled `team=core` where `owned`. */
const started = async (workflowDir: string, owned = false) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  if (owned) {
    addFactoryAt(ROOT, { name: 'myapp', volumes: [`${repo}:rw`] });
    attachWorkflowAt(ROOT, { factory: 'myapp', workflow: path.basename(workflowDir) });
  }
  const run = await stage.runPlaced(
    startRun({
      brief: 'add a flag',
      repo,
      workflowDir,
      isolate: false,
      ...(owned ? { factory: 'myapp', labels: { edits: ['team=core'] } } : {}),
    }),
  );
  return run.id;
};
/** Two passes over the run: the second finds what the first left, so an event told twice would show. */
const passes = async (id: string) => {
  await over(advanceRun(runRecord(ROOT, id)));
  await over(advanceRun(runRecord(ROOT, id)));
};
const taskOf = (id: string, step: string) => runRecord(ROOT, id).steps[step]?.taskId ?? '';
/** The step's session ended with `closeout`, and the passes that read it. */
const signs = async (id: string, step: string, closeout: object = SIGNED) => {
  stage.board().settle(taskOf(id, step), 'succeeded', closeout);
  await passes(id);
};
/** The step's check ended, passed or refused, and the passes that read it. */
const checks = async (id: string, step: string, exit: 0 | 1) => {
  const task = runRecord(ROOT, id).steps[step]?.check?.taskId ?? `${taskOf(id, step)}-check`;
  stage.board().settle(task, exit === 0 ? 'succeeded' : 'failed', undefined, exit);
  await passes(id);
};

/** The events a program that names the version lists of the run, each its reason, its step and its try. */
const listed = async (id: string) => {
  const { items } = await over(eventList({ labelSelector: [`run=${id},lifecycle=v1`], limit: 100 }));
  return items.map((e) => [e.reason, e.metadata.labels?.step, e.try].filter((part) => part !== undefined).join(' '));
};

/** The same events, as a watch that names the version is handed them, read from the feed's start to its end. */
const watched = async (id: string) => {
  const selectors = parseSelectors([`run=${id},lifecycle=v1`]);
  const end = feedEnd(ROOT);
  const handed = await over(
    followFeed(0).pipe(
      Stream.takeUntil((item) => item.kind === 'line' && item.cursor === end),
      Stream.runCollect,
    ),
  );
  return [...handed].flatMap((item) =>
    item.kind === 'line' && selects(selectors, item.line)
      ? [[item.line.reason, item.line.labels?.step, item.line.try].filter((part) => part !== undefined).join(' ')]
      : [],
  );
};

/** The store as a release of before events were told left it: no row of any run's events. */
const beforeEvents = () =>
  Effect.runPromise(Effect.flatMap(keyspaceAt(keyspaceFile(ROOT)), (ks) => ks.within((tx) => tx.rows.run('DELETE FROM run_events'))));

const TOLD = [
  'RunStarted',
  'StepStarted implement 1',
  'StepSignedOff implement 1',
  'StepCheckFailed implement 1',
  'RunFailed',
  'StepStarted implement 2',
  'StepSignedOff implement 2',
  'StepCheckPassed implement 2',
  'StepStarted review 1',
  'StepSignedOff review 1',
  'StepSentBack implement 3',
  'StepStarted implement 3',
];

describe('a run from its first step to its end, each event told once', () => {
  const s = story(test);
  let id = '';
  s.test('a check refused fails the run, and a try a person asked starts the step again', async () => {
    id = await started(looped(), true);
    await passes(id);
    await signs(id, 'implement');
    await checks(id, 'implement', 1);
    await over(retryRun(id, 'implement', { mode: 'fresh' }));
    await passes(id);
    assert.deepEqual(await listed(id), TOLD.slice(0, 6));
  });
  s.test('a round of the loop sends the step back, a new try of it', async () => {
    await signs(id, 'implement');
    await checks(id, 'implement', 0);
    await signs(id, 'review', { ...SIGNED, again: true });
    assert.deepEqual((await listed(id)).slice(0, TOLD.length), TOLD);
  });
  s.test('a step at its gate makes the run wait, and a person who sends it back makes it wait again', async () => {
    await signs(id, 'implement', { ...SIGNED, replies: [{ finding: 'the flag', answer: 'fixed', why: 'it is named' }] });
    await checks(id, 'implement', 0);
    await signs(id, 'review', { ...SIGNED, again: false });
    await signs(id, 'ship');
    await over(retryRun(id, 'ship', { mode: 'continue', message: 'name the flag' }));
    await passes(id);
    await signs(id, 'ship');
    const sinceShip = (await listed(id)).filter((event) => event.includes('ship'));
    assert.deepEqual(sinceShip, [
      'StepStarted ship 1',
      'StepSignedOff ship 1',
      'RunWaiting ship',
      'StepSentBack ship 2',
      'StepStarted ship 2',
      'StepSignedOff ship 2',
      'RunWaiting ship',
    ]);
  });
  s.test('approved, the run succeeds, and a watch is handed what the list holds, each once', async () => {
    await over(approveRun(id, 'ship'));
    await passes(id);
    const all = await listed(id);
    assert.equal(all.at(-1), 'RunSucceeded');
    const tried = all.filter((event) => event.startsWith('Step'));
    assert.equal(new Set(tried).size, tried.length, 'no event of a try is told twice');
    assert.deepEqual(await watched(id), all);
  });
  s.test('a run cancelled says so once, and the ten are all told', async () => {
    const other = await started(gated());
    await passes(other);
    await over(cancelRun(other));
    await passes(other);
    const said = [...(await listed(id)), ...(await listed(other))].map((event) => event.split(' ')[0]);
    assert.equal(said.filter((reason) => reason === 'RunCancelled').length, 1);
    assert.deepEqual([...new Set(said)].sort(), [...LIFECYCLE_EVENTS.v1].sort());
  });
  s.test(
    "each event carries its factory, its run, its workflow and the run's labels, a step's its step, and each narrows a selector",
    async () => {
      const workflow = path.basename(runRecord(ROOT, id).workflowDir);
      const query = `lifecycle=v1,run=${id},factory=myapp,workflow=${workflow},team=core`;
      const { items } = await over(eventList({ labelSelector: [query], limit: 100 }));
      assert.equal(items.length, (await listed(id)).length, 'the selector takes every event of the run');
      for (const { reason, metadata } of items) {
        const { run, factory, workflow: of, team, step } = metadata.labels ?? {};
        assert.deepEqual({ run, factory, of, team }, { run: id, factory: 'myapp', of: workflow, team: 'core' }, reason);
        assert.equal(
          step !== undefined,
          STEP_EVENTS.some((one) => one === reason),
          reason,
        );
      }
    },
  );
  s.test('a selector may name an event by its reason alone', async () => {
    const { items } = await over(eventList({ labelSelector: [`run=${id},reason=StepSentBack`] }));
    assert.deepEqual(
      items.map((e) => [e.lifecycle, e.type, e.metadata.labels?.step, e.try]),
      [
        ['v1', 'Normal', 'implement', 3],
        ['v1', 'Normal', 'ship', 2],
      ],
    );
  });
  s.test('a list that names no lifecycle event holds none', async () => {
    const { items } = await over(eventList({ labelSelector: [`run=${id}`] }));
    assert.deepEqual(items, []);
  });
  s.test('REFUSED: a pass over the runs that ended before events were told adds none', async () => {
    const before = await listed(id);
    await beforeEvents();
    await passes(id);
    assert.deepEqual(await listed(id), before);
  });
});

test('a run in flight before events were told says only what comes after', async () => {
  const id = await started(gated());
  await passes(id);
  await beforeEvents();
  const before = await listed(id);
  await passes(id);
  assert.deepEqual(await listed(id), before, 'its first pass writes nothing');
  await signs(id, 'ship');
  assert.deepEqual((await listed(id)).slice(before.length), ['StepSignedOff ship 1', 'RunWaiting ship']);
});

test('a hold put and lifted while a run waits says the wait once', async () => {
  const id = await started(gated());
  await passes(id);
  await signs(id, 'ship');
  await over(hold(id, []));
  await passes(id);
  await over(unhold(id));
  await passes(id);
  assert.deepEqual(
    (await listed(id)).filter((event) => event.startsWith('RunWaiting')),
    ['RunWaiting ship'],
  );
});

test('REFUSED: a run waiting and held before events were told says nothing of that wait once the hold is lifted, and then what comes after', async () => {
  const id = await started(gated());
  await passes(id);
  await signs(id, 'ship');
  await over(hold(id, []));
  await passes(id);
  await beforeEvents();
  const before = await listed(id);
  await passes(id);
  await over(unhold(id));
  await passes(id);
  assert.deepEqual(await listed(id), before);
  await over(approveRun(id, 'ship'));
  await passes(id);
  assert.deepEqual((await listed(id)).slice(before.length), ['RunSucceeded']);
});

test('REFUSED: a run that failed and was held before events were told says nothing of that failure once the hold is lifted', async () => {
  const id = await started(looped());
  await passes(id);
  await signs(id, 'implement');
  await checks(id, 'implement', 1);
  await over(hold(id, []));
  await passes(id);
  await beforeEvents();
  const before = await listed(id);
  await passes(id);
  await over(unhold(id));
  await passes(id);
  assert.deepEqual(await listed(id), before);
});

test('a run forgotten leaves nothing of what was told of it', async () => {
  const id = await started(gated());
  await passes(id);
  const kept = () =>
    Effect.runPromise(
      Effect.flatMap(keyspaceAt(keyspaceFile(ROOT)), (ks) =>
        ks.rows.all<{ run: string }>('SELECT run FROM run_events WHERE run = ?', [id]),
      ),
    );
  assert.equal((await kept()).length, 1);
  await runDoorAt(ROOT, (door) => door.runs.forget(RunId.read(id)));
  assert.deepEqual(await kept(), []);
});
