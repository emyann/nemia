/**
 * The inbox's cards, as a tick pass reads them: once a pass, and each parsed once for as long as its text stands — in the informer's memo
 * where the process gives one, else in the working set's, which a daemon keeps across its passes. A card changed between passes is
 * parsed again, once. Walked over a store of its own, at `ROOT`, given as `ENV`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../../place/memory/index.ts';
import { runOver } from '../../test/placed.ts';
import { CardDoor } from '../cards/cards.store.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { type Env } from '../config/config.store.ts';
import { engineOf, runWith as runEngine } from '../runtime-client.ts';
import { Informer, informerMemo } from '../rest/informer.verb.ts';
import { tickRun } from './tick.verb.ts';
import { freshWorkingSet } from './working-set.verb.ts';

const ROOT = scratch('wf-cards-pass-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '10000', WF_VERIFY_REST: undefined, WF_MAX_RUNS: undefined };
const place = testPlace();
const runWith = runOver(runEngine, () => place.layer, ENV);
const e = engineOf(testEngine().layer);
Object.assign(e, {
  tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }),
  tallied: undefined,
});

/** A pass over `ws`, with the Card door's `entries` counted into `reads`. */
const counted = (ws: ReturnType<typeof freshWorkingSet>, reads: { entries: number }, memo?: ReturnType<typeof informerMemo>) => {
  const pass = tickRun({ repo: ROOT, workingSet: ws, verifyRest: false }).pipe(
    Effect.updateService(CardDoor, (door) => ({
      ...door,
      cards: {
        ...door.cards,
        entries: () => Effect.suspend(() => ((reads.entries += 1), door.cards.entries())),
      },
    })),
  );
  return runWith(e, memo === undefined ? pass : pass.pipe(Effect.provideService(Informer, memo)));
};

const card = (name: string, text: string) => {
  const file = path.join(ROOT, 'inbox', `${name}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
card('a-note-one', '---\nworkflow: note\n---\nOne.\n');
card('a-note-two', `---\nworkflow: note\nlabels: { team: core }\nfiles: { shot.png: file_${'a'.repeat(32)} }\n---\nTwo.\n`);
card('a-note-three', 'Three, with no frontmatter.\n');

test('with no informer, a pass parses each card once and the next pass none: the working set keeps the parses', async () => {
  const ws = freshWorkingSet();
  const reads = { entries: 0 };
  await counted(ws, reads);
  assert.equal(reads.entries, 1, 'the inbox is read once, and handed to both readers');
  assert.equal(ws.cards.parsed, 3, 'the first pass parses each card once');
  await counted(ws, reads);
  assert.equal(reads.entries, 2, 'and once more the next pass');
  assert.equal(ws.cards.parsed, 3, 'the next pass parses none');
});

test("with an informer, its memo keeps the parses and the working set's stays empty", async () => {
  const memo = informerMemo();
  const ws = freshWorkingSet();
  const reads = { entries: 0 };
  await counted(ws, reads, memo);
  assert.equal(reads.entries, 1, 'the inbox is read once a pass');
  assert.equal(memo.cards.parsed, 3, 'each card once');
  await counted(ws, reads, memo);
  assert.equal(reads.entries, 2, 'and once more the next pass');
  assert.equal(memo.cards.parsed, 3, 'and none on the next pass');
  assert.equal(ws.cards.parsed, 0, "the working set's memo is not used where the informer has one");
});

test('a card changed between passes is parsed again, once, and no other', async () => {
  const ws = freshWorkingSet();
  const pass = () => runWith(e, tickRun({ repo: ROOT, workingSet: ws, verifyRest: false }));
  await pass();
  const before = ws.cards.parsed;
  await runWith(
    e,
    Effect.flatMap(CardDoor, (door) => door.cards.rewrite(CardName.read('a-note-one'), '---\nworkflow: note\n---\nOne, changed.\n')),
  );
  await pass();
  assert.equal(ws.cards.parsed, before + 1, 'only the card whose text changed');
});
