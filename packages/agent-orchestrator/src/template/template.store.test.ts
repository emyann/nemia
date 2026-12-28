/**
 * A template's folder on disk, beyond the round trip of `test/template-trip.test.ts`: three tables, what `nemia template export`
 * writes from a repository and a factory, each draft passing `nemia template lint`; what export, pack, unpack and lint refuse, each
 * writing nothing; and each problem of a folder at its file and line. The system's own `tar` and a named pipe, which start a real
 * process, are `test/template-tar.boundary.test.ts`. On a store of its own at `ROOT`, given as `ENV`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { parse } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from '../../test/placed.ts';
import { heldUnasked } from '../../test/unasked.ts';
import { rawTar } from '../../test/tar.ts';
import { plantStepOutput, STEP_OUTPUT_SCHEMA, teamCopy } from '../../test/team.ts';
import { anAgent } from '../../test/agent-walks.ts';
import { Cause, Effect, Exit } from 'effect';
import type { StoreRoot as Root } from '../config/root.store.ts';
import { packArchive } from '../archive/archive.ts';
import { workflowDescription } from '../folder/folder.store.ts';
import { readFrontmatter } from '../frontmatter/frontmatter.ts';
import { splitFrontmatter } from '../step/step.ts';
import { checkedTree, openedTree, packageSkillNames, problemLine } from './template.store.ts';
import { renderFactory } from '../factory/applied/index.ts';
import { TemplateDoor } from './door/templates.store.ts';
import { TemplateSource } from './door/templates.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { addFactoryAt, attachWorkflowAt, factoryText, hireAgentAt, plantFactory } from '../../testing.ts';
import { factoryKey } from '../factory/door/index.ts';
import { writeRules } from '../factory/rules/rules.store.ts';
import { followed } from '../../test/factory-planted.ts';
import { main } from '../cli/main.ts';
import { engineOf } from '../runtime-client.ts';
import { exportedTemplate, packedTemplate, unpackedTemplate } from './template.verb.ts';
import { exportedWithFactory } from '../../test/templated.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { agentDoorMemory } from '../agents/agent-memory.store.ts';
import { AgentName } from '../agents/agents.model.ts';
import type { Env } from '../config/config.store.ts';
import { refusedFor } from '../../test/assessed.ts';

const ROOT = scratch('wf-template-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const engine = eachTest(testEngine);
heldUnasked(engine);

/** `program` run at the store's root, as the CLI runs a verb's: what it answers, or the refusal it failed with, thrown. */
function run<A>(program: Effect.Effect<A, unknown, Root>) {
  const exit = Effect.runSyncExit(Effect.provideService(program, StoreRoot, ROOT));
  if (Exit.isSuccess(exit)) return exit.value;
  throw Cause.squash(exit.cause);
}

/** `nemia template export`'s program, `factory` the name `--factory` gives. */
const exportTemplate = (ask: { dir: string; from: string; factory?: string }) => run(exportedWithFactory(ask.dir, ask.from, ask.factory));

/** `nemia template pack`'s program. */
const packTemplate = (ask: { dir: string; out?: string; cwd: string }) => run(packedTemplate(ask.dir, ask.out, ask.cwd));

/** `nemia template unpack`'s program. */
const unpackTemplate = (ask: { archive: string; dir: string }) => run(unpackedTemplate(ask.archive, ask.dir));

/** The template at `source`, a folder or an archive, read through the Template door. */
const readTemplate = (source: string) =>
  run(
    Effect.gen(function* () {
      return yield* (yield* TemplateDoor).templates.read(TemplateSource.read(path.resolve(source)));
    }),
  );

/** Every problem of the template at `source`, as `nemia template lint` finds them. */
const checkTemplateAt = (source: string) => checkedTree(readTemplate(source), packageSkillNames()).problems;

/** Refused by kind, exit 2, with exactly these `details`: what a client reads, in none of the message's words. */
const refusedDetails =
  (tag: 'NotFound' | 'Conflict' | 'Invalid', details: unknown) =>
  (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
    assert.deepEqual([err._tag, err.exitCode, err.details], [tag, 2, details]);
    return true;
  };

/** A repository holding the tests' team as its `workflows/`: `dev`, its agents and skills. */
function repoWithTeam() {
  const repo = scratch('wf-template-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  return repo;
}

/** A folder to export into, not there yet. */
const target = (name = 'team') => path.join(scratch('wf-template-out-'), name);

/** The document at `file` of the folder `dir`, read back. */
const readBack = (dir: string, file: string) => parse(fs.readFileSync(path.join(dir, file), 'utf8'));

/** The keys of the step `step` of the workflow `workflow` exported to `dir`, as the frontmatter of its file reads. */
const stepKeys = (dir: string, workflow: string, step: string) => {
  const file = `workflows/${workflow}/${step}.md`;
  const { block } = splitFrontmatter(file, fs.readFileSync(path.join(dir, file), 'utf8'));
  return Object.fromEntries(readFrontmatter(file, block ?? '').entries.map(({ key, value }) => [key, value]));
};

/** A repository holding the tests' team, its step `implement` given the skill `x`, a link of `.claude/skills/` to the folder `to`. */
function repoGivenLinked(to: (repo: string) => string) {
  const repo = repoWithTeam();
  fs.mkdirSync(path.join(repo, 'skills', 'x'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'skills', 'x', 'SKILL.md'), '---\ndescription: Linked.\n---\nDo it.\n');
  fs.writeFileSync(path.join(repo, 'skills', 'x', 'notes.md'), 'Notes.\n');
  fs.mkdirSync(path.join(repo, '.claude', 'skills'), { recursive: true });
  fs.symlinkSync(to(repo), path.join(repo, '.claude', 'skills', 'x'));
  const implement = path.join(repo, 'workflows', 'dev', 'implement.md');
  fs.writeFileSync(implement, fs.readFileSync(implement, 'utf8').replace('agent: implementer\n', 'agent: implementer\nskills: x\n'));
  return repo;
}

/** A repository holding the tests' team, its step `implement` given the nested skill `app:y`, which the repository holds when `held`. */
function repoGivenNested(held = true) {
  const repo = repoWithTeam();
  if (held) {
    fs.mkdirSync(path.join(repo, 'app', '.claude', 'skills', 'y'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'app', '.claude', 'skills', 'y', 'SKILL.md'), '---\ndescription: Nested.\n---\nDo it.\n');
  }
  const implement = path.join(repo, 'workflows', 'dev', 'implement.md');
  fs.writeFileSync(implement, fs.readFileSync(implement, 'utf8').replace('agent: implementer\n', 'agent: implementer\nskills: app:y\n'));
  return repo;
}

/** A repository holding the team and a second workflow, `solo`, whose one step names no agent; and a factory on it attaching `solo`. */
function factoryOnTeam(name: string) {
  const repo = repoWithTeam();
  fs.mkdirSync(path.join(repo, 'workflows', 'solo'));
  fs.writeFileSync(path.join(repo, 'workflows', 'solo', 'WORKFLOW.md'), '---\ndescription: Do the work.\n---\n');
  fs.writeFileSync(path.join(repo, 'workflows', 'solo', 'work.md'), '---\nkind: step\nplace: git\n---\nDo the work.\n');
  addFactoryAt(ROOT, { name, volumes: [repo].map((r) => `${r}:rw`) });
  attachWorkflowAt(ROOT, { factory: name, workflow: 'solo' });
  hireAgentAt(ROOT, { factory: name, agent: 'implementer', step: 'solo/work' });
  return repo;
}

/** The tests' team exported to a folder named `team`, with a script of mode 0755 and a file of all 256 bytes. */
function exported() {
  const dir = target();
  const repo = repoWithTeam();
  fs.writeFileSync(path.join(repo, 'workflows', 'skills', 'review-a-change', 'look.sh'), '#!/bin/sh\n', { mode: 0o755 });
  fs.writeFileSync(
    path.join(repo, 'workflows', 'skills', 'review-a-change', 'data.bin'),
    Uint8Array.from({ length: 256 }, (_, i) => i),
  );
  exportTemplate({ dir, from: repo });
  return dir;
}

describe('what export writes from a repository and a factory, read back as it was written, each draft passing its check', () => {
  test("an export whose workflow names an agent only the Agent door's memory holds writes that agent into the tree", () => {
    const repo = scratch('wf-template-repo-');
    fs.mkdirSync(path.join(repo, 'workflows', 'solo'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'workflows', 'solo', 'WORKFLOW.md'), '---\ndescription: Do the work.\n---\n');
    fs.writeFileSync(path.join(repo, 'workflows', 'solo', 'work.md'), '---\nkind: step\nplace: git\nagent: scribe\n---\nDo the work.\n');
    const agents = path.join(repo, 'workflows', 'agents');
    const dir = target();
    run(
      Effect.gen(function* () {
        yield* (yield* AgentDoor).agents.write(AgentName.read('scribe'), anAgent('scribe'), undefined, { dir: agents, anywhere: true });
        return yield* exportedTemplate(dir, repo, undefined);
      }).pipe(Effect.provide(agentDoorMemory())),
    );
    assert.equal(fs.existsSync(path.join(agents, 'scribe.md')), false, 'the agent is on no disk');
    assert.equal(fs.existsSync(path.join(dir, 'agents', 'scribe', 'agent.yaml')), true);
    assert.deepEqual(checkTemplateAt(dir), []);
  });
  test('an export carries the real files of a skill linked inside the repository, and writes no link', () => {
    const repo = repoGivenLinked(() => '../../skills/x');
    const dir = target();
    const { from } = exportTemplate({ dir, from: repo });
    assert.equal(new Map(from.map(({ part, from: at }) => [part, at])).get('skills/x/'), path.join(repo, '.claude', 'skills', 'x'));
    assert.equal(fs.lstatSync(path.join(dir, 'skills', 'x')).isDirectory(), true);
    assert.equal(fs.lstatSync(path.join(dir, 'skills', 'x', 'SKILL.md')).isFile(), true);
    assert.equal(fs.readFileSync(path.join(dir, 'skills', 'x', 'SKILL.md'), 'utf8'), '---\ndescription: Linked.\n---\nDo it.\n');
    assert.equal(fs.readFileSync(path.join(dir, 'skills', 'x', 'notes.md'), 'utf8'), 'Notes.\n');
    const links = (fs.readdirSync(dir, { recursive: true }) as string[]).filter((entry) =>
      fs.lstatSync(path.join(dir, entry)).isSymbolicLink(),
    );
    assert.deepEqual(links, []);
    assert.deepEqual(checkTemplateAt(dir), []);
  });
  test('an export names a skill named with its folder and never carries it: left out and said, its step keeps the name, and the check passes', () => {
    const repo = repoGivenNested();
    const dir = target();
    const { from } = exportTemplate({ dir, from: repo });
    assert.equal(
      new Map(from.map(({ part, from: at }) => [part, at])).get('app:y'),
      `left out: a skill of the repository's folder, named and not carried, read from ${path.join(repo, 'app', '.claude', 'skills', 'y')}`,
    );
    const carried = (fs.readdirSync(dir, { recursive: true }) as string[]).filter((entry) => /(^|\/)(y|app|app:y)(\/|$)/.test(entry));
    assert.deepEqual(carried, []);
    assert.equal(stepKeys(dir, 'dev', 'implement').skills, 'app:y');
    assert.deepEqual(checkTemplateAt(dir), []);
  });
  test('what export writes reads back as it was written, a long line whole, and a step with no fence of its own writes no overrides fence', () => {
    const repo = repoWithTeam();
    const long = `npm test && ${Array.from({ length: 12 }, (_, i) => `node "scripts/check-${i}.ts" --mode: 'strict' # ${i}`).join(' && ')}`;
    const ship = path.join(repo, 'workflows', 'dev', 'ship.md');
    fs.writeFileSync(ship, fs.readFileSync(ship, 'utf8').replace(/^gate: true$/m, `gate: true\ncheck: ${JSON.stringify(long)}`));
    const review = path.join(repo, 'workflows', 'dev', 'review.md');
    fs.writeFileSync(
      review,
      fs.readFileSync(review, 'utf8').replace('budget: 20', 'budget: 20\neffort: low\nskills: review-a-change\nmcp: docs'),
    );
    const dir = target();
    exportTemplate({ dir, from: repo });
    assert.deepEqual(checkTemplateAt(dir), []);
    assert.equal(
      fs.readFileSync(path.join(dir, 'workflows/dev/ship.md'), 'utf8'),
      fs.readFileSync(ship, 'utf8').replace(/^agent: .*\n/m, ''),
    );
    assert.deepEqual(
      stepKeys(dir, 'dev', 'ship'),
      { kind: 'step', after: 'review', place: 'git', gate: 'true', check: long },
      'a gated step file is exported with its place, its gate and its check',
    );
    assert.equal(
      Object.hasOwn(stepKeys(dir, 'dev', 'implement'), 'claude'),
      false,
      'a step with no harness key of its own writes no block',
    );
    assert.deepEqual(stepKeys(dir, 'dev', 'review'), {
      kind: 'step',
      after: 'implement',
      place: 'git',
      budget: '20',
      loop: 'implement',
      rounds: '3',
      effort: 'low',
      skills: 'review-a-change',
      mcp: 'docs',
    });
  });
  test("a step's reads: and tally: are written as lists, and the check passes", () => {
    const repo = repoWithTeam();
    const review = path.join(repo, 'workflows', 'dev', 'review.md');
    fs.writeFileSync(review, fs.readFileSync(review, 'utf8').replace('budget: 20', 'budget: 20\nreads: inbox\ntally: findings'));
    const dir = target();
    exportTemplate({ dir, from: repo });
    assert.deepEqual(checkTemplateAt(dir), []);
    const step = stepKeys(dir, 'dev', 'review');
    assert.deepEqual([step.reads, step.tally], ['inbox', 'findings']);
  });
  const routedRepo = (route: string) => {
    const repo = repoWithTeam();
    const dev = path.join(repo, 'workflows', 'dev');
    fs.writeFileSync(
      path.join(dev, 'triage.md'),
      `---\nkind: condition\nafter: implement\nroutes: { web: to-build, docs: end }\nroute: ${route}\n---\nPick one.\n`,
    );
    fs.writeFileSync(path.join(dev, 'to-build.md'), '---\nkind: workflow\nafter: triage\nworkflow: build\n---\nFile it.\n');
    return repo;
  };
  test("a condition's routes: and route:, and a workflow node's workflow:, have their places", () => {
    const dir = target();
    exportTemplate({ dir, from: routedRepo('judge') });
    assert.deepEqual(checkTemplateAt(dir), []);
    const { routes, route } = stepKeys(dir, 'dev', 'triage');
    assert.deepEqual({ routes, route }, { routes: { web: 'to-build', docs: 'end' }, route: 'judge' });
    const { kind, workflow } = stepKeys(dir, 'dev', 'to-build');
    assert.deepEqual({ kind, workflow }, { kind: 'workflow', workflow: 'build' });
  });
  test("a condition's table route: is written as its map", () => {
    const dir = target();
    exportTemplate({ dir, from: routedRepo('{ from: implement.surface, table: { web: web, docs: docs } }') });
    assert.deepEqual(stepKeys(dir, 'dev', 'triage').route, { from: 'implement.surface', table: { web: 'web', docs: 'docs' } });
  });
  test("a step's own output: is carried as it is written, its schema beside it", () => {
    const repo = repoWithTeam();
    plantStepOutput(path.join(repo, 'workflows'));
    const dir = target();
    exportTemplate({ dir, from: repo });
    assert.equal(stepKeys(dir, 'dev', 'implement').output, 'implement.schema.json');
    assert.equal(fs.readFileSync(path.join(dir, 'workflows/dev/implement.schema.json'), 'utf8'), STEP_OUTPUT_SCHEMA);
    assert.deepEqual(checkTemplateAt(dir), []);
  });
  test("a workflow's page and its files that are no .md or .yaml are carried with their modes, and so is a skill's", () => {
    const repo = repoWithTeam();
    const script = path.join(repo, 'workflows', 'dev', 'tools', 'gate.sh');
    fs.mkdirSync(path.dirname(script));
    fs.writeFileSync(script, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const helper = path.join(repo, 'workflows', 'skills', 'review-a-change', 'look.sh');
    fs.writeFileSync(helper, '#!/bin/sh\n', { mode: 0o750 });
    const dir = target();
    exportTemplate({ dir, from: repo });
    assert.deepEqual(checkTemplateAt(dir), []);
    assert.equal(fs.statSync(path.join(dir, 'workflows/dev/tools/gate.sh')).mode & 0o777, 0o755);
    assert.equal(fs.statSync(path.join(dir, 'skills/review-a-change/look.sh')).mode & 0o777, 0o750);
    assert.equal(
      fs.readFileSync(path.join(dir, 'workflows/dev/WORKFLOW.md'), 'utf8'),
      fs.readFileSync(path.join(repo, 'workflows/dev/WORKFLOW.md'), 'utf8'),
    );
    assert.equal(
      workflowDescription(path.join(dir, 'workflows/dev')),
      workflowDescription(path.join(repo, 'workflows/dev')),
      'the page is copied whole',
    );
  });
  test("with --factory, the draft holds that factory's attached workflows only, its hires, its revisions policy and its instruction", () => {
    const repo = factoryOnTeam('crew');
    followed(ROOT, 'crew', 'follow');
    fs.writeFileSync(path.join(repo, 'NEMIA.md'), 'Run the crew.\n');
    const dir = target();
    const { from } = exportTemplate({ dir, from: repo, factory: 'crew' });
    assert.deepEqual(checkTemplateAt(dir), []);
    assert.deepEqual(fs.readdirSync(path.join(dir, 'workflows')), ['solo']);
    assert.deepEqual(readBack(dir, 'nemia.yaml').spec, { version: '0.1.0', hires: { 'solo/work': 'implementer' }, revisions: 'follow' });
    assert.equal(fs.readFileSync(path.join(dir, 'NEMIA.md'), 'utf8'), 'Run the crew.\n');
    const said = new Map(from.map(({ part, from: at }) => [part, at]));
    assert.equal(said.get('NEMIA.md'), path.join(repo, 'NEMIA.md'));
    assert.equal(said.get('nemia.yaml hires solo/work: implementer'), `${factoryKey('crew')}, its hire`);
    assert.equal(said.get('agents/reviewer/'), undefined, 'an agent only an unattached workflow names is left out');
  });
  test("with --factory, the draft holds the factory's rules as RULES.md, read from the store; none where it has none, and rules that do not read refuse it", () => {
    const repo = factoryOnTeam('ruled');
    const none = target();
    exportTemplate({ dir: none, from: repo, factory: 'ruled' });
    assert.equal(fs.existsSync(path.join(none, 'RULES.md')), false, 'a factory with no rules writes none');
    const kept = writeRules(ROOT, { name: 'ruled' }, 'Never push on a Friday.');
    const dir = target();
    const { from } = exportTemplate({ dir, from: repo, factory: 'ruled' });
    assert.deepEqual(checkTemplateAt(dir), []);
    assert.equal(fs.readFileSync(path.join(dir, 'RULES.md'), 'utf8'), 'Never push on a Friday.\n');
    assert.equal(new Map(from.map(({ part, from: at }) => [part, at])).get('RULES.md'), kept);
    assert.equal(kept, path.join(ROOT, 'factories', 'ruled', 'RULES.md'));
    fs.writeFileSync(kept, '---\nmodel: opus\n---\nBe kind.\n');
    const refused = target();
    assert.throws(
      () => exportTemplate({ dir: refused, from: repo, factory: 'ruled' }),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'team', field: 'rules' }),
    );
    assert.equal(fs.existsSync(refused), false);
  });
});

describe('what export, pack, unpack and lint refuse, by kind and exit 2, each writing nothing', () => {
  test('REFUSED: an export of a workflow given a skill whose link leaves the repository, by name, nothing written', () => {
    const outside = scratch('wf-template-outside-');
    fs.writeFileSync(path.join(outside, 'SKILL.md'), '---\ndescription: Outside.\n---\nSecret.\n');
    const repo = repoGivenLinked(() => outside);
    const dir = target();
    assert.throws(
      () => exportTemplate({ dir, from: repo }),
      refusedFor('Invalid', 'LinkLeaves', {
        kind: 'Template',
        name: 'team',
        field: `files[${path.join(repo, 'workflows', 'dev', 'implement.md')}].skills`,
      }),
    );
    assert.equal(fs.existsSync(dir), false);
  });
  test('REFUSED: an export of a workflow given a skill named with its folder that the repository lacks, by name, nothing written', () => {
    const repo = repoGivenNested(false);
    const dir = target();
    assert.throws(
      () => exportTemplate({ dir, from: repo }),
      refusedFor('Invalid', 'FieldValueNotFound', {
        kind: 'Template',
        name: 'team',
        field: `files[${path.join(repo, 'workflows', 'dev', 'implement.md')}].skills`,
      }),
    );
    assert.equal(fs.existsSync(dir), false);
  });
  test('a key a template has no place for is refused by name, and nothing is written', () => {
    const repo = repoWithTeam();
    const review = path.join(repo, 'workflows', 'dev', 'review.md');
    fs.writeFileSync(review, fs.readFileSync(review, 'utf8').replace('budget: 20', 'budget: 20\nremote: true\nslot: night'));
    const dir = target();
    assert.throws(
      () => exportTemplate({ dir, from: repo }),
      refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Template', name: 'team', field: `files[${review}].remote` }),
    );
    assert.equal(fs.existsSync(dir), false);
    assert.deepEqual(fs.readdirSync(path.dirname(dir)), [], 'no staging folder is left beside it');
  });
  test("an agent's harness prompt and remote have no place in a template, each refused at the agent's file, and nothing is written", () => {
    const repo = repoWithTeam();
    const reviewer = path.join(repo, 'workflows', 'agents', 'reviewer.md');
    const written = fs.readFileSync(reviewer, 'utf8').replace('harness: claude', 'harness: claude\nharnessPrompt: replace\nremote: true');
    fs.writeFileSync(reviewer, written);
    const dir = target();
    assert.throws(
      () => exportTemplate({ dir, from: repo }),
      refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Template', name: 'team', field: `files[${reviewer}].remote` }),
    );
    assert.equal(fs.existsSync(dir), false);
  });
  test('with --factory: a workflow it attaches that the repository lacks, a step hired and filled by its own agent:, and another repository', () => {
    const repo = factoryOnTeam('gaps');
    attachWorkflowAt(ROOT, { factory: 'gaps', workflow: 'ghost' });
    const record = JSON.parse(factoryText(ROOT, 'gaps') ?? '');
    plantFactory(
      ROOT,
      'gaps',
      JSON.stringify({ ...record, workflows: [...record.workflows, 'dev'], hires: { ...record.hires, 'dev/review': 'shipper' } }),
    );
    const dir = target();
    assert.throws(
      () => exportTemplate({ dir, from: repo, factory: 'gaps' }),
      (err: Parameters<ReturnType<typeof refusedFor>>[0]) => {
        assert.deepEqual(
          err.details?.causes?.map(({ reason, field }) => [reason, field]),
          [
            ['FieldValueNotFound', 'workflows[ghost]'],
            ['FieldValueDuplicate', `files[${path.join(repo, 'workflows', 'dev', 'review.md')}].agent`],
          ],
        );
        return refusedFor('Invalid', 'FieldValueNotFound', { kind: 'Template', name: 'team' })(err);
      },
    );
    assert.equal(fs.existsSync(dir), false);
    assert.throws(
      () => exportTemplate({ dir, from: repoWithTeam(), factory: 'gaps' }),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Factory', name: 'gaps', field: 'from' }),
    );
    assert.equal(fs.existsSync(dir), false);
  });
  test('lint refuses a folder that does not pass, with every problem at its line', async () => {
    const dir = target();
    exportTemplate({ dir, from: repoWithTeam() });
    fs.writeFileSync(path.join(dir, 'nemia.yaml'), fs.readFileSync(path.join(dir, 'nemia.yaml'), 'utf8').replace('v1alpha1', 'v2'));
    await assert.rejects(
      main(['template', 'lint', dir], engineOf(engine().layer), undefined, undefined, ENV),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'team', field: 'files[nemia.yaml]', line: 1 }),
    );
  });
  test('pack refuses a folder that does not pass, at its line, and a file that is no folder, and writes nothing', () => {
    const dir = exported();
    const cwd = scratch('wf-template-pack-');
    const manifest = path.join(dir, 'nemia.yaml');
    const text = fs.readFileSync(manifest, 'utf8');
    fs.writeFileSync(manifest, text.replace('v1alpha1', 'v2'));
    assert.throws(
      () => packTemplate({ dir, cwd }),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: path.basename(dir), field: 'files[nemia.yaml]', line: 1 }),
    );
    assert.deepEqual(fs.readdirSync(cwd), []);
    fs.writeFileSync(path.join(cwd, 'mine.tgz'), 'mine');
    assert.throws(
      () => packTemplate({ dir: path.join(cwd, 'mine.tgz'), cwd }),
      refusedDetails('NotFound', {
        kind: 'Template',
        name: 'mine.tgz',
        causes: [{ reason: 'FieldValueNotFound', field: 'dir' }],
      }),
    );
  });
  test('pack refuses a version that names no file where --out names none, and writes nothing in its folder or outside it', () => {
    const dir = exported();
    const manifest = path.join(dir, 'nemia.yaml');
    const text = fs.readFileSync(manifest, 'utf8');
    const outer = scratch('wf-template-outer-');
    const cwd = path.join(outer, 'a', 'b');
    fs.mkdirSync(cwd, { recursive: true });
    for (const version of ['1/../../x', '1.0/x', '..', '1\\x']) {
      fs.writeFileSync(manifest, text.replace(/version: .*/, `version: ${JSON.stringify(version)}`));
      assert.deepEqual(checkTemplateAt(dir), [], `${version} passes the check`);
      assert.throws(
        () => packTemplate({ dir, cwd }),
        refusedDetails('Invalid', {
          kind: 'Template',
          name: path.basename(dir),
          causes: [{ reason: 'FieldValueInvalid', field: 'version' }],
        }),
        version,
      );
      assert.deepEqual(fs.readdirSync(cwd), [], version);
      assert.deepEqual(fs.readdirSync(outer), ['a'], version);
      assert.deepEqual(fs.readdirSync(path.join(outer, 'a')), ['b'], version);
    }
    assert.equal(packTemplate({ dir, out: 'named.tgz', cwd }).out, path.join(cwd, 'named.tgz'), '--out names it whatever the version');
  });
  test('unpack refuses an archive that is no file, and writes nothing', () => {
    const beside = scratch('wf-template-unpack-');
    assert.throws(
      () => unpackTemplate({ archive: path.join(beside, 'none.tgz'), dir: beside }),
      refusedDetails('NotFound', { kind: 'Template', causes: [{ reason: 'FieldValueNotFound', field: 'archive' }] }),
    );
    assert.deepEqual(fs.readdirSync(beside), []);
  });
  test('unpack refuses an archive whose entry climbs out of its folder, and writes nothing at all', () => {
    const archive = path.join(scratch('wf-template-evil-'), 'evil.tgz');
    fs.writeFileSync(
      archive,
      gzipSync(
        rawTar([
          { name: 'team/nemia.yaml', body: 'a' },
          { name: 'team/../escape', body: 'pwned' },
          { name: 'team/x', body: 'b' },
        ]),
      ),
    );
    const parent = scratch('wf-template-unpack-');
    assert.throws(
      () => unpackTemplate({ archive, dir: parent }),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'team', field: 'files[team/../escape]' }),
    );
    assert.deepEqual(fs.readdirSync(parent), [], 'no escape, no team, no staged folder');
    assert.equal(fs.existsSync(path.join(path.dirname(parent), 'escape')), false);
  });
  test('check reads an archive as the folder it holds, every problem at its line; and refuses what is neither folder nor file', async () => {
    const dir = exported();
    const manifest = path.join(dir, 'nemia.yaml');
    fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('v1alpha1', 'v2'));
    const { files } = readTemplate(dir);
    const archive = path.join(scratch('wf-template-pack-'), 'bad.tgz');
    fs.writeFileSync(archive, packArchive('team', files).archive);
    await assert.rejects(
      main(['template', 'lint', archive], engineOf(engine().layer), undefined, undefined, ENV),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Template', name: 'team', field: 'files[nemia.yaml]', line: 1 }),
    );
    await assert.rejects(
      main(['template', 'lint', path.join(dir, 'none')], engineOf(engine().layer), undefined, undefined, ENV),
      refusedFor('NotFound', 'FieldValueNotFound', { kind: 'Template', name: 'none', field: 'source' }),
    );
  });
});

describe('each problem of a folder stands at its file and line, every one at once, sorted by file then line', () => {
  test('a problem of a folder stands at its file and line, every one at once, sorted by file then line', () => {
    const dir = target();
    exportTemplate({ dir, from: repoWithTeam() });
    const agent = path.join(dir, 'agents', 'reviewer', 'agent.yaml');
    const lines = fs.readFileSync(agent, 'utf8').split('\n');
    const effort = lines.findIndex((line) => line.trim() === 'effort: high');
    lines[effort] = lines[effort].replace('high', 'extreme');
    const skill = lines.findIndex((line) => line.trim() === '- ask-for-another-round');
    lines[skill] = lines[skill].replace('ask-for-another-round', 'no-such-skill');
    fs.writeFileSync(agent, lines.join('\n'));
    fs.writeFileSync(
      path.join(dir, 'skills', 'review-a-change', 'skill.yaml'),
      'apiVersion: nemia.dev/v1alpha1\nkind: Skill\napiVersion: again\n',
    );
    fs.writeFileSync(path.join(dir, 'workflows', 'dev', 'notes.yaml'), 'a: 1\n');
    const problems = checkTemplateAt(dir);
    assert.deepEqual(
      problems.map((p) => [p.file, p.line]),
      [
        ['agents/reviewer/agent.yaml', skill + 1],
        ['agents/reviewer/agent.yaml', effort + 1],
        ['skills/review-a-change/skill.yaml', 3],
        ['workflows/dev/notes.yaml', undefined],
      ],
    );
    assert.ok(skill < effort, 'the skill stands above the effort, so the order is the lines and not the checks');
    assert.match(problems[0].message, /skill no-such-skill is not in skills/);
    assert.match(problemLine(problems[1]), new RegExp(`^agents/reviewer/agent\\.yaml:${effort + 1}:\\d+: .*no effort`));
    assert.match(problems[2].message, /does not parse/);
    assert.match(problems[3].message, /outside the template's layout/);
  });
  test("an undeclared ${{ settings.<name> }} stands at its line, in a step file's frontmatter and in RULES.md", () => {
    const dir = target();
    exportTemplate({ dir, from: repoWithTeam() });
    const workflow = path.join(dir, 'workflows', 'dev', 'ship.md');
    const lines = fs
      .readFileSync(workflow, 'utf8')
      .replace(/^gate: true$/m, 'gate: true\ncheck: go --check ${{ settings.nope }}')
      .split('\n');
    const check = lines.findIndex((line) => line.trim().startsWith('check: '));
    fs.writeFileSync(workflow, lines.join('\n'));
    fs.writeFileSync(path.join(dir, 'RULES.md'), 'A card says what it is.\nIts areas:  ${{settings.nope}}.\n');
    const problems = checkTemplateAt(dir);
    assert.deepEqual(
      problems.map((p) => [p.file, p.line, p.col]),
      [
        ['RULES.md', 2, 13],
        ['workflows/dev/ship.md', check + 1, lines[check].indexOf('${{') + 1],
      ],
    );
    assert.ok(
      problems.every((p) => p.message.includes('nope')),
      problems.map(problemLine).join('\n'),
    );
  });
  test('a link in a folder is refused by name, and so is a file of two documents, at the second', () => {
    const dir = target();
    exportTemplate({ dir, from: repoWithTeam() });
    fs.symlinkSync(path.join(dir, 'nemia.yaml'), path.join(dir, 'workflows', 'dev', 'linked.sh'));
    const agent = path.join(dir, 'agents', 'reviewer', 'agent.yaml');
    const text = fs.readFileSync(agent, 'utf8');
    fs.writeFileSync(agent, `${text}---\nkind: Agent\n`);
    const problems = checkTemplateAt(dir);
    assert.deepEqual(
      problems.map((p) => [p.file, p.line]),
      [
        ['agents/reviewer/agent.yaml', text.split('\n').length],
        ['workflows/dev/linked.sh', undefined],
      ],
    );
    assert.match(problems[0].message, /a second document/);
    assert.match(problems[1].message, /is a link/);
  });
});

/** Every file under `dir`, by its path, with its mode and bytes. */
const treeOf = (dir: string) =>
  Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((entry) => fs.statSync(path.join(dir, entry)).isFile())
      .sort()
      .map((entry) => [
        entry,
        { mode: fs.statSync(path.join(dir, entry)).mode & 0o777, text: fs.readFileSync(path.join(dir, entry), 'utf8') },
      ]),
  );

/** A repository whose one workflow `w` is a folder in a factory's format: a page, two steps, a schema and a script of mode 0755. */
function repoWithFolder() {
  const repo = scratch('wf-template-folder-');
  const w = path.join(repo, 'workflows', 'w');
  fs.mkdirSync(w, { recursive: true });
  fs.writeFileSync(path.join(w, 'WORKFLOW.md'), '---\ndescription: Does a thing.\n---\nA page.\n');
  fs.writeFileSync(path.join(w, 'a.md'), '---\nkind: step\nplace: git\nbudget: 4\noutput: a.schema.json\n---\nDo it.\n');
  fs.writeFileSync(path.join(w, 'b.md'), '---\nkind: command\nafter: a\nrun: echo hi\n---\n\n');
  fs.writeFileSync(path.join(w, 'a.schema.json'), '{ "type": "object" }\n');
  fs.writeFileSync(path.join(w, 'tool.sh'), '#!/bin/sh\n', { mode: 0o755 });
  return repo;
}

describe("a template's workflow is a factory's folder: export copies it, render copies it back", () => {
  const roundTrip = (repo: string) => {
    const first = target();
    exportTemplate({ dir: first, from: repo });
    const held = treeOf(first);
    assert.deepEqual(
      Object.keys(held).filter((file) => file.endsWith('workflow.yaml')),
      [],
    );
    const read = openedTree(first, checkedTree(readTemplate(first), packageSkillNames()));
    const out = renderFactory(read, {}, []);
    assert.deepEqual(out.refusals, []);
    const tree = scratch('wf-template-rendered-');
    for (const file of out.files) {
      fs.mkdirSync(path.dirname(path.join(tree, file.path)), { recursive: true });
      fs.writeFileSync(path.join(tree, file.path), file.text);
    }
    for (const copy of out.copies) {
      fs.mkdirSync(path.dirname(path.join(tree, copy.path)), { recursive: true });
      fs.cpSync(path.join(first, copy.from), path.join(tree, copy.path));
    }
    const second = path.join(scratch('wf-template-again-'), 'team');
    exportTemplate({ dir: second, from: tree });
    return { held, again: treeOf(second), hires: out.wiring.hires };
  };

  test('a template rendered into a factory, then exported, comes back byte for byte, and holds no workflow.yaml', () => {
    const { held, again } = roundTrip(repoWithFolder());
    assert.deepEqual(again, held);
  });

  test("the tests' team: its workflow folders and its hires come back as they were, the hires through the render's wiring", () => {
    const { held, again, hires } = roundTrip(repoWithTeam());
    const workflowsOf = (tree: ReturnType<typeof treeOf>) =>
      Object.fromEntries(Object.entries(tree).filter(([file]) => file.startsWith('workflows/')));
    assert.deepEqual(workflowsOf(again), workflowsOf(held));
    const hiresOf = (tree: ReturnType<typeof treeOf>) => (parse(tree['nemia.yaml']?.text ?? '') as { spec: { hires: object } }).spec.hires;
    assert.deepEqual(hires, hiresOf(held));
    assert.notDeepEqual(hires, {});
  });

  test("a step file's agent: line is taken out of the exported file and becomes the manifest's hire, every other line kept", () => {
    const repo = repoWithFolder();
    const w = path.join(repo, 'workflows', 'w');
    fs.mkdirSync(path.join(repo, 'workflows', 'agents'));
    fs.writeFileSync(path.join(repo, 'workflows', 'agents', 'critic.md'), '---\nrole: Critic\ndescription: Reads.\n---\nCriticise.\n');
    fs.writeFileSync(path.join(w, 'a.md'), '---\nkind: step\nplace: git\nagent: critic\n# kept\nbudget: 4\n---\nDo it.\n');
    const dir = target();
    exportTemplate({ dir, from: repo });
    assert.equal(
      fs.readFileSync(path.join(dir, 'workflows/w/a.md'), 'utf8'),
      '---\nkind: step\nplace: git\n# kept\nbudget: 4\n---\nDo it.\n',
    );
    assert.deepEqual(readBack(dir, 'nemia.yaml').spec.hires, { 'w/a': 'critic' });
  });

  test('a step file with a key a template has no place for is refused by name, and nothing is written', () => {
    const repo = repoWithFolder();
    fs.writeFileSync(path.join(repo, 'workflows', 'w', 'a.md'), '---\nkind: step\nwritable: app\n---\nDo it.\n');
    const dir = target();
    assert.throws(
      () => exportTemplate({ dir, from: repo }),
      refusedFor('Invalid', 'FieldValueNotSupported', {
        kind: 'Template',
        name: 'team',
        field: `files[${path.join(repo, 'workflows', 'w', 'a.md')}].writable`,
      }),
    );
    assert.equal(fs.existsSync(dir), false);
  });
});
