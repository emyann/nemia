/**
 * The place a program keeps, killed before each write it makes: events of three runs, their hooks side by side, then a start again. No
 * event is lost, and only one in a hook at the kill is handed over twice. The search is shown to find two bugs first: a place written
 * before the hook is called, and one that keeps only how far everything is settled.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { exploreKills } from '@emyann/tsverify/lifecycle';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { placeIn } from '../src/place.ts';

/** The cursors of six events, and the order their hooks end in: the first run's is slow. */
const EVENTS = ['1', '2', '3', '4', '5', '6'];
const ENDS = ['2', '3', '5', '1', '6', '4'];

type Bug = 'none' | 'settled before the hook' | 'only how far';

/** A program that hands over the events after its place in `dir`: a line of `begun` as a hook starts, one of `ended` as it ends. */
const follow = (dir: string, bug: Bug) => {
  const note = (file: string, cursor: string) => fs.appendFileSync(path.join(dir, file), `${cursor}\n`);
  const file = path.join(dir, 'events.json');
  if (bug === 'only how far' && fs.existsSync(file))
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), settled: [] }));
  const place = placeIn(dir);
  const { kept, after } = place.read();
  if (kept.kind === 'none') place.mark('0');
  const from = Number(kept.kind === 'kept' ? after : '0');
  const arrivals = EVENTS.filter((cursor) => Number(cursor) > from).map((cursor) => place.takes(cursor));
  const taken = new Map(arrivals.filter((one) => one !== null).map((one) => [one.cursor, one]));
  if (bug === 'settled before the hook') for (const arrival of taken.values()) place.settle(arrival);
  for (const cursor of taken.keys()) note('begun', cursor);
  for (const cursor of ENDS) {
    const arrival = taken.get(cursor);
    if (arrival === undefined) continue;
    note('ended', cursor);
    place.settle(arrival);
  }
};

const linesOf = (dir: string, file: string) => {
  const at = path.join(dir, file);
  return fs.existsSync(at) ? fs.readFileSync(at, 'utf8').split('\n').filter(Boolean) : [];
};

type Wrong = 'an event never ended' | 'more than the one in flight ended twice';

/** What is wrong once the program was killed and started again, or null. */
const wrongIn = (dir: string) => {
  const ended = linesOf(dir, 'ended');
  const lost = EVENTS.filter((cursor) => !ended.includes(cursor));
  const twice = EVENTS.filter((cursor) => ended.filter((one) => one === cursor).length > 1);
  if (lost.length > 0) return 'an event never ended' satisfies Wrong;
  return twice.length > 1 ? ('more than the one in flight ended twice' satisfies Wrong) : null;
};

/** Kills the program before each write in turn, noting in `found` what each start again left wrong: it rejects where one did. */
const search = (bug: Bug, found = new Set<Wrong>()) =>
  exploreKills(() => {
    const dir = scratch('sdk-place-kills-');
    const invariant = () => {
      const wrong = wrongIn(dir);
      if (wrong !== null) found.add(wrong);
      return wrong;
    };
    return { program: () => follow(dir, bug), recovery: () => follow(dir, bug), invariant };
  });

/** What the search finds wrong of a program with `bug`, which it refuses. */
const foundIn = async (bug: Bug) => {
  const found = new Set<Wrong>();
  await assert.rejects(search(bug, found));
  return [...found];
};

test('REFUSED: a place written before the hook loses an event, and one that keeps only how far hands over what ended', async () => {
  assert.deepEqual(await foundIn('settled before the hook'), ['an event never ended']);
  assert.deepEqual(await foundIn('only how far'), ['more than the one in flight ended twice']);
});

test('wherever the program is killed, each event is handed over to its end, and only the one in flight twice', async () => {
  await search('none');
});
