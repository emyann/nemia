/**
 * A card node with `forEach:` acts on each card of a list a step signed off with, in order: `create` files each under a name the run, the
 * node and the item give it (`<run>-<node>-<item>`), `patch` writes the cards as read, `delete` removes the cards not started; a
 * card it must leave (gone, the run's own, started, written since) is skipped and said. The node reads `sent: { cards }` once every card
 * is done, and a pass run again — after a crash, with `sent` forgotten — files, writes and removes nothing twice. Each story one test
 * on the stage (`story.ts`).
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { cardNames, cardText, plantCard, rewriteRun, runRecord } from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { advanceRun, inboxDir, runWith, startFromInbox } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { CardDoor } from '../src/cards/cards.store.ts';
import { CardName } from '../src/inbox/inbox.model.ts';
import { parseInboxCard } from '../src/inbox/index.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-card-node-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main, engineOf, env: ENV });

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { cards: { 'x-shape': 'cards', description: 'The cards to act on.' } },
  required: ['cards'],
  additionalProperties: false,
});

/** The workflow `act` of a repository: plan, then the card node `act` of the verb `verb` on plan's `cards`. */
const aRepo = (verb: string) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'act');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\noutput: plan.schema.json\n---\nplan it\n');
  fs.writeFileSync(path.join(dir, 'plan.schema.json'), SCHEMA);
  fs.writeFileSync(path.join(dir, 'act.md'), `---\nkind: card\nplace: git\nafter: plan\ncard: ${verb}\nforEach: plan.cards\n---\nact on them\n`);
  return repo;
};

/** Files the card `name`, for the workflow `act`, labelled `area: old`, with the body `body`. */
const filed = (name: string, body = 'Old body.\n') => {
  fs.mkdirSync(inboxDir(ROOT), { recursive: true });
  const text = `---\nkind: workflow\nworkflow: act\nlabels:\n  area: old\n---\n${body}`;
  fs.writeFileSync(path.join(inboxDir(ROOT), `${name}.md`), text);
  return name;
};

const item = (name: string, over: Partial<{ resourceVersion: string | null; body: string | null; labels: string[] }> = {}) => ({
  name,
  resourceVersion: null,
  body: null,
  labels: [] as string[],
  ...over,
});

const versionOf = (name: string) =>
  stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      return String((yield* (yield* CardDoor).cards.revision(CardName.read(name))) ?? 0);
    }),
  );

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/** A run of the workflow `act` started from the card `own`, its plan signed off with the cards `cards()` builds, before the node's pass. */
const planned = async (verb: string, own: string, cards: (repo: string) => Promise<unknown[]>) => {
  const repo = aRepo(verb);
  const { run } = await stage.runPlaced(startFromInbox({ name: filed(own), callerRepo: repo, isolate: false }));
  assert.deepEqual((await pass(run.id)).filed, ['plan']);
  stage.board().settle(`${run.id}-plan`, 'succeeded', {
    outcome: 'done',
    summary: 'planned',
    artifacts: [],
    needs: null,
    cards: await cards(repo),
  });
  return { id: run.id, repo };
};

const sentOf = (id: string) => {
  const sent = runRecord(ROOT, id).steps.act?.sent;
  assert.ok(sent && 'cards' in sent, 'the node acted on its cards');
  return sent.cards;
};

const forgetSent = (id: string) => {
  const run = runRecord(ROOT, id);
  const { sent: _gone, ...rest } = run.steps.act ?? { taskId: null };
  run.steps.act = rest;
  rewriteRun(ROOT, run);
};

describe('a create node files each card of its list under a name the run, the node and the item give it, and a second pass files none again', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = (
      await planned('create', 'maker-a1', async () => [
        item('a', { body: 'Do a.\n', labels: ['area=run-core'] }),
        item('b', { body: 'Do b.\n' }),
      ])
    ).id;
    return t.end;
  });
  const s = story(test);
  s.test('each card is filed with its body, its labels and the run as its context, and sent keeps the list order', async () => {
    await pass(id);
    const a = parseInboxCard(`${id}-act-a.md`, cardText(ROOT, `${id}-act-a`) ?? '');
    assert.equal(a.body.trim(), 'Do a.');
    assert.deepEqual([a.labels, a.from], [{ area: 'run-core' }, [id]]);
    assert.ok(cardNames(ROOT).includes(`${id}-act-b`));
    assert.deepEqual(sentOf(id), [
      { card: `${id}-act-a`, act: 'create' },
      { card: `${id}-act-b`, act: 'create' },
    ]);
  });
  s.test('with sent forgotten, a pass files nothing twice and reads each card as filed', async () => {
    const before = cardNames(ROOT).length;
    forgetSent(id);
    await pass(id);
    assert.equal(cardNames(ROOT).length, before);
    assert.deepEqual(
      sentOf(id).map((c) => c.act),
      ['filed', 'filed'],
    );
  });
});

describe('a patch node writes the cards as read, and leaves the run’s own card, a started one, one written since and one gone', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    const started = filed('started-c3');
    id = (
      await planned('patch', 'own-b2', async (repo) => {
        await stage.runPlaced(startFromInbox({ name: started, callerRepo: repo, isolate: false }));
        const free = filed('free-d4');
        const moved = filed('moved-e5');
        const versions = {
          free: await versionOf(free),
          moved: await versionOf(moved),
          started: await versionOf(started),
          own: await versionOf('own-b2'),
        };
        plantCard(ROOT, moved, cardText(ROOT, moved)?.replace('Old body.', 'Written by hand.') ?? '');
        return [
          item(free, { resourceVersion: versions.free, body: 'New body.\n', labels: ['area=new', 'ready=yes'] }),
          item(moved, { resourceVersion: versions.moved, labels: ['area=new'] }),
          item(started, { resourceVersion: versions.started, labels: ['area=new'] }),
          item('own-b2', { resourceVersion: versions.own, labels: ['area=new'] }),
          item('gone-f6', { resourceVersion: '1', labels: ['area=new'] }),
        ];
      })
    ).id;
    return t.end;
  });
  const s = story(test);
  s.test('the card as read is written, and the others are left with the reason', async () => {
    await pass(id);
    const free = parseInboxCard('free-d4.md', cardText(ROOT, 'free-d4') ?? '');
    assert.equal(free.body.trim(), 'New body.');
    assert.deepEqual(free.labels, { area: 'new', ready: 'yes' });
    assert.deepEqual(parseInboxCard('moved-e5.md', cardText(ROOT, 'moved-e5') ?? '').labels, { area: 'old' });
    assert.deepEqual(
      sentOf(id).map((c) => c.act),
      ['patch', 'written', 'started', 'own', 'gone'],
    );
  });
  s.test('with sent forgotten, the card written reads as patched and is not written again', async () => {
    const text = cardText(ROOT, 'free-d4');
    forgetSent(id);
    await pass(id);
    assert.equal(cardText(ROOT, 'free-d4'), text);
    assert.equal(sentOf(id)[0]?.act, 'patched');
  });
});

describe('a delete node removes the cards not started, never the run’s own', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = (
      await planned('delete', 'own-g7', async (repo) => {
        const started = filed('busy-h8');
        await stage.runPlaced(startFromInbox({ name: started, callerRepo: repo, isolate: false }));
        const free = filed('free-i9');
        return [
          item(free, { resourceVersion: await versionOf(free) }),
          item(started, { resourceVersion: await versionOf(started) }),
          item('own-g7', { resourceVersion: await versionOf('own-g7') }),
        ];
      })
    ).id;
    return t.end;
  });
  const s = story(test);
  s.test('the free card is removed, the started one and the run’s own stay', async () => {
    await pass(id);
    assert.deepEqual(
      sentOf(id).map((c) => c.act),
      ['delete', 'started', 'own'],
    );
    assert.ok(!cardNames(ROOT).includes('free-i9'));
    assert.ok(cardNames(ROOT).includes('busy-h8') && cardNames(ROOT).includes('own-g7'));
  });
});
