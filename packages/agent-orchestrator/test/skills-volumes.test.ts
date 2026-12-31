/**
 * A factory with two repositories, A and B, each holding a skill, and A declaring where its dependencies ship skills: the skills a run
 * on A is filed with are the home's, A's (its dependencies' among them) and those its step names, and none of B's; a step names B's
 * skill, or A's dependency's, from any run (`name@volume`); a name both repositories hold is refused unless the line says which; and
 * with no path declared, nothing under the dependencies' folder is listed.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { parseWorkflow } from '../src/workflow.ts';
import { filedConfig } from '../src/filed/filed.ts';
import { dependencyFilesOf } from '../src/agents/agents.store.ts';
import { startFoundAt } from '../src/frozen/frozen.store.ts';
import { workflowFilesDigest, type WorkflowFile } from '../src/frozen/files.store.ts';
import { frozenDir } from '../src/store-files/paths.store.ts';
import { dependencySkillsOf, skillsFor } from '../src/skills/read.store.ts';
import { WorkflowError } from '../src/step/step.ts';

const skill = (name: string) => `---\nname: ${name}\ndescription: Does ${name}.\n---\nBody.\n`;

/** A folder holding the skills `names`, at the paths `under` gives. */
function holding(root: string, under: (name: string) => string, names: readonly string[]) {
  for (const name of names) {
    fs.mkdirSync(path.join(root, under(name)), { recursive: true });
    fs.writeFileSync(path.join(root, under(name), 'SKILL.md'), skill(name));
  }
  return root;
}

const a = holding(scratch('wf-vol-a-'), (n) => path.join('.claude', 'skills', n), ['a-own', 'same']);
holding(a, (n) => path.join('deps', 'pkg', 'skills', n), ['dep-x']);
const b = holding(scratch('wf-vol-b-'), (n) => path.join('.claude', 'skills', n), ['b-own', 'same']);
const flow = scratch('wf-vol-flow-');
const volumes = [
  { name: 'a', path: a, dependencySkills: ['deps/*/skills/*'] },
  { name: 'b', path: b },
];
const step = parseWorkflow(
  'implement',
  '---\nkind: step\nplace: git\npermissionMode: dontAsk\nallowedTools: ["Edit(src/**)"]\n---\nBuild.\n',
);
const HOME = '/runs/r/home/abc';

/** The files of a plugin kept in the store's frozen folder under their digest, as the Frozen door keeps them; the hex. */
function placed(store: string, files: readonly WorkflowFile[]) {
  const hex = workflowFilesDigest(files);
  for (const file of files) {
    const to = path.join(frozenDir(store, hex), ...file.path.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, file.bytes);
  }
  return hex;
}

/** What a step of a run on `repo` is filed with, the other repository mounted read-only as the run mounts it. */
function offered(repo: string, other: string, mounted: ReadonlyArray<{ path: string; readOnly: boolean }>, declared: readonly string[]) {
  const store = scratch('wf-vol-store-');
  const run = { id: `r-${path.basename(repo)}` };
  const files = declared.length ? dependencyFilesOf(dependencySkillsOf(repo, 'a', declared)) : undefined;
  const dependencyFiles = files === undefined ? undefined : placed(store, files);
  const names = files === undefined ? undefined : [...new Set(files.flatMap((f) => /^skills\/([^/]+)\//.exec(f.path)?.[1] ?? []))].sort();
  const start = startFoundAt(store, { ...run, volumes: [], ...(dependencyFiles === undefined ? {} : { dependencyFiles }) }, repo).start;
  const home = { ...start, home: HOME, skills: { ...start.skills, [HOME]: ['home-skill'], [other]: ['must-not-show'] } };
  const config = filedConfig(
    step,
    [step],
    { gates: [], mounts: mounted },
    {
      model: undefined,
      budgetUsd: undefined,
      runArtifacts: '/runs/r/artifacts',
      inbox: '/inbox',
      own: { enabledSkills: [] as string[] },
      workspace: repo,
      start: home,
    },
  );
  return {
    enabled: config.enabledSkills,
    plugin: dependencyFiles === undefined ? undefined : frozenDir(store, dependencyFiles),
    names,
    config,
  };
}

describe('a factory of two repositories: the three layers a session is offered', () => {
  test("a run on A is offered the home's skills and A's, its dependencies' among them, and none of B's", () => {
    const { enabled, plugin, config } = offered(a, b, [{ path: b, readOnly: true }], volumes[0]?.dependencySkills ?? []);
    assert.ok(Array.isArray(enabled));
    for (const want of ['home-skill', 'a-own', 'same', 'nemia-dependencies:dep-x']) assert.ok(enabled.includes(want), want);
    for (const not of ['b-own', 'must-not-show']) assert.equal(enabled.includes(not), false, not);
    assert.deepEqual((config as unknown as { claude: { pluginDir: string[] } }).claude.pluginDir, [plugin]);
  });
  test('a run on B lists no dependency skill of A, and with no path declared nothing under the dependencies folder is listed', () => {
    const onB = offered(b, a, [{ path: a, readOnly: true }], []);
    assert.ok(Array.isArray(onB.enabled) && onB.enabled.includes('b-own'));
    assert.equal(
      onB.enabled.some((n) => n.includes('dep-x')),
      false,
    );
    assert.equal(onB.names, undefined);
    const undeclared = offered(a, b, [{ path: b, readOnly: true }], []);
    assert.ok(Array.isArray(undeclared.enabled));
    assert.equal(
      undeclared.enabled.some((n) => n.includes('dep-x')),
      false,
    );
  });
});

describe('a step names a skill of any volume: the lookup reads every volume of the factory', () => {
  const found = skillsFor(path.join(flow, 'dev'), { repo: b, volumes });
  test("a run on B finds A's skill, and A's dependency's, by the volume it names", () => {
    assert.equal(found.at.get('dep-x@a'), path.join(a, 'deps', 'pkg', 'skills', 'dep-x'));
    assert.equal(found.at.get('a-own'), path.join(a, '.claude', 'skills', 'a-own'));
  });
  test('the same name on both volumes is refused unless the line says which', () => {
    assert.ok(found.at.get('same') instanceof WorkflowError);
    assert.equal(found.at.get('same@b'), path.join(b, '.claude', 'skills', 'same'));
    assert.equal(found.at.get('same@a'), path.join(a, '.claude', 'skills', 'same'));
  });
});

test("the skills a factory gives a run are kept in the run's given folder, a plugin with each skill's files, beside the dependency plugin's", () => {
  const source = scratch('wf-given-source-');
  holding(source, (name) => name, ['given-skill']);
  const given = dependencyFilesOf(new Map(), new Map([['given-skill', path.join(source, 'given-skill')]]));
  const paths = (given ?? []).map((f) => f.path);
  assert.ok(
    paths.some((p) => p.startsWith('given/.claude-plugin/')),
    'the given folder is a plugin with its manifest',
  );
  assert.ok(paths.includes('given/skills/given-skill/SKILL.md'), "the skill's files are under the given plugin");
  assert.ok(!paths.some((p) => p.startsWith('skills/')), 'no dependency plugin where the run has no dependency skills');
  assert.equal(dependencyFilesOf(new Map(), new Map()), undefined, 'nothing to keep where nothing is given');
});
