/**
 * A route to a workflow, as a person meets it: a condition routes to a workflow node, which starts one run of its workflow, handed the
 * caller as context and named by `startedBy`, with no card filed; the node reads `sent`, and no pass — a second one, or one after a crash
 * between the start and the record — starts a second run; the caller's result is then what the condition read.
 * And `nemia route`: a person's
 * route wins over the table,
 * refused off the route list, on a step that is no condition, and once a node after the condition is filed or sent. And a gated table
 * condition on the tests' team, approved with `nemia approve` once its table answered, which sends its workflow node. Each story one test
 * on the stage (`story.ts`).
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { cardNames, rewriteRun, runRecord, runsNow } from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { TEAM } from './team.ts';
import { advanceRun, startRun, runWith, list } from '../src/runner.ts';
import { inputsDir } from '../src/record/record.store.ts';
import { artifactsDir } from '../src/store-files/paths.store.ts';
import { mountHolds, readsAt, writesAt, type Filed } from './mounted.ts';
import { resultSteps } from '../src/branches/branches.ts';
import { stepsOf } from '../src/steps/steps.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { typed } from './typed.ts';
import { COMMAND_WORDS } from 'objects';
import type { Place } from '../src/runner.ts';
import type { Engine } from '../src/cli/flags.ts';

const ROOT = scratch('wf-route-send-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
process.env.NEMIA_DAEMON_START = 'off';
/**
 * A command line as a person types it: a verb the client holds (`objects`' `COMMAND_WORDS`) run on its entry's handler (`typed`), as the
 * api runs it; any other through this CLI's `main`.
 */
const typedOrMain = (argv: string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) =>
  (COMMAND_WORDS.some((w) => w.name === argv[0] || w.name.startsWith(`${argv[0]} `))
    ? typed(argv, e, undefined, place, env)
    : main(argv, e, undefined, place, env)) satisfies Promise<unknown>;
const stage = staged({ runWith, main: typedOrMain, engineOf, env: ENV });
const files = runsNow(ROOT);

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { surface: { type: 'string', enum: ['web', 'docs'] }, title: { type: ['string', 'null'] } },
  required: ['surface', 'title'],
  additionalProperties: false,
});

/** plan → triage (a table over plan's surface: web routes on to `build`, docs ends) → ship, the workflow node on `deliver`. */
const folder = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  const files: Record<string, string> = {
    'plan.md': '---\nkind: step\nplace: git\nproduces: scope\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': SCHEMA,
    'triage.md':
      '---\nkind: condition\nplace: git\nroutes: { build: ship, docs: end }\nroute: { from: scope.surface, table: { web: build, docs: docs } }\n---\nroute it\n',
    'ship.md': '---\nkind: workflow\nplace: git\nworkflow: deliver\n---\nsend it on\n',
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

const started = async (inputs: readonly string[] = [], deeper = false) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const deliver = path.join(repo, 'workflows', 'deliver');
  fs.mkdirSync(deliver, { recursive: true });
  fs.writeFileSync(path.join(deliver, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(deliver, 'implement.md'), '---\nkind: step\nplace: git\n---\nbuild it\n');
  fs.writeFileSync(path.join(deliver, 'review.md'), '---\nkind: step\nplace: git\nafter: implement\n---\nreview it\n');
  if (deeper) {
    fs.writeFileSync(
      path.join(deliver, 'hand.md'),
      '---\nkind: workflow\nplace: git\nafter: implement\nworkflow: finish\n---\nhand it on\n',
    );
    const finish = path.join(repo, 'workflows', 'finish');
    fs.mkdirSync(finish, { recursive: true });
    fs.writeFileSync(path.join(finish, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(finish, 'check.md'), '---\nkind: step\nplace: git\n---\ncheck it\n');
  }
  return stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: folder(), inputs }));
};

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/** The inbox's cards, by file. */
const cards = () => cardNames(ROOT).map((name) => `${name}.md`) satisfies string[];

/**
 * A run whose plan has signed off on `surface`, which triage's table routes by, and on the routed card's `title`, null when none is
 * given; labelled with `labels` when given.
 */
const planned = async (
  surface: string,
  given: { title?: string; labels?: Record<string, string>; inputs?: readonly string[]; deeper?: boolean } = {},
) => {
  const run = await started(given.inputs, given.deeper);
  if (given.labels) files.labels.put(run.id, given.labels);
  assert.deepEqual((await pass(run.id)).filed, ['plan']);
  stage.board().settle(`${run.id}-plan`, 'succeeded', {
    outcome: 'done',
    summary: 'planned',
    artifacts: [],
    needs: null,
    surface,
    title: given.title ?? null,
  });
  return run.id;
};

/** The run a run's `ship` node started, as its record holds it. */
const childOf = (id: string) => {
  const sent = runRecord(ROOT, id).steps.ship?.sent;
  assert.ok(sent && 'run' in sent, 'the node started a run');
  return runRecord(ROOT, sent.run);
};

/** The runs the node `node` of `id` started, as the store lists them. */
const startedBy = (id: string, node = 'ship') => files.runs.list().filter((r) => r.startedBy?.run === id && r.startedBy.node === node);

/** What `nemia get runs <id>` words each step. */
const words = async (id: string) =>
  Object.fromEntries(
    (await stage.runWith(stage.board().e, list(stage.board().e, runRecord(ROOT, id)))).steps.map((s) => [s.name, s.message]),
  );

/** The refusal's kind and exit code, never its sentence. */
const refusedAs = (tag: string) => (err: Error & { _tag?: string; exitCode?: number }) => {
  assert.equal(err._tag, tag);
  assert.equal(err.exitCode, 2);
  return true;
};

describe('a condition that routes to a workflow node starts one run, and no pass starts a second', () => {
  let id!: string;
  let child!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned('web');
    return t.end;
  });
  const s = story(test);
  s.test('the pass starts the run handed the caller, named by startedBy, with no card filed, and the node reads sent', async () => {
    const before = cards().length;
    await pass(id);
    assert.equal(cards().length, before);
    const started = startedBy(id);
    assert.equal(started.length, 1);
    child = started[0]?.id ?? '';
    assert.deepEqual(runRecord(ROOT, child).context, [id]);
    assert.deepEqual(runRecord(ROOT, child).startedBy, { run: id, node: 'ship' });
    assert.equal(childOf(id).id, child);
    assert.equal((await words(id)).ship, `sent → ${child}`);
  });
  s.test('a second pass starts no second run', async () => {
    const sentAt = () => {
      const sent = runRecord(ROOT, id).steps.ship?.sent;
      return sent && 'at' in sent ? sent.at : undefined;
    };
    const at = sentAt();
    await pass(id);
    assert.equal(startedBy(id).length, 1);
    assert.equal(sentAt(), at);
  });
  s.test('a pass after a crash between the start and the record adopts the run', async () => {
    const run = runRecord(ROOT, id);
    const { sent: _gone, ...rest } = run.steps.ship ?? { taskId: null };
    run.steps.ship = rest;
    rewriteRun(ROOT, run);
    await pass(id);
    assert.equal(startedBy(id).length, 1);
    const sent = runRecord(ROOT, id).steps.ship?.sent;
    assert.ok(sent && 'run' in sent && sent.run === child);
  });
  s.test("the caller's result is what the condition read", async () => {
    const run = runRecord(ROOT, id);
    const steps = await stage.runPlaced(stepsOf(run));
    assert.deepEqual(
      resultSteps(steps, run).map((x) => x.name),
      ['plan'],
    );
  });
  s.test('nemia route is refused once the node after the condition is sent', async () => {
    await assert.rejects(stage.main(['route', id, 'triage', 'docs']), refusedAs('Conflict'));
  });
});

describe('nemia route: refused off the list and on a step that is no condition, accepted before, and it wins over the table', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned('web');
    return t.end;
  });
  const s = story(test);
  s.test('a route not in routes: is refused', async () => {
    await assert.rejects(stage.main(['route', id, 'triage', 'nope']), refusedAs('Invalid'));
  });
  s.test('a step that is no condition is refused', async () => {
    await assert.rejects(stage.main(['route', id, 'plan', 'build']), refusedAs('Invalid'));
  });
  s.test("the person's route wins over the table's: docs ends the run and ship is skipped", async () => {
    await stage.main(['route', id, 'triage', 'docs']);
    await pass(id);
    assert.equal(runRecord(ROOT, id).steps.ship?.sent, undefined);
    assert.equal((await words(id)).ship, 'skipped (triage: docs)');
    assert.equal(startedBy(id).length, 0);
  });
});

describe('a start the repository refuses is written on the node as refused, left alone while it is the same, and started once it is fixed', () => {
  let id!: string;
  let deliver!: string;
  const files = {
    'implement.md': '---\nkind: step\nplace: git\n---\nbuild it\n',
    'review.md': '---\nkind: step\nplace: git\nafter: implement\n---\nreview it\n',
  };
  beforeAll(async () => {
    const t = teardowns();
    id = await planned('web');
    deliver = path.join(runRecord(ROOT, id).repo ?? '', 'workflows', 'deliver');
    fs.rmSync(deliver, { recursive: true, force: true });
    return t.end;
  });
  const s = story(test);
  let refusedAt: string | undefined;
  s.test('the pass starts nothing and writes the refusal on the node, which reads no sent', async () => {
    await pass(id);
    const node = runRecord(ROOT, id).steps.ship;
    assert.equal(node?.sent, undefined);
    assert.ok(node?.refused?.message, 'the refusal is written');
    refusedAt = node?.refused?.at;
    assert.equal(startedBy(id).length, 0);
  });
  s.test('the next pass leaves the same refusal as it is, undated again', async () => {
    await pass(id);
    assert.equal(runRecord(ROOT, id).steps.ship?.refused?.at, refusedAt);
    assert.equal(startedBy(id).length, 0);
  });
  s.test('once the workflow is there, the next pass starts the run and the refusal is gone', async () => {
    fs.mkdirSync(deliver, { recursive: true });
    fs.writeFileSync(path.join(deliver, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(deliver, name), text);
    await pass(id);
    const node = runRecord(ROOT, id).steps.ship;
    assert.ok(node?.sent && 'run' in node.sent, 'the node started a run');
    assert.equal(node.refused, undefined);
    assert.equal(startedBy(id).length, 1);
  });
});

describe("the run a node starts takes its title from the producer's closeout, else the run's, and carries the run's labels", () => {
  const s = story(test);
  const labels = { area: 'src', work: 'feature', initiative: 'routing' };
  s.test("a producer that signs off on a title names the card by it, the run's labels on it", async () => {
    const id = await planned('web', { title: 'src: examples are found by running', labels });
    await pass(id);
    const child = childOf(id);
    assert.equal(child.brief.split('\n')[0], 'src: examples are found by running');
    assert.deepEqual(runRecord(ROOT, child.id).labels, labels);
    assert.deepEqual(child.context, [id]);
  });
  s.test("a producer that signs off on no title leaves the run's title on the card, the run's labels on it", async () => {
    const id = await planned('web', { labels });
    await pass(id);
    const child = childOf(id);
    assert.equal(child.brief.split('\n')[0], 'add a flag');
    assert.deepEqual(runRecord(ROOT, child.id).labels, labels);
  });
  s.test('a run with no labels starts a run with none', async () => {
    const id = await planned('web');
    await pass(id);
    assert.equal(runRecord(ROOT, childOf(id).id).labels, undefined);
  });
});

describe("the run a node starts mounts the caller's artifacts and inputs read-only on every step, and each brief names them", () => {
  let notes!: string;
  let id!: string;
  let routed!: string;
  let artifacts!: string;
  let inputs!: string;
  beforeAll(async () => {
    const t = teardowns();
    notes = path.join(fs.mkdtempSync(path.join(ROOT, 'given-')), 'notes.md');
    fs.writeFileSync(notes, 'the rows\n');
    id = await planned('web', { inputs: [notes] });
    await pass(id);
    routed = childOf(id).id;
    artifacts = path.dirname(artifactsDir(ROOT, runRecord(ROOT, id), 'plan'));
    inputs = inputsDir(ROOT, runRecord(ROOT, id));
    return t.end;
  });
  const s = story(test);
  const handedTo = (name: string) => {
    const spec = stage.board().specs.find((x) => x.id === `${routed}-${name}`);
    assert.ok(spec, `${name} is filed`);
    const config = spec.config as Filed;
    for (const folder of [artifacts, inputs])
      assert.ok(mountHolds(config, `${folder}/x`, true), `${folder} is mounted read-only: ${JSON.stringify(config.mounts)}`);
    assert.ok(readsAt(config, path.join(inputs, 'notes.md')), "the caller's input is read");
    assert.ok(readsAt(config, path.join(artifacts, 'plan', 'closeout.json')), "the caller's plan folder is read");
    assert.ok(!writesAt(config, path.join(inputs, 'notes.md')), "the caller's input is never written");
    const named = spec.brief.split('## Files given with it')[1]?.split('\n## ')[0] ?? '';
    assert.ok(named.includes(artifacts) && named.includes(inputs), "the files section names both of the caller's folders");
  };
  s.test('the pass files the started run its root with the caller folders mounted read-only', async () => {
    assert.deepEqual(runRecord(ROOT, routed).context, [id], 'handed the caller as context');
    await pass(routed);
    handedTo('implement');
  });
  s.test('the step after the root is filed with the same folders, not the root alone', async () => {
    stage.board().settle(`${routed}-implement`, 'succeeded', { outcome: 'done', summary: 'built', artifacts: [], needs: null });
    await pass(routed);
    handedTo('review');
  });
});

describe("a run started by the node of a run that a node started reads the first run's inputs, by the path its brief names", () => {
  let id!: string;
  let routed!: string;
  let grandchild!: string;
  let inputs!: string;
  beforeAll(async () => {
    const t = teardowns();
    const notes = path.join(fs.mkdtempSync(path.join(ROOT, 'given-')), 'notes.md');
    fs.writeFileSync(notes, 'the rows\n');
    const shot = path.join(path.dirname(notes), 'shot.png');
    const header = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header, 0);
    header.writeUInt32BE(13, 8);
    header.write('IHDR', 12, 'latin1');
    header.writeUInt32BE(8, 16);
    header.writeUInt32BE(8, 20);
    fs.writeFileSync(shot, header);
    id = await planned('web', { inputs: [notes, shot], deeper: true });
    await pass(id);
    routed = childOf(id).id;
    inputs = inputsDir(ROOT, runRecord(ROOT, id));
    await pass(routed);
    stage.board().settle(`${routed}-implement`, 'succeeded', { outcome: 'done', summary: 'built', artifacts: [], needs: null });
    await pass(routed);
    const [started] = startedBy(routed, 'hand');
    assert.ok(started, 'the second node started a run');
    grandchild = started.id;
    return t.end;
  });
  const s = story(test);
  s.test('the record names the first run, through the run that handed it on', () => {
    assert.deepEqual(runRecord(ROOT, grandchild).handedThrough, [{ run: id, through: routed }]);
  });
  s.test("its step reads the first run's input and writes none, and its brief names the file", async () => {
    await pass(grandchild);
    const spec = stage.board().specs.find((x) => x.id === `${grandchild}-check`);
    assert.ok(spec, 'check is filed');
    const config = spec.config as Filed;
    assert.ok(readsAt(config, path.join(inputs, 'notes.md')), "the first run's input is read");
    assert.ok(!writesAt(config, path.join(inputs, 'notes.md')), 'and never written');
    const files = spec.brief.split('## Files given with it')[1]?.split('\n## ')[0] ?? '';
    assert.ok(files.includes(inputs) && files.includes('notes.md'), "the files section names the first run's input");
  });
  s.test("its first step is shown the first run's picture", () => {
    const spec = stage.board().specs.find((x) => x.id === `${grandchild}-check`);
    const pictures = (spec?.config as { pictures?: readonly { path: string }[] } | undefined)?.pictures ?? [];
    assert.deepEqual(
      pictures.map((p) => p.path),
      [path.join(inputs, 'shot.png')],
    );
  });
});

describe("a gated table condition on the tests' team: its producer signs off, a person approves it, and its workflow node is sent", () => {
  let repo!: string;
  let run!: import('../src/start/start.verb.ts').StartedRun;
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    stage.place().world.repository(repo, { 'a.txt': 'one\n' });
    const dev = path.join(repo, 'workflows', 'dev');
    fs.mkdirSync(dev, { recursive: true });
    fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dev, 'implement.md'), '---\nkind: step\nplace: git\n---\nbuild it\n');
    run = await stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: path.join(TEAM, 'triage'), gates: ['triage'] }));
    id = run.id;
    return t.end;
  });
  const s = story(test);
  s.test('plan is filed, and signs off on the board', async () => {
    assert.deepEqual((await pass(id)).filed, ['plan']);
    const closeout = { outcome: 'done', summary: 'planned', artifacts: [], needs: null, findings: [], again: false, surface: 'web' };
    stage.board().settle(`${id}-plan`, 'succeeded', closeout);
  });
  s.test('the pass files nothing after triage, which nemia get runs says waits at its gate on you', async () => {
    const after = await pass(id);
    assert.deepEqual(after.filed, []);
    const listed = await stage.runWith(stage.board().e, list(stage.board().e, runRecord(ROOT, id)));
    assert.equal(listed.steps.find((x) => x.name === 'triage')?.message, 'awaiting approval · proposes web');
    assert.deepEqual(listed.waitingOnYou, ['triage']);
  });
  s.test('nemia approve <run> triage is accepted', async () => {
    await stage.main(['approve', id, 'triage']);
    assert.ok(runRecord(ROOT, id).approvals?.some((a) => a.step === 'triage' && a.try === 1));
  });
  s.test('the next pass files build-web and starts the run of handoff', async () => {
    const after = await pass(id);
    assert.ok(after.filed.includes('build-web'), JSON.stringify(after.filed));
    const sent = runRecord(ROOT, id).steps.handoff?.sent;
    assert.ok(sent !== undefined && 'run' in sent, JSON.stringify(runRecord(ROOT, id).steps.handoff));
    assert.equal((await words(id))['build-backend'], 'skipped (triage: web)');
  });
  s.test('a second approval is refused, as the try is already approved', async () => {
    await assert.rejects(stage.main(['approve', id, 'triage']), refusedAs('Conflict'));
  });
});
