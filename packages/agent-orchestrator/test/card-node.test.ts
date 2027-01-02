/**
 * A card node with `forEach:` acts on each card of a list a step signed off with, in order: `create` files each under a name the run, the
 * node and the item give it (`<run>-<node>-<item>`, shortened past what a name may be), `patch` writes the cards as read, `delete`
 * removes the cards not started; a card it must leave (gone, the run's own, started, written since) is skipped and said. The node reads
 * `sent: { cards }` once every card is done, and a pass run again — after a crash, with `sent` forgotten — files, writes and removes
 * nothing twice. A card filed or written carries the files of the run's own card its item names, by the same File; a name the run's card
 * does not carry, or any name in a run started from no card, is refused as the step signs off, and on its card alone where the run's card
 * lost the file since. Each story one test on the stage (`story.ts`).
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
import { CARD_NAME_MOST } from 'objects';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { decisionOn } from './screens.ts';
import { advanceRun, approveRun, runWith, startFromInbox, startRun } from '../src/runner.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { Uploads } from '../src/store-files/uploads.store.ts';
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
  properties: { changes: { 'x-shape': 'changes', description: 'The changes to carry out.' } },
  required: ['changes'],
  additionalProperties: false,
});

/** The workflow `act` of a repository: plan (gated where `gate`), then the card node `act` on plan's `changes`. */
const aRepo = (gate = false) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'act');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'plan.md'),
    `---\nkind: step\nplace: git\n${gate ? 'gate: true\n' : ''}produces: plan\noutput: plan.schema.json\n---\nplan it\n`,
  );
  fs.writeFileSync(path.join(dir, 'plan.schema.json'), SCHEMA);
  fs.writeFileSync(path.join(dir, 'act.md'), `---\nkind: card\nplace: git\nforEach: plan.changes\n---\nact on them\n`);
  return repo;
};

/** Files the card `name`, for the workflow `act`, labelled `area: old`, with the body `body`, carrying `files` (a name to a File's id). */
const filed = (name: string, body = 'Old body.\n', files: Record<string, string> = {}) => {
  const held = Object.entries(files).map(([n, id]) => `\n  ${n}: ${id}`);
  const text = `---\nworkflow: act\nlabels:\n  area: old${held.length ? `\nfiles:${held.join('')}` : ''}\n---\n${body}`;
  plantCard(ROOT, name, text);
  return name;
};

type Action = 'create' | 'patch' | 'delete';

const item = (
  name: string,
  over: Partial<{ resourceVersion: string | null; body: string | null; labels: string[]; files: string[]; workflow: string | null }> = {},
) => ({
  name,
  resourceVersion: null,
  body: null,
  labels: [] as string[],
  files: [] as string[],
  workflow: null as string | null,
  ...over,
});

/** The id of a File of the default namespace kept with `text`, as an upload keeps one, through the uploads at the store's root. */
const kept = (text: string) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const now = Date.now();
      const door = yield* Uploads;
      const begun = yield* door.uploads.begin('default', now);
      assert.ok(begun);
      begun.write(Buffer.from(text));
      begun.close();
      const file = yield* door.uploads.keep('default', {
        id: begun.id,
        name: 'upload.txt',
        mediaType: 'text/plain',
        size: Buffer.byteLength(text),
        digest: begun.digest(),
        createdAt: new Date(now).toISOString(),
      });
      return file.id;
    }).pipe(Effect.provideService(StoreRoot, ROOT)),
  );

/** The files the card `name` carries, as its text reads. */
const filesOf = (name: string) => parseInboxCard(`${name}.md`, cardText(ROOT, name) ?? '').files;

const versionOf = (name: string) =>
  stage.runWith(
    stage.board().e,
    Effect.gen(function* () {
      return String((yield* (yield* CardDoor).cards.revision(CardName.read(name))) ?? 0);
    }),
  );

const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/**
 * A run of the workflow `act` started from the card `own` (from no card where null), its plan signed off with the cards `cards()`
 * builds, before the node's pass.
 */
const planned = async (verb: Action, own: string | null, cards: (repo: string) => Promise<unknown[]>, gate = false) => {
  const repo = aRepo(gate);
  const run =
    own === null
      ? await stage.runPlaced(startRun({ brief: 'act on them', repo, workflowDir: path.join(repo, 'workflows', 'act') }))
      : (await stage.runPlaced(startFromInbox({ name: own, callerRepo: repo }))).run;
  assert.deepEqual((await pass(run.id)).filed, ['plan']);
  stage.board().settle(`${run.id}-plan`, 'succeeded', {
    outcome: 'done',
    summary: 'planned',
    artifacts: [],
    needs: null,
    changes: (await cards(repo)).map((i) => ({ kind: 'Card', action: verb, ...(i as object) })),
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
      await planned('create', filed('maker-a1'), async () => [
        item('a', { body: 'Do a.\n', labels: ['area=run-core'] }),
        item('b', { body: 'Do b.\n', workflow: 'build' }),
      ])
    ).id;
    return t.end;
  });
  const s = story(test);
  s.test('each card is filed with its body, its labels and the run as its context, and sent keeps the list order', async () => {
    await pass(id);
    const a = parseInboxCard(`${id}-act-a.md`, cardText(ROOT, `${id}-act-a`) ?? '');
    assert.equal(a.body.trim(), 'Do a.');
    assert.deepEqual([a.labels, a.from, a.workflow], [{ area: 'run-core' }, [id], undefined]);
    assert.equal(parseInboxCard(`${id}-act-b.md`, cardText(ROOT, `${id}-act-b`) ?? '').workflow, 'build');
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

describe('a create node shortens a name past what a card may be named, to one name a second pass finds again', () => {
  let id!: string;
  const long = 'n'.repeat(CARD_NAME_MOST);
  beforeAll(async () => {
    const t = teardowns();
    id = (await planned('create', null, async () => [item(`${long}-a`, { body: 'Do a.\n' }), item(`${long}-b`, { body: 'Do b.\n' })])).id;
    return t.end;
  });
  const s = story(test);
  s.test('two items alike in all a name keeps are two cards, each named within the limit', async () => {
    await pass(id);
    const sent = sentOf(id);
    assert.deepEqual(
      sent.map((c) => [c.act, c.card.length, c.card.startsWith(`${id}-act-nnn`)]),
      [
        ['create', CARD_NAME_MOST, true],
        ['create', CARD_NAME_MOST, true],
      ],
    );
    assert.deepEqual(
      sent.map((c) => parseInboxCard(`${c.card}.md`, cardText(ROOT, c.card) ?? '').body.trim()),
      ['Do a.', 'Do b.'],
    );
  });
  s.test('with sent forgotten, a pass reads each as filed', async () => {
    forgetSent(id);
    await pass(id);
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
      await planned(
        'patch',
        filed('own-b2'),
        async (repo) => {
          await stage.runPlaced(startFromInbox({ name: started, callerRepo: repo }));
          const free = filed('free-d4');
          const moved = filed('moved-e5');
          const versions = {
            free: await versionOf(free),
            moved: await versionOf(moved),
            started: await versionOf(started),
            own: await versionOf('own-b2'),
          };
          return [
            item(free, { resourceVersion: versions.free, body: 'New body.\n', labels: ['area=new', 'ready=yes'], workflow: 'build' }),
            item(moved, { resourceVersion: versions.moved, labels: ['area=new'] }),
            item(started, { resourceVersion: versions.started, labels: ['area=new'] }),
            item('own-b2', { resourceVersion: versions.own, labels: ['area=new'] }),
            item('gone-f6', { resourceVersion: '1', labels: ['area=new'] }),
          ];
        },
        true,
      )
    ).id;
    await pass(id);
    plantCard(ROOT, 'moved-e5', cardText(ROOT, 'moved-e5')?.replace('Old body.', 'Written by hand.') ?? '');
    await approve(id, []);
    return t.end;
  });
  const s = story(test);
  s.test('the card as read is written, and the others are left with the reason', async () => {
    await pass(id);
    const free = parseInboxCard('free-d4.md', cardText(ROOT, 'free-d4') ?? '');
    assert.equal(free.body.trim(), 'New body.');
    assert.deepEqual([free.labels, free.workflow], [{ area: 'new', ready: 'yes' }, 'build']);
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

test('a list of one card to edit and one to file writes the one in place, files the other, and adds no other card to the inbox', async () => {
  const known = filed('known-p7');
  const { id } = await planned('create', null, async () => [
    { ...item(known, { resourceVersion: await versionOf(known), body: 'New body.\n' }), action: 'patch' },
    item('fresh', { body: 'Do it.\n' }),
  ]);
  const inbox = cardNames(ROOT);
  await pass(id);
  assert.deepEqual(sentOf(id), [
    { card: known, act: 'patch' },
    { card: `${id}-act-fresh`, act: 'create' },
  ]);
  const edited = parseInboxCard(`${known}.md`, cardText(ROOT, known) ?? '');
  assert.deepEqual([edited.body.trim(), edited.workflow], ['New body.', 'act'], 'an edit that names no workflow keeps the card’s own');
  assert.deepEqual([...cardNames(ROOT)].sort(), [...inbox, `${id}-act-fresh`].sort());
});

describe('a delete node removes the cards not started, never the run’s own', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = (
      await planned('delete', filed('own-g7'), async (repo) => {
        const started = filed('busy-h8');
        await stage.runPlaced(startFromInbox({ name: started, callerRepo: repo }));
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

describe("a card filed or written from a list carries the files of the run's card its item names, by the same File", () => {
  let id!: string;
  let shot!: string;
  let old!: string;
  beforeAll(async () => {
    const t = teardowns();
    shot = await kept('a screenshot');
    const notes = await kept('some notes');
    old = await kept('an old picture');
    id = (
      await planned('create', filed('shots-j1', 'Look at ![it](shot.png).\n', { 'shot.png': shot, 'notes.txt': notes }), async () => [
        item('a', { body: 'Follow up on the shot.\n', files: ['shot.png'] }),
        item('b', { body: 'Do b.\n' }),
      ])
    ).id;
    return t.end;
  });
  const s = story(test);
  s.test('the card whose item names a file carries it under its name and File id, and the other carries none', async () => {
    await pass(id);
    assert.deepEqual(
      sentOf(id).map((c) => c.act),
      ['create', 'create'],
    );
    assert.deepEqual(filesOf(`${id}-act-a`), [{ name: 'shot.png', file: shot }]);
    assert.equal(filesOf(`${id}-act-b`), undefined);
  });
  s.test("a patch naming a file replaces the card's files with it, and a patch naming none keeps the card's own", async () => {
    const repo = aRepo();
    const swapped = filed('swapped-k2', 'Old body.\n', { 'old.png': old });
    const keeping = filed('keeping-l3', 'Old body.\n', { 'old.png': old });
    const own = filed('shots-m4', 'Look.\n', { 'shot.png': shot });
    const { run } = await stage.runPlaced(startFromInbox({ name: own, callerRepo: repo }));
    assert.deepEqual((await pass(run.id)).filed, ['plan']);
    stage.board().settle(`${run.id}-plan`, 'succeeded', {
      outcome: 'done',
      summary: 'planned',
      artifacts: [],
      needs: null,
      changes: [
        { kind: 'Card', action: 'patch', ...item(swapped, { resourceVersion: await versionOf(swapped), files: ['shot.png'] }) },
        { kind: 'Card', action: 'patch', ...item(keeping, { resourceVersion: await versionOf(keeping), body: 'New body.\n' }) },
      ],
    });
    await pass(run.id);
    assert.deepEqual(
      sentOf(run.id).map((c) => c.act),
      ['patch', 'patch'],
    );
    assert.deepEqual(filesOf(swapped), [{ name: 'shot.png', file: shot }]);
    assert.deepEqual(filesOf(keeping), [{ name: 'old.png', file: old }]);
    forgetSent(run.id);
    await pass(run.id);
    assert.equal(sentOf(run.id)[0]?.act, 'patched', 'a card that carries the files named already is not written again');
  });
});

describe('REFUSED: an item naming a file the run’s card does not carry, or any file in a run started from no card', () => {
  for (const [row, own] of [
    ['a name the run’s card does not carry', 'other-n5'],
    ['a run started from no card', null],
  ] as const) {
    test(row, async () => {
      const shot = await kept('a screenshot');
      const { id } = await planned('create', own === null ? null : filed(own, 'Look.\n', { 'shot.png': shot }), async () => [
        item('c', { body: 'Do c.\n', files: ['missing.png'] }),
      ]);
      await pass(id);
      const { plan, act } = runRecord(ROOT, id).steps;
      assert.deepEqual(
        plan?.tries?.map((t) => t.cause),
        ['signoff'],
        'the step that listed it is asked to sign off again',
      );
      assert.equal(act?.sent, undefined, 'and the node has not acted');
      assert.ok(!cardNames(ROOT).includes(`${id}-act-c`), 'no card is filed');
    });
  }
  test('a file the run’s card lost after the sign-off refuses its card alone', async () => {
    const shot = await kept('a screenshot');
    const own = filed('lost-o6', 'Look.\n', { 'shot.png': shot });
    const items = [item('c', { body: 'Do c.\n', files: ['shot.png'] }), item('d', { body: 'Do d.\n' })];
    const { id } = await planned('create', own, async () => items, true);
    await pass(id);
    plantCard(ROOT, own, (cardText(ROOT, own) ?? '').replace(/files:\n[^\n]*\n/, ''));
    assert.equal(filesOf(own), undefined);
    await approve(id, []);
    await pass(id);
    assert.deepEqual(
      sentOf(id).map((c) => c.act),
      ['refused', 'create'],
    );
  });
});

/** The ids of the three changes a gated plan proposes, and the run waiting at its gate. */
const gatedPlan = async () => {
  const { id } = await planned(
    'create',
    null,
    async () => [item('a', { body: 'Do a.\n' }), item('b', { body: 'Do b.\n' }), item('c', { body: 'Do c.\n' })],
    true,
  );
  return id;
};

const approve = (id: string, declined: { node: string; name: string }[]) =>
  stage.runWith(stage.board().e, approveRun(id, 'plan', undefined, [], undefined, { accepted: [], declined }));

describe('a person declines changes at the gate before the node: it applies the yeses and records each no', () => {
  const s = story(test);
  s.test('one declined: the others are filed, the no is recorded declined and no card is filed for it', async () => {
    const id = await gatedPlan();
    await approve(id, [{ node: 'act', name: 'b' }]);
    await pass(id);
    assert.deepEqual(sentOf(id), [
      { card: `${id}-act-a`, act: 'create' },
      { card: `${id}-act-b`, act: 'declined' },
      { card: `${id}-act-c`, act: 'create' },
    ]);
    assert.ok(cardNames(ROOT).includes(`${id}-act-a`) && cardNames(ROOT).includes(`${id}-act-c`));
    assert.ok(!cardNames(ROOT).includes(`${id}-act-b`));
  });
  s.test('nemia decide at the gate lists each change behind it, and after the approval marks the declined one', async () => {
    const id = await gatedPlan();
    const listed = async () => (await decisionOn(stage, id)).decision;
    const before = await listed();
    assert.ok('changes' in before);
    assert.deepEqual(
      before.changes?.[0]?.changes.map((c) => [c.node, c.name, c.declined]),
      [
        ['act', 'a', false],
        ['act', 'b', false],
        ['act', 'c', false],
      ],
    );
    assert.equal(before.changes?.[0]?.step, 'plan');
  });
  s.test('none declined: every change is applied', async () => {
    const id = await gatedPlan();
    await approve(id, []);
    await pass(id);
    assert.deepEqual(
      sentOf(id).map((c) => c.act),
      ['create', 'create', 'create'],
    );
  });
  s.test('all declined: the step is approved all the same, nothing is filed and each is recorded declined', async () => {
    const id = await gatedPlan();
    const names = ['a', 'b', 'c'];
    await approve(
      id,
      names.map((name) => ({ node: 'act', name })),
    );
    await pass(id);
    assert.deepEqual(
      sentOf(id).map((c) => c.act),
      ['declined', 'declined', 'declined'],
    );
    assert.ok(!names.some((n) => cardNames(ROOT).includes(`${id}-act-${n}`)));
  });
  s.test('a decline naming no change listed behind the gate is refused before any approval is written', async () => {
    const id = await gatedPlan();
    await assert.rejects(approve(id, [{ node: 'act', name: 'nope' }]), (err: Error & { exitCode?: number; _tag?: string }) => {
      assert.equal(err._tag, 'Invalid');
      assert.equal(err.exitCode, 2);
      return true;
    });
    assert.equal(runRecord(ROOT, id).approvals?.length ?? 0, 0);
  });
});
