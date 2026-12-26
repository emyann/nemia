/**
 * A workflow node with `forEach:` starts one run for each part of a list a step signed off with, in order, each named by `startedBy`
 * with its part and started after the runs of the parts it needs, with no card filed; the node reads `sent: { runs }` once every part has
 * its run, and no pass — a second one, or one after a crash part-way — starts a part twice. A list of none starts
 * none and ends the run, and one refused starts nothing and is written as `refused`. Each story one test on the stage (`story.ts`).
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { ACT_WORDS, fixLines } from 'objects';
import { plantFactory, rewriteRun, runRecord, runsNow } from '../testing.ts';
import { unofferedFixes } from '../src/fixes/fixes.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { advanceRun, startRun, runWith } from '../src/runner.ts';
import { RunId } from '../src/record/record.model.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-for-each-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main, engineOf, env: ENV });
const files = runsNow(ROOT);

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { parts: { 'x-shape': 'parts', description: 'The parts to start.' } },
  required: ['parts'],
  additionalProperties: false,
});

/** plan, then ship, the workflow node on `deliver` starting a run for each part of plan's `parts`. */
const folder = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  const written: Record<string, string> = {
    'plan.md': '---\nkind: step\nplace: git\nproduces: plan\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': SCHEMA,
    'ship.md': '---\nkind: workflow\nplace: git\nworkflow: deliver\nforEach: plan.parts\n---\nsend each on\n',
  };
  for (const [name, text] of Object.entries(written)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

const part = (name: string, after: string[] = []) => ({ name, title: `area: ${name} part`, brief: `Do the ${name} part.`, after });
const PARTS = [part('first'), part('second'), part('third', ['first'])];

/** A run whose plan signed off on `parts`, the workflow `deliver` in its repository; labelled with `labels` when given. */
const planned = async (parts: unknown, labels?: Record<string, string>) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const deliver = path.join(repo, 'workflows', 'deliver');
  fs.mkdirSync(deliver, { recursive: true });
  fs.writeFileSync(path.join(deliver, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(deliver, 'implement.md'), '---\nkind: step\nplace: git\n---\nbuild it\n');
  const run = await stage.runPlaced(startRun({ brief: 'cut it', repo, workflowDir: folder() }));
  if (labels) files.labels.put(run.id, labels);
  assert.deepEqual((await pass(run.id)).filed, ['plan']);
  stage.board().settle(`${run.id}-plan`, 'succeeded', { outcome: 'done', summary: 'planned', artifacts: [], needs: null, parts });
  return run.id;
};

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/** The runs the node `ship` of `id` started, as the store lists them, in the order they were started. */
const startedBy = (id: string) =>
  files.runs
    .list()
    .filter((r) => r.startedBy?.run === id && r.startedBy.node === 'ship')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

describe('a forEach node starts one run for each part, in order, and writes sent once every part has its run', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned(PARTS, { area: 'run-core', work: 'feature' });
    return t.end;
  });
  const s = story(test);
  s.test('each part has a run named by its part, handed the caller as context and its labels, the third after the first', async () => {
    await pass(id);
    const started = startedBy(id);
    assert.deepEqual(
      started.map((r) => r.startedBy?.part),
      ['first', 'second', 'third'],
    );
    const [first, , third] = started;
    for (const r of started) {
      assert.deepEqual(runRecord(ROOT, r.id).context, [id]);
      assert.deepEqual(runRecord(ROOT, r.id).labels, { area: 'run-core', work: 'feature' });
    }
    assert.deepEqual(runRecord(ROOT, third?.id ?? '').after, [first?.id]);
    assert.deepEqual(runRecord(ROOT, first?.id ?? '').after ?? [], []);
    assert.equal(runRecord(ROOT, first?.id ?? '').brief.split('\n')[0], 'area: first part');
  });
  s.test('the node reads sent with a run for each part, in the list order', () => {
    const sent = runRecord(ROOT, id).steps.ship?.sent;
    assert.ok(sent && 'runs' in sent, 'the node started the runs of its parts');
    assert.deepEqual(
      sent.runs.map((r) => r.part),
      ['first', 'second', 'third'],
    );
    assert.deepEqual(
      sent.runs.map((r) => r.run),
      startedBy(id).map((r) => r.id),
    );
  });
  s.test('a second pass starts none again', async () => {
    await pass(id);
    assert.equal(startedBy(id).length, 3);
  });
});

describe('a pass after a crash between two starts adopts the run a part claimed and starts the rest', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned(PARTS);
    return t.end;
  });
  const s = story(test);
  s.test('with sent forgotten, the three runs stand and none is started twice', async () => {
    await pass(id);
    const before = startedBy(id).map((r) => r.id);
    const run = runRecord(ROOT, id);
    const { sent: _gone, ...rest } = run.steps.ship ?? { taskId: null };
    run.steps.ship = rest;
    rewriteRun(ROOT, run);
    await pass(id);
    assert.deepEqual(
      startedBy(id).map((r) => r.id),
      before,
    );
    const sent = runRecord(ROOT, id).steps.ship?.sent;
    assert.ok(sent && 'runs' in sent && sent.runs.length === 3);
  });
});

describe('a list of none starts nothing, and the run ends well', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned([]);
    return t.end;
  });
  const s = story(test);
  s.test('the node reads sent with no run, none is refused, and the next pass reads the run succeeded', async () => {
    await pass(id);
    const node = runRecord(ROOT, id).steps.ship;
    assert.deepEqual(node?.sent, { runs: [] });
    assert.equal(node.refused, undefined);
    assert.equal(startedBy(id).length, 0);
    assert.equal((await pass(id)).status, 'succeeded');
  });
});

describe('a pass that finds some parts claimed starts the rest, the later part after the claimed run', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned(PARTS);
    return t.end;
  });
  const s = story(test);
  s.test('the third part’s run is gone and sent forgotten: the next pass starts only it, after the first part’s run', async () => {
    await pass(id);
    const [first, second, third] = startedBy(id);
    const run = runRecord(ROOT, id);
    const { sent: _gone, ...rest } = run.steps.ship ?? { taskId: null };
    run.steps.ship = rest;
    rewriteRun(ROOT, run);
    files.runs.forget(RunId.read(third?.id ?? ''));
    await pass(id);
    const again = startedBy(id);
    assert.equal(again.length, 3);
    assert.deepEqual(
      again.slice(0, 2).map((r) => r.id),
      [first?.id, second?.id],
      'the claimed runs are adopted, not started again',
    );
    assert.deepEqual(runRecord(ROOT, again[2]?.id ?? '').after, [first?.id]);
    const sent = runRecord(ROOT, id).steps.ship?.sent;
    assert.ok(sent && 'runs' in sent && sent.runs.length === 3);
  });
});

describe("a part whose workflow its run's factory does not offer: the node keeps the way out, in words", () => {
  const s = story(test);
  s.test('the refusal written on the node says the command that attaches it', async () => {
    const id = await planned([part('only')]);
    const run = runRecord(ROOT, id);
    const shop = { name: 'shop', workflows: ['mend'] };
    plantFactory(ROOT, shop.name, JSON.stringify({ volumes: [{ path: run.repo, readOnly: false }], workflows: shop.workflows }));
    rewriteRun(ROOT, { ...run, factory: shop.name });
    await pass(id);
    const kept = JSON.stringify(runRecord(ROOT, id).steps.ship?.refused);
    for (const line of fixLines(ACT_WORDS, unofferedFixes(shop))) assert.ok(kept.includes(line.trim()), line);
  });
});

describe('a part whose start is refused leaves the runs started claimed, writes no sent, and the next pass finishes', () => {
  let id!: string;
  let deliver!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await planned([part('only')]);
    deliver = path.join(runRecord(ROOT, id).repo ?? '', 'workflows', 'deliver');
    fs.renameSync(deliver, `${deliver}-away`);
    return t.end;
  });
  const s = story(test);
  s.test('the pass starts nothing and writes the refusal on the node', async () => {
    await pass(id);
    const node = runRecord(ROOT, id).steps.ship;
    assert.equal(node?.sent, undefined);
    assert.ok(node?.refused?.message);
    assert.equal(startedBy(id).length, 0);
  });
  s.test('once the workflow is there, the next pass starts the part and the refusal is gone', async () => {
    fs.renameSync(`${deliver}-away`, deliver);
    await pass(id);
    const node = runRecord(ROOT, id).steps.ship;
    assert.ok(node?.sent && 'runs' in node.sent);
    assert.equal(node.refused, undefined);
    assert.equal(startedBy(id).length, 1);
  });
});
