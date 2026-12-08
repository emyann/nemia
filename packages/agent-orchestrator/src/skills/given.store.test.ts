/**
 * What a factory's list of skills gives one run (`skillsOfRun`), on the files: a repository's skill set to every run is given to a run in
 * another repository; a skill of the home set to only where named is offered to no session; a skill of the run's own repository, with no
 * row, stays offered and is neither withheld nor given.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import type { Factory } from '../factory/factory.ts';
import { skillsOfRun } from './given.store.ts';
import { writeSkillList } from './skill-list.store.ts';

/** A skill folder `name` under `dir`'s `.claude/skills`. */
const planted = (dir: string, name: string) => {
  const skill = path.join(dir, '.claude', 'skills', name);
  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, 'SKILL.md'), `---\nname: ${name}\ndescription: Does ${name}.\n---\nDo it.\n`);
};

/** A factory of two repositories, `a` and `b`, and a tree whose home holds a skill. */
const world = () => {
  const home = scratch('wf-given-home-');
  const a = scratch('wf-given-a-');
  const b = scratch('wf-given-b-');
  const tree = scratch('wf-given-tree-');
  planted(a, 'repo-tips');
  planted(path.join(tree, 'home'), 'habit');
  const factory = {
    name: 'acme',
    tree,
    workflows: [],
    hires: {},
    schedules: {},
    volumes: [
      { path: a, name: 'a', readOnly: false },
      { path: b, name: 'b', readOnly: false },
    ],
  } satisfies Factory;
  return { home, a, b, factory };
};

test("a repository's skill set to every run is given to a run in another repository, and left offered in its own", () => {
  const { home, a, b, factory } = world();
  writeSkillList(home, 'acme', { 'repo-tips': { gets: 'every-run' } });
  const elsewhere = skillsOfRun(home, factory, b);
  assert.deepEqual([...elsewhere.given.keys()], ['repo-tips']);
  assert.deepEqual(elsewhere.skillsGiven, { 'repo-tips': 'repository' });
  assert.deepEqual(elsewhere.skillsOff, []);
  const own = skillsOfRun(home, factory, a);
  assert.deepEqual([...own.given.keys()], []);
  assert.deepEqual(own.skillsOff, []);
});

test('a skill of the home set to only where named is offered to no session, and it stays offered with no say', () => {
  const { home, a, factory } = world();
  assert.deepEqual(skillsOfRun(home, factory, a).skillsOff, []);
  writeSkillList(home, 'acme', { habit: { gets: 'named' } });
  assert.deepEqual(skillsOfRun(home, factory, a).skillsOff, ['habit']);
});

test("a repository's skill with no row is offered to its own runs only, and one set to only where named is withheld there", () => {
  const { home, a, b, factory } = world();
  assert.deepEqual(skillsOfRun(home, factory, a), { skillsOff: [], given: new Map(), skillsGiven: {} });
  assert.deepEqual(skillsOfRun(home, factory, b), { skillsOff: [], given: new Map(), skillsGiven: {} });
  writeSkillList(home, 'acme', { 'repo-tips': { gets: 'named' } });
  assert.deepEqual(skillsOfRun(home, factory, a).skillsOff, ['repo-tips']);
});
