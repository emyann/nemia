/**
 * Sessions at work told that their factory's rules changed, by the pass over their run (`tellRules` in `advanceRun`), on the engine's
 * stand-in: once each, in the factory's name, from what each holds; a pinned run's only after a refresh; never one a pass would wait for,
 * and a few a pass. When a session is owed the rules is proved (`contracts/rules-owed.contract.ts`); here is that the pass asks it, what it
 * says to the engine and what it writes down. A pass killed part way is `test/rules-told-kills.test.ts`'s.
 */
import { beforeEach, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged } from '../../test/story.ts';
import { clockAt } from '../../test/steered.ts';
import { followed } from '../../test/factory-planted.ts';
import { addFactoryAt, attachWorkflowAt, runRecord } from '../../testing.ts';
import { main } from '../cli/main.ts';
import type { Env } from '../config/config.store.ts';
import { clearRules, writeRules } from '../factory/rules/rules.store.ts';
import type { RevisionsPolicy } from '../factory/factory.ts';
import { pointing } from '../frozen/frozen-keys.ts';
import { Invalid } from '../refusal/refusal.ts';
import { refreshRun } from '../revisions/pin.verb.ts';
import { advanceRun, retryRun, runWith, startRun } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';

const ROOT = scratch('wf-rules-told-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main, engineOf, env: ENV });

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const RULES = Array.from({ length: 30 }, (_, n) => `- Rule ${n}: keep the bench clear of what you do not use.`);
/** The rules with line 10 as `word`. */
const rules = (word: string) => RULES.map((line, n) => (n === 10 ? `- ${word}` : line)).join('\n');

let made = 0;
/** The instant the passes read: past every session's start, unless a test says earlier. */
const time = { now: 0 };
beforeEach(() => {
  time.now = Date.parse('2100-01-01T00:00:00.000Z');
});

/** A run of the steps `steps`, each with its frontmatter lines, in a factory of its own on `policy`, whose rules say `old`. */
const aRun = async (steps: Record<string, string>, policy: RevisionsPolicy = 'follow') => {
  made += 1;
  const factory = `acme-${made}`;
  const dir = path.join(ROOT, 'workflows', `team-${made}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'builder.md'), '---\ndescription: Builds.\n---\nYou build.\n');
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [name, lines] of Object.entries(steps)) {
    const [kind, told] = lines.startsWith('run: ') ? ['command', ''] : ['step', `${name} it.\n`];
    fs.writeFileSync(path.join(dir, `${name}.md`), `---\nkind: ${kind}\nplace: git\nagent: builder\n${lines}---\n${told}`);
  }
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  addFactoryAt(ROOT, { name: factory, volumes: [`${repo}:rw`] });
  attachWorkflowAt(ROOT, { factory, workflow: `team-${made}` });
  followed(ROOT, factory, policy);
  const edit = (words: string) => void writeRules(ROOT, { name: factory }, words);
  edit(rules('old'));
  const { id } = await stage.runPlaced(startRun({ brief: 'build', repo, workflowDir: dir, factory }));
  const b = stage.board();
  const pass = () => stage.runWith(b.e, advanceRun(runRecord(ROOT, id)).pipe(Effect.provide(clockAt(time))));
  const said = (task = `${id}-build`) => b.tasks.get(task)?.said ?? [];
  await pass();
  return { id, factory, b, pass, edit, said, record: () => runRecord(ROOT, id) };
};

/** `aRun` of one step at work. */
const atWork = async (policy?: RevisionsPolicy) => {
  const run = await aRun({ build: '' }, policy);
  run.b.settle(`${run.id}-build`, 'working');
  return run;
};

test("a session at work is told an edit once, in its factory's name, and a second edit as the change from the first", async () => {
  const { factory, pass, edit, said } = await atWork();
  await pass();
  assert.deepEqual(said(), [], 'nothing changed, nothing told');
  edit(rules('new'));
  await pass();
  await pass();
  assert.equal(said().length, 1, 'told once, whatever passes follow');
  assert.deepEqual(said()[0]?.actor, { kind: 'factory', factory });
  assert.ok(said()[0]?.text.includes('\n-- old\n+- new\n'));
  edit(rules('newer'));
  await pass();
  assert.equal(said().length, 2);
  assert.ok(said()[1]?.text.includes('\n-- new\n+- newer\n'), 'from what it was told, not from its prompt');
});

test('a session whose factory clears its rules is told so once', async () => {
  const { factory, pass, said } = await atWork();
  clearRules(ROOT, { name: factory });
  await pass();
  await pass();
  assert.equal(said().length, 1);
});

test('a step filed after the edit is told nothing: its prompt holds the rules', async () => {
  const { id, b, pass, edit, said } = await aRun({ build: '', later: 'after: build\n' });
  b.settle(`${id}-build`, 'working');
  edit(rules('new'));
  b.settle(`${id}-build`, 'succeeded', SIGNED);
  await pass();
  await pass();
  b.settle(`${id}-later`, 'working');
  await pass();
  assert.deepEqual([said().length, said(`${id}-later`).length], [0, 0]);
});

test('a step filed and not begun has the words kept for its brief', async () => {
  const { pass, edit, said } = await aRun({ build: '' });
  edit(rules('new'));
  await pass();
  assert.deepEqual(
    said().map((s) => s.ahead),
    [true],
  );
});

test("a pinned factory's edit tells nobody until the run is refreshed, and then what changed since the prompt", async () => {
  const { id, b, pass, edit, said, record } = await atWork('pinned');
  edit(rules('new'));
  await pass();
  assert.deepEqual(said(), []);
  await stage.runWith(b.e, refreshRun(id));
  await pass();
  await pass();
  assert.equal(said().length, 1);
  assert.ok(said()[0]?.text.includes('\n-- old\n+- new\n'));
  const kept = record().steps.build?.rulesHeld?.files ?? '';
  assert.ok(pointing({}, record()).points.some((key) => key.endsWith(kept)) && kept !== '', 'the store keeps what the record names');
});

test('a task that waits at a gate is not told, and the turn that answers it is', async () => {
  const { id, b, pass, edit, said, record } = await aRun({ build: 'gate: true\n' });
  b.settle(`${id}-build`, 'input-required', SIGNED);
  edit(rules('new'));
  await pass();
  await pass();
  assert.deepEqual(said(), []);
  await stage.runWith(b.e, retryRun(id, 'build', { mode: 'continue', message: 'Widen it.' }));
  await pass();
  await pass();
  assert.equal(record().steps.build?.taskId, `${id}-build`, 'answered on the same task');
  b.settle(`${id}-build`, 'working');
  await pass();
  await pass();
  assert.equal(said().length, 1);
});

test('a harness with no way in is asked once for the same rules, and the pass says so once', async () => {
  const { b, pass, edit, record } = await atWork();
  let asks = 0;
  const refusal = new Invalid({ message: 'no channel', details: { causes: [{ reason: 'Unsupported' }] } });
  Object.assign(b.e, { say: () => Effect.suspend(() => (asks++, Effect.die(refusal))) });
  edit(rules('new'));
  const first = await pass();
  const second = await pass();
  assert.deepEqual([asks, first.notes.length, second.notes.length], [1, 1, 0]);
  assert.ok(record().steps.build?.rulesHeld?.refused);
  edit(rules('newer'));
  await pass();
  assert.equal(asks, 2, 'other rules are offered');
});

test('words not delivered are asked again later, and what was due is filed all the same', async () => {
  const { id, b, pass, edit, said } = await aRun({ build: '', first: '', later: 'after: first\n' });
  b.settle(`${id}-build`, 'working');
  await pass();
  edit(rules('new'));
  b.refuseSay(1);
  b.settle(`${id}-first`, 'succeeded', SIGNED);
  const failed = await pass();
  assert.equal(failed.notes.filter((note) => note.startsWith('build:')).length, 1);
  assert.deepEqual(said(), []);
  assert.ok(failed.wakeAt !== undefined && failed.wakeAt > time.now, 'the run is looked at again for it');
  time.now = failed.wakeAt;
  await pass();
  assert.equal(said().length, 1);
  assert.ok(b.tasks.has(`${id}-later`));
});

test('sessions that cannot be told now do not keep the pass from one that can, and are asked again later', async () => {
  const names = ['a', 'b', 'c', 'd', 'e'];
  const { id, b, pass, edit, said } = await aRun(Object.fromEntries(names.map((name) => [name, ''])));
  for (const name of names) b.settle(`${id}-${name}`, 'working');
  const say = b.e.say;
  const asked: string[] = [];
  Object.assign(b.e, {
    say: (...given: Parameters<typeof say>) => {
      asked.push(given[0]);
      return given[0] === `${id}-e` ? say(...given) : Effect.die(new Error('no registry to read'));
    },
  });
  edit(rules('new'));
  const first = await pass();
  assert.equal(asked.length, 4, 'the bound holds on what is asked, told or not');
  time.now = first.wakeAt ?? time.now;
  const second = await pass();
  assert.deepEqual([asked.length, said(`${id}-e`).length, second.notes.length], [5, 1, 0]);
  assert.ok(second.wakeAt !== undefined && second.wakeAt > time.now);
  Object.assign(b.e, { say });
  time.now = second.wakeAt;
  await pass();
  assert.deepEqual(
    names.map((name) => said(`${id}-${name}`).length),
    names.map(() => 1),
  );
});

test('a command node at work is offered no rules: it runs no session, and was given none', async () => {
  const { id, b, pass, edit, record } = await aRun({ notes: 'run: node notes.ts\n' });
  let asks = 0;
  Object.assign(b.e, { say: () => Effect.sync(() => void (asks += 1)) });
  const pending = await pass();
  b.settle(`${id}-notes`, 'working');
  edit(rules('new'));
  const working = await pass();
  assert.ok(b.tasks.has(`${id}-notes`), 'the node was filed');
  assert.deepEqual([asks, pending.notes, working.notes, record().steps.notes?.rulesHeld], [0, [], [], undefined]);
});

test('a pass never waits for a session just started: it says when to look again, and tells it then', async () => {
  const { pass, edit, said, record } = await atWork();
  time.now = Date.now();
  edit(rules('new'));
  const early = await pass();
  assert.deepEqual([said().length, record().steps.build?.rulesHeld], [0, undefined]);
  assert.ok(early.wakeAt !== undefined && early.wakeAt > time.now && early.wakeAt <= time.now + 15_000);
  time.now = early.wakeAt;
  await pass();
  assert.equal(said().length, 1);
});

test('one pass tells four sessions at most, and the passes after tell the rest, each once', async () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const { id, b, pass, edit, said } = await aRun(Object.fromEntries(names.map((name) => [name, ''])));
  for (const name of names) b.settle(`${id}-${name}`, 'working');
  edit(rules('new'));
  const told = () => names.map((name) => said(`${id}-${name}`).length).reduce((sum, n) => sum + n, 0);
  const bounded = await pass();
  assert.equal(told(), 4);
  assert.ok(bounded.wakeAt !== undefined, 'the run is looked at again for the rest');
  await pass();
  await pass();
  assert.deepEqual(
    names.map((name) => said(`${id}-${name}`).length),
    names.map(() => 1),
  );
});

test("a try that continues the session is not handed the factory's telling: its prompt holds the rules", async () => {
  const { id, b, pass, edit, said } = await atWork();
  edit(rules('new'));
  await pass();
  assert.equal(said().length, 1);
  b.settle(`${id}-build`, 'failed');
  await stage.runWith(b.e, retryRun(id, 'build', { mode: 'continue', message: 'Carry on.' }));
  await pass();
  await pass();
  const brief = b.tasks.get(`${id}-build-try2`)?.spec.brief ?? '';
  assert.ok(brief.includes('Carry on.'), 'the try was filed');
  assert.ok(!brief.includes('+- new'), brief);
});
