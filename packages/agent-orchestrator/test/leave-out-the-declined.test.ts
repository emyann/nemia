/**
 * The skill both shipped reviews read past declines by, `leave-out-the-declined`, held by the commands it gives, beside the line of
 * `groom-the-inbox` that reads what a review judged of a card then: no test runs a reviewer's model, so what is proved is that each
 * `nemia` line runs under both reviewers' shipped fences, that each key it asks is one the read may hold, down to the closeout's own
 * fields, which the Schema leaves open, and that both agents are given the skill as a start loads them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { keyUnknown, Run, StepRead } from 'objects';
import { bash, runsUnder } from 'test-kit/fence';
import { scratch } from 'test-kit/scratch';
import { BUILTIN_WORKFLOWS } from '../src/folder/folder.store.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';

/** The skill both reviews share. */
const SHARED = 'leave-out-the-declined';

/** What the placeholders are filled with: a factory named as the command is, which a deny of an assignment before it can reach. */
const GIVEN: Readonly<Record<string, string>> = {
  '<factory>': 'nemia',
  '<workflow>': 'stats-review',
  '<run>': 'r-1',
  '<step>': 'argus',
  '<n>': '1',
};

/** Each `nemia` line the shipped skill `name` gives in backticks, its placeholders filled, as a reviewer would type it. */
const linesOf = (name: string) =>
  [...fs.readFileSync(path.join(BUILTIN_WORKFLOWS, 'skills', name, 'SKILL.md'), 'utf8').matchAll(/`(nemia [^`]+)`/g)].map((m) =>
    (m[1] ?? '').replace(/<[^<>]+>/g, (said) => GIVEN[said] ?? said),
  );

/** The lines of `name` that ask for keys, each with what it reads and the keys. */
const keyedOf = (name: string) =>
  linesOf(name).flatMap((line) => {
    const keys = / --keys (\S+)/.exec(line)?.[1]?.split(',');
    return keys === undefined ? [] : [{ line, answer: line.startsWith('nemia step ') ? StepRead : Run, keys }];
  });

/** The reviewer of a shipped workflow, as a start loads its step. */
const reviewerOf = (workflow: string) => {
  const given = { factory: 'acme', workflow, agents: {}, repository: true };
  const step = loadWorkflows(path.join(BUILTIN_WORKFLOWS, workflow), { home: scratch('declined-home-') }, given).find((s) => s.agent);
  assert.ok(step !== undefined, `${workflow} has a step of an agent`);
  return step;
};

/** What of `lines` runs under a reviewer's shipped fence alone, in the mode it runs in. */
const runsFor = (workflow: string, lines: readonly string[]) => {
  const step = reviewerOf(workflow);
  const fence = { allow: step.allowedTools ?? [], deny: step.disallowedTools ?? [] };
  return runsUnder(fence, lines.map(bash), { dontAsk: step.permissionMode === 'dontAsk' });
};

test('each line that reads what was declined runs under the fence of the reviewer that types it', () => {
  const lines = linesOf(SHARED);
  assert.equal(lines.length, 3, "the runs, a run's gates and what a try signed off with");
  const shown = lines.map((line) => `Bash(${line})`);
  assert.deepEqual(runsFor('stats-review', lines), shown);
  assert.deepEqual(runsFor('instructions-review', lines), shown);
  const judged = keyedOf('groom-the-inbox').map(({ line }) => line);
  assert.equal(judged.length, 1, 'what a review judged of a card then');
  assert.deepEqual(
    runsFor('stats-review', judged),
    judged.map((line) => `Bash(${line})`),
  );
});

test('REFUSED: the runs listed with the label before the factory, in a factory named nemia', () => {
  assert.deepEqual(runsFor('stats-review', ['nemia get runs -l workflow=stats-review -n nemia -o name']), []);
});

test('each key the lines ask is one the read may hold', () => {
  const keyed = [...keyedOf(SHARED), ...keyedOf('groom-the-inbox')];
  assert.equal(keyed.length, 3);
  for (const { answer, keys } of keyed) for (const key of keys) assert.equal(keyUnknown(answer, key), undefined, key);
});

test('REFUSED: a key of a listed change its gate does not serve', () => {
  assert.equal(keyUnknown(Run, 'status.steps.gate.changes.nope')?.above, 'status.steps.gate.changes');
});

test('both reviewers are given the skill', () => {
  for (const workflow of ['stats-review', 'instructions-review']) assert.ok(reviewerOf(workflow).agent?.skills?.includes(SHARED), workflow);
});
