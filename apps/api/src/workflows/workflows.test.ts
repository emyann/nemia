/**
 * GET /api/workflows and POST /api/namespaces/<namespace>/runs (runs/start.ts's `runStart`): a story of a repository's workflows listed and
 * a step's page read, a story of runs of one started, and one table of what a start refuses — in a scratch store and a scratch repository.
 *
 * Beside the scratch repository's workflows lie folders and files that are not one: `NOTES.txt`, not a folder; `.vscode` and `.draft`,
 * hidden, the second with a step in it; and `agents/`, the agents the workflows beside it name, whose files look like steps.
 */
import { root } from '../../test/harness.ts';
import { everyOrigin, listedIn } from '../../test/definitions.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app, runtime } from '../app.ts';
import { ReadMemo } from '../layer.ts';
import { Effect } from 'effect';
import { filesHeld, LISTED_WITHOUT } from 'objects';
import { definitionRevisionNow, StoreRoot } from 'agent-orchestrator';
import { listedOf, objectOf } from '../../test/run-reads.ts';
import { listWorkflows, specOf } from './workflows.ts';
import { engine, builtinGitPlace, hireRefusalOf, loadWorkflows, settingsOf } from 'agent-orchestrator';
import { AGENTS_FOLDER, parseWorkflow, NODE_KEY_MEANINGS, NODE_KEYS } from 'agent-orchestrator/workflow';
import {
  addFactory,
  attachWorkflow,
  hireAgent,
  keepSteps,
  plantMarker,
  plantRun,
  runFolderNames,
  runIds,
  runsNow,
  runText,
  stepsRecorded,
  taskIdsOf,
} from 'agent-orchestrator/testing';
/**
 * The scratch repository, a git repository, as `nemia start` reads its HEAD: read in the default factory by `?repo=`, which the factory
 * `bench`, filed on it, lets the api read (`placeFor`); a start there runs in `bench`, the one factory that holds it, which offers `good`
 * and `broken`.
 */
const repo = scratch('nemia-api-repo-');
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: repo });
/** The `?repo=` that reads the scratch repository. */
const ON_REPO = `repo=${encodeURIComponent(repo)}`;

/** A folder's version as the board lists it: its agents and skills looked for in the repository's `.claude/` and in yours too. */
/** A program that reads the store, run over the harness's root (`WF_ROOT`), as a request's services give it. */
const inRoot = <A, E>(program: Effect.Effect<A, E, StoreRoot>) => Effect.runPromise(program.pipe(Effect.provideService(StoreRoot, root)));
/** The revision the api serves the workflow `name` of the library at now (the index read again), as a write is held to it. */
const revisionOf = async (name: string) =>
  String(await Effect.runPromise(definitionRevisionNow('Workflow', undefined, name).pipe(Effect.provideService(StoreRoot, root))));

type WorkflowStepSpec = import('./workflows.ts').WorkflowStepSpec;
type WorkflowStepPage = import('objects').WorkflowStepPage;
type WorkflowListing = import('./workflows.ts').WorkflowListing;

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

/** implement ⇄ review, described by its WORKFLOW.md. */
const good = path.join(repo, 'workflows', 'good');
write(
  path.join(good, 'WORKFLOW.md'),
  '---\ndescription: Implement it, then review it, two rounds at most.\n---\n# good\n\nMore about it.\n',
);
write(path.join(good, 'implement.md'), '---\nkind: step\nplace: git\nharness: claude\nmodel: opus\ncheck: npm test\n---\nImplement it.\n');
write(
  path.join(good, 'review.md'),
  '---\nkind: step\nplace: git\nharness: claude\nafter: implement\ntools: Read, Grep\npermissionMode: dontAsk\noutput: review.json\nloop: implement\nrounds: 2\n---\nReview it.\n',
);
write(path.join(good, 'review.json'), again);

/** A reviewer whose `after` is misspelt, which the loader refuses by name. */
const broken = path.join(repo, 'workflows', 'broken');
write(path.join(broken, 'WORKFLOW.md'), '---\ndescription: A reviewer with a misspelt key.\n---\n');
write(path.join(broken, 'implement.md'), '---\nkind: step\nplace: git\n---\nImplement it.\n');
write(path.join(broken, 'review.md'), '---\nkind: step\nplace: git\nafer: implement\n---\nReview it.\n');

write(path.join(repo, 'workflows', 'NOTES.txt'), 'Ideas for workflows.\n');
write(path.join(repo, 'workflows', '.vscode', 'settings.json'), '{}\n');
write(path.join(repo, 'workflows', '.draft', 'implement.md'), '---\nkind: step\nplace: git\n---\nImplement it.\n');
write(path.join(repo, 'workflows', 'agents', 'implementer.md'), '---\nharness: claude\n---\nImplement what you are asked.\n');

addFactory({ name: 'bench', volumes: [repo].map((r) => `${r}:rw`) });
for (const workflow of ['good', 'broken']) attachWorkflow({ factory: 'bench', workflow });

/**
 * The repository's implementer hired into each step of `good` in `bench`, so a start of it there is filled: from the first start on, the
 * step's page in the default factory names `bench` among those that hire into it.
 */
const benchHires = () => {
  for (const step of ['implement', 'review']) hireAgent({ factory: 'bench', agent: 'implementer', step: `good/${step}` });
};

/** Yours, in the store: one step and a one-line page — kept in git, as a person's own workflows may be. */
const mine = path.join(root, 'workflows', 'mine');
write(path.join(mine, 'plan.md'), '---\nkind: step\nplace: git\nharness: codex\ncheck: test -f PLAN.md\nretries: 1\n---\nWrite PLAN.md.\n');
write(path.join(mine, 'WORKFLOW.md'), '---\ndescription: Write PLAN.md.\n---\n');
write(path.join(root, 'workflows', '.git', 'HEAD'), 'ref: refs/heads/main\n');

/** A spec with every key unset but `fields` and the `place: git` every step says. */
const spec = (fields: Partial<WorkflowStepSpec>) => ({
  kind: 'step',
  harness: null,
  model: null,
  effort: null,
  context: null,
  codeMode: null,
  tracing: null,
  after: [],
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
  brief: null,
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
  tally: [],
  loop: null,
  rounds: null,
  routes: null,
  route: null,
  workflow: null,
  forEach: null,
  card: null,
  relabel: null,
  waitsFor: null,
  ...fields,
});

/** What the loader refuses `dir` with. */
const loaderRefusal = (dir: string) => {
  try {
    loadWorkflows(dir);
  } catch (err) {
    return (err as Error).message;
  }
  return assert.fail(`${dir} loaded, and should have been refused`);
};

const post = (body: unknown) =>
  app.request(`/api/namespaces/default/runs?${ON_REPO}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** That a refusal's words open with `head` and name each of `facts`: the facts it is about, never its sentence. */
const tells = (said: string, head: string, facts: string[]) => {
  assert.ok(said.startsWith(head), said);
  for (const fact of facts) assert.ok(said.includes(fact), `${fact}: ${said}`);
};

/** The files in the store's runs directory: a record per run, and anything else anyone wrote there. */
const runFiles = () => [...runFolderNames(root), ...runIds(root)].sort();

/** The tasks filed with the engine: a journal each. */
const filedTasks = () => taskIdsOf(root);

test("a condition's keys and a workflow node's are listed on the spec, the routes and the route as their lines write them", () => {
  const condition = (route: NonNullable<Parameters<typeof specOf>[0]['route']>) =>
    specOf({ name: 'triage', kind: 'condition', after: ['plan'], body: '', routes: { web: ['to-web'], docs: [] }, route });
  const table = condition({ kind: 'table', from: 'plan.surface', table: { web: 'web', docs: 'docs' } });
  assert.deepEqual(
    { kind: table.kind, routes: table.routes, route: table.route, workflow: table.workflow },
    {
      kind: 'condition',
      routes: '{ web: to-web, docs: end }',
      route: '{ from: plan.surface, table: { web: web, docs: docs } }',
      workflow: null,
    },
  );
  assert.equal(condition({ kind: 'script', script: 'routes/pick.ts' }).route, '{ script: routes/pick.ts }');
  assert.equal(condition({ kind: 'judge' }).route, 'judge');
  const node = specOf({ name: 'to-build', kind: 'workflow', after: ['triage'], body: '', workflow: 'build' });
  assert.deepEqual(
    { kind: node.kind, routes: node.routes, route: node.route, workflow: node.workflow },
    { kind: 'workflow', routes: null, route: null, workflow: 'build' },
  );
});

test('a step is listed with the after: its file writes, never the order worked out, so a save from the board writes no covered line back', () => {
  const plan = { name: 'plan', kind: 'step' as const, after: [], body: '', produces: 'scope' };
  const triage = {
    name: 'triage',
    kind: 'condition' as const,
    after: ['plan'],
    body: '',
    routes: { web: ['to-web'], docs: [] },
    route: { kind: 'table' as const, from: 'scope.surface', table: { web: 'web', docs: 'docs' } },
  };
  const toWeb = { name: 'to-web', kind: 'step' as const, after: ['triage'], body: '' };
  const steps = [plan, triage, toWeb];
  assert.deepEqual(
    steps.map((s) => specOf(s, steps).after),
    [[], [], []],
    'the condition, and the producer of what a node reads, are the order worked out: the file writes neither',
  );
  assert.deepEqual([specOf(plan, steps).produces, specOf(triage, steps).produces], ['scope', null]);
});

test("a step's check failure policy is listed on its spec as its line writes it, and null where it says none", () => {
  const policed = specOf({
    name: 'implement',
    kind: 'step',
    after: [],
    body: '',
    check: 'npm test',
    checkFailurePolicy: { rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: [78] } }] },
  });
  assert.equal(policed.checkFailurePolicy, '{ rules: [ { action: FailStep, onExitCodes: { operator: In, values: [78] } } ] }');
  assert.equal(specOf({ name: 'implement', kind: 'step', after: [], body: '', check: 'npm test' }).checkFailurePolicy, null);
});

describe("a person reads the workflows on the board, opens a step's page, and is refused a page that is not there", () => {
  const s = story(test);
  s.test(
    "GET /api/namespaces/default/workflows lists each folder, the repository's then yours (each by its ?origin=): its description, its steps' specs and bodies, its graph, the schemas beside its steps and its other text files — and a folder the loader refuses, with the refusal and no steps",
    async () => {
      const refused = loaderRefusal(broken);
      assert.match(refused, /review: `afer` is not a key a node has/);

      const every = await everyOrigin<WorkflowListing>(app, 'workflows', 'default', ON_REPO);
      const listing = every;
      for (const w of listing)
        assert.equal(
          w.version,
          await revisionOf(w.name),
          `${w.name}: at the revision the api serves it at, which a save from the board carries`,
        );
      assert.deepEqual(listing, [
        {
          name: 'broken',
          from: 'repo',
          dir: broken,
          description: 'A reviewer with a misspelt key.',
          body: null,
          steps: [],
          graph: { roots: [], edges: [], nodes: [] },
          schemas: [],
          files: [],
          sources: markdownOf(broken),
          settings: {},
          folderTeam: false,
          version: await revisionOf('broken'),
          error: refused,
          unfilled: null,
        },
        {
          name: 'good',
          from: 'repo',
          dir: good,
          description: 'Implement it, then review it, two rounds at most.',
          /** Whole: the body below the frontmatter. */
          body: '# good\n\nMore about it.\n',
          /** The WORKFLOW.md is not among the steps. */
          steps: [
            {
              name: 'implement',
              spec: spec({ harness: 'claude', model: 'opus', check: 'npm test' }),
              body: 'Implement it.',
              own: null,
              hired: null,
              layers: null,
              mcp: [],
              output: null,
            },
            {
              name: 'review',
              spec: spec({
                harness: 'claude',
                after: ['implement'],
                tools: ['Read', 'Grep'],
                permissionMode: 'dontAsk',
                output: 'review.json',
                loop: 'implement',
                rounds: 2,
              }),
              body: 'Review it.',
              own: null,
              /** Listed in the default factory, which hires no one. */
              hired: null,
              layers: null,
              mcp: [],
              output: {
                file: 'review.json',
                schema: { type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false },
                owners: { again: { by: 'step', name: 'review', file: 'review.json' } },
              },
            },
          ],
          /** `graphOf` the steps, as a run of it is drawn. */
          graph: {
            roots: ['implement'],
            edges: [
              { from: 'implement', to: 'review', kind: 'after' },
              { from: 'review', to: 'implement', kind: 'loop', rounds: 2 },
            ],
            nodes: [
              { name: 'implement', kind: 'step' },
              { name: 'review', kind: 'step' },
            ],
          },
          schemas: ['review.json'],
          files: [{ path: 'review.json', text: again }],
          sources: markdownOf(good),
          settings: {},
          /** Neither works in folders: a folder team is every step saying `workspace: folder` (folder-run.test.ts lists one). */
          folderTeam: false,
          version: await revisionOf('good'),
          error: null,
          /** Listed in the default factory, whose steps are never unfilled. */
          unfilled: null,
        },
        {
          name: 'mine',
          from: 'user',
          dir: mine,
          description: 'Write PLAN.md.',
          body: null,
          steps: [
            {
              name: 'plan',
              spec: spec({ harness: 'codex', check: 'test -f PLAN.md', retries: 1 }),
              body: 'Write PLAN.md.',
              own: null,
              hired: null,
              layers: null,
              mcp: [],
              output: null,
            },
          ],
          graph: { roots: ['plan'], edges: [], nodes: [{ name: 'plan', kind: 'step' }] },
          schemas: [],
          files: [],
          sources: markdownOf(mine),
          settings: {},
          folderTeam: false,
          version: await revisionOf('mine'),
          error: null,
          unfilled: null,
        },
      ]);
    },
  );
  s.test(
    "GET /api/namespaces/default/workflows/:name/steps/:step?origin= is a step's page: which workflow and step, its body, its file as written, and every key a step may set with its value as the loader read it and what it means",
    async () => {
      const before = [filesOf(good), filesOf(mine)];

      const res = await stepPage('repo', 'good', 'review');
      assert.equal(res.status, 200, await res.clone().text());
      const review = (await res.json()) as WorkflowStepPage;
      assert.deepEqual(
        { ...review, keys: undefined, settings: undefined },
        {
          workflow: 'good',
          from: 'repo',
          dir: good,
          step: 'review',
          body: 'Review it.',
          checks: { chain: [], retries: null, failurePolicy: [] },
          source: fs.readFileSync(path.join(good, 'review.md'), 'utf8'),
          keys: undefined,
          settings: undefined,
          /** This step names no agent, so it says it can do nothing; a step whose agent has skills is further down, in this test. */
          agentSkills: null,
          factory: null,
          /** With no agent, its own words are all a run would be told, before a task no run has given yet. */
          layers: {
            agent: null,
            instructions: null,
            custom: null,
            factory: null,
            agentSkills: [],
            policy: 'Review it.',
            addedSkills: [],
            fence: [],
            task: null,
            via: 'brief',
          },
          hired: null,
          hiredIn: [],
          /** Read in the default factory, which hires no one, so it offers no agent. */
          hiring: { refused: hireRefusalOf(undefined, 'good', null), agents: [] },
          shares: { agent: null, step: { skills: [], mcp: [], rules: [] } },
          layerWords: [
            { layer: 'instructions', words: 0 },
            { layer: 'custom', words: 0 },
            { layer: 'folder', words: null },
            { layer: 'factory', words: 0 },
            { layer: 'policy', words: 2 },
          ],
          recentRuns: [],
        },
      );
      assert.deepEqual(
        review.settings.find((s) => s.key === 'permissionMode'),
        { key: 'permissionMode', value: 'dontAsk', from: 'step', agentValue: null },
        'a step with no agent writes its own fence word',
      );
      assert.equal(review.settings.find((s) => s.key === 'model')?.from, 'default', 'a key nothing sets reads the default');
      assert.deepEqual(
        review.keys,
        rows({
          after: 'implement',
          harness: 'claude',
          permissionMode: 'dontAsk',
          sandbox: null,
          tools: 'Read, Grep',
          output: 'review.json',
          loop: 'implement',
          rounds: '2',
        }),
      );
      assert.deepEqual(
        review.keys.map((k) => k.key),
        [...NODE_KEYS],
        "in the package's order, set or not",
      );

      const plan = (await (await stepPage('user', 'mine', 'plan')).json()) as WorkflowStepPage;
      assert.deepEqual(
        [plan.from, plan.dir, plan.body, plan.source],
        [
          'user',
          mine,
          'Write PLAN.md.',
          '---\nkind: step\nplace: git\nharness: codex\ncheck: test -f PLAN.md\nretries: 1\n---\nWrite PLAN.md.\n',
        ],
      );
      assert.deepEqual(
        plan.keys,
        rows({ harness: 'codex', check: 'test -f PLAN.md', retries: '1' }),
        'yours, and a step that sets counts: each in digits',
      );

      write(path.join(mine, 'notes.md'), '---\nkind: step\nplace: git\n---\nTake notes.\n');
      const notes = (await (await stepPage('user', 'mine', 'notes')).json()) as WorkflowStepPage;
      assert.deepEqual(
        [notes.body, notes.keys],
        ['Take notes.', rows({})],
        'a step that sets nothing but its place: every key, no other set',
      );
      fs.rmSync(path.join(mine, 'notes.md'));

      write(path.join(mine, 'notes.md'), '---\nkind: step\nplace: git\ncontext: 150000\n---\nTake notes.\n');
      const windowed = (await (await stepPage('user', 'mine', 'notes')).json()) as WorkflowStepPage;
      assert.deepEqual(
        windowed.keys,
        rows({ context: '150k' }),
        "a context window, however the file writes it, in the package's one form — the one `renderStep` writes",
      );
      fs.rmSync(path.join(mine, 'notes.md'));

      const said = [{ id: 'take-notes', name: 'Take notes', description: 'Writes down what was decided.', tags: ['notes', 'writing'] }];
      write(
        path.join(root, 'workflows', AGENTS_FOLDER, 'scribe.md'),
        '---\ndescription: Writes things down.\nskills: take-notes\ntools: Read, Skill\nharness: claude\n---\nWrite it down.\n',
      );
      write(
        path.join(root, 'workflows', 'skills', 'take-notes', 'SKILL.md'),
        '---\nname: take-notes\ntitle: Take notes\ndescription: Writes down what was decided.\ntags: ["notes", "writing"]\n---\nWrite it.\n',
      );
      write(path.join(mine, 'notes.md'), '---\nkind: step\nplace: git\nagent: scribe\n---\nTake notes.\n');
      const attached = (await (await stepPage('user', 'mine', 'notes')).json()) as WorkflowStepPage;
      assert.deepEqual(
        attached.agentSkills,
        said,
        "a step that names an agent: what that agent says it can do, its card generated from the skills it gives, is on the step's page beside its keys",
      );
      assert.deepEqual(
        attached.keys.find((k) => k.key === 'harness'),
        { key: 'harness', value: 'claude', meaning: NODE_KEY_MEANINGS.harness },
        "the agent's keys are the step's too",
      );
      assert.equal(attached.layers.instructions, 'Write it down.', "what a run would be told first: the agent's instructions, read now");
      assert.deepEqual(
        attached.shares.agent?.skills,
        [{ name: 'take-notes', from: 'user', foundIn: null, description: 'Writes down what was decided.' }],
        "each skill its agent gives, with where it is found: in your library, so its page is yours'",
      );
      assert.deepEqual(attached.shares.step.skills, [], 'the step writes no skills of its own, so its share has none');
      write(path.join(mine, 'notes.md'), '---\nkind: step\nplace: git\n---\nTake notes.\n');
      assert.equal(
        ((await (await stepPage('user', 'mine', 'notes')).json()) as WorkflowStepPage).agentSkills,
        null,
        'the same step with the line taken off: the agent is not named, so the page says nothing it can do',
      );
      fs.rmSync(path.join(mine, 'notes.md'));
      write(path.join(mine, 'notes.md'), '---\nkind: step\nplace: git\nagent: scribe\n---\nTake notes.\n');
      fs.rmSync(path.join(root, 'workflows', 'skills'), { recursive: true });
      const lost = await stepPage('user', 'mine', 'notes');
      assert.equal(
        ((await lost.json()) as WorkflowStepPage).agentSkills ?? null,
        null,
        'a card that cannot be made — the skill gone — says nothing on the page, and the page is still served',
      );
      fs.rmSync(path.join(mine, 'notes.md'));
      fs.rmSync(path.join(root, 'workflows', AGENTS_FOLDER), { recursive: true });

      assert.deepEqual([filesOf(good), filesOf(mine)], before, 'read, and nothing written');
    },
  );
  s.test(
    "a step's page from an origin that is none (422, naming the origins), for a workflow the namespace does not serve there (404, naming where they are listed), a folder the loader refuses (422, in its words), and a step the folder does not have (404, naming its steps) — nothing read outside the folder",
    async () => {
      const from = await stepPage('elsewhere', 'good', 'review');
      assert.equal(from.status, 422);
      assert.match(((await from.json()) as { message: string }).message, /\belsewhere\b/);

      const unknown = await stepPage('repo', 'nope', 'review');
      assert.equal(unknown.status, 404);
      const { message: error } = (await unknown.json()) as { message: string };
      assert.match(error, /\bnope\b/);
      assert.match(error, /GET \/api\/namespaces\/default\/workflows\b/);
      for (const [where, name] of [
        ['repo', '..%2Fworkflows%2Fgood'],
        ['repo', 'mine'],
        ['user', 'good'],
        ['repo', '.draft'],
        ['user', '.git'],
      ]) {
        assert.equal(
          (await stepPage(where, name, 'implement')).status,
          404,
          `${where} ${name}: found among the folders a source has, never joined onto a path; and yours is not the repository's`,
        );
      }

      const broken = await stepPage('repo', 'broken', 'implement');
      assert.equal(broken.status, 422);

      for (const step of ['nope', 'README', 'review.md', '..%2F..%2Fbroken%2Freview', '..%2Freview.json']) {
        const res = await stepPage('repo', 'good', step);
        assert.equal(res.status, 404, step);
        const said = ((await res.json()) as { message: string }).message;
        assert.ok(
          said.startsWith(`No step '${decodeURIComponent(step)}' in workflow good (${good}). Its steps are: implement, review.`),
          said,
        );
        assert.ok(!said.includes('afer') && !said.includes('"again"'), `${step}: nothing of another file`);
      }
    },
  );
  s.test(
    "a step that names a server its agent does not is listed with its own line in `spec.mcp`, and in `mcp` what its sessions load: the agent's, then its own",
    async (t) => {
      const dir = path.join(repo, 'workflows', 'served');
      write(path.join(dir, 'look.md'), '---\nkind: step\nplace: git\nagent: looker\nmcp: docs, browser\n---\nLook.\n');
      write(path.join(dir, 'plain.md'), '---\nkind: step\nplace: git\nagent: looker\n---\nLook.\n');
      write(path.join(repo, 'workflows', 'agents', 'looker.md'), '---\nharness: claude\nmcp: browser\n---\nYou look.\n');
      t.onTestFinished(() => {
        fs.rmSync(dir, { recursive: true });
        fs.rmSync(path.join(repo, 'workflows', 'agents', 'looker.md'));
      });
      const listed = (await listedIn<WorkflowListing>(app, 'workflows', ON_REPO)).find((w) => w.name === 'served');
      const of = (name: string) => listed?.steps.find((step) => step.name === name);
      assert.deepEqual(
        [of('look')?.spec.mcp, of('look')?.mcp],
        [
          ['docs', 'browser'],
          ['browser', 'docs'],
        ],
      );
      assert.deepEqual([of('plain')?.spec.mcp, of('plain')?.mcp], [[], ['browser']], "the agent's alone is no line of the step");
    },
  );
});

/** A step's page, as the board asks for it: the Workflow's `step` in `default`, from the origin `from`. */
const stepPage = (from: string, name: string, step: string) =>
  app.request(`/api/namespaces/default/workflows/${name}/steps/${step}?origin=${from}&${ON_REPO}`);

/** Every key a step may set, in the package's order, with the values `set` gives over the `place: git` every step says, and its meaning. */
const rows = (set: Record<string, string | null>) =>
  NODE_KEYS.map((key) => ({
    key,
    value: ({ kind: 'step', place: 'git', ...set } as Record<string, string | null>)[key] ?? null,
    meaning: NODE_KEY_MEANINGS[key],
  }));

/** A folder as it is: each file's name and text, to show a read wrote nothing. */
const filesOf = (dir: string) =>
  fs
    .readdirSync(dir)
    .sort()
    .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);

/** The markdown files of the folder `dir` as the listing serves them: each by its name and text, sorted. */
const markdownOf = (dir: string) =>
  filesOf(dir)
    .filter(([name]) => /\.md$/i.test(name ?? ''))
    .map(([name, text]) => ({ path: name, text }));

describe('a person starts runs from the board: the record as `nemia start` writes it, `after` frozen and read, `context` filed at once', () => {
  beforeAll(() => {
    const t = teardowns();
    benchHires();
    return t.end;
  });
  const s = story(test);
  s.test(
    'POST /api/namespaces/default/runs starts a run of the workflow it names as `nemia start` does: the record is written, and nothing is filed',
    async () => {
      assert.deepEqual(runFiles(), []);
      const res = await post({ workflow: 'good', brief: 'Add a cache\n\nKeep it small.\n' });
      assert.equal(res.status, 201);
      const { id } = (await res.json()) as { id: string };
      assert.match(id, /^add-a-cache-keep-it-small-[a-z0-9]+$/);
      assert.equal(res.headers.get('location'), `/api/runs/${id}`);

      assert.deepEqual(runFiles(), [id], 'the record alone: the run froze its folders in the store, and made none of its own');
      const run = runsNow(root).runs.read(id);
      assert.ok(
        fs.existsSync(path.join(root, 'frozen', String(run.workflowFiles))),
        'the workflow folder the run took is kept in the store',
      );
      assert.ok(Object.keys(run.agentFiles ?? {}).length > 0, "its steps' agents are rendered there: bench hires one into each");
      assert.deepEqual(
        {
          repo: run.repo,
          workspace: run.workspace,
          workflowDir: run.workflowDir,
          brief: run.brief,
          isolate: run.isolate,
          branch: run.branch,
          steps: run.steps,
        },
        {
          repo,
          workspace: repo,
          workflowDir: good,
          brief: 'Add a cache\n\nKeep it small.',
          isolate: true,
          branch: 'main',
          steps: { implement: { taskId: null }, review: { taskId: null } },
        },
      );
      assert.equal(run.baseRef, execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim());
      assert.deepEqual(
        stepsRecorded(root, run).map((s) => s.name),
        ['implement', 'review'],
        'the workflow frozen on the record',
      );

      assert.deepEqual(filedTasks(), [], "nothing filed: no task in the engine's store — `nemia tick` files the first step");
      assert.equal(fs.existsSync(path.join(root, 'worktrees')), false, 'and no worktree cut');

      const listed = await listedOf(app, id);
      assert.equal(listed.spec.workflowDir, good, 'the board lists it, with the folder it was started from');
      assert.deepEqual(
        listed.status.steps.map((s) => s.message),
        ['pending', 'pending'],
      );
    },
  );
  s.test(
    "a start as the board sends it is not refused: same-origin through vite's `/api` proxy, which rewrites Host to the api's and leaves the origin header the board's page; and one from a client outside a browser, which sends no Sec-Fetch-Site",
    async () => {
      const records = () => runIds(root).length;
      const before = records();
      for (const headers of [
        { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', origin: 'http://localhost:5173', host: '127.0.0.1:8787' },
        { 'content-type': 'application/json; charset=utf-8', host: 'localhost:8787' },
        { 'content-type': 'Application/JSON', host: '[::1]:8787' },
      ] as Array<Record<string, string>>) {
        const res = await sentWith(headers);
        assert.equal(res.status, 201, `${JSON.stringify(headers)}: ${await res.clone().text()}`);
      }
      assert.equal(records(), before + 3);
    },
  );
  s.test(
    'POST /api/namespaces/default/runs takes `after` and passes it to `startRun`, which freezes it on the record as `nemia start --after` does — and the board reads the run waiting on it',
    async () => {
      parents();
      const res = await post({ workflow: 'good', from: 'repo', brief: 'Once it lands.', after: ['p-running'] });
      assert.equal(res.status, 201, await res.clone().text());
      const { id } = (await res.json()) as { id: string };
      assert.deepEqual(runsNow(root).runs.read(id).after, ['p-running']);
      assert.deepEqual(filedTasks(), [], 'nothing filed');

      const detail = await objectOf(app, id);
      assert.deepEqual([detail.spec.after, detail.status.waiting?.word], [['p-running'], 'waiting on p-running']);

      const none = await post({ workflow: 'good', from: 'repo', brief: 'Right away.', after: [] });
      assert.equal(none.status, 201);
      assert.equal(
        Object.hasOwn(runsNow(root).runs.read(((await none.json()) as { id: string }).id), 'after'),
        false,
        'none to wait on is a run that waits on none: a record with no `after`, as `nemia start` writes without one',
      );
    },
  );
  s.test(
    'POST /api/namespaces/default/runs takes `context` and passes it to `start()`, which freezes it on the record as `nemia start --from` does, and files at once: it waits on none',
    async () => {
      parents();
      const res = await post({ workflow: 'good', from: 'repo', brief: 'Read it.', context: ['p-running'] });
      assert.equal(res.status, 201, await res.clone().text());
      const { id } = (await res.json()) as { id: string };
      assert.deepEqual([runsNow(root).runs.read(id).context, runsNow(root).runs.read(id).after], [['p-running'], undefined]);
      const detail = await objectOf(app, id);
      assert.deepEqual([detail.spec.context, detail.spec.after, detail.status.waiting], [['p-running'], [], null]);
    },
  );
  s.test(
    "POST /api/namespaces/default/runs takes `cards` and passes them to `start()`, which copies each into the run's inputs/cards as `nemia start --card` does",
    async () => {
      fs.mkdirSync(path.join(root, 'inbox'), { recursive: true });
      fs.writeFileSync(path.join(root, 'inbox', 'rows-qeyh.md'), 'Say which rows a run reads.\n');
      const res = await post({ workflow: 'good', from: 'repo', brief: 'Read it.', cards: ['rows-qeyh'] });
      assert.equal(res.status, 201, await res.clone().text());
      const { id } = (await res.json()) as { id: string };
      assert.deepEqual(runsNow(root).runs.read(id).cards, ['rows-qeyh']);
      assert.equal(
        fs.readFileSync(path.join(root, 'runs', id, 'inputs', 'cards', 'rows-qeyh.md'), 'utf8'),
        'Say which rows a run reads.\n',
      );
    },
  );
  s.test(
    "a step's page reads its recent runs off the app's memo: a run whose record has not moved is answered from it, and one written since is on the page",
    async () => {
      const runs = path.join(root, 'runs');
      fs.mkdirSync(runs, { recursive: true });
      const record = (id: string, at: string, dir = good) => ({
        id,
        workspace: root,
        brief: `the brief of ${id}`,
        workflowDir: dir,
        place: { kind: 'folder' },
        steps: { review: { taskId: `${id}-review` } },
        createdAt: at,
      });
      const put = (id: string, at: string, dir?: string) => plantRun(root, id, JSON.stringify(record(id, at, dir)));
      put('r-of-good', '2099-10-16T00:00:00.000Z');

      const { records } = await runtime.runPromise(ReadMemo.useSync((memo) => memo));
      const cold = (await (await stepPage('repo', 'good', 'review')).json()) as WorkflowStepPage;
      assert.ok(
        cold.recentRuns.some((r) => r.id === 'r-of-good'),
        `the fixture run is on the page: ${cold.recentRuns.map((r) => r.id).join(', ')}`,
      );
      assert.ok(records.step.runs.has('r-of-good'), "the page's read went through the app's memo, which now holds the run");

      put('r-since', '2099-10-16T01:00:00.000Z');
      const warm = (await (await stepPage('repo', 'good', 'review')).json()) as WorkflowStepPage;
      assert.deepEqual(
        warm.recentRuns.map((r) => r.id).slice(0, 2),
        ['r-since', 'r-of-good'],
        'a run written since the last read is on the page, and the one before it is answered from the memo',
      );
      assert.deepEqual({ ...warm, recentRuns: cold.recentRuns }, cold, 'and nothing else the page shows changed');
    },
  );
});

/** A start of the repository's `good`, sent with exactly `headers`. */
const sentWith = (headers: Record<string, string>) =>
  app.request(`/api/namespaces/default/runs?${ON_REPO}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ workflow: 'good', from: 'repo', brief: 'Push main to a new remote.' }),
  });

/** The key a 400 of `RunStart`'s decode names, `payload.<key>…`. */
const fieldOf = async (res: Response) =>
  ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
    ?.causes?.[0]?.field ?? '';

describe('POST /api/namespaces/default/runs: what a start refuses, writing nothing, and the name two places have', () => {
  beforeAll(() => {
    benchHires();
  });
  test('an unknown workflow (404, naming the ones there are), a missing or blank brief (422), a body `RunStart` does not read (400, naming the key) — and nothing is written', async () => {
    const before = runFiles();

    const unknown = await post({ workflow: 'nope', brief: 'Do it.' });
    assert.equal(unknown.status, 404);
    const { message: error } = (await unknown.json()) as { message: string };
    assert.ok(error.startsWith("No workflow 'nope' in "), error);
    for (const name of ['broken', 'good', 'mine', 'stats-review']) assert.ok(error.includes(name), error);
    for (const workflow of ['..', 'good/../mine', 'NOTES.txt', '.draft', '.git', '.vscode', 'agents'])
      assert.equal(
        (await post({ workflow, brief: 'Do it.' })).status,
        404,
        `${workflow}: found among the folders, never joined onto a path — \`..\` names none of them, nor does a hidden folder, one with a step in it included, nor \`agents/\`, whose files read as steps`,
      );

    for (const brief of [undefined, '', '  \n']) {
      const res = await post({ workflow: 'good', brief });
      assert.equal(res.status, 422, String(brief));
      assert.ok(((await res.json()) as { message: string }).message.startsWith('A run needs a brief'), String(brief));
    }

    for (const [body, field] of [
      ['not json', 'payload'],
      [[], 'payload'],
      [{ workflow: 'good', brief: 42 }, 'payload.brief'],
      [{ brief: 'Do it.' }, 'payload.workflow'],
      [{ workflow: 'good', brief: 'Do it.', from: 'elsewhere' }, 'payload.from'],
    ] as const) {
      const res = await post(body);
      assert.equal(res.status, 400, JSON.stringify(body));
      const said = await fieldOf(res);
      assert.ok(said.startsWith(field), `${JSON.stringify(body)}: ${said}`);
    }

    assert.deepEqual(runFiles(), before);
    assert.deepEqual(filedTasks(), []);
  });
  test("a start's `workflow` that is not a name, and a `from` that is neither place, are 400s naming the key — and nothing is written", async () => {
    const before = runFiles();
    for (const workflow of ['', '  ', 7, null]) {
      const res = await post({ workflow, brief: 'Do it.' });
      assert.equal(res.status, 400, JSON.stringify(workflow));
      const said = await fieldOf(res);
      assert.ok(said.startsWith('payload.workflow'), `${JSON.stringify(workflow)}: ${said}`);
    }
    for (const from of ['elsewhere', 7, null]) {
      const res = await post({ workflow: 'good', brief: 'Do it.', from });
      assert.equal(res.status, 400, JSON.stringify(from));
      const said = await fieldOf(res);
      assert.ok(said.startsWith('payload.from'), `${JSON.stringify(from)}: ${said}`);
    }
    assert.deepEqual(runFiles(), before);
    assert.deepEqual(filedTasks(), []);
  });
  test("what `startRun` refuses is a 422 — a folder the loader refuses, a step named for another's check, which names itself — and nothing is written", async (t) => {
    const before = runFiles();

    const broke = await post({ workflow: 'broken', brief: 'Do it.' });
    assert.equal(broke.status, 422);

    const clash = path.join(root, 'workflows', 'clash');
    write(path.join(clash, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(clash, 'build.md'), '---\nkind: step\nplace: git\ncheck: npm run build\n---\nBuild it.\n');
    write(path.join(clash, 'build-check.md'), '---\nkind: step\nafter: build\nplace: git\n---\nCheck the build by hand.\n');
    const yoursImplementer = path.join(root, 'workflows', 'agents', 'implementer.md');
    write(yoursImplementer, '---\nharness: claude\n---\nImplement what you are asked.\n');
    t.onTestFinished(() => fs.rmSync(yoursImplementer));
    attachWorkflow({ factory: 'bench', workflow: 'clash' });
    for (const step of ['build', 'build-check']) hireAgent({ factory: 'bench', agent: 'implementer', step: `clash/${step}` });
    assert.equal(
      (
        await listWorkflows(
          engine(process.env),
          { placeService: builtinGitPlace, config: settingsOf(process.env), trace: undefined },
          repo,
          root,
          inRoot,
        )
      ).find((w) => w.name === 'clash')?.error,
      null,
      "the loader reads this folder; `nemia start` refuses it, as the run files build's check as `build-check`",
    );
    const res = await post({ workflow: 'clash', brief: 'Do it.' });
    assert.equal(res.status, 422);
    const { message: error } = (await res.json()) as { message: string };
    assert.ok(error.startsWith('build-check: a step may not be named for another'), error);
    assert.ok(error.includes('build has a `check:`'), error);

    assert.deepEqual(runFiles(), before);
    assert.deepEqual(filedTasks(), []);
  });
  test('`after` that is not a list of run ids is a 400 naming it, before the workflow is looked for — and nothing is written', async () => {
    const before = runFiles();
    for (const after of ['p-running', {}, null, 42, [1], [null], ['p-running', 7], [''], ['  ']]) {
      const res = await post({ workflow: 'good', from: 'repo', brief: 'Do it.', after });
      assert.equal(res.status, 400, JSON.stringify(after));
      const said = await fieldOf(res);
      assert.ok(said.startsWith('payload.after'), `${JSON.stringify(after)}: ${said}`);
    }
    assert.equal(
      (await post({ workflow: 'nope', brief: 'Do it.', after: 'p-running' })).status,
      400,
      'shaped before the folder is read: a workflow nobody has is not what it is told first',
    );
    assert.deepEqual(runFiles(), before);
    assert.deepEqual(filedTasks(), []);
  });
  test('a run `nemia start --after` will not wait on is a 422 naming it — no such run, a cancelled one, one given twice — and nothing is written', async () => {
    parents();
    const before = runFiles();
    const refusedBy = async (after: string[]) => {
      const res = await post({ workflow: 'good', from: 'repo', brief: 'Wait for it.', after });
      assert.equal(res.status, 422, JSON.stringify(after));
      const { message: error } = (await res.json()) as { message: string };
      return error;
    };
    tells(await refusedBy(['no-such-run']), '--after no-such-run: ', ['no run no-such-run', 'nemia get runs']);
    tells(await refusedBy(['p-running', 'p-cancelled']), '--after p-cancelled: ', [
      'cancelled at 2026-09-14T00:30:00.000Z',
      'without --after p-cancelled',
    ]);
    tells(await refusedBy(['p-running', 'p-running']), '--after p-running is given twice', ['one --after']);
    assert.deepEqual(runFiles(), before);
    assert.deepEqual(filedTasks(), []);
  });
  test('`context` with a blank run id is a 400 naming the key, and one the store does not have a 404 in `nemia start --from` words — and nothing is written', async () => {
    parents();
    const before = runFiles();
    for (const context of [[''], ['p-running', '  ']]) {
      const res = await post({ workflow: 'good', from: 'repo', brief: 'Read it.', context });
      assert.equal(res.status, 400, JSON.stringify(context));
      const said = await fieldOf(res);
      assert.ok(said.startsWith('payload.context'), `${JSON.stringify(context)}: ${said}`);
    }
    const missing = await post({ workflow: 'good', from: 'repo', brief: 'Read it.', context: ['no-such-run'] });
    assert.equal(missing.status, 404);
    const missingSaid = ((await missing.json()) as { message: string }).message;
    assert.ok(missingSaid.startsWith('--from no-such-run: '), missingSaid);
    for (const fact of ['no run no-such-run', 'nemia get runs']) assert.ok(missingSaid.includes(fact), `${fact}: ${missingSaid}`);
    assert.deepEqual(runFiles(), before);
    assert.deepEqual(filedTasks(), []);
  });
  test('`cards` with a blank name is a 400 naming the key, and a card the inbox does not have a 404 — and nothing is written', async () => {
    const before = runFiles();
    const blank = await post({ workflow: 'good', from: 'repo', brief: 'Read it.', cards: ['  '] });
    assert.equal(blank.status, 400);
    assert.ok((await fieldOf(blank)).startsWith('payload.cards'));
    const missing = await post({ workflow: 'good', from: 'repo', brief: 'Read it.', cards: ['no-such-card'] });
    assert.equal(missing.status, 404);
    assert.deepEqual(runFiles(), before);
    assert.deepEqual(filedTasks(), []);
  });
  test('REFUSED: a name both the repository and yours have is a 409 until `from` says which, and then starts that one', async (t) => {
    const yours = path.join(root, 'workflows', 'good');
    write(path.join(yours, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(yours, 'implement.md'), '---\nkind: step\nplace: git\n---\nImplement it my way.\n');
    const yoursImplementer = path.join(root, 'workflows', 'agents', 'implementer.md');
    write(yoursImplementer, '---\nharness: claude\n---\nImplement what you are asked.\n');
    t.onTestFinished(() => fs.rmSync(yoursImplementer));
    const before = runFiles();

    const both = await post({ workflow: 'good', brief: 'Do it.' });
    assert.equal(both.status, 409);
    const { message: error } = (await both.json()) as { message: string };
    assert.ok(error.includes(`(${good} and ${yours})`), error);
    assert.ok(error.includes('"from": "repo"'), error);
    assert.deepEqual(runFiles(), before);

    const chosen = await post({ workflow: 'good', from: 'user', brief: 'Do it my way.' });
    assert.equal(chosen.status, 201);
    const run = runsNow(root).runs.read(((await chosen.json()) as { id: string }).id);
    assert.equal(run.workflowDir, yours);
    assert.deepEqual(Object.keys(run.steps), ['implement']);
  });
});

/** A run of the repository's `good` as `nemia start` records one, never filed — and called off, when `cancelledAt` says when. */
function parentRun(id: string, cancelledAt?: string) {
  if (runText(root, id) !== undefined) return;
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo,
      workspace: repo,
      baseRef: head,
      branch: 'main',
      isolate: true,
      brief: `Run ${id}`,
      workflowDir: good,
      stepsFiles: keepSteps(root, loadWorkflows(good)),
      steps: { implement: { taskId: null }, review: { taskId: null } },
      createdAt: '2026-09-14T00:00:00.000Z',
    }),
  );
  if (cancelledAt) plantMarker(root, id, 'cancelled', cancelledAt);
}

/** The runs a start below waits on: written by the first test that needs them, since the tests above count the store's files from empty. */
function parents() {
  parentRun('p-running');
  parentRun('p-cancelled', '2026-09-14T00:30:00.000Z');
}

describe("a Workflow's spec carries its folder's other text files: served sorted, written whole by a PUT, and refused where named twice or misshapen", () => {
  let dir!: string;
  let picture!: Uint8Array<ArrayBuffer>;
  let read!: Awaited<ReturnType<typeof got>>;
  beforeAll(async () => {
    const t = teardowns();
    dir = path.join(root, 'workflows', 'scripted');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: Plan it.\n---\n');
    write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n---\nPlan it.\n');
    write(path.join(dir, 'route.schema.json'), '{"type":"object"}\n');
    write(path.join(dir, 'check.ts'), 'process.exit(0);\n');
    write(path.join(dir, 'old.sh'), 'exit 0\n');
    write(path.join(dir, 'README.MD'), '# Scripted\n');
    picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1]);
    fs.writeFileSync(path.join(dir, 'logo.png'), picture);
    t.onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
    read = await got();
    return t.end;
  });
  const url = '/api/namespaces/default/workflows/scripted';
  const got = async () => (await (await app.request(`${url}?origin=user`)).json()) as import('objects').Workflow;
  const put = (body: unknown) =>
    app.request(url.replace('/api/namespaces/default/', '/api/'), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const files = () => fs.readdirSync(dir).sort();
  test("GET serves the folder's other text files in spec.files, sorted, with no markdown and no picture", () => {
    assert.deepEqual(read.spec.files, [
      { path: 'check.ts', text: 'process.exit(0);\n' },
      { path: 'old.sh', text: 'exit 0\n' },
      { path: 'route.schema.json', text: '{"type":"object"}\n' },
    ]);
  });
  test('REFUSED: a file named both in schemas and in spec.files is a 400, and nothing is written', async () => {
    const res = await put({
      metadata: { resourceVersion: read.metadata.resourceVersion },
      spec: { nodes: read.spec.nodes, files: [{ path: 'route.schema.json', text: '{}\n' }] },
      schemas: [{ file: 'route.schema.json', text: '{}\n' }],
    });
    assert.equal(res.status, 400);
    assert.equal(fs.readFileSync(path.join(dir, 'route.schema.json'), 'utf8'), '{"type":"object"}\n');
    assert.deepEqual(files(), ['README.MD', 'WORKFLOW.md', 'check.ts', 'logo.png', 'old.sh', 'plan.md', 'route.schema.json']);
  });
  test('REFUSED: a spec.files entry whose path is a number is a 400 at that field', async () => {
    const res = await put({
      metadata: { resourceVersion: read.metadata.resourceVersion },
      spec: { nodes: read.spec.nodes, files: [{ path: 7, text: 'x\n' }] },
    });
    assert.equal(res.status, 400);
    assert.match(
      String(((await res.json()) as { details?: { causes?: { field?: unknown }[] } }).details?.causes?.[0]?.field),
      /spec\.files.*0.*path/,
    );
    assert.deepEqual(files(), ['README.MD', 'WORKFLOW.md', 'check.ts', 'logo.png', 'old.sh', 'plan.md', 'route.schema.json']);
  });
  test('PUT with spec.files writes them, removes a text file it leaves out, and leaves the picture', async () => {
    const res = await put({
      metadata: { resourceVersion: read.metadata.resourceVersion },
      spec: {
        nodes: read.spec.nodes,
        files: [
          { path: 'check.ts', text: 'process.exit(1);\n' },
          { path: 'route.schema.json', text: '{"type":"object"}\n' },
        ],
      },
    });
    assert.equal(res.status, 200, await res.clone().text());
    assert.deepEqual(
      files(),
      ['README.MD', 'WORKFLOW.md', 'check.ts', 'logo.png', 'plan.md', 'route.schema.json'],
      'a README in capitals is markdown, never removed',
    );
    assert.equal(fs.readFileSync(path.join(dir, 'check.ts'), 'utf8'), 'process.exit(1);\n');
    assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(dir, 'logo.png'))), picture);
    assert.deepEqual(
      ((await res.json()) as import('objects').Workflow).spec.files?.map((f) => f.path),
      ['check.ts', 'route.schema.json'],
    );
  });
});

describe("a Workflow's spec carries its page's description, needs and body, and a read then a write changes nothing", () => {
  const PAGE =
    '---\ndescription: Builds it.\nneeds:\n  - name: tool\n    message: the tool is installed\n    check: command -v tool\n---\n# Needful\n';
  let dir!: string;
  let read!: Awaited<ReturnType<typeof got>>;
  beforeAll(async () => {
    const t = teardowns();
    dir = path.join(root, 'workflows', 'needful');
    write(path.join(dir, 'plan.md'), '---\nkind: step\nplace: git\n---\nPlan it.\n');
    write(path.join(dir, 'WORKFLOW.md'), PAGE);
    t.onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
    read = await got();
    return t.end;
  });
  const tool = { name: 'tool', message: 'the tool is installed', check: 'command -v tool' };
  const url = '/api/namespaces/default/workflows/needful';
  const got = async () => (await (await app.request(`${url}?origin=user`)).json()) as import('objects').Workflow;
  const put = (body: unknown) =>
    app.request(url.replace('/api/namespaces/default/', '/api/'), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  test('GET serves the description, needs and body in spec, and no readme', () => {
    assert.equal(read.spec.description, 'Builds it.');
    assert.deepEqual(read.spec.needs, [tool]);
    assert.equal(read.spec.body, '# Needful\n');
    assert.equal('readme' in read.spec, false);
    assert.equal('readmeBody' in read.status, false);
  });
  test('PUT of the Workflow as it was read writes the page byte for byte', async () => {
    const res = await put({ metadata: { resourceVersion: read.metadata.resourceVersion }, spec: read.spec });
    assert.equal(res.status, 200, await res.clone().text());
    assert.deepEqual(((await res.json()) as import('objects').Workflow).spec.needs, [tool]);
    assert.equal(fs.readFileSync(path.join(dir, 'WORKFLOW.md'), 'utf8'), PAGE, 'the page as it was');
  });
  test('PUT of a body alone keeps the description and the needs; a description and needs given are written', async () => {
    const now = await got();
    const res = await put({
      metadata: { resourceVersion: now.metadata.resourceVersion },
      spec: { nodes: now.spec.nodes, body: '# Needful, again\n' },
    });
    assert.equal(res.status, 200, await res.clone().text());
    const kept = (await res.json()) as import('objects').Workflow;
    assert.deepEqual(kept.spec.needs, [tool], 'a body alone: the page keeps its own needs');
    assert.equal(kept.spec.description, 'Builds it.');
    assert.equal(kept.spec.body, '# Needful, again\n');
    const other = { name: 'other', message: 'another tool', check: 'command -v other' };
    const replaced = await put({
      metadata: { resourceVersion: kept.metadata.resourceVersion },
      spec: { ...kept.spec, description: 'Builds it again.', needs: [other] },
    });
    assert.equal(replaced.status, 200, await replaced.clone().text());
    const now2 = (await replaced.json()) as import('objects').Workflow;
    assert.deepEqual(now2.spec.needs, [other]);
    assert.equal(now2.spec.description, 'Builds it again.');
  });
  test('PUT of a description over more than one line is refused, and nothing is written', async () => {
    const now = await got();
    const res = await put({
      metadata: { resourceVersion: now.metadata.resourceVersion },
      spec: { nodes: now.spec.nodes, description: 'a\nb' },
    });
    assert.equal(res.status, 422);
    assert.equal(fs.readFileSync(path.join(dir, 'WORKFLOW.md'), 'utf8').includes('Builds it again.'), true);
  });
});

describe("a step's named checks are served as the text a step's key takes, and a read then a write keeps them as the file wrote them", () => {
  const STEP =
    '---\nkind: step\nplace: git\nchecks:\n  - name: test\n    run: npm test\n  - name: lint\n    run: npm run lint\n    after: [test]\n---\nBuild it.\n';
  let dir!: string;
  let read!: Awaited<ReturnType<typeof got>>;
  beforeAll(async () => {
    const t = teardowns();
    dir = path.join(root, 'workflows', 'checked');
    write(path.join(dir, 'WORKFLOW.md'), '---\ndescription: Build it.\n---\n');
    write(path.join(dir, 'implement.md'), STEP);
    t.onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
    read = await got();
    return t.end;
  });
  const url = '/api/namespaces/default/workflows/checked';
  const got = async () => (await (await app.request(`${url}?origin=user`)).json()) as import('objects').Workflow;
  const put = (body: unknown) =>
    app.request(url.replace('/api/namespaces/default/', '/api/'), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  test('GET serves the step, its checks the JSON text of the list its file writes', () => {
    const [implement] = read.spec.nodes;
    assert.equal(implement?.name, 'implement');
    assert.equal(typeof implement?.keys.checks, 'string');
    assert.deepEqual(JSON.parse(String(implement?.keys.checks)), [
      { name: 'test', run: 'npm test' },
      { name: 'lint', run: 'npm run lint', after: ['test'] },
    ]);
  });
  test('PUT of the Workflow as it was read is taken, and the step it writes runs the same checks', async () => {
    const res = await put({ metadata: { resourceVersion: read.metadata.resourceVersion }, spec: read.spec });
    assert.equal(res.status, 200, await res.clone().text());
    const written = fs.readFileSync(path.join(dir, 'implement.md'), 'utf8');
    assert.deepEqual(parseWorkflow('implement', written).checks, parseWorkflow('implement', STEP).checks);
  });
});

describe("a Workflow serves its markdown as written, its page's settings and each step's merged output with who declares each field", () => {
  const PAGE =
    '---\ndescription: Declares things.\nsettings:\n  lightMemoryRequest:\n    type: string\n    description: The memory a light step asks.\n    default: 1Gi\n---\n# Declared\r\n\n  Body with trailing spaces  \n';
  const BAD_PAGE = '---\ndescription: Declares settings that do not read.\nsettings: [oops]\n---\n';
  const INTAKE = '---\nkind: step\nplace: git\nagent: interviewer\noutput: route.schema.json\n---\nAsk what is loose.\n';
  const TIDY = '---\nkind: step\nplace: git\nafter: [intake]\noutput: tidy.schema.json\n---\nTidy up.\n';
  const PLAIN = '---\nkind: step\nplace: git\nafter: [tidy]\n---\nNothing declared.\n';
  const schema = (...fields: string[]) =>
    JSON.stringify({
      type: 'object',
      properties: Object.fromEntries(fields.map((f) => [f, { type: 'string', description: `The ${f}.` }])),
      required: fields,
      additionalProperties: false,
    });
  const url = '/api/namespaces/default/workflows';
  let read!: import('objects').Workflow;
  let bare!: import('objects').Workflow;
  let broken!: import('objects').Workflow;
  let badSettings!: import('objects').Workflow;
  let badListed!: import('objects').WorkflowList['items'][number];
  let listedOne!: import('objects').WorkflowList['items'][number];
  beforeAll(async () => {
    const t = teardowns();
    const base = path.join(root, 'workflows');
    write(path.join(base, 'agents', 'interviewer.md'), '---\noutput: interviewer.schema.json\n---\nInterview.\n');
    write(path.join(base, 'agents', 'interviewer.schema.json'), schema('title', 'problem'));
    const dir = path.join(base, 'declared');
    write(path.join(dir, 'WORKFLOW.md'), PAGE);
    write(path.join(dir, 'intake.md'), INTAKE);
    write(path.join(dir, 'route.schema.json'), schema('handsOver'));
    write(path.join(dir, 'tidy.md'), TIDY);
    write(path.join(dir, 'tidy.schema.json'), schema('swept', 'kept'));
    write(path.join(dir, 'plain.md'), PLAIN);
    write(path.join(dir, 'README.md'), '# Declared\n');
    write(path.join(base, 'bare', 'WORKFLOW.md'), '---\ndescription: Declares no settings.\n---\n');
    write(path.join(base, 'bare', 'one.md'), '---\nkind: step\nplace: git\n---\nOne.\n');
    write(path.join(base, 'unread', 'WORKFLOW.md'), '---\ndescription: Does not load.\n---\n');
    write(path.join(base, 'unread', 'one.md'), '---\nkind: step\nplace: [git\n---\nOne.\n');
    write(path.join(base, 'badsettings', 'WORKFLOW.md'), BAD_PAGE);
    write(path.join(base, 'badsettings', 'one.md'), '---\nkind: step\nplace: git\n---\nOne.\n');
    t.onTestFinished(() => {
      for (const n of ['declared', 'bare', 'unread', 'badsettings']) fs.rmSync(path.join(base, n), { recursive: true, force: true });
      fs.rmSync(path.join(base, 'agents', 'interviewer.md'), { force: true });
      fs.rmSync(path.join(base, 'agents', 'interviewer.schema.json'), { force: true });
    });
    const get = async (n: string) => (await (await app.request(`${url}/${n}?origin=user`)).json()) as import('objects').Workflow;
    [read, bare, broken, badSettings] = await Promise.all([get('declared'), get('bare'), get('unread'), get('badsettings')]);
    badListed = ((await (await app.request(`${url}?origin=user`)).json()) as import('objects').WorkflowList).items.find(
      (i) => i.metadata.name === 'badsettings',
    )!;
    const list = (await (await app.request(`${url}?origin=user`)).json()) as import('objects').WorkflowList;
    listedOne = list.items.find((i) => i.metadata.name === 'declared')!;
    return t.end;
  });
  const step = (name: string) => read.status.steps.find((s) => s.name === name)!;
  test('status.sources holds every markdown file as written, sorted by name, and no other file', () => {
    assert.deepEqual(read.status.sources, [
      { path: 'README.md', text: '# Declared\n' },
      { path: 'WORKFLOW.md', text: PAGE },
      { path: 'intake.md', text: INTAKE },
      { path: 'plain.md', text: PLAIN },
      { path: 'tidy.md', text: TIDY },
    ]);
  });
  test("a folder that does not load still serves each markdown file's text", () => {
    assert.deepEqual(broken.status.steps, []);
    assert.deepEqual(broken.status.sources, [
      { path: 'WORKFLOW.md', text: '---\ndescription: Does not load.\n---\n' },
      { path: 'one.md', text: '---\nkind: step\nplace: [git\n---\nOne.\n' },
    ]);
  });
  test('a page whose settings do not read serves none, and the read and the list still answer with its sources', () => {
    assert.deepEqual(badSettings.status.settings, {});
    assert.deepEqual(badListed.status.settings, {});
    assert.deepEqual(badSettings.status.sources[0], { path: 'WORKFLOW.md', text: BAD_PAGE });
    assert.equal(badSettings.status.sources.length, 2);
  });
  test('status.settings holds what the page declares, and none where it declares none', () => {
    assert.deepEqual(read.status.settings, {
      lightMemoryRequest: { type: 'string', description: 'The memory a light step asks.', default: '1Gi' },
    });
    assert.deepEqual(bare.status.settings, {});
  });
  test("a step with an agent serves its merged output: the agent's fields first, then its own, each with its declarer", () => {
    const output = step('intake').output!;
    assert.deepEqual(Object.keys(output.owners), ['title', 'problem', 'handsOver']);
    assert.deepEqual(Object.keys(output.schema.properties as object), ['title', 'problem', 'handsOver']);
    const agent = { by: 'agent', name: 'interviewer', file: 'interviewer.schema.json' };
    assert.deepEqual(output.owners, {
      title: agent,
      problem: agent,
      handsOver: { by: 'step', name: 'intake', file: 'route.schema.json' },
    });
    assert.equal(output.file, 'route.schema.json');
  });
  test('a step with no agent owns every field of its own output', () => {
    const own = { by: 'step', name: 'tidy', file: 'tidy.schema.json' };
    assert.deepEqual(step('tidy').output!.owners, { swept: own, kept: own });
  });
  test('a step that declares no output serves null', () => {
    assert.equal(step('plain').output, null);
  });
  test('the list keeps the paths of the sources and the settings, and carries no text and no output', () => {
    assert.deepEqual(filesHeld(LISTED_WITHOUT.Workflow, listedOne), []);
    assert.deepEqual(
      listedOne.status.sources.map((s) => Object.keys(s)),
      listedOne.status.sources.map(() => ['path']),
    );
    assert.equal(listedOne.status.sources.length, 5);
    assert.deepEqual(Object.keys(listedOne.status.settings), ['lightMemoryRequest']);
    for (const s of listedOne.status.steps) assert.equal('output' in s, false, s.name);
  });
  test('a read of one holds both new content paths', () => {
    const held = filesHeld(LISTED_WITHOUT.Workflow, read);
    assert.ok(held.includes('status.sources[].text'));
    assert.ok(held.includes('status.steps[].output'));
  });
});
