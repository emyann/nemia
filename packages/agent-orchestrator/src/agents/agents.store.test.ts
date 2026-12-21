/**
 * `renderedSkillVersions` remembers a rendered skill's version by its path in the run's frozen folder, whose content never changes.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { renderedSkillVersions } from './agents.store.ts';
import { pluginOf } from './agents.ts';
import type { StepSpec } from '../workflow.ts';

const HOME = scratch('wf-rendered-versions-');

test('a rendered skill read once is answered again from memory, though its file is rewritten in place', () => {
  const hex = 'a'.repeat(64);
  const step = { name: 'work', agent: { name: 'worker', skills: ['x'] } } as unknown as StepSpec;
  const skill = path.join(HOME, 'frozen', hex, pluginOf('worker'), 'skills', 'x');
  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, 'SKILL.md'), 'one');
  const run = { agentFiles: { work: hex } };
  const first = renderedSkillVersions(HOME, run, step).get('x');
  assert.ok(first !== undefined);
  fs.writeFileSync(path.join(skill, 'SKILL.md'), 'two');
  assert.equal(renderedSkillVersions(HOME, run, step).get('x'), first);
});
