/**
 * Her `recap-a-factory` skill, held by the commands it gives: no test runs her model, so what is proved is that each `nemia stats` and
 * `nemia start` line the skill types, its placeholders filled, is taken by its command's table and carries the factory and both days,
 * and that a start in a factory that took the workflow off its list is refused, the case the skill proposes it back for.
 *
 * The start is parsed, not run: a real start writes a run through the engine, a worktree and a planted factory, which this check of a
 * skill's words does not need, and `factory-start.test.ts` already proves that a start writes a run with the brief it is given. This is
 * the fallback the design allowed, taken here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgv, START, STATS } from '../src/runner.ts';
import { unattachedRefusal } from '../src/factory/factory.ts';

const SKILL = fs.readFileSync(path.join(import.meta.dirname, '..', 'nemia', 'skills', 'recap-a-factory', 'SKILL.md'), 'utf8');

/** The days and the factory the placeholders are filled with. */
const GIVEN = { factory: 'acme', from: '2026-11-12', to: '2026-11-26' };

/** The lines of the skill that begin `nemia <verb>` in backticks, with their placeholders filled, as a person would type them. */
const linesOf = (verb: string) =>
  [...SKILL.matchAll(new RegExp(`\`nemia ${verb} ([^\`]+)\``, 'g'))].map((m) =>
    (m[1] ?? '').replaceAll('<factory>', GIVEN.factory).replaceAll('<from>', GIVEN.from).replaceAll('<to>', GIVEN.to),
  );

/** A command line split into words, a double-quoted run kept whole. */
const wordsOf = (line: string) => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2] ?? '');

test('each stats line of the skill that names the range is taken by the stats command with the factory and both days', () => {
  const ranged = linesOf('stats').filter((line) => line.includes('--from'));
  assert.equal(ranged.length, 3, 'the overview, the steps and the agents are read over the range');
  for (const line of ranged) {
    const args = parseArgv(STATS.spec, wordsOf(line));
    assert.ok(args, line);
    assert.deepEqual([args.factory, args.from, args.to], [GIVEN.factory, GIVEN.from, GIVEN.to]);
  }
});

test('the start line of the skill is taken by the start command: the range in its brief, stats-review, the factory', () => {
  const [line] = linesOf('start');
  assert.ok(line, 'the skill gives a start line');
  const args = parseArgv(START.spec, wordsOf(line));
  assert.ok(args, line);
  assert.equal(args.brief, `Review the stats from ${GIVEN.from} to ${GIVEN.to}.`);
  assert.equal(args.workflows, 'stats-review');
  assert.equal(args.factory, GIVEN.factory);
});

test('REFUSED: a start of stats-review in a factory that took it off its list; offered, it is not', () => {
  assert.ok(unattachedRefusal({ name: GIVEN.factory, workflows: ['build'] }, 'stats-review'));
  assert.equal(unattachedRefusal({ name: GIVEN.factory, workflows: ['build', 'stats-review'] }, 'stats-review'), undefined);
});
