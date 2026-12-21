/**
 * A `card: patch` node with no list sends the run's own card back to the inbox: the card keeps its name and its text, its labels
 * edited as the node's
 * `relabel:` lists, and reads `filed` again with the run in its history (`sentBackBy`), no copy filed; the run ends succeeded with
 * `sent` naming the card; a start from the card takes its claim over. A pass that released the claim and died before writing `sent`
 * adopts what was done and edits no label again. A run started with no card is refused a workflow with such a node. Each story one test
 * on the stage (`story.ts`).
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { cardNames, cardText, plantCard, rewriteRun, runRecord, runsNow } from '../testing.ts';
import { describe, test } from 'vitest';
import { beforeAll } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { advanceRun, inboxDir, runWith, startFromInbox, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { parseInboxCard } from '../src/inbox/index.ts';
import { asNamed } from '../src/former/former.ts';
import { runStatusesPassed } from '../src/run-status/run-status.verb.ts';
import { EngineService } from '../src/runtime-client.ts';
import { Effect } from 'effect';
import type { Env } from '../src/config/config.store.ts';
import { cardsListed } from './cards-listed.ts';
import { howOf } from '../src/summary/how.verb.ts';
import { runPhaseOf } from '../src/summary/summary.verb.ts';

const ROOT = scratch('wf-send-back-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main, engineOf, env: ENV });
const files = runsNow(ROOT);

/** The workflow `back` of a repository: plan, then a card node that sends the card back with its stage label edited. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'back');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n---\nplan it\n');
  fs.writeFileSync(
    path.join(dir, 'back.md'),
    '---\nkind: card\nplace: git\nafter: plan\nrelabel: [team.example/stage=backlog]\n---\nsend it back\n',
  );
  return repo;
};

const BODY = 'Make the list sort by name.\n';

/** Files the card `name` for the workflow `back`, labelled as a sprint card. */
const filed = (name: string) => {
  fs.mkdirSync(inboxDir(ROOT), { recursive: true });
  fs.writeFileSync(
    path.join(inboxDir(ROOT), `${name}.md`),
    `---\nworkflow: back\nlabels:\n  team.example/stage: sprint\n  team.example/sprint: w48\n  area: board\n---\n${BODY}`,
  );
  return name;
};

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
const listed = (name: string) =>
  stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      yield* runStatusesPassed(yield* EngineService);
      return (yield* cardsListed(['--all'])).cards.find((c) => c.name === name);
    }),
  );
const phaseOf = (id: string) =>
  stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      const e = yield* EngineService;
      yield* runStatusesPassed(e);
      return yield* runPhaseOf(e, yield* howOf(), id);
    }),
  );
const labelsOf = (name: string) => parseInboxCard(`${name}.md`, cardText(ROOT, name) ?? '').labels;

/** A run started from the card `name`, its plan signed off, before the pass that reaches the node. */
const planned = async (name: string) => {
  const repo = aRepo();
  const { run } = await stage.runPlaced(startFromInbox({ name: filed(name), callerRepo: repo, isolate: false }));
  assert.deepEqual((await pass(run.id)).filed, ['plan']);
  stage.board().settle(`${run.id}-plan`, 'succeeded', { outcome: 'done', summary: 'planned', artifacts: [], needs: null });
  return { id: run.id, repo };
};

describe('a card node sends the run’s own card back, keeping its name and text', () => {
  let id!: string;
  const card = 'sort-a1b2';
  beforeAll(async () => {
    const t = teardowns();
    id = (await planned(card)).id;
    return t.end;
  });
  const s = story(test);
  s.test('the node edits the labels, releases the claim and reads sent with the card’s own name; no copy is filed', async () => {
    await pass(id);
    assert.deepEqual(labelsOf(card), { 'team.example/stage': 'backlog', 'team.example/sprint': 'w48', area: 'board' });
    assert.ok((cardText(ROOT, card) ?? '').endsWith(BODY), 'the card’s text is as written');
    assert.deepEqual(cardNames(ROOT), [card], 'no <run>-<node>-backlog card');
    const sent = runRecord(ROOT, id).steps.back?.sent;
    assert.ok(sent && 'card' in sent);
    assert.equal(sent.card, card);
    assert.deepEqual(files.runs.claims().get(card), { run: id, released: true });
  });
  s.test('the card reads filed, with no run and the run in its history', async () => {
    const read = await listed(card);
    assert.deepEqual([read?.state, read?.startedAs, read?.sentBackBy], ['filed', [], [id]]);
  });
  s.test('the run that sent it back ends succeeded', async () => {
    assert.equal(await phaseOf(id), 'succeeded');
  });
  s.test('a second pass sends nothing again', async () => {
    const before = cardText(ROOT, card);
    await pass(id);
    assert.equal(cardText(ROOT, card), before);
  });
  s.test('the card may be started again, and the new run takes the claim over', async () => {
    const { run } = await stage.runPlaced(startFromInbox({ name: card, callerRepo: aRepo(), isolate: false }));
    assert.deepEqual(files.runs.claims().get(card), { run: run.id, released: false });
    const read = await listed(card);
    assert.deepEqual([read?.startedAs, read?.sentBackBy], [[run.id], [id]]);
  });
});

describe('a pass that released the claim and died before writing sent adopts it and edits no label again', () => {
  let id!: string;
  const card = 'adopt-c3d4';
  beforeAll(async () => {
    const t = teardowns();
    id = (await planned(card)).id;
    return t.end;
  });
  const s = story(test);
  s.test('with the claim released and a label changed by hand, the pass writes sent and leaves the label', async () => {
    files.runs.release(id);
    const text = cardText(ROOT, card) ?? '';
    plantCard(ROOT, card, text.replace('team.example/stage: sprint', 'team.example/stage: by-hand'));
    await pass(id);
    assert.equal(labelsOf(card)?.['team.example/stage'], 'by-hand');
    const sent = runRecord(ROOT, id).steps.back?.sent;
    assert.ok(sent && 'card' in sent && sent.card === card);
  });
});

describe('a run frozen with the retired card: backlog reads as a card node and still sends its card back', () => {
  test('the frozen step reads as a card node with its relabel and no list, and no card: key', () => {
    const named = asNamed({
      name: 'back',
      kind: 'step' as const,
      after: ['plan'],
      body: '',
      card: 'backlog',
      relabel: ['team.example/stage=backlog'],
    });
    assert.deepEqual([named.relabel, named.forEach, 'card' in named], [['team.example/stage=backlog'], undefined, false]);
  });
});

describe('a node is written refused for a run whose card is gone, and a run with no card is refused at start', () => {
  test('a run started with no card is refused a workflow with a card node, by its kind', async () => {
    const repo = aRepo();
    await assert.rejects(
      stage.runPlaced(startRun({ brief: 'no card', repo, workflowDir: path.join(repo, 'workflows', 'back') })),
      (err: Error & { _tag?: string }) => err._tag === 'Invalid',
    );
  });
  test('a run frozen before, reaching the node with no card, writes refused on it and sends nothing', async () => {
    const { id } = await planned('gone-e5f6');
    const run = runRecord(ROOT, id);
    delete run.from;
    rewriteRun(ROOT, run);
    await pass(id);
    const node = runRecord(ROOT, id).steps.back;
    assert.equal(node?.sent, undefined);
    assert.ok(node?.refused?.message);
  });
});
