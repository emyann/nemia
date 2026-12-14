/**
 * The wiring of a step's shares (`stepSharesOf`), which the proof of `shareOf` does not reach: which field of the resolved step each list
 * reads, whether a step's line adds to or replaces its agent's, and the tool the harness groups each rule under.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { StepSpec } from '../step/step.ts';
import { layerWordsOf, stepSharesOf } from './shares.ts';

const agent = { skills: ['a-skill'], mcp: ['github'], keys: { allowedTools: 'Edit(**)' } };

const step = {
  name: 'build',
  harness: 'claude',
  allowedTools: ['Bash(npm run x *)'],
  disallowedTools: ['SendMessage', 'Bash(git push:*)', 'Bash(npm test*)'],
  agent: {
    name: 'implementer',
    keys: ['allowedTools', 'disallowedTools', 'skills', 'mcp'],
    given: {},
    agentDenies: ['SendMessage', 'Bash(git push:*)'],
    skills: ['a-skill', 'b-skill'],
    mcp: ['github', 'playwright'],
  },
} as unknown as StepSpec;

test("a step's own lines are its share, its agent's the agent's, and each rule carries its tool", () => {
  const shares = stepSharesOf(step, agent);
  assert.deepEqual(
    shares.step.rules.map((r) => [r.verdict, r.rule, r.tool, r.kind]),
    [
      ['allow', 'Bash(npm run x *)', 'Bash', 'scoped'],
      ['deny', 'Bash(npm test*)', 'Bash', 'scoped'],
    ],
    "the step's deny line repeats the agent's: only its own is its share, and its allow replaces the agent's whole",
  );
  assert.deepEqual(
    shares.agent?.rules.map((r) => [r.verdict, r.rule, r.tool]),
    [
      ['allow', 'Edit(**)', 'Edit'],
      ['deny', 'SendMessage', 'SendMessage'],
      ['deny', 'Bash(git push:*)', 'Bash'],
    ],
  );
  assert.deepEqual([shares.step.skills, shares.step.mcp], [['b-skill'], ['playwright']]);
  assert.deepEqual([shares.agent?.skills, shares.agent?.mcp], [['a-skill'], ['github']]);
});

test("an agent that did not read leaves the skills and servers split by what the resolved step tells of the step's own", () => {
  const shares = stepSharesOf({
    ...step,
    mcp: ['playwright'],
    agent: { ...step.agent, addedSkills: ['b-skill'] },
  } as unknown as StepSpec);
  assert.deepEqual([shares.agent?.skills, shares.step.skills], [['a-skill'], ['b-skill']]);
  assert.deepEqual([shares.agent?.mcp, shares.step.mcp], [['github'], ['playwright']]);
});

test('a step with no agent has no agent share, every line its own', () => {
  const bare = {
    name: 'build',
    harness: 'claude',
    disallowedTools: ['mcp__github__merge_pull_request'],
    skills: ['x'],
  } as unknown as StepSpec;
  const shares = stepSharesOf(bare);
  assert.equal(shares.agent, null);
  assert.deepEqual(shares.step.rules, [
    { rule: 'mcp__github__merge_pull_request', verdict: 'deny', tool: 'github', kind: 'server', scope: 'merge_pull_request' },
  ]);
  assert.deepEqual(shares.step.skills, ['x']);
});

test('a layer weighs its words, the folder none, an absent layer nothing', () => {
  assert.deepEqual(layerWordsOf({ instructions: 'one two  three', custom: null, factory: 'a', policy: '' }), [
    { layer: 'instructions', words: 3 },
    { layer: 'custom', words: 0 },
    { layer: 'folder', words: null },
    { layer: 'factory', words: 1 },
    { layer: 'policy', words: 0 },
  ]);
});
