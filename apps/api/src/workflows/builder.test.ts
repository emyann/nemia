/**
 * The workflow builder's api (builder.ts), told as two stories — a folder of yours built on the board, from the form a step's keys are
 * drawn in to the schemas pasted beside its steps, and a step with an agent — and tables of what moves a folder's version, of the former
 * keys, and of what a save and the builder's routes refuse; the disk's own failures stay focused. In a scratch store and
 * a scratch repository: every write is read back from disk, and every refusal is made to refuse, with the folder asserted as it was.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { TEAM } from '../../test/team.ts';
import { story } from 'test-kit/checkpoints';
import { Effect, Layer } from 'effect';
import { AgentDoor, type AgentDoorShape, Invalid } from 'agent-orchestrator';
import { addFactory, agentDoorMemory, definitionsIndexed } from 'agent-orchestrator/testing';
import { app, appOf, liveOf } from '../app.ts';
import { stepOfField, type Status, type Workflow } from 'objects';
import { isRoleKey, putSchemasBack } from './builder.ts';
import { asWorkflowListing, listedIn } from '../../test/definitions.ts';
import { definitionRevisionNow, StoreRoot, workflowVersion as versionIn } from 'agent-orchestrator';
import { listWorkflows } from './workflows.ts';
import { engine, builtinGitPlace, HARNESS_CHOICES, settingsOf, loadWorkflows, writeWorkflow } from 'agent-orchestrator';
import {
  AGENT_KEYS,
  DEFAULT_HARNESS,
  HARNESSES,
  parseFolder,
  parseWorkflow,
  OVERRIDE_KEYS,
  REMOTE_REFUSED_KEYS,
  renderStep,
  NODE_KEY_MEANINGS,
  NODE_KEYS,
  readFrontmatter,
  splitFrontmatter,
  WorkflowError,
} from 'agent-orchestrator/workflow';
/**
 * The scratch repository, read in the default factory by `?repo=` (`ON_REPO`), which the factory `builder`, filed on it, lets the api
 * read.
 */
const repo = scratch('nemia-api-builder-repo-');
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
addFactory({ name: 'builder', volumes: [repo].map((r) => `${r}:rw`) });
const ON_REPO = `repo=${encodeURIComponent(repo)}`;

/** A folder's version as the board reads it: its agents and skills looked for in the repository's `.claude/` and in yours too. */
/** A program that reads the store, run over the harness's root (`WF_ROOT`), as a request's services give it. */
const inRoot = <A, E>(program: Effect.Effect<A, E, StoreRoot>) =>
  Effect.runPromise(program.pipe(Effect.provideService(StoreRoot, root))) satisfies Promise<A>;
const versionOf = (dir: string) => Effect.runSync(versionIn(dir, { repo, home: root }).pipe(Effect.provideService(StoreRoot, root)));

/** The revision the api serves the workflow `name` of the library at now (the index read again), as a write is held to it. */
const revisionOf = async (name: string) =>
  String(await Effect.runPromise(definitionRevisionNow('Workflow', undefined, name).pipe(Effect.provideService(StoreRoot, root))));

type KeyForm = import('objects').KeyForm;
type WorkflowSaved = import('./builder.ts').WorkflowSaved;
type ListedStep = import('./workflows.ts').ListedStep;
type WorkflowStepSpec = import('./workflows.ts').WorkflowStepSpec;

const STORE = path.join(root, 'workflows');
const TEAM_DEV = path.join(TEAM, 'dev');

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

const again = JSON.stringify({
  type: 'object',
  properties: { again: { type: 'boolean' } },
  required: ['again'],
  additionalProperties: false,
});

const risks = JSON.stringify(
  { type: 'object', properties: { risks: { type: 'array', items: { type: 'string' } } }, required: ['risks'], additionalProperties: false },
  null,
  2,
);

/** Every file directly in `dir`, by name, with what it holds — a folder as one — : what a refused write must leave as it was. */
const snapshot = (dir: string) =>
  (fs.existsSync(dir)
    ? Object.fromEntries(
        fs
          .readdirSync(dir)
          .sort()
          .map((f) => [f, fs.statSync(path.join(dir, f)).isDirectory() ? '(a folder)' : fs.readFileSync(path.join(dir, f), 'utf8')]),
      )
    : {}) satisfies Record<string, string>;

/** A refusal as the api answers it, a Status, read as the builder's own: its causes as reason and field, and the steps the fields name. */
const refusalOf = async (res: Response) => {
  const status = (await res.json()) as { reason: string; details?: { causes?: { reason: string; field?: string; message?: string }[] } };
  const causes = status.details?.causes ?? [];
  return {
    reason: status.reason,
    causes,
    shape: causes.map((c) => [c.reason, c.field]),
    steps: [...new Set(causes.flatMap((c) => stepOfField(c.field ?? '') ?? []))],
  };
};

/**
 * A copy of the tests' team's `dev` — README, comments and `budget: 20` — as a workflow of yours named `name`, with the agents it names
 * beside it.
 */
function devIn(name: string) {
  const dir = path.join(STORE, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(path.join(TEAM, 'agents'), path.join(STORE, 'agents'), { recursive: true });
  fs.cpSync(path.join(TEAM, 'skills'), path.join(STORE, 'skills'), { recursive: true });
  for (const file of fs.readdirSync(TEAM_DEV)) fs.copyFileSync(path.join(TEAM_DEV, file), path.join(dir, file));
  return dir;
}

/** A workflow of yours, `plan` then `build`, with a schema `build` does not name yet. */
function planned(name: string) {
  const dir = path.join(STORE, name);
  write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n# Plans first.\nharness: claude\n---\nWrite PLAN.md.\n');
  write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  write(path.join(dir, 'build.md'), '---\nkind: step\nafter: plan\nplace: git\ncheck: npm test\n---\nBuild what PLAN.md says.\n');
  write(path.join(dir, 'build.schema.json'), again);
  return dir;
}

/** The repository's own, which the builder never writes. */
const theirs = path.join(repo, 'workflows', 'good');
write(path.join(theirs, 'implement.md'), '---\nkind: step\nplace: git\nmodel: opus\n---\nImplement it.\n');

/** A workflow's steps as GET /api/workflows lists them. */
async function listedSteps(name: string, from = 'user') {
  const all = await listedIn<{ name: string; from: string; steps: ListedStep[] }>(app, 'workflows', `origin=${from}&${ON_REPO}`);
  const found = all.find((w) => w.name === name && w.from === from);
  assert.ok(found, `${from} lists ${name}`);
  return found.steps;
}

const json = { 'content-type': 'application/json' };
/**
 * A PUT of `body`: sent with the folder's version as it is on disk now, as a board that has just read it sends it — unless the body says
 * `version` itself, which the tests of a stale or a missing one do.
 */
const put = async (name: string, body: unknown, from = 'user', headers: Record<string, string> = json) => {
  const read =
    typeof body === 'object' && body !== null && !Array.isArray(body) && !('version' in body)
      ? { version: await revisionOf(decodeURIComponent(name)), ...body }
      : body;
  return sentTo('PUT', `/api/workflows/${name}?${ON_REPO}`, read, headers);
};
const post = (body: unknown, _from = 'user', headers: Record<string, string> = json) =>
  sentTo('POST', `/api/namespaces/default/workflows?${ON_REPO}`, body, headers);

type SentStep = { name?: unknown; spec?: Record<string, unknown>; body?: unknown; own?: { keys: string[]; body: string } | null };

/** A step as the listing has it, as the object's spec writes it: the keys its file sets (its own, where an agent gives the rest). */
const writtenOf = ({ name, spec: keys = {}, body, own }: SentStep) => {
  const mine = keys.agent != null && own ? own : null;
  const set = Object.entries(keys).filter(
    ([key, value]) =>
      value !== null &&
      value !== undefined &&
      !(Array.isArray(value) && value.length === 0 && !['tools'].includes(key)) &&
      (!mine || !isRoleKey(key) || mine.keys.includes(key)),
  );
  return { name, keys: Object.fromEntries(set), body: mine ? mine.body : body };
};

/**
 * A save this story wrote for the routes the Workflow object replaced (`POST /api/workflows/yours`, `PUT /api/workflows/yours/<name>`),
 * sent to the object's path in `default` (definitions/workflows.ts): its steps as the spec writes them (`writtenOf`), its `version` as
 * `metadata.resourceVersion`, its `name` as `metadata.name`. A Workflow answered is read as `{ workflow }`, the listing; a refusal as is.
 */
async function sentTo(method: 'POST' | 'PUT', url: string, body: unknown, headers: Record<string, string>) {
  const asked = (typeof body === 'object' && body !== null && !Array.isArray(body) ? body : null) as Record<string, unknown> | null;
  let sent = typeof body === 'string' ? body : JSON.stringify(body);
  if (asked) {
    const { name, version, step, steps, description, body: page, schemas, from: _from, ...rest } = asked;
    const all = step !== undefined ? [step] : steps;
    const written = Array.isArray(all) ? all.map((s) => (typeof s === 'object' && s !== null ? writtenOf(s as SentStep) : s)) : all;
    sent = JSON.stringify({
      ...rest,
      metadata: { ...(name !== undefined && { name }), ...(version !== undefined && { resourceVersion: version }) },
      spec: { nodes: written, ...(description !== undefined && { description }), ...(page !== undefined && { body: page }) },
      ...(schemas !== undefined && { schemas }),
    });
  }
  const named = typeof asked?.name === 'string' ? asked.name : 'unnamed';
  const at =
    method === 'POST' ? `/api/workflows/${encodeURIComponent(named)}?${ON_REPO}` : url.replace(/^\/api\/namespaces\/default\//, '/api/');
  const res = await app.request(at, { method: method === 'POST' ? 'PUT' : method, headers, body: sent });
  if (!res.ok) return res;
  return new Response(JSON.stringify({ workflow: asWorkflowListing((await res.json()) as never) }), {
    status: res.status,
    headers: json,
  }) satisfies Response;
}

/** A spec with every key unset but `fields` and the `place: git` every step says, as the listing has one. */
const spec = (fields: Partial<WorkflowStepSpec> = {}) =>
  ({
    kind: 'step',
    harness: null,
    model: null,
    effort: null,
    context: null,
    codeMode: null,
    tracing: null,
    after: [],
    triggerRule: null,
    resume: null,
    consumes: [],
    produces: null,
    place: 'git',
    writable: [],
    reads: [],
    slot: null,
    agent: null,
    skills: [],
    mcp: [],
    permissionMode: null,
    sandbox: null,
    tools: null,
    disallowedTools: [],
    allowedTools: [],
    denials: null,
    remote: null,
    deadlineSeconds: null,
    memory: null,
    budget: null,
    check: null,
    checks: null,
    run: null,
    checkMemory: null,
    memoryRequest: null,
    retries: null,
    checkFailurePolicy: null,
    gate: null,
    output: null,
    view: null,
    gateView: null,
    tally: [],
    loop: null,
    rounds: null,
    routes: null,
    route: null,
    workflow: null,
    brief: null,
    forEach: null,
    relabel: null,
    waitsFor: null,
    env: null,
    ...fields,
  }) satisfies WorkflowStepSpec;

describe('a person builds a workflow of theirs on the board: the form, a new folder, a save as listed, a change drawn, schemas pasted', () => {
  const s = story(test);
  s.test(
    "GET /api/workflow-keys is the form a step is drawn in: every key in the package's order with its line of meaning, how it is set, and the words it may take",
    async () => {
      const res = await app.request('/api/workflow-keys');
      assert.equal(res.status, 200);
      const form = (await res.json()) as KeyForm;
      assert.deepEqual(
        form.keys.map((k) => k.key),
        [...NODE_KEYS],
      );
      for (const k of form.keys) assert.equal(k.meaning, NODE_KEY_MEANINGS[k.key], k.key);
      const kindOf = Object.fromEntries(form.keys.map((k) => [k.key, k.kind]));
      assert.deepEqual(form.keys.find((k) => k.key === 'harness')?.choices, HARNESSES);
      assert.deepEqual(form.keys.find((k) => k.key === 'effort')?.byHarness, HARNESS_CHOICES.effort);
      assert.deepEqual(form.keys.find((k) => k.key === 'permissionMode')?.byHarness, HARNESS_CHOICES.permissionMode);
      assert.deepEqual(
        [kindOf.sandbox, form.keys.find((k) => k.key === 'sandbox')?.byHarness],
        ['harness-word', HARNESS_CHOICES.sandbox],
        "Codex's fence is its sandbox, a key of its own, offered to a step whose harness takes it",
      );
      for (const harness of HARNESSES)
        assert.equal(
          Object.hasOwn(HARNESS_CHOICES.permissionMode, harness) !== Object.hasOwn(HARNESS_CHOICES.sandbox, harness),
          true,
          `${harness} has one of a permission mode and a sandbox`,
        );
      assert.deepEqual(
        [kindOf.denials, form.keys.find((k) => k.key === 'denials')?.choices],
        ['choice', ['fail']],
        '`denials:` says one word or nothing, as `slot:` does: `fail`, which the parser reads and nothing else',
      );
      assert.equal(kindOf.skills, 'skills', "a step's `skills:` is drawn with the skill picker");
      assert.deepEqual(
        form.harnesses.map((h) => [h.harness, h.note]),
        [
          ['claude', 'Claude Code, on the Agent SDK'],
          ['codex', 'Codex, through its command line'],
        ],
        'each harness a step may run on says what it is in one line, the default first',
      );
      const modes = form.harnesses.find((h) => h.harness === 'claude')?.fence ?? [];
      assert.deepEqual(
        modes.map((m) => [m.rank, m.word]),
        [
          [1, 'plan'],
          [2, 'dontAsk'],
          [3, 'default'],
          [3, 'manual'],
          [4, 'acceptEdits'],
          [5, 'auto'],
          [6, 'bypassPermissions'],
        ],
        'each permission mode is served once, with its rank from the most guarded to the least; manual is default by another name',
      );
      assert.equal(modes.find((m) => m.word === 'dontAsk')?.meaning, 'Acts without asking first');
      assert.deepEqual(
        form.harnesses.map((h) => [h.harness, h.key]),
        [
          ['claude', 'permissionMode'],
          ['codex', 'sandbox'],
        ],
        'each harness says the key a step sets its fence by',
      );
      assert.deepEqual(
        form.harnesses.find((h) => h.harness === 'codex')?.fence.map((m) => m.word),
        HARNESS_CHOICES.sandbox.codex,
        "codex's fence words are its sandboxes, narrowest first",
      );
      write(
        path.join(STORE, 'agents', 'picked.md'),
        '---\nmodel: opus\ncontext: 200k\ntools: Read, Grep\noutput: picked.schema.json\nview: picked.view.json\n---\nPick me.\n',
      );
      write(
        path.join(STORE, 'agents', 'picked.view.json'),
        JSON.stringify({ root: 'root', elements: { root: { type: 'Stack', props: {}, children: ['field:verdict'] } } }),
      );
      write(
        path.join(STORE, 'agents', 'picked.schema.json'),
        JSON.stringify({ type: 'object', properties: { verdict: { type: 'string' } }, required: ['verdict'], additionalProperties: false }),
      );
      write(path.join(STORE, 'agents', 'broken.md'), '---\nloop: build\n---\nWired wrong.\n');
      const withAgents = (await (await app.request('/api/workflow-keys')).json()) as KeyForm;
      const agents = withAgents.keys.find((k) => k.key === 'agent');
      assert.deepEqual(
        [agents?.kind, agents?.choices?.includes('picked'), agents?.choices?.includes('broken')],
        ['choice', true, true],
        "the agent is picked from yours' agents/, one the load refuses included",
      );
      assert.deepEqual(
        agents?.choices,
        fs
          .readdirSync(path.join(STORE, 'agents'))
          .filter((f) => f.endsWith('.md'))
          .map((f) => f.slice(0, -3))
          .sort(),
      );
      assert.deepEqual(
        withAgents.agents.picked,
        { model: 'opus', context: 200000, tools: ['Read', 'Grep'], output: 'picked.schema.json', view: 'picked.view.json' },
        "an agent that loads comes with the role values it sets, as a step's spec gives them",
      );
      assert.equal(Object.hasOwn(withAgents.agents, 'broken'), false, 'an agent the load refuses gives no values');
      for (const file of ['picked.md', 'picked.schema.json', 'picked.view.json', 'broken.md']) fs.rmSync(path.join(STORE, 'agents', file));
      const agentOnly = ['role', 'description', 'overridable', 'skills', 'harnessPrompt', 'mcp'];
      assert.deepEqual(
        form.roleKeys,
        [
          'harness',
          'model',
          'effort',
          'context',
          'codeMode',
          'tracing',
          'permissionMode',
          'sandbox',
          'tools',
          'disallowedTools',
          'allowedTools',
          'remote',
          'output',
          'view',
          'gateView',
        ],
        'the role keys, what the builder may set on the node, are written out: a key added to AGENT_KEYS is decided here, not inherited',
      );
      assert.deepEqual(
        form.roleKeys,
        AGENT_KEYS.filter((k) => !agentOnly.includes(k)),
        'the role keys are the agent keys but role, description, overridable, skills, harnessPrompt and mcp',
      );
      assert.deepEqual(
        form.policyKeys,
        ['tools', 'allowedTools', 'disallowedTools', 'permissionMode', 'sandbox', 'skills', 'mcp'],
        "the policy keys, which the builder groups as the step's policy over its agent: the fence keys and the skills and servers it adds",
      );
      assert.deepEqual(form.policyKeys, [...OVERRIDE_KEYS], "the package's list, never one of the api's own");
      for (const own of agentOnly)
        assert.equal(
          form.roleKeys.includes(own as never),
          false,
          `${own} says what the agent is, what it is given or what becomes of Claude Code's own prompt, and is no role key: a step adds skills to its agent's with a key of its own`,
        );

      const refusedAs = (key: string, value: string) => {
        const lines = { after: 'a', place: 'git', output: 'b.schema.json', loop: 'a' } as Record<string, string>;
        lines[key] = value;
        const b = `---\nkind: step\n${Object.entries(lines)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n')}\n---\nDo b.\n`;
        try {
          parseFolder(
            [
              ['a', '---\nkind: step\nplace: git\n---\nDo a.\n'],
              ['b', b],
            ],
            (f) => (f === 'b.schema.json' ? again : undefined),
          );
          return null satisfies WorkflowError | null;
        } catch (err) {
          assert.ok(err instanceof WorkflowError, 'a file the parser refuses is a WorkflowError');
          return err;
        }
      };
      for (const key of NODE_KEYS) {
        if (kindOf[key] === 'count') {
          assert.notEqual(refusedAs(key, 'several'), null, `${key}: a count is refused as a word`);
          assert.equal(refusedAs(key, '2'), null, `${key}: and taken as a number`);
        }
      }
      const flags = Object.fromEntries(form.keys.filter((k) => k.kind === 'flag').map((k) => [k.key, k.choices]));
      assert.deepEqual(flags, { remote: ['true', 'false'], codeMode: ['true', 'false'], tracing: ['true', 'false'] });
      for (const [key, words] of Object.entries(flags))
        for (const word of words) assert.equal(refusedAs(key, word), null, `the parser takes the flag's word ${key}: ${word}`);
      assert.equal(refusedAs('gate', 'false')?.causes[0].field, 'steps[b].gate', "gate's `false` is refused");
      for (const mode of HARNESS_CHOICES.permissionMode[DEFAULT_HARNESS])
        parseWorkflow('a', `---\nkind: step\nplace: git\npermissionMode: ${mode}\n---\nDo a.\n`);
      assert.equal(Object.hasOwn(HARNESS_CHOICES.sandbox, DEFAULT_HARNESS), false, 'a step that names no harness takes no sandbox');
      const codexOnly = HARNESS_CHOICES.sandbox.codex.find((m) => !HARNESS_CHOICES.permissionMode[DEFAULT_HARNESS].includes(m))!;
      assert.equal(
        parseWorkflow('a', `---\nkind: step\nplace: git\npermissionMode: ${codexOnly}\n---\nDo a.\n`).permissionMode,
        codexOnly,
        "a mode's word is the runtime's to judge, at `nemia start`: the load reads it as written",
      );
      assert.throws(
        () => parseWorkflow('a', `---\nkind: step\nplace: git\nsandbox: ${codexOnly}\n---\nDo a.\n`),
        (e: Invalid) => e instanceof Invalid && e.details?.causes?.[0]?.field === 'sandbox',
      );
    },
  );
  s.test(
    'the form offers each remote A2A agent the store declares as a harness, and a step on one is saved as the package reads it',
    async (t) => {
      const declared = path.join(root, 'a2a-agents.json');
      t.onTestFinished(() => fs.rmSync(declared, { force: true }));
      write(declared, JSON.stringify({ reviewer: { url: 'https://agents.example.com/reviewer' } }));
      const form = (await (await app.request('/api/workflow-keys')).json()) as KeyForm;
      assert.deepEqual(form.keys.find((k) => k.key === 'harness')?.choices, [...HARNESSES, 'a2a:reviewer']);
      for (const key of ['effort', 'permissionMode', 'sandbox'] as const)
        assert.equal(
          Object.hasOwn(form.keys.find((k) => k.key === key)!.byHarness!, 'a2a:reviewer'),
          false,
          `${key}: a remote agent takes none of a harness's words`,
        );
      assert.deepEqual(form.remote, { prefix: 'a2a:', refuses: [...REMOTE_REFUSED_KEYS] });
      assert.ok(
        form.remote.refuses.includes('model') && form.remote.refuses.includes('permissionMode') && !form.remote.refuses.includes('after'),
        'the form leaves off a remote step each key the load refuses',
      );

      write(declared, '{ "reviewer": ');
      const broken = await app.request('/api/workflow-keys');
      assert.equal(broken.status, 200, 'a file of agents refused as it stands still draws the form');
      assert.deepEqual(
        ((await broken.json()) as KeyForm).keys.find((k) => k.key === 'harness')?.choices,
        HARNESSES,
        'and offers none of its agents',
      );
      write(declared, JSON.stringify({ reviewer: { url: 'https://agents.example.com/reviewer' } }));

      const dir = path.join(STORE, 'asked');
      write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      write(path.join(dir, 'ask.md'), '---\nkind: step\nworkspace: folder\n---\nAsk it.\n');
      const [ask] = (await listedSteps('asked')) as [ListedStep];
      const saved = await put('asked', { steps: [{ ...ask, spec: { ...ask.spec, harness: 'a2a:reviewer' } }] });
      assert.equal(saved.status, 200, await saved.clone().text());
      assert.equal(
        fs.readFileSync(path.join(dir, 'ask.md'), 'utf8'),
        '---\nkind: step\nplace: folder\nharness: a2a:reviewer\n---\nAsk it.\n',
        'saved, the step says its harness as the package reads it',
      );
      assert.equal((await listedSteps('asked'))[0].spec.harness, 'a2a:reviewer', "the listing carries the agent's name in the harness");

      const before = fs.readFileSync(path.join(dir, 'ask.md'), 'utf8');
      const [remote] = (await listedSteps('asked')) as [ListedStep];
      const refused = await put('asked', { steps: [{ ...remote, spec: { ...remote.spec, model: 'opus' } }] });
      const said = await refusalOf(refused);
      assert.equal(refused.status, 422, `a key a remote step may not set is refused: ${JSON.stringify(said)}`);
      assert.deepEqual(said.shape, [['FieldValueInvalid', 'steps[ask].model']]);
      assert.equal(fs.readFileSync(path.join(dir, 'ask.md'), 'utf8'), before, 'nothing is written');
    },
  );
  s.test(
    'POST /api/workflows/yours makes a folder with its first step, and a description and body when given, answered read back from disk',
    async () => {
      const res = await post({
        name: 'fresh',
        step: { name: 'plan', spec: spec({ harness: 'codex', check: 'test -f PLAN.md' }), body: 'Write PLAN.md.' },
        description: 'Plan it.',
        body: '# fresh\n',
      });
      assert.equal(res.status, 200, await res.clone().text());
      const saved = (await res.json()) as WorkflowSaved;
      const dir = path.join(STORE, 'fresh');
      assert.deepEqual(snapshot(dir), {
        'WORKFLOW.md': '---\ndescription: Plan it.\n---\n# fresh\n',
        'plan.md': '---\nkind: step\nplace: git\nharness: codex\ncheck: test -f PLAN.md\n---\nWrite PLAN.md.\n',
      });
      const read = (
        await listWorkflows(
          engine(process.env),
          { placeService: builtinGitPlace, config: settingsOf(process.env), trace: undefined, reads: undefined },
          repo,
          root,
          inRoot,
        )
      ).find((w) => w.name === 'fresh');
      assert.deepEqual(saved.workflow, read && { ...read, body: '# fresh\n', version: saved.workflow.version });
      assert.equal(saved.workflow.version, await revisionOf('fresh'), 'at the revision the api serves it at');
      assert.equal(saved.workflow.from, 'user');
      assert.deepEqual(
        loadWorkflows(dir).map((s) => renderStep(s)),
        ['---\nkind: step\nplace: git\nharness: codex\ncheck: test -f PLAN.md\n---\nWrite PLAN.md.\n'],
        'the step as a start would read it',
      );

      const same = await post({ name: 'good', description: 'Good.', step: { name: 'implement', spec: spec(), body: 'Implement it.' } });
      assert.equal(
        same.status,
        200,
        `a name the repository has too is yours to make, and the board starts it with \`from\`: ${await same.clone().text()}`,
      );
      assert.deepEqual(snapshot(path.join(STORE, 'good')), {
        'WORKFLOW.md': '---\ndescription: Good.\n---\n',
        'implement.md': '---\nkind: step\nplace: git\n---\nImplement it.\n',
      });
      fs.rmSync(path.join(STORE, 'good'), { recursive: true });
    },
  );
  s.test(
    "PUT /api/workflows/yours/:name with a folder's steps as the listing has them writes nothing: every file is kept, comments, budget and all",
    async () => {
      const dir = devIn('as-listed');
      const before = snapshot(dir);
      const steps = await listedSteps('as-listed');
      assert.equal(
        steps.find((s) => s.name === 'review')?.spec.budget,
        20,
        "the listing carries review's budget, so a put does not drop it",
      );
      const res = await put('as-listed', { steps });
      assert.equal(res.status, 200, await res.clone().text());
      const saved = (await res.json()) as WorkflowSaved;
      assert.deepEqual(snapshot(dir), before, 'byte for byte');
      const listing = (
        await listWorkflows(
          engine(process.env),
          { placeService: builtinGitPlace, config: settingsOf(process.env), trace: undefined, reads: undefined },
          repo,
          root,
          inRoot,
        )
      ).find((w) => w.name === 'as-listed' && w.from === 'user');
      assert.deepEqual(
        { ...saved.workflow, body: undefined },
        listing && { ...listing, body: undefined, version: saved.workflow.version },
        'answered as the listing reads it, its body aside: the listing carries none',
      );
      assert.equal(saved.workflow.version, await revisionOf('as-listed'), 'at the revision the api serves it at');
    },
  );
  s.test(
    'PUT /api/workflows/yours/:name writes the folder the steps make — a step added, an edge drawn, a key set, a step gone, the README — and answers it read back from disk',
    async () => {
      const dir = planned('drawn');
      const [plan, build] = (await listedSteps('drawn')) as [ListedStep, ListedStep];
      const review: ListedStep = {
        name: 'review',
        spec: spec({ after: ['build'], model: 'opus', output: 'build.schema.json', loop: 'build', rounds: 2 }),
        body: 'Review the build.',
        own: null,
        hired: null,
        layers: null,
        mcp: [],
        output: null,
      };
      const res = await put('drawn', {
        steps: [plan, { ...build, spec: { ...build.spec, retries: 1 } }, review],
        description: 'Plan, build, review.',
        body: '# drawn\n',
      });
      assert.equal(res.status, 200, await res.clone().text());
      const saved = (await res.json()) as WorkflowSaved;
      assert.equal(
        fs.readFileSync(path.join(dir, 'plan.md'), 'utf8'),
        '---\nkind: step\nplace: git\n# Plans first.\nharness: claude\n---\nWrite PLAN.md.\n',
        'a step unchanged keeps its file, comment and all',
      );
      assert.equal(
        fs.readFileSync(path.join(dir, 'build.md'), 'utf8'),
        '---\nkind: step\nafter: plan\nplace: git\ncheck: npm test\nretries: 1\n---\nBuild what PLAN.md says.\n',
      );
      assert.equal(
        fs.readFileSync(path.join(dir, 'review.md'), 'utf8'),
        '---\nkind: step\nafter: build\nplace: git\nmodel: opus\noutput: build.schema.json\nloop: build\nrounds: 2\n---\nReview the build.\n',
      );
      assert.equal(fs.readFileSync(path.join(dir, 'WORKFLOW.md'), 'utf8'), '---\ndescription: Plan, build, review.\n---\n# drawn\n');
      assert.deepEqual(
        saved.workflow.steps.map((s) => s.name),
        ['plan', 'build', 'review'],
      );
      assert.deepEqual(saved.workflow.graph.edges, [
        { from: 'plan', to: 'build', kind: 'after' },
        { from: 'build', to: 'review', kind: 'after' },
        { from: 'review', to: 'build', kind: 'loop', rounds: 2 },
      ]);
      assert.equal(saved.workflow.description, 'Plan, build, review.');
      assert.match(fs.readFileSync(path.join(saved.workflow.dir, 'WORKFLOW.md'), 'utf8'), /\n# drawn\n$/, 'the body it wrote');
      const listing = (
        await listWorkflows(
          engine(process.env),
          { placeService: builtinGitPlace, config: settingsOf(process.env), trace: undefined, reads: undefined },
          repo,
          root,
          inRoot,
        )
      ).find((w) => w.name === 'drawn');
      assert.deepEqual(
        { ...saved.workflow, body: undefined },
        listing && { ...listing, body: undefined, version: saved.workflow.version },
        'answered as the listing reads it, its body aside: the listing carries none',
      );
      assert.equal(saved.workflow.version, await revisionOf('drawn'), 'at the revision the api serves it at');

      const windowed = await put('drawn', { steps: [plan, { ...build, spec: { ...build.spec, retries: 1, context: 150_000 } }, review] });
      assert.equal(windowed.status, 200, await windowed.clone().text());
      assert.match(
        fs.readFileSync(path.join(dir, 'build.md'), 'utf8'),
        /^context: 150k$/m,
        "a context window, sent as its tokens, is written in the package's one form",
      );
      assert.equal(
        ((await windowed.json()) as WorkflowSaved).workflow.steps.find((s) => s.name === 'build')?.spec.context,
        150_000,
        'and listed back as the number',
      );

      const kept = snapshot(dir);
      const background = await put('drawn', { steps: [plan, { ...build, spec: { ...build.spec, retries: 1, background: true } }, review] });
      assert.equal(
        background.status,
        422,
        `\`background\` is no key of a step: the package refuses it — ${await background.clone().text()}`,
      );
      assert.deepEqual((await refusalOf(background)).shape, [['FieldValueNotSupported', 'steps[build].background']], 'naming the key');
      assert.deepEqual(snapshot(dir), kept, 'nothing written');

      const remote = await put('drawn', { steps: [plan, { ...build, spec: { ...build.spec, retries: 1, remote: true } }, review] });
      assert.equal(remote.status, 200, await remote.clone().text());
      assert.match(fs.readFileSync(path.join(dir, 'build.md'), 'utf8'), /^remote: true$/m);
      const listed = ((await remote.json()) as WorkflowSaved).workflow.steps;
      assert.deepEqual(
        listed.map((s) => [s.name, s.spec.remote]),
        [
          ['plan', null],
          ['build', true],
          ['review', null],
        ],
        'a step bridged to claude.ai says so and is listed back as one, as every Claude Code step is a job; a step that does not say is listed as null',
      );

      const gone = await put('drawn', {
        steps: [plan, { name: 'build', spec: { kind: 'step', place: 'git', check: 'npm test' }, body: 'Build it.' }],
      });
      assert.equal(gone.status, 200, await gone.clone().text());
      const after = (await gone.json()) as WorkflowSaved;
      assert.equal(after.workflow.steps.length, 2);
      assert.equal(fs.existsSync(path.join(STORE, 'drawn', 'review.md')), false, 'a step gone takes its file');
      assert.equal(
        fs.readFileSync(path.join(dir, 'build.md'), 'utf8'),
        '---\nkind: step\nplace: git\ncheck: npm test\n---\nBuild it.\n',
        'an edge deleted takes its key, and a key the listing leaves out is unset',
      );
      assert.deepEqual(after.workflow.graph, {
        roots: ['build', 'plan'],
        edges: [],
        nodes: [
          { name: 'build', kind: 'step' },
          { name: 'plan', kind: 'step' },
        ],
      });
      assert.deepEqual(after.workflow.schemas, ['build.schema.json'], 'the schema is left as it is');
    },
  );
  s.test(
    'PUT /api/workflows/yours/:name writes the schemas pasted for it beside the steps, then the steps that name them — a new schema, and one replaced — and says which it wrote',
    async () => {
      const dir = planned('schemed');
      const [plan, build] = (await listedSteps('schemed')) as [ListedStep, ListedStep];
      const res = await put('schemed', {
        steps: [
          { ...plan, spec: { ...plan.spec, output: 'plan.schema.json', produces: 'plan' } },
          { ...build, spec: { ...build.spec, after: [], consumes: ['plan'] } },
        ],
        schemas: [{ file: 'plan.schema.json', text: risks }],
      });
      assert.equal(res.status, 200, await res.clone().text());
      const saved = (await res.json()) as WorkflowSaved;
      assert.ok(saved.workflow.schemas.includes('plan.schema.json'));
      assert.equal(fs.readFileSync(path.join(dir, 'plan.schema.json'), 'utf8'), `${risks}\n`, 'written ending in a line break');
      assert.deepEqual(
        saved.workflow.steps.map((s) => [s.name, s.spec.output, s.spec.consumes]),
        [
          ['plan', 'plan.schema.json', []],
          ['build', null, ['plan']],
        ],
      );
      assert.deepEqual(saved.workflow.schemas, ['build.schema.json', 'plan.schema.json']);
      assert.equal(saved.workflow.version, await revisionOf(path.basename(dir)), 'at the revision the folder is at now, for the next save');

      const steps = saved.workflow.steps;
      const stamps = () => snapshot(dir);
      const was = stamps();
      const same = await put('schemed', { steps, schemas: [{ file: 'plan.schema.json', text: `${risks}\n` }] });
      assert.equal(same.status, 200, await same.clone().text());
      assert.deepEqual(stamps(), was, 'the same text again is kept: every file as it was, byte for byte');
      const wider = risks.replace('"risks"', '"notes"').replace('"risks"', '"notes"');
      const replaced = await put('schemed', { steps, schemas: [{ file: 'plan.schema.json', text: wider }] });
      assert.equal(replaced.status, 200, await replaced.clone().text());
      assert.equal(replaced.status, 200, 'another text replaces the file');
      assert.equal(fs.readFileSync(path.join(dir, 'plan.schema.json'), 'utf8'), `${wider}\n`);
    },
  );
});

/** A workflow of yours whose one step, `build`, has the agent `coder` (a name not its own), with a key and a note of its own. */
function attached(name: string) {
  const dir = path.join(STORE, name);
  write(path.join(STORE, 'agents', 'coder.md'), '---\nharness: claude\nmodel: opus\neffort: high\n---\nYou write code.\n');
  write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  write(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\nagent: coder\ncheck: npm test\n---\nAnd mind the cache.\n');
  return dir;
}

describe('a step with an agent on the board: listed resolved, with its layers and servers, saved as its own, its skills found where a start finds them', () => {
  const s = story(test);
  s.test(
    'a step with an agent is listed resolved, with what its file sets itself (`own`), and put back as `agent`, its own keys and its own note — a key changed on the board is its own from then on',
    async () => {
      const dir = attached('with-agent');
      const [build] = await listedSteps('with-agent');
      assert.deepEqual(build, {
        name: 'build',
        spec: spec({ agent: 'coder', harness: 'claude', model: 'opus', effort: 'high', check: 'npm test' }),
        body: "## 1. Instructions — your role's own words\n\nYou write code.\n\n## 5. The step's policy — this step of this process\n\nAnd mind the cache.",
        own: { keys: ['kind', 'place', 'check'], body: 'And mind the cache.' },
        hired: null,
        layers: {
          agent: 'coder',
          instructions: 'You write code.',
          custom: null,
          factory: null,
          agentSkills: [],
          policy: 'And mind the cache.',
          addedSkills: [],
          fence: [],
          task: null,
          via: 'prompt',
        },
        mcp: [],
        output: null,
      });

      let res = await put('with-agent', { steps: [build] });
      assert.equal(res.status, 200, await res.clone().text());

      const edited = {
        ...build,
        spec: { ...build.spec, effort: 'low' },
        own: { keys: [...build.own.keys, 'effort'], body: 'And mind the index.' },
      };
      res = await put('with-agent', { steps: [edited] });
      assert.equal(res.status, 200, await res.clone().text());
      assert.equal(
        fs.readFileSync(path.join(dir, 'build.md'), 'utf8'),
        '---\nkind: step\nplace: git\nagent: coder\neffort: low\ncheck: npm test\n---\nAnd mind the index.\n',
        "a key changed, which the board makes the node's own, and the note are written, and nothing else of the agent's",
      );
      const [read] = await listedSteps('with-agent');
      assert.deepEqual(
        [read.spec.model, read.spec.effort, read.body],
        [
          'opus',
          'low',
          "## 1. Instructions — your role's own words\n\nYou write code.\n\n## 5. The step's policy — this step of this process\n\nAnd mind the index.",
        ],
      );

      res = await put('with-agent', {
        steps: [{ name: 'build', spec: { kind: 'step', place: 'git', agent: 'coder', check: 'npm test' }, body: 'Mind nothing.' }],
      });
      assert.equal(res.status, 200, await res.clone().text());
      assert.equal(
        fs.readFileSync(path.join(dir, 'build.md'), 'utf8'),
        '---\nkind: step\nplace: git\nagent: coder\ncheck: npm test\n---\nMind nothing.\n',
        'a step sent without `own`, as one drafted by hand, has every key it sets as its own, and its body as its note',
      );
    },
  );
  s.test(
    "a step's `mcp:` is a list the form sets as policy: saved as the step's own line, and listed as its own beside the servers its sessions load",
    async () => {
      const dir = attached('with-servers');
      const [build] = await listedSteps('with-servers');
      assert.deepEqual([build.spec.mcp, build.mcp], [[], []], 'neither the step nor its agent names a server');
      const form = (await (await app.request('/api/workflow-keys')).json()) as KeyForm;
      assert.equal(form.keys.find((k) => k.key === 'mcp')?.kind, 'list');
      assert.ok(form.policyKeys.includes('mcp'));
      const res = await put('with-servers', {
        steps: [{ ...build, spec: { ...build.spec, mcp: ['docs'] }, own: { keys: [...build.own!.keys, 'mcp'], body: build.own!.body } }],
      });
      assert.equal(res.status, 200, await res.clone().text());
      assert.match(fs.readFileSync(path.join(dir, 'build.md'), 'utf8'), /^agent: coder\nmcp: docs$/m);
      const [read] = await listedSteps('with-servers');
      assert.deepEqual([read.spec.mcp, read.mcp, read.own?.keys.includes('mcp')], [['docs'], ['docs'], true]);
      const bad = await put('with-servers', { steps: [{ ...read, spec: { ...read.spec, mcp: ['docs server'] } }] });
      assert.equal(bad.status, 422, await bad.clone().text());
      assert.deepEqual((await refusalOf(bad)).shape, [['FieldValueInvalid', 'steps[build].mcp']]);
    },
  );
  s.test(
    "a step with an agent is listed with its layers — the agent's instructions, your custom instructions, the step's policy and the fence lines it tightens — and a save of the listing writes none of them",
    async () => {
      const dir = path.join(STORE, 'layered');
      write(path.join(STORE, 'agents', 'scribe.md'), '---\nmodel: opus\n---\nYou write things down.\n');
      write(path.join(root, 'custom-instructions', 'scribe.md'), 'Write it in French.\n');
      write(
        path.join(dir, 'note.md'),
        '---\nkind: step\nplace: git\nagent: scribe\nmodel: sonnet\ndisallowedTools: Bash(rm:*)\n---\nNote the decisions.\n',
      );
      write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      write(path.join(dir, 'tidy.md'), '---\nkind: step\nafter: note\nplace: git\n---\nTidy up.\n');
      try {
        const before = snapshot(dir);
        const [note, tidy] = (await listedSteps('layered')) as [ListedStep, ListedStep];
        assert.deepEqual(note.layers, {
          agent: 'scribe',
          instructions: 'You write things down.',
          custom: 'Write it in French.',
          factory: null,
          agentSkills: [],
          policy: 'Note the decisions.',
          addedSkills: [],
          fence: [{ key: 'disallowedTools', value: 'Bash(rm:*)' }],
          task: null,
          via: 'prompt',
        });
        assert.equal(tidy.layers, null, 'a step with no agent has no layers over one');
        const res = await put('layered', { steps: [note, tidy] });
        assert.equal(res.status, 200, await res.clone().text());
        assert.deepEqual(snapshot(dir), before, 'the layers are read, never written back');
      } finally {
        fs.rmSync(path.join(root, 'custom-instructions', 'scribe.md'));
      }
    },
  );
  s.test(
    "a folder whose agent's skill is in the repository's `.claude/skills/` is listed, versioned and saved as a start reads it — and one no place has is the package's 422",
    async () => {
      const skill = path.join(repo, '.claude', 'skills', 'mind-the-cache', 'SKILL.md');
      write(skill, '---\nname: mind-the-cache\ndescription: Use this when a change touches the cache.\n---\nRead the cache first.\n');
      write(path.join(STORE, 'agents', 'cacher.md'), '---\ntools: Read, Skill\nskills: mind-the-cache\n---\nYou mind the cache.\n');
      const dir = path.join(STORE, 'skilled');
      write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      write(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\nagent: cacher\n---\n');
      try {
        assert.throws(
          () => loadWorkflows(dir),
          (e: WorkflowError) =>
            e instanceof WorkflowError && e.causes[0].reason === 'FieldValueNotFound' && e.causes[0].field === 'steps[build].skills',
          'read with its own place alone, the skill is not there',
        );
        const listing = (
          await listWorkflows(
            engine(process.env),
            { placeService: builtinGitPlace, config: settingsOf(process.env), trace: undefined, reads: undefined },
            repo,
            root,
            inRoot,
          )
        ).find((w) => w.name === 'skilled' && w.from === 'user');
        assert.equal(
          listing?.error,
          null,
          `the board reads with the repository's place and yours, as nemia start --repo does: ${JSON.stringify(listing?.error)}`,
        );
        const [build] = await listedSteps('skilled');
        const at = versionOf(dir);
        fs.appendFileSync(skill, 'And say so.\n');
        const edited = versionOf(dir);
        assert.notEqual(
          edited,
          at,
          'an edit of the skill the agent names moves the version, or the board would save over an edit it never read',
        );
        write(path.join(path.dirname(skill), 'notes.md'), 'A file beside SKILL.md.\n');
        assert.notEqual(versionOf(dir), edited, 'a file added to the skill');
        let res = await put('skilled', { steps: [build] });
        assert.equal(res.status, 200, `saved as listed, judged and written with the places it was read with: ${await res.clone().text()}`);
        fs.rmSync(path.join(repo, '.claude'), { recursive: true });
        const before = snapshot(dir);
        res = await put('skilled', { steps: [build] });
        assert.equal(res.status, 422, "the skill gone from every place is the package's refusal");
        const refused = await refusalOf(res);
        assert.deepEqual(refused.shape, [['FieldValueNotFound', 'steps[build].skills']]);
        assert.deepEqual(snapshot(dir), before, 'nothing written');
      } finally {
        fs.rmSync(path.join(repo, '.claude'), { recursive: true, force: true });
        fs.rmSync(dir, { recursive: true, force: true });
        fs.rmSync(path.join(STORE, 'agents', 'cacher.md'));
      }
    },
  );
  s.test(
    "a step's `skills:` naming a skill with its folder is saved as sent and listed as written; REFUSED: a folder that holds no such skill, naming the step, and nothing is written",
    async () => {
      write(path.join(repo, '.claude', 'skills', 'review', 'SKILL.md'), '---\ndescription: Reviews a change.\n---\nReview it.\n');
      write(
        path.join(repo, 'apps', 'site', '.claude', 'skills', 'lay-out', 'SKILL.md'),
        '---\ndescription: Lays a page out.\n---\nLay it out.\n',
      );
      const dir = path.join(STORE, 'typeset');
      write(path.join(STORE, 'agents', 'typesetter.md'), '---\ntools: Read, Skill\n---\nYou set type.\n');
      write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      write(path.join(dir, 'compose.md'), '---\nkind: step\nplace: git\nagent: typesetter\n---\nCompose.\n');
      try {
        const [compose] = await listedSteps('typeset');
        const given = { ...compose, spec: { ...compose.spec, skills: ['review', 'apps/site:lay-out'] } };
        let res = await put('typeset', { steps: [given] });
        assert.equal(res.status, 200, await res.clone().text());
        const saved = (await res.json()) as WorkflowSaved;
        assert.deepEqual(saved.workflow.steps[0].spec.skills, ['review', 'apps/site:lay-out']);
        const file = fs.readFileSync(path.join(dir, 'compose.md'), 'utf8');
        assert.ok(file.split('\n').includes('skills: review, apps/site:lay-out'), `the line as sent: ${file}`);
        const [again] = await listedSteps('typeset');
        res = await put('typeset', { steps: [again] });
        assert.equal(res.status, 200, await res.clone().text());
        assert.equal(fs.readFileSync(path.join(dir, 'compose.md'), 'utf8'), file, 'and a save of the listing writes it back unchanged');

        const before = snapshot(dir);
        res = await put('typeset', { steps: [{ ...again, spec: { ...again.spec, skills: ['apps/site:no-such'] } }] });
        const refused = await refusalOf(res);
        assert.equal(res.status, 422, JSON.stringify(refused));
        assert.deepEqual(refused.shape, [['FieldValueNotFound', 'steps[compose].skills']]);
        assert.deepEqual(refused.steps, ['compose']);
        assert.deepEqual(snapshot(dir), before, 'nothing written');
      } finally {
        fs.rmSync(path.join(repo, '.claude'), { recursive: true, force: true });
        fs.rmSync(path.join(repo, 'apps'), { recursive: true, force: true });
        fs.rmSync(dir, { recursive: true, force: true });
        fs.rmSync(path.join(STORE, 'agents', 'typesetter.md'));
      }
    },
  );
});

describe("versionOf: what moves a folder's version — the agents its steps name, the schema an agent's output names, a skill a step adds", () => {
  test("versionOf covers the agents a folder's steps name: an edit of one changes it, and an agent no step names does not", () => {
    const dir = attached('versioned');
    const at = versionOf(dir);
    write(path.join(STORE, 'agents', 'unnamed.md'), '---\nmodel: sonnet\n---\nNobody names me.\n');
    assert.equal(versionOf(dir), at, 'an agent no step names');
    fs.appendFileSync(path.join(STORE, 'agents', 'coder.md'), 'Write tests first.\n');
    assert.notEqual(versionOf(dir), at, 'the agent build names');
    fs.rmSync(path.join(STORE, 'agents', 'unnamed.md'));
  });
  test("versionOf reads `agent:` as the parser does — with a space before its colon — and covers the schema the agent's output: names", async () => {
    for (const [folder, line] of [['spaced', 'agent : critic']] as const) {
      const dir = path.join(STORE, `version-${folder}`);
      write(path.join(STORE, 'agents', 'critic.md'), '---\nharness: claude\noutput: critique.schema.json\n---\nFind what is wrong.\n');
      write(
        path.join(STORE, 'agents', 'critique.schema.json'),
        JSON.stringify({
          type: 'object',
          properties: { verdict: { type: 'string' } },
          required: ['verdict'],
          additionalProperties: false,
        }),
      );
      write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      write(path.join(dir, 'judge.md'), `---\nkind: step\nplace: git\n${line}\n---\n`);
      const listing = (
        await listWorkflows(
          engine(process.env),
          { placeService: builtinGitPlace, config: settingsOf(process.env), trace: undefined, reads: undefined },
          repo,
          root,
          inRoot,
        )
      ).find((w) => w.name === `version-${folder}`);
      assert.equal(
        listing?.steps[0]?.spec.agent,
        'critic',
        `${folder}: the load reads the agent — ${JSON.stringify(listing?.error ?? listing)}`,
      );
      const at = versionOf(dir);
      fs.appendFileSync(path.join(STORE, 'agents', 'critic.md'), 'Say where.\n');
      assert.notEqual(versionOf(dir), at, `${folder}: an edit of the agent it names`);
      const again = versionOf(dir);
      write(
        path.join(STORE, 'agents', 'critique.schema.json'),
        JSON.stringify({
          type: 'object',
          properties: { verdict: { type: 'string' }, line: { type: 'number' } },
          required: ['verdict', 'line'],
          additionalProperties: false,
        }),
      );
      assert.notEqual(versionOf(dir), again, `${folder}: an edit of the schema its agent declares`);
    }
  });
  test("a skill only a step's own `skills:` adds moves the folder's version when its folder is edited, as the agent's own skills do; another skill does not", () => {
    const dir = path.join(STORE, 'step-skilled');
    const added = path.join(STORE, 'skills', 'mind-the-index', 'SKILL.md');
    const other = path.join(STORE, 'skills', 'mind-nothing', 'SKILL.md');
    write(added, '---\nname: mind-the-index\ndescription: Use this when a change touches the index.\n---\nRead the index first.\n');
    write(other, '---\nname: mind-nothing\ndescription: Use this never.\n---\nNothing.\n');
    write(path.join(STORE, 'agents', 'indexer.md'), '---\ntools: Read, Skill\n---\nYou mind the index.\n');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\nagent: indexer\nskills: mind-the-index\n---\n');
    try {
      assert.equal(
        loadWorkflows(dir, { repo, home: root })
          .find((s) => s.name === 'build')
          ?.agent?.skills?.join(),
        'mind-the-index',
      );
      const at = versionOf(dir);
      fs.appendFileSync(other, 'And say so.\n');
      assert.equal(versionOf(dir), at, "a skill no step adds and no agent gives is not the folder's");
      fs.appendFileSync(added, 'And say so.\n');
      assert.notEqual(versionOf(dir), at, 'an edit of the skill the step adds moves the version, or the board would save over it unread');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(path.dirname(added), { recursive: true, force: true });
      fs.rmSync(path.dirname(other), { recursive: true, force: true });
      fs.rmSync(path.join(STORE, 'agents', 'indexer.md'));
    }
  });
});

describe('a former key on the board: listed and saved under the name it has now, and refused when a page sends it', () => {
  test('a folder that writes a list under its former name — `disallow:`, `allow:` — is listed under the name it has now, and a save of the step writes that name; a page from before, which sends the former name, is refused and nothing written', async () => {
    const dir = path.join(STORE, 'former');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(
      path.join(dir, 'write.md'),
      '---\nkind: step\nplace: git\npermissionMode: dontAsk\ndisallow: SendMessage\nallow: Edit(**)\n---\nWrite the note.\n',
    );
    const [step] = (await listedSteps('former')) as [ListedStep];
    assert.deepEqual([step.spec.disallowedTools, step.spec.allowedTools], [['SendMessage'], ['Edit(**)']]);
    assert.equal(
      Object.hasOwn(step.spec, 'allow') || Object.hasOwn(step.spec, 'disallow'),
      false,
      'the listing has one name for each list',
    );

    const before = snapshot(dir);
    const { disallowedTools, allowedTools, ...rest } = step.spec;
    const stale = await put('former', { steps: [{ ...step, spec: { ...rest, disallow: disallowedTools, allow: allowedTools } }] });
    const refusal = await refusalOf(stale);
    assert.equal(stale.status, 422, `a page that sends the lists under their former names is refused: ${JSON.stringify(refusal)}`);
    assert.deepEqual(refusal.shape, [['FieldValueNotSupported', 'steps[write].disallow']]);
    assert.deepEqual(snapshot(dir), before, 'nothing written');

    const saved = await put('former', { steps: [{ ...step, spec: { ...step.spec, allowedTools: ['Edit(notes/**)'] } }] });
    assert.equal(saved.status, 200, await saved.clone().text());
    assert.equal(
      fs.readFileSync(path.join(dir, 'write.md'), 'utf8'),
      '---\nkind: step\nplace: git\nclaude:\n  fence:\n    permissionMode: dontAsk\n    disallowedTools: SendMessage\n    allowedTools: Edit(notes/**)\n---\nWrite the note.\n',
      'a save of the step writes the names the keys have, in its harness block',
    );
  });
  test('a folder that says `workspace: folder` is listed with `place: folder`, a folder team, and a save writes `place:`; REFUSED: a place that is not `git` or `folder` — nothing written', async () => {
    const dir = path.join(STORE, 'placed');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'write.md'), '---\nkind: step\nworkspace: folder\npermissionMode: dontAsk\n---\nWrite the note.\n');
    const listed = await listedIn<{ name: string; from: string; folderTeam: boolean }>(app, 'workflows', `origin=user&${ON_REPO}`);
    const folder = listed.find((w) => w.name === 'placed' && w.from === 'user');
    assert.equal(folder?.folderTeam, true, 'the former spelling is still a folder team');
    const [step] = (await listedSteps('placed')) as [ListedStep];
    assert.equal(step.spec.place, 'folder', 'listed under the key it has now');

    const before = snapshot(dir);
    for (const spec of [{ ...step.spec, place: 'cloud' }]) {
      const refused = await put('placed', { steps: [{ ...step, spec }] });
      assert.equal(refused.status, 400, `place is a closed word of NodeKeys, refused at the door: ${await refused.clone().text()}`);
      assert.deepEqual(snapshot(dir), before, 'nothing written');
    }

    const saved = await put('placed', { steps: [{ ...step, spec: { ...step.spec, permissionMode: 'acceptEdits' } }] });
    assert.equal(saved.status, 200, await saved.clone().text());
    assert.equal(
      fs.readFileSync(path.join(dir, 'write.md'), 'utf8'),
      '---\nkind: step\nplace: folder\nclaude:\n  fence:\n    permissionMode: acceptEdits\n---\nWrite the note.\n',
      'a save of the step writes `place: folder`, and no `workspace:` line',
    );
    const git = await put('placed', { steps: [{ ...step, spec: { ...step.spec, place: 'git' } }] });
    assert.equal(git.status, 200, await git.clone().text());
    assert.match(fs.readFileSync(path.join(dir, 'write.md'), 'utf8'), /^---\nkind: step\nplace: git\n/, 'and `place: git` as set');
  });
  test('a codex step that names its sandbox under the former key `permissionMode:` is listed with its `sandbox`, and a save writes `sandbox:`; REFUSED: a page that sends `permissionMode` for it, and `sandbox` on a Claude Code step — nothing written', async () => {
    const dir = path.join(STORE, 'fenced');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'review.md'), '---\nkind: step\nplace: git\nharness: codex\npermissionMode: read-only\n---\nReview it.\n');
    const [step] = (await listedSteps('fenced')) as [ListedStep];
    assert.deepEqual(
      [step.spec.sandbox, step.spec.permissionMode],
      ['read-only', null],
      "listed under Codex's name, never as a Claude Code mode",
    );

    const before = snapshot(dir);
    const { sandbox, ...rest } = step.spec;
    const stale = await put('fenced', { steps: [{ ...step, spec: { ...rest, permissionMode: sandbox } }] });
    const refusal = await refusalOf(stale);
    assert.equal(stale.status, 422, JSON.stringify(refusal));
    assert.deepEqual(refusal.shape, [['FieldValueNotSupported', 'steps[review].permissionMode']]);
    assert.deepEqual(refusal.steps, ['review']);
    assert.deepEqual(snapshot(dir), before, 'nothing written');

    const claude = await put('fenced', { steps: [{ ...step, spec: { ...step.spec, harness: 'claude' } }] });
    const refused = await refusalOf(claude);
    assert.equal(claude.status, 422, `a Claude Code step has no sandbox: ${JSON.stringify(refused)}`);
    assert.deepEqual(refused.shape, [['FieldValueInvalid', 'steps[review].sandbox']]);
    assert.deepEqual(snapshot(dir), before, 'nothing written');

    const kept = await put('fenced', { steps: [step] });
    assert.equal(kept.status, 200, await kept.clone().text());
    assert.deepEqual(snapshot(dir), before, 'saved unchanged, the file is kept, as it reads as the step');
    const saved = await put('fenced', { steps: [{ ...step, spec: { ...step.spec, sandbox: 'workspace-write' } }] });
    assert.equal(saved.status, 200, await saved.clone().text());
    assert.equal(
      fs.readFileSync(path.join(dir, 'review.md'), 'utf8'),
      '---\nkind: step\nplace: git\nharness: codex\ncodex:\n  fence:\n    sandbox: workspace-write\n---\nReview it.\n',
      'saved with a change, it says `sandbox:`, in its harness block',
    );
  });
});

describe("the builder's routes: a body not in its shape, a source not yours, a folder not there or taken — refused, and nothing written", () => {
  test("a write to the repository's workflow is refused 404 — the library holds it not — and one sent to a factory's namespace is refused naming default; nothing is written there or in yours", async () => {
    planned('mine');
    const before = [snapshot(theirs), snapshot(path.join(STORE, 'mine'))];
    const step = { name: 'implement', spec: spec({ model: 'sonnet' }), body: 'Implement it my way.' };
    const repos = await put('good', { steps: [step] });
    assert.equal(repos.status, 404, "PUT /api/workflows/good, the repository's: the library holds no such workflow");
    const elsewhere = await sentTo('PUT', '/api/namespaces/elsewhere/workflows/mine', { steps: [step] }, json);
    assert.equal(elsewhere.status, 404, 'a namespace that is no factory has nothing to write');
    assert.deepEqual([snapshot(theirs), snapshot(path.join(STORE, 'mine'))], before);
    assert.equal(fs.existsSync(path.join(STORE, 'new')), false);
    assert.equal(fs.existsSync(path.join(STORE, 'x')), false);
  });
  test("a body not in the listing's shape is a 400 naming the step and the key — a `version` left out among them, so a save that does not say what it read is never written over a folder changed since — and nothing is written", async () => {
    const dir = planned('shaped');
    const before = snapshot(dir);
    const [plan] = (await listedSteps('shaped')) as [ListedStep];
    const cases: Array<[unknown, RegExp]> = [
      ['not json', /takes a JSON body/],
      [[], /takes a JSON object/],
      [{}, /takes the workflow's steps in `steps`, a list/],
      [{ steps: 'plan' }, /`steps`, a list/],
      [{ steps: ['plan'] }, /step 1 is "plan", and a step is an object\./],
      [{ steps: [{ spec: plan.spec, body: plan.body }] }, /step 1 has no `name`/],
      [{ steps: [{ name: 'plan', spec: plan.spec }] }, /step 1 \(plan\) has no `body`/],
      [
        { steps: [{ ...plan, spec: { after: 'build' } }] },
        /step 1 \(plan\)'s `after` is a list of strings, such as \["implement"\], or null for unset, and this request's was "build"\./,
      ],
      [
        { steps: [{ ...plan, spec: { deadlineSeconds: '5m' } }] },
        /`deadlineSeconds` is a number, or null for unset, and this request's was "5m"/,
      ],
      [{ steps: [{ ...plan, spec: { budget: '$5' } }] }, /`budget` is a number/],
      [{ steps: [{ ...plan, spec: { context: '200k' } }] }, /`context` is a number, or null for unset, and this request's was "200k"/],
      [{ steps: [{ ...plan, spec: { remote: 'yes' } }] }, /`remote` is true or false/],
      [{ steps: [{ ...plan, spec: { gate: 'true' } }] }, /`gate` is true or false/],
      [{ steps: [{ ...plan, spec: { output: { file: 'x.json' } } }] }, /`output` is a string, the schema file's name/],
      [{ steps: [{ ...plan, spec: { tools: ['Read', 3] } }] }, /`tools` is a list of strings/],
      [{ steps: [plan], body: 42 }, /body/],
      [{ steps: [plan], schemas: 'plan.schema.json' }, /`schemas` is the schemas to write beside the steps, a list, or left out for none/],
      [{ steps: [plan], schemas: [{ file: 'plan.schema.json' }] }, /schema 1 is \{"file":"plan\.schema\.json"\}, and a schema is/],
    ];
    for (const [body, said] of cases) {
      const res = await put('shaped', body);
      assert.equal(res.status, 400, `refused at the object's decode, the retired route's ${String(said)}: ${JSON.stringify(body)}`);
    }
    const twice = await put('shaped', {
      steps: [plan],
      schemas: [
        { file: 'a.json', text: again },
        { file: 'a.json', text: again },
      ],
    });
    assert.equal(
      twice.status,
      400,
      'a schema given twice is refused as the request it is (400), the schemas judged before the folder is read',
    );
    assert.deepEqual(
      (await refusalOf(twice)).shape,
      [['FieldValueDuplicate', 'payload.schemas.1.file']],
      'the second of the two files is the duplicate',
    );
    for (const [version, status] of [
      [undefined, 422],
      ['', 409],
    ] as const) {
      const res = await put('shaped', { version, steps: [plan] });
      assert.equal(res.status, status, `a version of ${JSON.stringify(version)}: never written over a folder changed since`);
    }
    assert.equal((await put('shaped', { version: 42, steps: [plan] })).status, 400, 'a version that is no string, at the door');
    for (const [file, said] of [
      ['review.txt', /ends in \.json/],
      ['.hidden.json', /is hidden/],
      ['../x.json', /a slash names a file in another/],
      ['sub/x.json', /a slash/],
      ['.json', /is hidden/],
      ['tab\t.json', /control character/],
    ] as const) {
      const res = await put('shaped', { steps: [plan], schemas: [{ file, text: again }] });
      assert.equal(
        res.status,
        400,
        `${file}: not a file directly in the folder, refused as the request it is (400, \`schemaNameRefusal\`) (${String(said)})`,
      );
    }
    assert.deepEqual(snapshot(dir), before);
    assert.equal(fs.existsSync(path.join(STORE, 'x.json')), false);
  });
  test('a put to a folder yours does not have is a 404 that says how to make one — a name only the repository has, a hidden folder, a name that climbs through an encoded slash (a URL resolves a bare `..` before the route) — and nothing is made', async () => {
    write(path.join(STORE, '.hidden', 'plan.md'), '---\nkind: step\nplace: git\n---\nPlan it.\n');
    const step = { name: 'plan', spec: spec(), body: 'Plan it.' };
    for (const name of ['nope', '.hidden', '..%2Fworkflows%2Fmine', '..%2F..%2Fworkflows']) {
      const res = await put(name, { steps: [step] });
      assert.ok(name === 'nope' ? res.status === 404 : [404, 422].includes(res.status), `${name}: ${res.status}`);
    }
    assert.equal(fs.existsSync(path.join(STORE, 'nope')), false);
    assert.equal(fs.existsSync(path.join(STORE, 'good')), false);
    assert.deepEqual(snapshot(path.join(STORE, '.hidden')), { 'plan.md': '---\nkind: step\nplace: git\n---\nPlan it.\n' });
  });
  test("a new folder whose name is not a folder's (400, or 422 for a string the package refuses), one yours already has or a file has (409), and a first step the package refuses (422, naming it) — and nothing is made", async () => {
    planned('taken');
    write(path.join(STORE, 'NOTES.txt'), 'Ideas.\n');
    const listing = snapshot(STORE);
    const step = { name: 'plan', spec: spec(), body: 'Plan it.' };
    for (const [name, reason] of [
      ['.hidden', 'FieldValueInvalid'],
      [' spaced ', 'FieldValueInvalid'],
      ['tab\tbed', 'FieldValueInvalid'],
      ['agents', 'Reserved'],
      ['skills', 'Reserved'],
      ['carried', 'Reserved'],
    ] as const) {
      const res = await post({ name, step });
      assert.equal(res.status, 422, `refused by workflowNameRefusal: ${name}`);
      const { details } = (await res.json()) as Status;
      assert.deepEqual(
        details?.causes?.map((cause) => [cause.reason, cause.field]),
        [[reason, 'params.name']],
        name,
      );
    }
    const taken = await post({ name: 'taken', step });
    assert.equal(taken.status, 422, 'a write of a folder yours has, at no version, is not written over it');
    const file = await post({ name: 'NOTES.txt', step });
    assert.equal(file.status, 409);
    const taken409 = (await file.json()) as Status;
    assert.deepEqual([taken409.reason, taken409.details], ['AlreadyExists', { kind: 'Workflow', name: 'NOTES.txt' }]);

    for (const [first, named] of [
      [{ name: 'plan', spec: spec(), body: '' }, ['plan']],
      [{ name: 'plan', spec: spec({ after: ['nope'] }), body: 'Plan it.' }, ['plan']],
      [{ name: 'README', spec: spec(), body: 'Plan it.' }, ['README']],
    ] as const) {
      const res = await post({ name: 'unmade', description: 'Unmade.', step: first });
      assert.equal(res.status, 422, JSON.stringify(first));
      const { steps } = await refusalOf(res);
      assert.deepEqual(steps, named, JSON.stringify(first));
    }
    assert.equal(
      (
        await post({
          name: 'unmade',
          description: 'Unmade.',
          step: { name: 'plan', spec: spec({ gate: false as never }), body: 'Plan it.' },
        })
      ).status,
      400,
      '`gate: false` is no word of `gate`: refused at the door',
    );
    assert.equal((await post({ name: 'unmade', step: 'plan' })).status, 400);
    assert.equal((await post({ name: 'unmade', step, body: ['#'] })).status, 400);
    assert.equal(fs.existsSync(path.join(STORE, 'unmade')), false, 'nothing made');
    assert.deepEqual(snapshot(STORE), listing);
  });
  test("a schema that is not `{ file, text }` is refused as one before its file's name is read — and nothing is written", async () => {
    const dir = planned('schema-order');
    const before = snapshot(dir);
    const [plan] = (await listedSteps('schema-order')) as [ListedStep];
    const res = await put('schema-order', { steps: [plan], schemas: [{ file: 'review.txt', text: 3 }] });
    assert.equal(res.status, 400, 'a schema whose text is no string is refused at the door');
    assert.deepEqual(snapshot(dir), before);
  });
});

describe('PUT /api/workflows/yours/:name: a save the package refuses, or of a folder changed since it was read, writes nothing', () => {
  test("a step's `own` that is not the listing's shape is a 400 naming the step, and a step naming an agent agents/ does not have is the package's 422 — and nothing is written", async () => {
    const dir = attached('own-refused');
    const before = snapshot(dir);
    const res = await put('own-refused', {
      steps: [{ name: 'build', spec: spec({ agent: 'coderr' }), body: '', own: { keys: [], body: '' } }],
    });
    assert.equal(res.status, 422);
    const refused = await refusalOf(res);
    assert.deepEqual(refused.shape, [['FieldValueNotFound', 'steps[build].agent']]);
    assert.deepEqual(refused.steps, ['build']);
    assert.deepEqual(snapshot(dir), before);
  });
  test("a save whose step declares a field its agent's `output:` declares too is the package's 422, naming the field and both declarers — and nothing is written", async () => {
    const fields = (...names: string[]) =>
      JSON.stringify({
        type: 'object',
        properties: Object.fromEntries(names.map((n) => [n, { type: 'string' }])),
        required: names,
        additionalProperties: false,
      });
    write(path.join(STORE, 'agents', 'judger.md'), '---\noutput: judger.schema.json\n---\nYou judge.\n');
    write(path.join(STORE, 'agents', 'judger.schema.json'), fields('findings'));
    const dir = path.join(STORE, 'owned-twice');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'judge.md'), '---\nkind: step\nplace: git\nagent: judger\n---\n');
    const before = snapshot(dir);
    const res = await put('owned-twice', {
      steps: [
        {
          name: 'judge',
          spec: spec({ agent: 'judger', output: 'judge.schema.json' }),
          body: '',
          own: { keys: ['kind', 'place', 'output'], body: '' },
        },
      ],
      schemas: [{ file: 'judge.schema.json', text: fields('findings', 'severity') }],
    });
    assert.equal(res.status, 422, await res.clone().text());
    const refused = await refusalOf(res);
    assert.deepEqual(refused.shape, [['FieldValueInvalid', 'steps[judge].findings']]);
    assert.deepEqual(snapshot(dir), before);
  });
  test('REFUSED: a folder with two broken steps is answered with one cause for each, naming its step and its key, and nothing is written', async () => {
    const dir = planned('two-wrong');
    try {
      const [plan, build] = await listedSteps('two-wrong');
      const before = snapshot(dir);
      const res = await put('two-wrong', {
        steps: [
          { ...plan, spec: { ...plan.spec, colour: 'red' } },
          { ...build, spec: { ...build.spec, flavour: 'sweet' } },
        ],
      });
      const refused = await refusalOf(res);
      assert.equal(res.status, 422, JSON.stringify(refused));
      assert.deepEqual(
        refused.causes.map(({ reason, field }) => ({ reason, field })),
        [
          { reason: 'FieldValueNotSupported', field: 'steps[plan].colour' },
          { reason: 'FieldValueNotSupported', field: 'steps[build].flavour' },
        ],
      );
      assert.ok(
        refused.causes.every((c) => (c.message ?? '') !== ''),
        'each cause says its fix',
      );
      assert.deepEqual(refused.steps, ['plan', 'build']);
      assert.deepEqual(snapshot(dir), before, 'nothing written');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("what the package refuses is a 422 in its words, naming the steps it names — a cycle, an after naming no step, a key no step has, `maxAttempts`, a loop with no output, a schema not there, a name that is not a file's, a name twice, a list of no tools, a step with no place, no steps — and the folder is as it was", async () => {
    const dir = planned('refused');
    const before = snapshot(dir);
    const [plan, build] = (await listedSteps('refused')) as [ListedStep, ListedStep];
    const cases: Array<[string, unknown[], string[]]> = [
      ['a cycle', [{ ...plan, spec: { ...plan.spec, after: ['build'] } }, build], ['build', 'plan']],
      ['an after naming no step', [plan, { ...build, spec: { ...build.spec, after: ['plan', 'nope'] } }], ['build']],
      ['a key no step has', [plan, { ...build, spec: { ...build.spec, afer: ['plan'] } }], ['build']],
      ["a count of attempts, retired with the runtime's", [plan, { ...build, spec: { ...build.spec, maxAttempts: 2 } }], ['build']],
      ['a loop with no output', [plan, { ...build, spec: { ...build.spec, loop: 'plan' } }], ['build']],
      ['a schema not there', [plan, { ...build, spec: { ...build.spec, output: 'nope.schema.json' } }], ['build']],
      ['a schema outside the folder', [plan, { ...build, spec: { ...build.spec, output: '../drawn/build.schema.json' } }], ['build']],
      ["a name that is not a file's", [plan, { ...build, name: 'build/it' }], ['build/it']],
      ['a name twice', [plan, build, { ...build }], ['build']],
      ['no tools', [plan, { ...build, spec: { ...build.spec, tools: [] } }], ['build']],
      ['an empty body', [plan, { ...build, body: '  ' }], ['build']],
      ['a step with no place', [plan, { ...build, spec: { ...build.spec, place: null } }], ['build']],
      ['no steps', [], []],
    ];
    for (const [what, steps, named] of cases) {
      const res = await put('refused', { steps });
      assert.equal(res.status, 422, `${what}: ${await res.clone().text()}`);
      const { causes, steps: said } = await refusalOf(res);
      const drafts = (steps as ListedStep[]).map((s) => ({
        ...Object.fromEntries(Object.entries(s.spec).filter(([, v]) => v !== null)),
        name: s.name,
        kind: s.spec.kind ?? ('step' as const),
        body: s.body,
        ...(s.spec.output ? { output: { file: s.spec.output } } : {}),
        after: s.spec.after ?? [],
      }));
      assert.throws(
        () => writeWorkflow(root, dir, drafts),
        (e: Invalid) =>
          e instanceof Invalid &&
          (steps.length === 0 ||
            JSON.stringify((e.details?.causes ?? []).map((c) => c.reason)) === JSON.stringify(causes.map((c) => c.reason))),
        `${what}: the package's causes, as writeWorkflow throws them for the same steps`,
      );
      assert.deepEqual(said, named, what);
      assert.deepEqual(snapshot(dir), before, `${what}: nothing written`);
    }
  });
  test("a pasted schema is judged with the steps before a byte of either is written — not JSON, not an object, not strict, a loop's schema without `again`, and a schema beside steps refused for something else, a cycle or a name — 422 or the package's refusal, naming the steps, and no schema written or replaced", async () => {
    const dir = path.join(STORE, 'pasted');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\n---\nImplement it.\n');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(
      path.join(dir, 'review.md'),
      '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\n---\nReview it.\n',
    );
    write(path.join(dir, 'review.schema.json'), again);
    const before = snapshot(dir);
    const [implement, review] = (await listedSteps('pasted')) as [ListedStep, ListedStep];
    const outputOf = (step: ListedStep, file: string) => ({ ...step, spec: { ...step.spec, output: file } }) satisfies ListedStep;
    const loose = JSON.stringify({ type: 'object', properties: { notes: { type: 'string' } } });
    const without = JSON.stringify({
      type: 'object',
      properties: { notes: { type: 'string' } },
      required: ['notes'],
      additionalProperties: false,
    });

    const cases: Array<[string, unknown, Array<[string, string]>, string[], number]> = [
      [
        'not JSON',
        {
          steps: [outputOf(implement, 'implement.schema.json'), review],
          schemas: [{ file: 'implement.schema.json', text: '{ "type": ' }],
        },
        [['FieldValueInvalid', 'steps[implement].output']],
        ['implement'],
        422,
      ],
      [
        'not an object',
        {
          steps: [outputOf(implement, 'implement.schema.json'), review],
          schemas: [{ file: 'implement.schema.json', text: '["again"]' }],
        },
        [['FieldValueInvalid', 'steps[implement].output']],
        ['implement'],
        422,
      ],
      [
        'not strict, for an output no step on disk names yet',
        { steps: [outputOf(implement, 'implement.schema.json'), review], schemas: [{ file: 'implement.schema.json', text: loose }] },
        [['FieldValueInvalid', 'steps[implement].output']],
        ['implement'],
        422,
      ],
      [
        "a loop's schema replaced without `again`",
        { steps: [implement, review], schemas: [{ file: 'review.schema.json', text: without }] },
        [['FieldValueInvalid', 'steps[review].output']],
        ['review'],
        422,
      ],
      [
        'a good schema beside a cycle',
        {
          steps: [{ ...implement, spec: { ...implement.spec, after: ['review'] } }, review],
          schemas: [
            { file: 'review.schema.json', text: `${again}\n\n` },
            { file: 'x.schema.json', text: risks },
          ],
        },
        [
          ['FieldValueInvalid', 'steps[implement].after'],
          ['FieldValueInvalid', 'steps[review].after'],
        ],
        ['implement', 'review'],
        422,
      ],
      [
        'a good schema beside a name refused, and a cycle: the name refused first, as writeWorkflow refuses it, and no schema judged ahead of it',
        {
          steps: [
            { ...implement, spec: { ...implement.spec, after: ['review/it'] } },
            { ...review, name: 'review/it' },
          ],
          schemas: [{ file: 'x.schema.json', text: risks }],
        },
        [['FieldValueInvalid', 'steps[review/it]']],
        ['review/it'],
        422,
      ],
    ];
    for (const [what, body, said, named, status] of cases) {
      const res = await put('pasted', body);
      assert.equal(res.status, status, `${what}: ${await res.clone().text()}`);
      const { shape, steps } = await refusalOf(res);
      assert.deepEqual(shape, said, what);
      assert.deepEqual(steps, named, what);
      assert.deepEqual(snapshot(dir), before, `${what}: no schema written or replaced, and no step`);
    }
  });
  test('a view sent beside the steps is written with them, and one that does not read, or that the catalog refuses, is refused on the key that names it, with nothing written', async () => {
    const dir = path.join(STORE, 'viewed');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\noutput: plan.schema.json\n---\nPlan it.\n');
    write(path.join(dir, 'plan.schema.json'), risks);
    const before = snapshot(dir);
    const [plan] = (await listedSteps('viewed')) as [ListedStep];
    const viewOf = (type: string) =>
      JSON.stringify({ root: 'root', elements: { root: { type, props: {}, children: ['field:risks'] } } }, null, 2);
    const sent = (key: 'view' | 'gateView', text: string) =>
      put('viewed', { steps: [{ ...plan, spec: { ...plan.spec, [key]: 'plan.view.json' } }], schemas: [{ file: 'plan.view.json', text }] });
    for (const [key, text] of [
      ['view', '{ "root": '],
      ['gateView', '{ "root": '],
      ['view', '["root"]'],
      ['view', viewOf('Nope')],
    ] as const) {
      const res = await sent(key, text);
      assert.equal(res.status, 422, `${key} ${text}: ${await res.clone().text()}`);
      assert.deepEqual([...new Set((await refusalOf(res)).causes.map((c) => c.field))], [`steps[plan].${key}`], `${key} ${text}`);
      assert.deepEqual(snapshot(dir), before, 'nothing written');
    }
    const good = await sent('view', viewOf('Stack'));
    assert.equal(good.status, 200, await good.clone().text());
    assert.equal(fs.readFileSync(path.join(dir, 'plan.view.json'), 'utf8'), `${viewOf('Stack')}\n`);
  });
  test("a step on an agent with views is served the agent's files, and saved as it was served it writes neither as its own", async () => {
    const dir = path.join(STORE, 'by-viewer');
    const agents = path.join(STORE, 'agents');
    const view = JSON.stringify({ root: 'root', elements: { root: { type: 'Stack', props: {}, children: ['field:risks'] } } });
    write(
      path.join(agents, 'viewer.md'),
      '---\noutput: viewer.schema.json\nview: viewer.view.json\ngateView: viewer.gate-view.json\n---\nRead it.\n',
    );
    write(path.join(agents, 'viewer.schema.json'), risks);
    for (const key of ['view', 'gate-view']) write(path.join(agents, `viewer.${key}.json`), view);
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\nagent: viewer\ngateView: plan.gate-view.json\n---\nPlan it.\n');
    write(path.join(dir, 'plan.gate-view.json'), view);
    try {
      const [plan] = (await listedSteps('by-viewer')) as [ListedStep];
      assert.deepEqual(
        [plan.spec.view, plan.spec.gateView],
        ['viewer.view.json', 'plan.gate-view.json'],
        "its agent's, and its own over it",
      );
      const res = await put('by-viewer', { steps: [{ ...plan, spec: { ...plan.spec, check: 'npm test' } }] });
      assert.equal(res.status, 200, await res.clone().text());
      const saved = fs.readFileSync(path.join(dir, 'plan.md'), 'utf8');
      assert.match(saved, /^gateView: plan\.gate-view\.json$/m);
      assert.doesNotMatch(saved, /^view:/m);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      for (const file of ['viewer.md', 'viewer.schema.json', 'viewer.view.json', 'viewer.gate-view.json'])
        fs.rmSync(path.join(agents, file));
    }
  });

  test("a step saved with its check's failure policy, as its line, is read back as written", async () => {
    const dir = planned('policed');
    const [plan, build] = (await listedSteps('policed')) as [ListedStep, ListedStep];
    const line = '{ rules: [ { action: FailStep, onExitCodes: { operator: In, values: [78] } } ] }';
    const res = await put('policed', { steps: [plan, { ...build, spec: { ...build.spec, retries: 2, checkFailurePolicy: line } }] });
    assert.equal(res.status, 200, await res.clone().text());
    assert.match(fs.readFileSync(path.join(dir, 'build.md'), 'utf8'), /^checkFailurePolicy:$/m, 'written as a map');
    const [, read] = (await listedSteps('policed')) as [ListedStep, ListedStep];
    assert.equal(read.spec.checkFailurePolicy, line);
  });
  test('the variables of a step and of its check, and the keys of Secrets they are given, are read back as they were saved, and its page names the key', async () => {
    planned('given');
    const [plan, build] = (await listedSteps('given')) as [ListedStep, ListedStep];
    const env = { LEVEL: 'info', TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } };
    const checks = [
      { after: [], name: 'lint', run: 'npm test', env: { LINT: { valueFrom: { secretKeyRef: { name: 'npm', key: 'read' } } } } },
    ];
    const res = await put('given', {
      steps: [plan, { ...build, spec: { ...build.spec, check: null, env, checks: JSON.stringify(checks) } }],
    });
    assert.equal(res.status, 200, await res.clone().text());
    const [, read] = (await listedSteps('given')) as [ListedStep, ListedStep];
    assert.deepEqual(read.spec.env, env);
    assert.deepEqual(JSON.parse(read.spec.checks ?? 'null'), checks);
    const page = (await (await app.request('/api/namespaces/default/workflows/given/steps/build?origin=user')).json()) as {
      secrets: unknown;
    };
    assert.deepEqual(page.secrets, [{ as: 'TOKEN', name: 'github', key: 'token' }]);
  });

  test("a gate that names a role and files by settings is served as its file writes it, and today's in the step resolved; what is served, sent back, writes it again", async () => {
    const dir = planned('signed');
    const gate = {
      role: 'signer',
      files: { paths: '${{ settings.signed }}', changes: "modified ${{ case(settings.added, 'added', '') }}" },
    };
    const settings =
      'signed: { type: string, description: Signed., default: "docs/** *.lock" }, added: { type: boolean, description: Added too., default: true }';
    write(path.join(dir, 'WORKFLOW.md'), `---\ndescription: Signs files.\nsettings: { ${settings} }\n---\n`);
    const file = path.join(dir, 'plan.md');
    write(file, `---\nkind: step\nplace: git\ngate: ${JSON.stringify(gate)}\n---\nPlan it.\n`);
    const served = (await (await app.request('/api/workflows/signed')).json()) as Workflow;
    const plan = served.spec.nodes.find((node) => node.name === 'plan');
    assert.deepEqual(plan?.keys.gate, gate);
    assert.deepEqual(served.status.steps.find((step) => step.name === 'plan')?.spec.gate, {
      role: 'signer',
      files: { paths: ['docs/**', '*.lock'], changes: ['modified', 'added'] },
    });
    const res = await app.request('/api/workflows/signed', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ metadata: { resourceVersion: served.metadata.resourceVersion }, spec: { nodes: served.spec.nodes } }),
    });
    assert.equal(res.status, 200, await res.clone().text());
    const { entries } = readFrontmatter('plan', splitFrontmatter('plan', fs.readFileSync(file, 'utf8')).block ?? '');
    assert.deepEqual(entries.find(({ key }) => key === 'gate')?.value, gate);
  });
  test('a save of a folder that changed since it was read — a step edited, added or removed by hand, a schema or the README edited — is a 409 that says to read it again, and nothing is written over the change', async () => {
    const dir = planned('edited');
    write(path.join(dir, 'README.md'), '# edited\n');
    const [plan, build] = (await listedSteps('edited')) as [ListedStep, ListedStep];
    await definitionsIndexed(root);
    const read = await revisionOf('edited');
    const draft = { version: read, steps: [plan, { ...build, spec: { ...build.spec, retries: 2 } }] };
    const handEdits: Array<[string, () => void, () => void]> = [
      [
        'plan.md edited',
        () =>
          write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\nharness: claude\ncheck: test -f PLAN.md\n---\nWrite PLAN.md.\n'),
        () => write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n# Plans first.\nharness: claude\n---\nWrite PLAN.md.\n'),
      ],
      [
        'ship.md added',
        () => write(path.join(dir, 'ship.md'), '---\nkind: step\nafter: build\nplace: git\n---\nShip it.\n'),
        () => fs.rmSync(path.join(dir, 'ship.md')),
      ],
      [
        'build.md removed',
        () => fs.rmSync(path.join(dir, 'build.md')),
        () =>
          write(path.join(dir, 'build.md'), '---\nkind: step\nafter: plan\nplace: git\ncheck: npm test\n---\nBuild what PLAN.md says.\n'),
      ],
      [
        'a schema edited',
        () => write(path.join(dir, 'build.schema.json'), `${again}\n`),
        () => write(path.join(dir, 'build.schema.json'), again),
      ],
      [
        'the README edited',
        () => write(path.join(dir, 'README.md'), '# edited, by hand\n'),
        () => write(path.join(dir, 'README.md'), '# edited\n'),
      ],
      [
        '.draft.md added, hidden and a step all the same, which a save without it would remove',
        () => write(path.join(dir, '.draft.md'), '---\nkind: step\nplace: git\n---\nDraft.\n'),
        () => fs.rmSync(path.join(dir, '.draft.md')),
      ],
      [
        '.shared.schema.json added, a hidden schema an `output:` may name and a save then reads',
        () => write(path.join(dir, '.shared.schema.json'), again),
        () => fs.rmSync(path.join(dir, '.shared.schema.json')),
      ],
      [
        'NOTES.txt added: the version counts every file directly in the folder, a note or a script beside the steps',
        () => write(path.join(dir, 'NOTES.txt'), 'Ideas.\n'),
        () => fs.rmSync(path.join(dir, 'NOTES.txt')),
      ],
    ];
    for (const [what, edit, undo] of handEdits) {
      edit();
      const edited = snapshot(dir);
      const now = await revisionOf('edited');
      assert.notEqual(now, read, `${what}: the folder's revision moves`);
      const res = await put('edited', draft);
      assert.equal(res.status, 409, `${what}: ${await res.clone().text()}`);
      const conflict = (await res.json()) as Status;
      assert.deepEqual([conflict.reason, conflict.details], ['Conflict', { kind: 'Workflow', name: 'edited' }], what);
      assert.deepEqual(snapshot(dir), edited, `${what}: the hand edit is kept, and nothing else written`);
      undo();
      assert.ok(
        Number(await revisionOf('edited')) >= Number(read),
        `${what}: undone, the revision is the record's again (files restored to the text it holds are the same files, so no update is lost and a GET writes nothing to remember the edit: the person chose this) or ahead of it`,
      );
    }

    const settled = await revisionOf('edited');
    write(path.join(dir, 'sub', 'x.md'), '---\nkind: step\nplace: git\n---\nNot a step.\n');
    assert.equal(await revisionOf('edited'), settled, 'a folder inside it moves nothing');

    const taken = await put('edited', { ...draft, version: settled });
    assert.equal(taken.status, 200, `read at the version it is at, the save is taken: ${await taken.clone().text()}`);
    assert.match(fs.readFileSync(path.join(dir, 'build.md'), 'utf8'), /^retries: 2$/m);
    assert.ok(fs.existsSync(path.join(dir, 'sub', 'x.md')), 'the save leaves a folder inside, which it did not count, where it was');
    const again409 = await put('edited', { ...draft, steps: [plan, build] });
    assert.equal(again409.status, 409, 'a second save from the same read is refused: the first one changed the folder');
    assert.match(fs.readFileSync(path.join(dir, 'build.md'), 'utf8'), /^retries: 2$/m, 'and the first save stands');
  });
});

test('a write the package does not refuse but the disk does puts each pasted schema back as it was: a step file that is a folder', async () => {
  const dir = path.join(STORE, 'blocked');
  write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  write(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\n---\nBuild it.\n');
  fs.mkdirSync(path.join(dir, 'plan.md'));
  write(path.join(dir, 'kept.schema.json'), again);
  const before = snapshot(dir);
  const res = await put('blocked', {
    steps: [
      { name: 'plan', spec: spec({ output: 'new.schema.json' }), body: 'Plan it.' },
      { name: 'build', spec: spec({ output: 'kept.schema.json' }), body: 'Build it.' },
    ],
    schemas: [
      { file: 'new.schema.json', text: risks },
      { file: 'kept.schema.json', text: risks },
    ],
  });
  assert.equal(res.status, 500, await res.clone().text());
  assert.equal(((await res.json()) as Status).reason, 'InternalError');
  assert.deepEqual(snapshot(dir), before, 'the new schema removed, the replaced one written back');
});

test.skipIf(process.getuid?.() === 0 ? 'root writes a read-only file all the same' : false)(
  'a pasted schema the disk refuses at the open puts back every schema written before it: one of two read-only',
  async () => {
    const dir = path.join(STORE, 'read-only');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n---\nPlan it.\n');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(dir, 'build.md'), '---\nkind: step\nafter: plan\nplace: git\n---\nBuild it.\n');
    write(path.join(dir, 'kept.schema.json'), again);
    fs.chmodSync(path.join(dir, 'kept.schema.json'), 0o444);
    const before = snapshot(dir);
    try {
      const res = await put('read-only', {
        steps: [
          { name: 'plan', spec: spec({ output: 'new.schema.json' }), body: 'Plan it.' },
          { name: 'build', spec: spec({ after: ['plan'], output: 'kept.schema.json' }), body: 'Build it.' },
        ],
        schemas: [
          { file: 'new.schema.json', text: risks },
          { file: 'kept.schema.json', text: risks },
        ],
      });
      assert.equal(res.status, 500, await res.clone().text());
      assert.equal(((await res.json()) as Status).reason, 'InternalError');
      assert.deepEqual(
        snapshot(dir),
        before,
        'new.schema.json, written before kept.schema.json was refused, removed as a refusal of the folder removes it; the read-only one as it was; and no step written',
      );
    } finally {
      fs.chmodSync(path.join(dir, 'kept.schema.json'), 0o644);
    }
  },
);

test.skipIf(process.getuid?.() === 0 ? 'root writes a read-only file all the same' : false)(
  'putSchemasBack: a schema a write truncated after its open is put back — fs.writeFileSync truncates first, and a write that then failed (the disk full) is nothing the save can tell from which writes returned — one the write never opened is left alone — a read-only file, which writing back would refuse in turn — and one the save made is removed',
  () => {
    const dir = path.join(STORE, 'put-back');
    write(path.join(dir, 'cut.schema.json'), again);
    write(path.join(dir, 'locked.schema.json'), again);
    fs.chmodSync(path.join(dir, 'locked.schema.json'), 0o444);
    write(path.join(dir, 'made.schema.json'), risks);
    fs.writeFileSync(path.join(dir, 'cut.schema.json'), '{ "type": ');
    try {
      putSchemasBack(dir, [
        { file: 'cut.schema.json', was: again },
        { file: 'locked.schema.json', was: again },
        { file: 'made.schema.json', was: undefined },
      ]);
      assert.deepEqual(
        snapshot(dir),
        { 'cut.schema.json': again, 'locked.schema.json': again },
        'the truncated schema back as it was, the read-only one untouched, the new one gone',
      );
    } finally {
      fs.chmodSync(path.join(dir, 'locked.schema.json'), 0o644);
    }
  },
);

test("the form a step is drawn in reads yours' agents through the app's Agent door: one held only by the door it was given is offered, with the values it gives", async () => {
  const { app: own, runtime: ownRuntime } = appOf(Layer.merge(liveOf(), agentDoorMemory()));
  const name = 'remembered' as Parameters<AgentDoorShape['agents']['write']>[0];
  await ownRuntime.runPromise(
    Effect.flatMap(AgentDoor, (door) =>
      door.agents.write(
        name,
        { name, description: 'Use it when a note is to be kept.', keys: { model: 'opus', tools: 'Read, Grep' }, body: 'Keep the note.' },
        undefined,
        { dir: path.join(STORE, 'agents'), anywhere: true },
      ),
    ),
  );
  assert.equal(fs.existsSync(path.join(STORE, 'agents', 'remembered.md')), false, 'the agent is held by the door, not on disk');
  const res = await own.request('/api/workflow-keys');
  assert.equal(res.status, 200);
  const form = (await res.json()) as KeyForm;
  assert.deepEqual(
    form.keys.find((k) => k.key === 'agent')?.choices,
    ['remembered'],
    "the agents of yours are the door's, none of the files beside it",
  );
  assert.deepEqual(form.agents, { remembered: { model: 'opus', tools: ['Read', 'Grep'] } }, 'and it comes with the role values it sets');
});

describe('a step sent as its file is read by the package, and a dry run judges and writes nothing', () => {
  const s = story(test);
  const named = 'filed';
  const problems = '---\nkind: step\nplace: git\nretry: 2\nretries: many\nbudget: lots\n---\nDo it.\n';
  const clean = '---\nkind: step\nplace: git\n# Kept as written.\ncheck: npm test\n---\nDo it.\n';
  const sent = async (file: string, query: string) => {
    const dir = path.join(STORE, named);
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    if (!fs.existsSync(path.join(dir, 'plan.md'))) write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n---\nPlan it.\n');
    const version = await revisionOf(named);
    const res = await app.request(`/api/workflows/${named}?${ON_REPO}${query}`, {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ metadata: { resourceVersion: version }, spec: { nodes: [{ name: 'plan', file }] } }),
    });
    return { res, dir, version };
  };
  const placed = async (res: Response) => {
    const status = (await res.json()) as {
      reason: string;
      details: { causes: Array<{ reason: string; field?: string; line?: number; column?: number }> };
    };
    return { reason: status.reason, causes: status.details.causes };
  };
  s.test(
    'a file with three problems is refused with three causes, each at its key, line and column, and a dry run answers the same and writes nothing',
    async () => {
      const { res, dir, version } = await sent(problems, '');
      assert.equal(res.status, 422);
      const refused = await placed(res.clone());
      assert.equal(refused.reason, 'Invalid');
      assert.deepEqual(
        refused.causes.map(({ field, line }) => [field, line]).sort(([x], [y]) => String(x).localeCompare(String(y))),
        [
          ['steps[plan].budget', 6],
          ['steps[plan].retries', 5],
          ['steps[plan].retry', 4],
        ],
      );
      assert.ok(refused.causes.every((c) => c.column !== undefined));
      const before = snapshot(dir);
      const dry = await sent(problems, '&dryRun=All');
      assert.equal(dry.res.status, 422);
      assert.deepEqual(await placed(dry.res), refused);
      assert.deepEqual(snapshot(dir), before, 'nothing written');
      assert.equal(await revisionOf(named), version, 'the folder is at the version it was');
    },
  );
  s.test('a cause of a dry run carries the fix its reader knows, and nothing of how it was found', async () => {
    const { res } = await sent('---\nkind: step\nplace: git\nretry: 2\n---\nDo it.\n', '&dryRun=All');
    assert.equal(res.status, 422);
    const [cause] = (await placed(res)).causes;
    const { message: _, ...served } = { message: '', ...cause };
    assert.deepEqual(served, { reason: 'FieldValueNotSupported', field: 'steps[plan].retry', line: 4, column: 1, fix: 'retries' });
  });
  s.test(
    'a clean file under a dry run answers the workflow as it would read and writes nothing; written, it is kept byte for byte',
    async () => {
      const dir = path.join(STORE, named);
      const dry = await sent(clean, '&dryRun=All');
      assert.equal(dry.res.status, 200, await dry.res.clone().text());
      const object = (await dry.res.json()) as { spec: { nodes: Array<{ name: string; keys: Record<string, unknown> }> } };
      assert.deepEqual(
        object.spec.nodes.map((n) => [n.name, n.keys.check]),
        [['plan', 'npm test']],
      );
      assert.equal(fs.readFileSync(path.join(dir, 'plan.md'), 'utf8'), '---\nkind: step\nplace: git\n---\nPlan it.\n', 'nothing written');
      const written = await sent(clean, '');
      assert.equal(written.res.status, 200, await written.res.clone().text());
      assert.equal(fs.readFileSync(path.join(dir, 'plan.md'), 'utf8'), clean, 'the file as sent, its comment kept');
    },
  );
  s.test('a dry run lists the files the write would keep, as the write does', async () => {
    const dir = path.join(STORE, named);
    write(path.join(dir, 'tool.sh'), 'echo kept\n');
    const dry = await sent(clean, '&dryRun=All');
    const listed = async (res: Response) =>
      ((await res.json()) as { spec: { files?: Array<{ path: string }> } }).spec.files?.map((f) => f.path).sort();
    const preview = await listed(dry.res);
    const real = await sent(clean, '');
    assert.deepEqual(preview, await listed(real.res));
    assert.ok(preview?.includes('tool.sh'));
  });
});
