/**
 * A skill a session read by path from a copy of its step's plugin is classified by the place that holds the skill of that name, wherever
 * the copy is: the step's current render, one an earlier render left under `frozen/`, or one a run made before the frozen store.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { loadedSkillsOf } from '../src/skills/loaded.verb.ts';
import { skillFolderOf } from '../src/stats/stats.verb.ts';
import { runsDir, frozenDir } from '../src/store-files/paths.store.ts';
import type { Run } from '../src/record/record.ts';
import { GIVEN_FOLDER, type StepSpec } from '../src/step/step.ts';

const ROOT = scratch('wf-loaded-copies-');
const repo = path.join(ROOT, 'repo');
fs.mkdirSync(path.join(repo, '.claude', 'skills', 'look'), { recursive: true });
fs.writeFileSync(path.join(repo, '.claude', 'skills', 'look', 'SKILL.md'), '---\nname: look\ndescription: Look.\n---\nLook.\n');

const [now, earlier] = ['a'.repeat(64), 'b'.repeat(64)];
const run = {
  id: 'loaded-copies',
  repo,
  workflowDir: path.join(ROOT, 'workflows', 'dev'),
  steps: {},
  agentFiles: { implement: now },
} as unknown as Run;
const step = { name: 'implement', agent: { name: 'implementer' } } as unknown as StepSpec;

test("a read of the skill in the current render, in an earlier render, and in a run folder of before the frozen store, are each the repository's", () => {
  const read = (dir: string) => ({
    skill: 'look',
    by: 'path' as const,
    file: path.join(dir, 'nemia-implementer', 'skills', 'look', 'SKILL.md'),
  });
  const rows = [read(frozenDir(ROOT, now)), read(frozenDir(ROOT, earlier)), read(path.join(runsDir(ROOT), run.id, 'agents', 'implement'))];
  assert.deepEqual(
    loadedSkillsOf(ROOT, run, step, [rows])[0]?.map((r) => r.origin),
    ['repository', 'repository', 'repository'],
  );
});

test("a skill the run's home and its repository both hold is found in the home, and in the repository for a run with no home", () => {
  const frozenHome = 'c'.repeat(64);
  const own = path.join(frozenDir(ROOT, frozenHome), '.claude', 'skills', 'look', 'SKILL.md');
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.writeFileSync(own, '---\nname: look\n---\n');
  assert.equal(skillFolderOf(ROOT, { ...run, frozenHome }, step, 'look'), own);
  assert.equal(skillFolderOf(ROOT, run, step, 'look'), path.join(repo, '.claude', 'skills', 'look', 'SKILL.md'));
});

test("a skill read from a copy of the step's plugin is its home's, its dependency's or the factory's gift where only that holds it", () => {
  const [frozenHome, dependencyFiles] = ['d'.repeat(64), 'e'.repeat(64)];
  const put = (...names: string[]) => {
    const at = path.join(...names, 'SKILL.md');
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, '---\nname: x\n---\n');
  };
  put(frozenDir(ROOT, frozenHome), '.claude', 'skills', 'homely');
  put(frozenDir(ROOT, dependencyFiles), 'skills', 'depended');
  put(frozenDir(ROOT, dependencyFiles), GIVEN_FOLDER, 'skills', 'gift', 'skills', 'gift');
  const rows = ['homely', 'depended', 'gift', 'nowhere'].map((skill) => ({
    skill,
    by: 'path' as const,
    file: path.join(frozenDir(ROOT, now), 'nemia-implementer', 'skills', skill, 'SKILL.md'),
  }));
  const held = { ...run, frozenHome, dependencyFiles, skillsGiven: { gift: 'library' } } as unknown as Run;
  assert.deepEqual(
    loadedSkillsOf(ROOT, held, step, [rows])[0]?.map((r) => r.origin),
    ['home', 'dependency', 'library', null],
  );
});
