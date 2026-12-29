/**
 * sdlc as a factory gets it: `nemia template lint` passes it, spawned as a person types it, and `nemia factory add --template` renders
 * it into a
 * factory's tree with every setting written where the template says it: the CI context in each implement check and each landing, the
 * round's check in build's implement check, the landing's refresh in each land's merge and its derived paths in each review, the rules
 * of the pull request's labels in each implement check, the areas in RULES.md, and no expression left in any file. Its way, `github`,
 * is the branch each implement and land check takes and the answer each of their notes opens with: on GitHub where it is set true, and
 * in the checkout by default, where the local check judges each round and the merged tree; a `github` that is no boolean is refused at
 * apply. Each step that writes its own `output:` has its schema beside it in the tree, the template's own bytes; the team is five
 * agents, Ada none of them. Applied with no `--set`, each setting takes its default. Build's design, read with its agent as a run
 * reads it, declares the budgets of the later steps, its asks and its cards by their shapes, and a view of its gate that shows a spec
 * and a cut alike; the cards are filed behind that gate on both of its routes. Quick's review note says both cases of its land, gated or
 * not, and the brief the orchestrator composes for it names the gate under the heading the note reads.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { factoryText } from 'agent-orchestrator/testing';
import path from 'node:path';
import yaml from 'js-yaml';
import { inputGraphOf, loadWorkflows } from 'agent-orchestrator';
import {
  pageSettings,
  parseAgent,
  parseFolder,
  parseWorkflow,
  splitFrontmatter,
  stepFilled,
  writtenAfter,
} from 'agent-orchestrator/workflow';
import { assess, ranShape, workspacePlan } from 'agent-orchestrator/run';
import { fieldNodeOf, fieldsNamed, fieldUnheld, gateViewOf, gateWithAsked } from 'objects';
import { scratch } from 'test-kit/scratch';
import { STATES } from '../add-ons/github-landing/carried/states.ts';
import { LAND_STATES } from '../sdlc/carried/land-states.ts';
import { ADD_ONS, copyOf, filesUnder, nemia, onGithub, rendered, SDLC, storeEnv } from './template.ts';

/** The template, copied once, and applied on one store: on GitHub with every setting set and with none, and in the checkout with none. */
const COPY = copyOf(SDLC);
const TREES = await rendered([
  {
    name: 'set',
    template: COPY,
    ...onGithub([
      'ciCheck=gate',
      'roundCheck=echo round',
      'localCheck=echo local',
      'areas=a, b',
      'pullRequestLabels=work=fix:fix',
      'implementCheck=echo own',
      'landingRefresh=node x.ts cut',
      'landingDerives=a.json',
      'landingInstall=x install',
      'lightMemoryRequest=768Mi',
      'implementMemoryRequest=3Gi',
      'designMemoryRequest=2816Mi',
      'reviewMemoryRequest=2560Mi',
      'checkMemoryRequest=300Mi',
      'implementCheckMemoryRequest=1Gi',
      'localCheckMemoryRequest=2Gi',
      'roundCheckMemoryRequest=3Gi',
    ]),
  },
  { name: 'github', template: COPY, ...onGithub() },
  { name: 'plain', template: COPY },
  {
    name: 'own',
    template: COPY,
    sets: ['implementCheck=echo own', 'lightMemoryRequest=', 'implementMemoryRequest=', 'designMemoryRequest=', 'reviewMemoryRequest='],
  },
  {
    name: 'emptied',
    template: COPY,
    ...onGithub(['checkMemoryRequest=', 'implementCheckMemoryRequest=', 'localCheckMemoryRequest=', 'roundCheckMemoryRequest=']),
  },
]);

/** The tree of the factory `name`, which the controller seeded. */
const treeOf = (name: string) => {
  const tree = TREES[name]?.tree;
  assert.ok(tree, `${name} was rendered: ${JSON.stringify(TREES[name]?.conditions)}`);
  return tree;
};

/** The values the factory whose tree is `tree` holds for its settings. */
const heldIn = (tree: string) => {
  const [name, found] = Object.entries(TREES).find(([, one]) => one.tree === tree) ?? [];
  return (JSON.parse(factoryText(found?.store ?? '', name ?? '') ?? '{}') as { settings?: Record<string, string | number | boolean> })
    .settings;
};

/** The step `workflow/step` of the tree `tree`, filled with the factory's settings as the workflow loads: its frontmatter, and its body. */
function stepIn(tree: string, workflow: string, step: string) {
  const file = `workflows/${workflow}/${step}.md`;
  const page = fs.readFileSync(path.join(tree, `workflows/${workflow}/WORKFLOW.md`), 'utf8');
  const filled = stepFilled(step, fs.readFileSync(path.join(tree, file), 'utf8'), pageSettings(page), heldIn(tree));
  const { block, body } = splitFrontmatter(file, filled);
  return { front: (yaml.load(block ?? '') ?? {}) as Record<string, unknown>, body };
}

/**
 * `checks`, held to the chain `checkOf` joins them as: each after the one above it, by naming no `after:` (the default) or naming that
 * one alone, and the first after none.
 * @param at The step, for the failure's words.
 * @param checks The step's `checks:`, as its frontmatter holds them.
 */
const chained = (at: string, checks: readonly { name?: unknown; run?: unknown; after?: unknown }[]) => {
  checks.forEach((c, i) => {
    const above = i === 0 ? [] : [checks[i - 1].name];
    if (c.after !== undefined) assert.deepEqual([c.after].flat(), above, `${at}'s check ${String(c.name)} runs after the one above it`);
  });
  return checks;
};

/**
 * The check of the step `workflow/step` of `tree`: its `check:`; or its `checks:` as one line, each joined to the one before it by `&&`,
 * the order the pass runs sdlc's chained checks in, the conditions a program writes left out; or a command node's `run:`, which runs with
 * the same frozen folders.
 */
const checkOf = (tree: string, workflow: string, step: string) => {
  const { front } = stepIn(tree, workflow, step);
  const checks = typeof front.checks === 'string' ? (JSON.parse(front.checks) as unknown) : front.checks;
  if (Array.isArray(checks))
    return chained(`${workflow}/${step}`, checks)
      .flatMap((c) => (c.run === undefined ? [] : [String(c.run)]))
      .join(' && ');
  return String(front.check ?? front.run ?? '');
};

/** A file of a workflow's own folder, which keeps each setting expression as it is written until the workflow loads. */
const WORKFLOW_FILE = /^workflows\/(build|front-door|intake|quick)\/[^/]+$/;

/** The steps whose check and note differ by way. */
const WAYS = [
  ['build', 'implement'],
  ['quick', 'implement'],
] as const;

/** The opening of the local check's branch, which a factory with github-landing takes when CI is declared and any other never does. */
const LOCAL_OPENS = 'if [ -f "$WF_CARRIED_FILES/pull-request.ts" ] && node "$WF_CARRIED_FILES/pull-request.ts" declares-ci; then ';

/** The words an implement step's note holds on the way `github`: the passage its landing add-on adds, and no other. */
const answer = (github: boolean) =>
  github ? /\*\*Give the pull request its title and its description in your closeout\*\*/ : /This factory has no remote: nothing is pushed/;

/** The words each review step's note opens its passage with, by workflow, on GitHub and in the checkout. */
const REVIEW_OPENS = {
  build: {
    github: /The implement step's check ran the repository's round check/,
    checkout: /This factory has no remote: there is no pull request/,
  },
  quick: { github: /\*\*Nothing ran the suite on this machine\.\*\*/, checkout: /\*\*The local check judged this round\.\*\*/ },
} as const;

/** Asserts each implement and review note of `tree` holds the passage of the way `github` and not the other. */
function keepsOneWay(tree: string, github: boolean) {
  for (const [workflow, step] of WAYS) {
    const body = stepIn(tree, workflow, step).body;
    assert.match(body, answer(github), `${workflow}/${step}'s note holds the way`);
    assert.doesNotMatch(body, answer(!github), `${workflow}/${step}'s note holds no passage of the other way`);
  }
  for (const [workflow, opens] of Object.entries(REVIEW_OPENS)) {
    const body = stepIn(tree, workflow, 'review').body;
    assert.match(body, github ? opens.github : opens.checkout, `${workflow}/review keeps the passage that applies`);
    assert.doesNotMatch(body, github ? opens.checkout : opens.github, `${workflow}/review keeps no passage of the other way`);
  }
}

/** `--check` with the CI context `name`, quoted or bare. */
const ciCheck = (name: string) => new RegExp(`--check "?${name}"?(?=[\\s;]|$)`, 'm');

test('nemia template lint passes sdlc and prints its digest', () => {
  const env = storeEnv(scratch('nemia-sdlc-lint-'));
  const real = nemia(env, 'template', 'lint', SDLC);
  assert.equal(real.code, 0, real.err);
  assert.match(real.out, /^digest of the content: sha256:[0-9a-f]{64}$/m);
});

/** A store whose daemon recorded what Claude Code lists of the team's models: each id, with the alias that resolves to it. */
const recordedStore = () => {
  const env = storeEnv(scratch('nemia-sdlc-models-'));
  const root = env.WF_ROOT ?? '';
  fs.mkdirSync(root, { recursive: true });
  const models = [
    { id: 'claude-opus-5-6', aliases: ['opus'], name: 'Opus 5.6', keepsAuto: true },
    { id: 'claude-haiku-5-5', aliases: ['haiku'], name: 'Haiku 5.5', keepsAuto: true },
  ];
  fs.writeFileSync(path.join(root, 'models.json'), JSON.stringify({ claude: { at: '2026-11-26T10:00:00.000Z', models } }));
  return env;
};

test('nemia template lint, where the store records what Claude Code lists, passes sdlc and refuses an agent naming the alias `opus`', () => {
  const env = recordedStore();
  const real = nemia(env, 'template', 'lint', SDLC);
  assert.equal(real.code, 0, real.err);
  const aliased = copyOf(SDLC, { 'agents/grace/agent.yaml': (text) => text.replace('model: claude-opus-5-6', 'model: opus') });
  const refused = nemia(env, 'template', 'lint', aliased);
  assert.notEqual(refused.code, 0);
  assert.match(refused.err, /claude-opus-5-6/, 'the refusal names the id the alias resolves to');
});

test('applied with every setting set, each is written where the template says, and no expression is left', () => {
  const tree = treeOf('set');
  const build = checkOf(tree, 'build', 'implement');
  assert.ok(build.includes('{ echo round; }'), build);
  for (const [workflow, step] of WAYS) {
    const check = checkOf(tree, workflow, step);
    assert.ok(check.includes(LOCAL_OPENS), `${workflow}/${step} asks whether CI is declared:\n${check}`);
    assert.ok(check.includes('; else { echo local; }; fi'), `and its other way is the local check the factory set:\n${check}`);
  }
  keepsOneWay(tree, true);
  assert.ok(fs.readFileSync(path.join(tree, 'RULES.md'), 'utf8').includes('a, b'));
  assert.deepEqual(
    filesUnder(tree)
      .filter((file) => !WORKFLOW_FILE.test(file))
      .filter((file) => fs.readFileSync(path.join(tree, file), 'utf8').includes('${{')),
    [],
    "every file but a workflow's keeps no expression: a workflow's are written when it loads",
  );
});

/**
 * The enabled `checks:` of the step `workflow/step` of `tree`, as its frontmatter holds them: each a name and a `run` line or a
 * `condition`.
 */
const checksIn = (tree: string, workflow: string, step: string) => {
  const { front } = stepIn(tree, workflow, step);
  const checks = typeof front.checks === 'string' ? (JSON.parse(front.checks) as unknown) : front.checks;
  const all = (Array.isArray(checks) ? checks : []) as { name: string; run?: string; condition?: string; enabled?: unknown }[];
  return all.filter((c) => c.enabled !== false && c.enabled !== 'false');
};

/** The factory program `name` of `tree`, as the rendered wiring holds it: its `run:` line and the conditions it writes. */
const programIn = (tree: string, name: string) => {
  const wiring = JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as {
    programs?: Record<string, { run: string; writes: string[]; states?: Record<string, string[]> }>;
  };
  const program = wiring.programs?.[name];
  assert.ok(program, `${name} is in the tree's wiring`);
  return program;
};

test('on GitHub the round and the landing wait on the conditions the ci-watch program writes, with no check that waits on CI; in the checkout they wait on none', () => {
  const set = treeOf('set');
  const program = programIn(set, 'ci-watch');
  assert.deepEqual(program.writes, ['pushed', 'ci', 'base-ci']);
  assert.deepEqual(program.states, STATES, 'the words its program.yaml declares are the ones its scripts write');
  assert.ok(
    program.run.includes(
      'ci-watch.ts" --check "gate" --wait-on-ci "true" --refresh "node x.ts cut" --derives "a.json" --install "x install" --labels "work=fix:fix"',
    ),
    program.run,
  );
  for (const workflow of ['build', 'quick']) {
    const implement = checksIn(set, workflow, 'implement');
    assert.deepEqual(
      implement.map((c) => c.name),
      workflow === 'build'
        ? ['probe', 'parts', 'own', 'local', 'push', 'round', 'ci']
        : ['size', 'probe', 'parts', 'own', 'local', 'push', 'ci'],
      `${workflow}/implement holds github-landing's checks after sdlc's, and ends on the ci condition`,
    );
    assert.deepEqual(
      implement.filter((c) => c.condition !== undefined).map((c) => [c.name, c.condition]),
      [
        ['push', 'pushed'],
        ['ci', 'ci'],
      ],
      `${workflow}: the push and CI are conditions, so no check of the step meets GitHub`,
    );
    const land = loaded('set', workflow).find((step) => step.name === 'land');
    assert.deepEqual(land?.waitsFor, ['turn', 'ci', 'landed', 'base-ci'], `${workflow}/land waits on the four conditions`);
    for (const c of implement.filter((c) => c.run !== undefined))
      assert.doesNotMatch(
        c.run ?? '',
        /node "[^"]*pull-request\.ts" (?!declares-ci)|landing\.ts" base-ci|\bgit push\b/,
        `${workflow}: ${c.name} pushes nothing and waits on no CI`,
      );
  }
  const plain = treeOf('plain');
  for (const workflow of ['build', 'quick'])
    assert.deepEqual(
      checksIn(plain, workflow, 'implement').filter((c) => c.condition !== undefined),
      [],
      `${workflow}: the round waits on no condition with local-landing`,
    );
});

test('each land program declares the words land.ts writes its conditions with, and the one in the checkout writes `landed` alone', () => {
  const [github, local] = [programIn(treeOf('set'), 'land'), programIn(treeOf('plain'), 'land')];
  assert.deepEqual([github.writes, github.states], [['turn', 'landed'], LAND_STATES.github]);
  assert.deepEqual([local.writes, local.states], [['landed'], LAND_STATES.local]);
});

test('applied with no --set, each setting takes its default', () => {
  const github = treeOf('github');
  assert.match(programIn(github, 'ci-watch').run, ciCheck('ci'), 'the ci-watch program reads the default CI context');
  assert.ok(
    programIn(github, 'ci-watch').run.includes('--refresh "" --derives "" --install "" --labels ""'),
    'and refreshes and labels nothing by default',
  );
  const build = checkOf(github, 'build', 'implement');
  assert.ok(build.includes('{ npm run --if-present check; }'), build);
  keepsOneWay(github, true);
  const tree = treeOf('plain');
  for (const [workflow, step] of WAYS) {
    const check = checkOf(tree, workflow, step);
    assert.ok(
      check.includes('; else { node "$WF_CARRIED_FILES/local-check.ts" --runner npm; }; fi'),
      `the local check it runs is the carried local-check.ts:\n${check}`,
    );
    assert.doesNotMatch(check, /pull-request\.ts" push|round/, `${workflow}/${step} pushes nothing in the checkout`);
  }
  keepsOneWay(tree, false);
  assert.ok(fs.readFileSync(path.join(tree, 'RULES.md'), 'utf8').includes('the top-level folders of the repository'));
});

/**
 * What each check of an implement step asks of the machine, by the way the tree `name` was rendered: its own amount, else its step's
 * `checkMemory:`, and null where neither names one, for the daemon's default. A condition runs nothing, so it is told as one.
 */
const asksOf = (name: string, workflow: string) => {
  const implement = loaded(name, workflow).find((step) => step.name === 'implement');
  return Object.fromEntries(
    (implement?.checks ?? []).map((check) => [
      check.name,
      check.condition === undefined ? (check.memoryRequest ?? implement?.checkMemory ?? null) : 'a condition',
    ]),
  );
};

describe('what each check of implement asks of the machine: the small default, but for the heavy ones, which name their own amount', () => {
  const conditions = { push: 'a condition', ci: 'a condition' };
  const small = { probe: '256Mi', parts: '256Mi', own: '256Mi' };
  const rows = [
    ['plain', 'build', { ...small, local: '2560Mi' }],
    ['plain', 'quick', { size: '256Mi', ...small, local: '2560Mi' }],
    ['github', 'build', { ...small, local: '2560Mi', round: '2560Mi', ...conditions }],
    ['github', 'quick', { size: '256Mi', ...small, local: '2560Mi', ...conditions }],
    ['set', 'build', { probe: '300Mi', parts: '300Mi', own: '1Gi', local: '2Gi', round: '3Gi', ...conditions }],
    ['set', 'quick', { size: '300Mi', probe: '300Mi', parts: '300Mi', own: '1Gi', local: '2Gi', ...conditions }],
    ['emptied', 'build', { probe: null, parts: null, own: null, local: null, round: null, ...conditions }],
    ['emptied', 'quick', { size: null, probe: null, parts: null, own: null, local: null, ...conditions }],
  ] as const;
  for (const [name, workflow, asked] of rows) test(`${name}: ${workflow}`, () => assert.deepEqual(asksOf(name, workflow), asked));
});

/**
 * What each workflow of sdlc waits on, step by step, in the order the loader works out: the order the hand-written `after:` lines
 * gave before.
 */
const ORDER: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  build: {
    design: [],
    'file-cards': ['design'],
    next: ['design'],
    implement: ['next'],
    'start-parts': ['next'],
    review: ['implement'],
    land: ['review'],
  },
  quick: { implement: [], review: ['implement'], land: ['review'] },
  intake: { intake: [], next: ['intake'], 'file-cards': ['next'], 'to-build': ['next'], 'to-quick': ['next'] },
  'front-door': {
    door: [],
    answer: ['door'],
    backlog: ['door'],
    'to-build': ['door'],
    'to-intake': ['door'],
    'to-quick': ['door'],
  },
};

test("each workflow's order is worked out from what its nodes consume and from its routes, and is the order its after: lines gave", () => {
  for (const name of ['set', 'plain'] as const) {
    for (const [workflow, order] of Object.entries(ORDER)) {
      const steps = loaded(name, workflow);
      assert.deepEqual(
        Object.fromEntries(steps.map((s) => [s.name, s.after])),
        order,
        `${name}: ${workflow} waits as it did when its \`after:\` lines were written by hand`,
      );
    }
  }
});

test("a build run's graph draws each hand-off: the spec, the change implement makes, the findings review makes", () => {
  const edgesOf = (workflow: string) =>
    inputGraphOf(loaded('plain', workflow)).edges.filter((e) => e.kind !== 'after' && e.kind !== 'route');
  assert.deepEqual(edgesOf('build'), [
    { from: 'design', to: 'file-cards', kind: 'consumes', thing: 'spec' },
    { from: 'design', to: 'next', kind: 'consumes', thing: 'spec' },
    { from: 'design', to: 'implement', kind: 'consumes', thing: 'spec' },
    { from: 'design', to: 'review', kind: 'consumes', thing: 'spec' },
    { from: 'implement', to: 'review', kind: 'consumes', thing: 'change' },
    { from: 'review', to: 'implement', kind: 'loop', rounds: 5, thing: 'findings' },
    { from: 'design', to: 'start-parts', kind: 'consumes', thing: 'spec' },
  ]);
  assert.deepEqual(edgesOf('quick'), [
    { from: 'implement', to: 'review', kind: 'consumes', thing: 'change' },
    { from: 'review', to: 'implement', kind: 'loop', rounds: 2, thing: 'findings' },
  ]);
});

test('after: is written only where nothing is handed on: the landing of build and quick', () => {
  for (const workflow of ['build', 'quick', 'intake', 'front-door']) {
    const steps = loaded('plain', workflow);
    const written = steps.filter((s) => writtenAfter(s, steps).length > 0).map((s) => s.name);
    assert.deepEqual(written, workflow === 'build' || workflow === 'quick' ? ['land'] : [], workflow);
  }
});

test("the factory's landing refresh and local check reach the landing program as its flags, and both reviews' notes name the paths it derives", () => {
  const program = programIn(treeOf('set'), 'land');
  assert.deepEqual(program.writes, ['turn', 'landed']);
  assert.ok(
    program.run.includes(
      'land.ts" --github true --check "gate" --refresh "node x.ts cut" --derives "a.json" --install "x install" --local-check \'echo local\'',
    ),
    program.run,
  );
  for (const workflow of ['build', 'quick'])
    assert.ok(stepIn(treeOf('set'), workflow, 'review').body.includes('`a.json`'), `${workflow}/review names the derived paths`);
  const github = programIn(treeOf('github'), 'land').run;
  assert.ok(
    github.includes('--github true --check "ci" --refresh "" --derives "" --install ""'),
    'unset, each is given empty, which the program takes as no refresh and no install',
  );
  assert.ok(github.endsWith('--parallel false'), `unset, landingParallel lands one run at a time: ${github}`);
  const plain = programIn(treeOf('plain'), 'land').run;
  assert.ok(plain.includes('--github false --check ci'), plain);
  assert.ok(plain.includes('--local-check \'node "$WF_CARRIED_FILES/local-check.ts" --runner npm\''), plain);
});

test("build's and quick's implement try again on their own twice when their check refuses, either way, and land never does", () => {
  for (const name of ['set', 'plain'])
    for (const workflow of ['build', 'quick']) {
      assert.equal(stepIn(treeOf(name), workflow, 'implement').front.retries, 2, `${name}: ${workflow}/implement`);
      assert.equal(stepIn(treeOf(name), workflow, 'land').front.retries, undefined, `${name}: ${workflow}/land waits on a person`);
    }
});

test("build's and quick's implement and review load the github MCP server where github is true, and no step does where it is false, writing no mcp: line", () => {
  for (const workflow of ['build', 'quick']) {
    const withServer = ['implement', 'review'];
    for (const step of loaded('set', workflow))
      assert.deepEqual(step.mcp, withServer.includes(step.name) ? ['github'] : undefined, `set: ${workflow}/${step.name}`);
    for (const step of loaded('plain', workflow)) assert.equal(step.mcp, undefined, `plain: ${workflow}/${step.name}`);
    for (const step of withServer)
      assert.equal(Object.hasOwn(stepIn(treeOf('plain'), workflow, step).front, 'mcp'), false, `plain: ${workflow}/${step}`);
  }
});

test('the land steps are wait nodes, with no session, no agent and no workspace, which load either way', () => {
  for (const workflow of ['build', 'quick'])
    for (const [name, waitsFor] of [
      ['set', ['turn', 'ci', 'landed', 'base-ci']],
      ['plain', ['landed']],
    ] as const) {
      const land = loaded(name, workflow).find((step) => step.name === 'land');
      assert.deepEqual(land?.waitsFor, waitsFor, `${name}: ${workflow}/land`);
      assert.equal(land?.agent, undefined, `${name}: ${workflow}/land has no agent`);
      assert.equal(stepIn(treeOf(name), workflow, 'land').body.trim(), '', `${name}: ${workflow}/land has no instruction`);
    }
});

test('every condition the implement and land steps wait on is written by exactly one program of the factory', () => {
  const tree = treeOf('set');
  const writers = (name: string) => ['ci-watch', 'land'].filter((program) => programIn(tree, program).writes.includes(name));
  for (const workflow of ['build', 'quick'])
    for (const name of loaded('set', workflow).find((step) => step.name === 'land')?.waitsFor ?? [])
      assert.equal(writers(name).length, 1, `${workflow}/land waits on ${name}, written by ${writers(name).join(', ') || 'no program'}`);
  for (const name of ['pushed', 'ci']) assert.deepEqual(writers(name), ['ci-watch'], `implement waits on ${name}`);
  assert.deepEqual(programIn(tree, 'land').writes, ['turn', 'landed']);
  assert.deepEqual(programIn(tree, 'ci-watch').writes, ['pushed', 'ci', 'base-ci']);
});

test("the factory's local check holds no single quote, which the landing program is handed it inside", () => {
  const manifest = fs.readFileSync(path.join(SDLC, 'nemia.yaml'), 'utf8');
  const given = /localCheck:\n(?:.*\n)*?\s+default: (.*)\n/.exec(manifest)?.[1] ?? '';
  assert.ok(given.includes('local-check.ts'), given);
  assert.ok(!given.includes("'"), `the default of localCheck holds no single quote: ${given}`);
  assert.ok(manifest.includes('holds no single quote'), "localCheck's description says so");
});

test('nemia.yaml hires five agents and no release engineer, and its settings keep no memory for a land check', () => {
  const manifest = fs.readFileSync(path.join(SDLC, 'nemia.yaml'), 'utf8');
  assert.ok(!manifest.includes('landingCheckMemory'));
  assert.match(manifest, /Five agents fill their steps/);
  assert.ok(manifest.includes('--gate review'), 'the description says where a person approves before a landing');
  assert.ok(!/^ {4}(build|quick)\/land:/m.test(manifest), 'no hire for a land step');
  assert.ok(!/\botto\b/i.test(manifest));
});

test("each step with a session asks the memory the factory sets for it and no other step does, a default where it sets none, and the daemon's default where it sets it empty", () => {
  const asks = [
    ['front-door', 'door', '1Gi', '768Mi'],
    ['front-door', 'answer', '1Gi', '768Mi'],
    ['intake', 'intake', '1Gi', '768Mi'],
    ['build', 'implement', '4Gi', '3Gi'],
    ['quick', 'implement', '4Gi', '3Gi'],
    ['build', 'design', '3Gi', '2816Mi'],
    ['build', 'review', '3Gi', '2560Mi'],
    ['quick', 'review', '3Gi', '2560Mi'],
  ];
  for (const [workflow, step, plain, set] of asks) {
    const front = (name: string) => stepIn(treeOf(name), workflow, step).front;
    assert.equal(front('plain').memoryRequest, plain, `plain: ${workflow}/${step}`);
    assert.equal(front('set').memoryRequest, set, `set: ${workflow}/${step}`);
    assert.equal(Object.hasOwn(front('own'), 'memoryRequest'), false, `own: ${workflow}/${step} writes no line`);
    assert.equal(
      loaded('plain', workflow).find((one) => one.name === step)?.memoryRequest,
      plain,
      `${workflow}/${step} is loaded with its ask`,
    );
  }
  const asking = ['front-door', 'intake', 'build', 'quick'].flatMap((workflow) =>
    loaded('set', workflow).flatMap((step) => (step.memoryRequest === undefined ? [] : [`${workflow}/${step.name} ${step.memoryRequest}`])),
  );
  assert.deepEqual(asking.sort(), asks.map(([workflow, step, , set]) => `${workflow}/${step} ${set}`).sort(), 'no other step names an ask');
});

/** The steps of `workflow` in the factory `name`'s tree, loaded as a start of it in the factory loads them: with the factory's hires. */
function loaded(name: string, workflow: string) {
  const tree = treeOf(name);
  const { hires } = JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as { hires: Record<string, string> };
  const agents = Object.fromEntries(
    Object.entries(hires).flatMap(([step, agent]) => (step.startsWith(`${workflow}/`) ? [[step.slice(workflow.length + 1), agent]] : [])),
  );
  const store = TREES[name]?.store ?? '';
  return loadWorkflows(
    path.join(tree, 'workflows', workflow),
    { home: store },
    { factory: 'sdlc', workflow, agents, settings: heldIn(tree) },
  );
}

test("build's implement and start-parts, the followers of next that route apart, continue design's workspace, so implement is on the run's branch", () => {
  const steps = loaded('set', 'build');
  const run = { steps: { design: { taskId: 't-design', workspace: '/wt/run', branch: 'wf/r-1/run' } } };
  for (const name of ['implement', 'start-parts']) {
    const follower = steps.find((s) => s.name === name);
    assert.ok(follower, `${name} is a step of build`);
    const cut = ranShape(run, steps, follower);
    assert.deepEqual(workspacePlan(cut.steps, cut.step), { kind: 'inherit', from: 'design' }, `${name} continues design's branch`);
  }
});

test("the fields the push reads of an implement step's closeout are fields each implement step sdlc ships declares, so no read of them is refused", () => {
  const pushed = fs.readFileSync(path.join(ADD_ONS, 'github-landing', 'carried', 'pushed.ts'), 'utf8');
  const asked = fieldsNamed(/'--fields',\s*'([^']+)'/.exec(pushed)?.[1] ?? '');
  assert.ok(asked.length > 0, 'the push names the fields it reads');
  const implementing = fs
    .readdirSync(path.join(SDLC, 'workflows'))
    .flatMap((workflow) => loaded('set', workflow).flatMap((step) => (step.name === 'implement' ? [{ workflow, step }] : [])));
  assert.deepEqual(implementing.map(({ workflow }) => workflow).sort(), ['build', 'quick']);
  for (const { workflow, step } of implementing)
    assert.equal(
      fieldUnheld(asked, [Object.keys(step.output?.schema.properties ?? {})]),
      null,
      `${workflow}/implement declares ${asked.join(', ')}`,
    );
});

test('every workflow sdlc ships loads as a start loads it, each way, every step and node naming its place or waiting', () => {
  const workflows = fs
    .readdirSync(path.join(SDLC, 'workflows'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(
    workflows,
    ['build', 'front-door', 'intake', 'quick'],
    "the stats review is Nemia's, shipped by the package, and sdlc ships none of it",
  );
  for (const name of ['set', 'plain', 'own'])
    for (const workflow of workflows) {
      const steps = loaded(name, workflow);
      assert.ok(steps.length > 0, `${name}: ${workflow} has steps`);
      for (const step of steps)
        assert.ok(step.place !== undefined || step.waitsFor !== undefined, `${name}: ${workflow}/${step.name} names its place`);
    }
});

test('each workflow sdlc ships says what it is for in one line of at most 120 characters, and its rendered page holds that line and the body the template ships, with no README beside it', () => {
  for (const workflow of ['build', 'front-door', 'intake', 'quick']) {
    const source = path.join(SDLC, 'workflows', workflow);
    const page = path.join(source, 'WORKFLOW.md');
    const description = (
      (yaml.load(splitFrontmatter(page, fs.readFileSync(page, 'utf8')).block ?? '') as { description?: string } | null)?.description ?? ''
    ).trim();
    assert.ok(
      description.length > 0 && description.length <= 120 && !description.includes('\n'),
      `${workflow}: ${JSON.stringify(description)}`,
    );
    assert.equal(fs.existsSync(path.join(source, 'README.md')), false, `${workflow} ships no README`);
    for (const name of ['set', 'plain', 'own']) {
      const rendered = path.join(treeOf(name), 'workflows', workflow);
      assert.equal(fs.existsSync(path.join(rendered, 'README.md')), false, `${name}: ${workflow} renders no README`);
      const { block, body } = splitFrontmatter(`${workflow}/WORKFLOW.md`, fs.readFileSync(path.join(rendered, 'WORKFLOW.md'), 'utf8'));
      assert.equal((yaml.load(block ?? '') as { description?: string }).description, description, `${name}: ${workflow}'s page says it`);
      assert.equal(
        body.trim(),
        splitFrontmatter(page, fs.readFileSync(page, 'utf8')).body.trim(),
        `${name}: ${workflow}'s page carries the body the template ships`,
      );
    }
  }
});

/** The code `change.ts` exits with, read from its shipped text: it imports nothing and exports nothing. */
const changeExit = () => {
  const found = /^const PERSONS_EXIT = (\d+);$/m.exec(fs.readFileSync(path.join(SDLC, 'workflows', 'quick', 'change.ts'), 'utf8'));
  assert.ok(found, 'change.ts declares its PERSONS_EXIT');
  return Number(found[1]);
};

test("build's and quick's implement load with a policy that fails the step on 78, the code sdlc's scripts exit with for a person's refusal", () => {
  assert.equal(changeExit(), 78);
  for (const name of ['set', 'plain'])
    for (const workflow of ['build', 'quick']) {
      const steps = loaded(name, workflow);
      assert.deepEqual(
        steps.find((step) => step.name === 'implement')?.checkFailurePolicy,
        { rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: [78] } }] },
        `${name}: ${workflow}/implement waits on the person for a refusal only a person answers`,
      );
      assert.equal(steps.find((step) => step.name === 'land')?.checkFailurePolicy, undefined, `${name}: ${workflow}/land has none`);
    }
});

/** The end of the parts.ts clause, the last of sdlc's own scripts that both ways run. */
const PARTS_END = '/parts.ts" check && ';

/** The factory's own check, `command`, as the implement check runs it: a clause of its own, between sdlc's scripts and the way's `if`. */
const ownClause = (command: string) => `${PARTS_END}{ ${command}; } && ${LOCAL_OPENS.slice(0, 'if [ -f '.length)}`;

/** How many times `part` is in `text`. */
const count = (text: string, part: string) => text.split(part).length - 1;

test("the factory's own check runs in build's and quick's implement check, either way, after sdlc's scripts and before the way's branch", () => {
  for (const name of ['set', 'own'])
    for (const workflow of ['build', 'quick']) {
      const check = checkOf(treeOf(name), workflow, 'implement');
      assert.equal(count(check, '{ echo own; }'), 1, `${name}: ${workflow}/implement runs it once:\n${check}`);
      assert.equal(
        count(check, ownClause('echo own')),
        1,
        `${name}: ${workflow}/implement runs it after parts.ts, before the way:\n${check}`,
      );
      for (const step of workflow === 'build' ? ['implement'] : ['implement', 'review'])
        assert.ok(stepIn(treeOf(name), workflow, step).body.includes('`echo own`'), `${name}: ${workflow}/${step}'s note names it`);
    }
});

test("unset, the factory's own check is a clause that does nothing, and setting it changes that clause alone", () => {
  for (const workflow of ['build', 'quick'] as const) {
    const check = checkOf(treeOf('plain'), workflow, 'implement');
    assert.equal(count(check, ownClause('true')), 1, `${workflow}/implement runs \`true\` in its place:\n${check}`);
    assert.equal(
      checkOf(treeOf('own'), workflow, 'implement').replace('{ echo own; }', '{ true; }'),
      check,
      'and setting it changes that clause alone',
    );
  }
});

test("each step that writes its own output has its schema beside it, the template's bytes, and so has each agent", () => {
  const tree = treeOf('set');
  const owned = ['build', 'quick', 'intake', 'front-door'].flatMap((workflow) =>
    fs
      .readdirSync(path.join(tree, 'workflows', workflow))
      .filter((leaf) => leaf.endsWith('.md') && leaf !== 'README.md' && leaf !== 'WORKFLOW.md')
      .flatMap((leaf) => {
        const output = stepIn(tree, workflow, leaf.slice(0, -'.md'.length)).front.output;
        return typeof output === 'string' ? [`workflows/${workflow}/${output}`] : [];
      }),
  );
  assert.deepEqual(
    owned,
    [
      'workflows/build/implement.schema.json',
      'workflows/quick/implement.schema.json',
      'workflows/intake/route.schema.json',
      'workflows/front-door/answer.schema.json',
      'workflows/front-door/door.schema.json',
    ],
    "build's and quick's implement, intake's intake and the front door's door and answer write their own output, and no other step",
  );
  for (const file of owned) assert.ok(fs.readFileSync(path.join(tree, file)).equals(fs.readFileSync(path.join(SDLC, file))), file);
  for (const agent of ['agora', 'iris', 'seldon'])
    assert.ok(
      fs
        .readFileSync(path.join(tree, 'workflows', 'agents', `${agent}.schema.json`))
        .equals(fs.readFileSync(path.join(SDLC, 'agents', agent, 'output.schema.json'))),
      agent,
    );
});

/** The intake of the factory `name`, parsed with Iris as a run reads it. */
const intakeOf = (name: string, changed: (leaf: string, text: string) => string = (_, text) => text) => {
  const folder = path.join(treeOf(name), 'workflows', 'intake');
  const files = fs
    .readdirSync(folder)
    .filter((leaf) => leaf.endsWith('.md') && leaf !== 'README.md' && leaf !== 'WORKFLOW.md')
    .map(
      (leaf) =>
        [leaf.slice(0, -'.md'.length), changed(leaf.slice(0, -'.md'.length), fs.readFileSync(path.join(folder, leaf), 'utf8'))] as const,
    );
  const readIn = (dir: string) => (file: string) => {
    const at = path.join(dir, file);
    return fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : undefined;
  };
  const agents = path.join(treeOf(name), 'workflows', 'agents');
  const iris = parseAgent('iris', fs.readFileSync(path.join(agents, 'iris.md'), 'utf8'), readIn(agents));
  const steps = parseFolder(
    files,
    readIn(folder),
    new Map([['iris', iris]]),
    undefined,
    {
      factory: name,
      workflow: 'intake',
      agents: { intake: 'iris' },
    },
    undefined,
    (workflow) => {
      const at = path.join(treeOf(name), 'workflows', workflow, 'WORKFLOW.md');
      return fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : undefined;
    },
  );
  return steps;
};

for (const name of ['set', 'plain'])
  test(`rendered ${name === 'set' ? 'on GitHub' : 'in the checkout'}, intake loads, ending in the condition next that routes to build or quick, or ends the run`, () => {
    const steps = intakeOf(name);
    const of = (step: string) => steps.find((s) => s.name === step);
    assert.deepEqual(
      steps.map((s) => s.name),
      ['intake', 'next', 'file-cards', 'to-build', 'to-quick'],
    );
    assert.equal(of('intake')?.gate ?? false, false, 'the gate is on the condition, so the intent is approved with its route');
    assert.equal(of('next')?.gate, true);
    assert.deepEqual(of('next')?.routes, {
      build: ['to-build', 'file-cards'],
      quick: ['to-quick', 'file-cards'],
      nothing: ['file-cards'],
    });
    assert.deepEqual(of('next')?.route, {
      kind: 'table',
      from: 'intent.handsOver',
      table: { design: 'build', change: 'quick', nothing: 'nothing' },
    });
    assert.deepEqual([of('to-build')?.after, of('to-build')?.workflow, of('to-build')?.consumes], [['next'], 'build', ['intent']]);
    assert.deepEqual([of('file-cards')?.kind, of('file-cards')?.forEach], ['card', 'intent.changes']);
    assert.deepEqual([of('to-quick')?.after, of('to-quick')?.workflow], [['next'], 'quick']);
  });

/** One pass of a rendered intake whose Iris signed off with `handsOver`, `next` approved or not: what `assess` files and sends. */
/** The one read `assess` takes, by the type of its setting: the entry exports `assess` alone. */
type AssessRead = Parameters<typeof assess>[0];

const intakePass = (steps: ReturnType<typeof intakeOf>, handsOver: string, approved: boolean) => {
  const run: AssessRead['run'] = {
    id: 'r-1',
    repo: '/repo',
    workspace: '/wt',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'an idea',
    workflowDir: '/wf',
    createdAt: '2026-01-01T00:00:00Z',
    steps: {
      intake: { taskId: 't-intake' },
      next: { taskId: null },
      'file-cards': { taskId: null },
      'to-build': { taskId: null },
      'to-quick': { taskId: null },
    },
    ...(approved ? { approvals: [{ step: 'next', try: 1, at: '2026-01-01T00:00:00Z' }] } : {}),
  };
  const intent = {
    title: 'an idea',
    problem: 'what hurts',
    proposedOutcome: 'what becomes true',
    affected: [],
    constraints: [],
    decisions: [],
    changes: [],
    open: [],
    workedOut: [],
    handsOver,
  };
  const read: AssessRead = {
    steps,
    run,
    phaseOf: (id) => (id === 't-intake' ? 'succeeded' : 'unknown'),
    signedOff: (step) => (step === 'intake' ? { outcome: 'done', summary: 'the intent', artifacts: [], output: intent } : undefined),
    asked: () => false,
    verdictOf: () => undefined,
    checkKillOf: () => undefined,
    sessionBlocked: () => false,
    spendOf: () => undefined,
    asks: [],
    roundAsks: [],
    standings: [],
  };
  const a = assess(read);
  return { ready: a.ready, send: a.send, status: a.status };
};

for (const name of ['set', 'plain'])
  test(`rendered ${name === 'set' ? 'on GitHub' : 'in the checkout'}, an intake whose intent hands over nothing files only its cards, and sends build or quick as well for a change`, () => {
    const steps = intakeOf(name);
    assert.deepEqual(intakePass(steps, 'nothing', false), { ready: [], send: [], status: 'awaiting approval' });
    assert.deepEqual(intakePass(steps, 'nothing', true), { ready: [], send: ['file-cards'], status: 'running' });
    assert.deepEqual(
      intakePass(steps, 'design', true).send,
      ['file-cards', 'to-build'],
      'the same pass sends build for an intent that needs a design',
    );
    assert.deepEqual(intakePass(steps, 'change', true).send, ['file-cards', 'to-quick'], 'and quick for one that settles its change');
  });

test('an intake that starts build without handing the intent it has is refused, naming the node and the line to write', () => {
  assert.throws(
    () => intakeOf('plain', (leaf, text) => (leaf === 'to-build' ? text.replace('consumes: [intent]\n', '') : text)),
    (e: unknown) => e instanceof Error && e.message.includes('to-build') && e.message.includes('intent'),
  );
});

test('the team is five agents, and Ada is none of them', () => {
  const agents = fs
    .readdirSync(path.join(treeOf('set'), 'workflows', 'agents'))
    .filter((leaf) => leaf.endsWith('.md'))
    .map((leaf) => leaf.slice(0, -'.md'.length))
    .sort();
  assert.deepEqual(agents, ['agora', 'grace', 'iris', 'seldon', 'usher']);
});

test("build's design, read with Seldon, declares the later steps' budgets as data: the budgets shape, expanded and required", () => {
  const tree = treeOf('set');
  const agents = path.join(tree, 'workflows', 'agents');
  const readAgents = (file: string) =>
    fs.existsSync(path.join(agents, file)) ? fs.readFileSync(path.join(agents, file), 'utf8') : undefined;
  const seldon = parseAgent('seldon', fs.readFileSync(path.join(agents, 'seldon.md'), 'utf8'), readAgents);
  const design = parseWorkflow(
    'design',
    fs.readFileSync(path.join(tree, 'workflows', 'build', 'design.md'), 'utf8'),
    (file) => readAgents(file),
    new Map([['seldon', seldon]]),
    undefined,
    { agent: 'seldon', factory: 'set', step: 'build/design' },
  );
  const schema = design.output?.schema;
  assert.ok(schema, "design's output is Seldon's");
  assert.ok(schema.required.includes('budgets'), 'budgets is required');
  const budgets = schema.properties.budgets;
  assert.equal(budgets?.type, 'array', 'the shape is expanded to an array');
  assert.ok(!Object.hasOwn(budgets ?? {}, 'x-shape'), 'the marker is gone once expanded');
});

test("build's design, read with Seldon, hands the review the outside pages its spec rests on: sources, required and strict, read by the review", () => {
  const tree = treeOf('set');
  const agents = path.join(tree, 'workflows', 'agents');
  const readAgents = (file: string) =>
    fs.existsSync(path.join(agents, file)) ? fs.readFileSync(path.join(agents, file), 'utf8') : undefined;
  const seldon = parseAgent('seldon', fs.readFileSync(path.join(agents, 'seldon.md'), 'utf8'), readAgents);
  const design = parseWorkflow(
    'design',
    fs.readFileSync(path.join(tree, 'workflows', 'build', 'design.md'), 'utf8'),
    (file) => readAgents(file),
    new Map([['seldon', seldon]]),
    undefined,
    { agent: 'seldon', factory: 'set', step: 'build/design' },
  );
  const schema = design.output?.schema;
  assert.ok(schema, "design's output is Seldon's");
  assert.ok(schema.required.includes('sources'), 'sources is required');
  const sources = schema.properties.sources as
    | { type?: unknown; items?: { additionalProperties?: unknown; required?: unknown } }
    | undefined;
  assert.equal(sources?.type, 'array');
  assert.equal(sources?.items?.additionalProperties, false, 'each source is strict');
  assert.deepEqual(sources?.items?.required, ['url', 'read', 'excerpt', 'claims']);
  const consumes = stepIn(tree, 'build', 'review').front.consumes;
  assert.ok([consumes].flat().includes('spec'), "build's review consumes the spec design produces");
});

/** What design signs off with in a pass: a spec or a cut, with the cards it wants filed, and every other field it declares left empty. */
const designed = (handsOver: 'spec' | 'cut', cards: readonly object[]) => {
  const fields = loaded('plain', 'build').find((s) => s.name === 'design')?.output?.schema.properties ?? {};
  const empty = Object.fromEntries(Object.entries(fields).map(([name, { type }]) => [name, type === 'string' ? '' : []]));
  const parts = handsOver === 'cut' ? [{ name: 'a', title: 'A', brief: 'Do a.', after: [] }] : [];
  return { outcome: 'done' as const, summary: 'the spec', artifacts: [], output: { ...empty, handsOver, cards, parts } };
};

/** A card design wants filed, by its name. */
const cardNamed = (name: string) => ({
  kind: 'Card',
  action: 'create',
  name,
  resourceVersion: null,
  body: `docs: Say ${name}`,
  labels: [],
  files: [],
});

/** One pass of build once design signed off with `said`, its gate approved or not: what `assess` files and sends. */
const buildPass = (said: ReturnType<typeof designed>, approved: boolean) => {
  const steps = loaded('plain', 'build');
  const a = assess({
    steps,
    run: {
      id: 'r-1',
      repo: '/repo',
      workspace: '/wt',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'an intent',
      workflowDir: '/wf',
      createdAt: '2026-01-01T00:00:00Z',
      steps: Object.fromEntries(steps.map((s) => [s.name, { taskId: s.name === 'design' ? 't-design' : null }])),
      ...(approved ? { approvals: [{ step: 'design', try: 1, at: '2026-01-01T00:00:00Z' }] } : {}),
    },
    phaseOf: (id) => (id === 't-design' ? 'succeeded' : 'unknown'),
    signedOff: (step) => (step === 'design' ? said : undefined),
    asked: () => false,
    verdictOf: () => undefined,
    checkKillOf: () => undefined,
    sessionBlocked: () => false,
    spendOf: () => undefined,
    asks: [],
    roundAsks: [],
    standings: [],
  });
  return { ready: a.ready, send: a.send, status: a.status };
};

describe("build files design's cards behind its gate, on a spec and on a cut, beside what comes next", () => {
  test('file-cards is a card node over the cards of the spec, on no route, so next skips it on neither', () => {
    for (const name of ['set', 'plain']) {
      const steps = loaded(name, 'build');
      const node = steps.find((s) => s.name === 'file-cards');
      assert.deepEqual([node?.kind, node?.forEach, node?.after], ['card', 'spec.cards', ['design']], name);
      assert.deepEqual(steps.find((s) => s.name === 'next')?.routes, { spec: ['implement'], cut: ['start-parts'] }, name);
    }
  });
  for (const [says, cards] of [
    ['two cards', [cardNamed('a'), cardNamed('b')]],
    ['no card', []],
  ] as const)
    test(`with ${says}: nothing before the approval, then the cards in the same pass as the route's own step`, () => {
      const held = { ready: [], send: [], status: 'awaiting approval' };
      assert.deepEqual(buildPass(designed('spec', cards), false), held);
      assert.deepEqual(buildPass(designed('cut', cards), false), held);
      assert.deepEqual(buildPass(designed('spec', cards), true), { ready: ['implement'], send: ['file-cards'], status: 'running' });
      const cut = buildPass(designed('cut', cards), true);
      assert.deepEqual([cut.ready, [...cut.send].sort()], [[], ['file-cards', 'start-parts']]);
    });
});

/** Build's design read with Seldon, in the tree `tree`. */
const designIn = (tree: string) => {
  const agents = path.join(tree, 'workflows', 'agents');
  const readAgents = (file: string) =>
    fs.existsSync(path.join(agents, file)) ? fs.readFileSync(path.join(agents, file), 'utf8') : undefined;
  const seldon = parseAgent('seldon', fs.readFileSync(path.join(agents, 'seldon.md'), 'utf8'), readAgents);
  return parseWorkflow(
    'design',
    fs.readFileSync(path.join(tree, 'workflows', 'build', 'design.md'), 'utf8'),
    readAgents,
    new Map([['seldon', seldon]]),
    undefined,
    { agent: 'seldon', factory: 'set', step: 'build/design' },
  );
};

test("build's design, read with Seldon, declares its asks and its cards by their shapes, and a view of its gate over its own fields", () => {
  const output = designIn(treeOf('set')).output;
  assert.deepEqual([output?.shapes?.asks, output?.shapes?.cards], ['asks', 'changes']);
  for (const field of ['asks', 'cards']) assert.ok(output?.schema.required.includes(field), `${field} is required`);
  const spec = output?.gateView?.spec;
  const root = spec?.elements[spec.root] as { children?: string[] } | undefined;
  assert.deepEqual(root?.children, ['approach', 'files', 'steps', 'tests', 'risks', 'field:parts', 'handed']);
});

test("Seldon's gate view leaves out his questions and his budgets, and both are added after it", () => {
  const { schema, shapes, gateView } = designIn(treeOf('set')).output ?? {};
  assert.ok(schema && gateView);
  const said: Record<string, unknown> = {
    approach: 'One layer decides.',
    open: [{ title: 'Which layer?' }],
    budgets: [{ step: 'implement', usd: 5, why: 'small' }],
  };
  const fields = Object.entries(schema.properties).map(([name, of]) => ({
    name,
    node: fieldNodeOf({ name, schema: of, shape: shapes?.[name] ?? null, value: said[name] }, ['open']),
  }));
  const asks = { questions: ['open'], asks: [], files: false, changes: false, budgets: true };
  const filled = gateViewOf(gateView.spec, { fields, output: said, handed: { any: false, framed: false }, asks });
  assert.ok(filled);
  const served = gateWithAsked(filled, { fields, asks });
  assert.deepEqual(served.elements.root?.children, ['approach', 'field:open', 'field:budgets']);
});

test("REFUSED: Seldon's gate view with a field misspelt, which names no field of his schema", () => {
  const tree = scratch('nemia-sdlc-view-');
  fs.cpSync(treeOf('set'), tree, { recursive: true });
  const view = path.join(tree, 'workflows', 'agents', 'seldon.gate-view.json');
  fs.writeFileSync(view, fs.readFileSync(view, 'utf8').replace('/output/risks', '/output/riskz'));
  assert.throws(
    () => designIn(tree),
    (e: Error & { details?: { causes?: readonly { reason: string; field?: string }[] } }) => {
      assert.deepEqual(
        e.details?.causes?.map(({ reason, field }) => [reason, field]),
        [['FieldValueInvalid', 'gateView']],
      );
      return true;
    },
  );
});

/** The variables a check reads a frozen folder by, one of which names where each of sdlc's scripts is read from. */
const FROZEN_FOLDERS = ['WF_CARRIED_FILES', 'WF_WORKFLOW_FILES'] as const;

/** The script names `check` gives under any path: what a working folder would answer if the check read the script from there. */
const scriptsIn = (check: string) => [...new Set([...check.matchAll(/\/([\w-]+\.ts)"/g)].map(([, name]) => name ?? ''))];

/**
 * How `check` fails each variable it reads a frozen folder by, run as the run runs a check, by `sh -c`, in a working folder that holds
 * each script it names as a marker that leaves a file when run, with that one variable unset and each other one naming a folder whose
 * scripts do nothing: each case where it exits 0, says nothing of the variable on stderr, or ran a script of the working folder. Then
 * once with every variable set, where a clause that reads the working folder after one that is guarded is seen too.
 */
function unguarded(check: string) {
  const root = scratch('nemia-sdlc-unset-');
  const work = path.join(root, 'work');
  const quiet = path.join(root, 'quiet');
  for (const folder of [work, quiet]) fs.mkdirSync(folder);
  for (const name of scriptsIn(check)) {
    fs.writeFileSync(path.join(work, name), `import fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(`ran-${name}`)}, '');\n`);
    fs.writeFileSync(path.join(quiet, name), 'export {};\n');
  }
  const read = FROZEN_FOLDERS.filter((name) => check.includes(name));
  if (read.length === 0) return ['it reads no frozen folder'];
  const runs = (unset: string | undefined) => {
    const env: NodeJS.ProcessEnv = { ...storeEnv(root), WF_RUN: 'r' };
    for (const name of FROZEN_FOLDERS) env[name] = quiet;
    if (unset !== undefined) delete env[unset];
    const ran = spawnSync('sh', ['-c', check], { cwd: work, env, encoding: 'utf8', timeout: 60_000 });
    const markers = fs.readdirSync(work).filter((file) => file.startsWith('ran-'));
    for (const marker of markers) fs.rmSync(path.join(work, marker));
    return { status: ran.status, stderr: ran.stderr, markers: markers.map((marker) => marker.slice('ran-'.length)) };
  };
  return [
    ...read.flatMap((unset) => {
      const ran = runs(unset);
      return [
        ...(ran.status === 0 ? [`${unset} unset: it exited 0`] : []),
        ...(ran.stderr.includes(unset) ? [] : [`${unset} unset: stderr names it not: ${ran.stderr.trim()}`]),
        ...ran.markers.map((marker) => `${unset} unset: it ran the working folder's ${marker}`),
      ];
    }),
    ...runs(undefined).markers.map((marker) => `every variable set: it ran the working folder's ${marker}`),
  ];
}

/** What of `check` runs in the tree `name`: in the checkout (`plain`), what is before the local check's branch on the add-on's file. */
const takenIn = (name: string, check: string) => (name === 'set' ? check : (check.split(LOCAL_OPENS.slice(0, 'if [ -f '.length))[0] ?? ''));

test("REFUSED: a check that reads a script from the working folder where its frozen folder's variable is unset", () => {
  assert.deepEqual(unguarded('node "./probe.ts" check && node "${WF_CARRIED_FILES:?run it in a run}/parts.ts" check'), [
    "WF_CARRIED_FILES unset: it ran the working folder's probe.ts",
    "every variable set: it ran the working folder's probe.ts",
  ]);
  assert.deepEqual(unguarded('node "${WF_CARRIED_FILES:?run it in a run}/probe.ts" check && node "./parts.ts" check'), [
    "every variable set: it ran the working folder's parts.ts",
  ]);
  assert.equal(
    unguarded('node "${WF_CARRIED_FILES:-.}/probe.ts" check').length,
    3,
    'a fallback to the working folder: exit 0, silent, ran',
  );
});

test("each of sdlc's checks, either way, refuses with the variable it reads a frozen folder by unset, naming it, and runs nothing", () => {
  let read = 0;
  for (const name of ['set', 'plain'])
    for (const workflow of ['build', 'quick'])
      for (const file of fs.readdirSync(path.join(treeOf(name), 'workflows', workflow)).filter((it) => it.endsWith('.md'))) {
        const check = checkOf(treeOf(name), workflow, file.replace(/\.md$/, ''));
        const taken = takenIn(name, check);
        if (!FROZEN_FOLDERS.some((variable) => taken.includes(variable))) continue;
        read += 1;
        assert.deepEqual(unguarded(check), [], `${name}: ${workflow}/${file}:\n${check}`);
      }
  assert.ok(read >= 4, `the checks that read a frozen folder were found: ${read}`);
});

test('no hire names Otto, and the release engineer has no folder or skill left', () => {
  for (const name of ['set', 'plain']) {
    const wiring = JSON.parse(fs.readFileSync(path.join(treeOf(name), 'factory.json'), 'utf8')) as { hires: Record<string, string> };
    assert.deepEqual(
      Object.values(wiring.hires).filter((agent) => agent === 'otto'),
      [],
      name,
    );
  }
  assert.equal(fs.existsSync(path.join(SDLC, 'agents', 'otto')), false);
  assert.equal(fs.existsSync(path.join(SDLC, 'skills', 'land-a-branch')), false);
});

test("build's review loop ships its numbers: five rounds, the review's budget sized to them, implement's too", () => {
  for (const name of ['set', 'plain']) {
    const tree = treeOf(name);
    const review = stepIn(tree, 'build', 'review').front;
    assert.equal(review.rounds, 5, `${name}: build/review's rounds`);
    assert.equal(review.budget, 24, `${name}: build/review's budget`);
    assert.equal(stepIn(tree, 'build', 'implement').front.budget, 50, `${name}: build/implement's budget`);
  }
});

/**
 * What leaves the review loop of `workflow` without a bound: no positive whole `rounds` on its looping step, or a step of the loop
 * (the step it loops to, and itself) with no `budget`. Empty when the loop stops on its own: at its rounds, and at each step's cap.
 */
function unbounded(fronts: Record<string, Record<string, unknown>>) {
  const missing: string[] = [];
  for (const [step, front] of Object.entries(fronts)) {
    if (typeof front.loop !== 'string') continue;
    if (!(Number.isInteger(front.rounds) && Number(front.rounds) > 0)) missing.push(`${step}: rounds`);
    for (const inLoop of [front.loop, step]) {
      const budget = fronts[inLoop]?.budget;
      if (!(typeof budget === 'number' && budget > 0)) missing.push(`${inLoop}: budget`);
    }
  }
  return missing;
}

const loopFronts = (tree: string, workflow: string) =>
  Object.fromEntries(['implement', 'review'].map((step) => [step, stepIn(tree, workflow, step).front]));

test("build's and quick's review loops stop on their own: at review's rounds, and at implement's and review's budgets", () => {
  for (const workflow of ['build', 'quick']) {
    const fronts = loopFronts(treeOf('plain'), workflow);
    assert.equal(fronts.review?.loop, 'implement', `${workflow}/review loops to implement`);
    assert.deepEqual(unbounded(fronts), [], `${workflow}'s loop is bounded`);
  }
});

test('REFUSED: a loop with a step of it that has no budget, or a looping step with no rounds, is named unbounded', () => {
  const fronts = loopFronts(treeOf('plain'), 'build');
  const { budget: _budget, ...implement } = fronts.implement ?? {};
  assert.deepEqual(unbounded({ ...fronts, implement }), ['implement: budget']);
  const { rounds: _rounds, ...review } = fronts.review ?? {};
  assert.deepEqual(unbounded({ ...fronts, review }), ['review: rounds']);
});

/** Agora's closeout schema, as build's review reads it, rendered. */
function agoraSchema() {
  const tree = treeOf('set');
  const agents = path.join(tree, 'workflows', 'agents');
  const readAgents = (file: string) =>
    fs.existsSync(path.join(agents, file)) ? fs.readFileSync(path.join(agents, file), 'utf8') : undefined;
  const agora = parseAgent('agora', fs.readFileSync(path.join(agents, 'agora.md'), 'utf8'), readAgents);
  const review = parseWorkflow(
    'review',
    stepFilled(
      'review',
      fs.readFileSync(path.join(tree, 'workflows', 'build', 'review.md'), 'utf8'),
      pageSettings(fs.readFileSync(path.join(tree, 'workflows', 'build', 'WORKFLOW.md'), 'utf8')),
      heldIn(tree),
    ),
    (file) => readAgents(file),
    new Map([['agora', agora]]),
    undefined,
    { agent: 'agora', factory: 'set', step: 'build/review' },
  );
  const schema = review.output?.schema;
  assert.ok(schema, "review's output is Agora's");
  return schema;
}

type Strict = { type?: unknown; required?: string[]; additionalProperties?: unknown; properties?: Record<string, { type?: unknown }> };

test("Agora's closeout requires what the review read and, on each finding, whether the first round missed it", () => {
  const schema = agoraSchema();
  assert.ok(schema.required.includes('read'), 'read is required');
  const read = schema.properties.read as Strict | undefined;
  assert.equal(read?.additionalProperties, false, 'read is strict');
  assert.deepEqual(read?.required, ['head', 'first', 'files', 'rules']);
  const findings = schema.properties.findings as { items?: Strict } | undefined;
  assert.ok(findings?.items?.required?.includes('missed'), 'missed is required of each finding');
  assert.equal(findings?.items?.properties?.missed?.type, 'boolean');
});

test("Agora's instructions name what a round must say it read, missed and who found, so a review is told what its closeout must say", () => {
  const schema = agoraSchema();
  const findings = schema.properties.findings as { items?: Strict } | undefined;
  const read = schema.properties.read as Strict | undefined;
  assert.ok(findings?.items?.required?.includes('missed') && schema.required.includes('read'), 'missed and read are required');
  const names = ['read', ...(read?.required ?? []), 'missed', 'by', 'spec-read'];
  const told = fs.readFileSync(path.join(SDLC, 'agents', 'agora', 'instructions.md'), 'utf8');
  for (const name of names)
    assert.ok(told.includes(`\`${name}\``) || told.includes(`\`read.${name}\``), `the instructions name \`${name}\``);
});

/** The paragraph of a review note that opens with `**Say whether the branch holds the base**`, up to the blank line that ends it. */
const baseParagraph = (workflow: string) => {
  const note = fs.readFileSync(path.join(SDLC, 'workflows', workflow, 'review.md'), 'utf8');
  const start = note.indexOf('**Say whether the branch holds the base**');
  assert.ok(start >= 0, `${workflow}'s review says whether the branch holds the base`);
  const end = note.indexOf('\n\n', start);
  return note.slice(start, end < 0 ? undefined : end);
};

test("build's and quick's review weigh a moved base alike, by the reads that say whether it can change the verdict", () => {
  const build = baseParagraph('build');
  assert.equal(baseParagraph('quick'), build, "quick's paragraph on the base is build's");
  for (const read of ['git diff -U0', 'git merge-tree --write-tree']) assert.ok(build.includes(read), `the paragraph names ${read}`);
  for (const workflow of ['build', 'quick'])
    assert.ok(
      fs.readFileSync(path.join(ADD_ONS, 'github-landing', `${workflow}-review.md`), 'utf8').includes('mergeable'),
      `github-landing adds what ${workflow}'s review reads of a pull request's mergeable`,
    );
});

/** The paragraph of each review note that tells a gate on the review itself, which the run's brief cannot. */
const GATE_AT_REVIEW = 'gates your step, `--gate review`';

/** Where each review note's paragraph on a page claim opens, by workflow. */
const PAGES_AT = { build: '**Check the outside pages the spec rests on.**', quick: '**A claim on a page you cannot read' } as const;

describe("build's and quick's review notes say what a gate at the review is, and a claim on a page stops the landing", () => {
  for (const workflow of ['build', 'quick'] as const)
    for (const name of ['set', 'plain'])
      test(`${workflow}, rendered ${name === 'set' ? 'on GitHub' : 'in the checkout'}`, () => {
        const note = stepIn(treeOf(name), workflow, 'review').body;
        assert.ok(note.includes(GATE_AT_REVIEW), 'a person who wants to read the change before it lands gates the review');
        assert.ok(
          !note.includes('## Gates after you'),
          'a gate on the review is not told to it by its brief, so the note names no heading',
        );
        assert.ok(!/gate: land|--gate land/.test(note), 'no gate at land, which waits on conditions and is approved after the merge');
        assert.ok(note.includes(PAGES_AT[workflow]), 'the page claim paragraph opens where the test slices it');
        const pages = note.slice(note.indexOf(PAGES_AT[workflow]));
        assert.ok(pages.includes('stops the landing'), 'a page claim blocks the review');
      });
});

test("sdlc's wiring names quick for a first card, and the radius its settings default to", () => {
  const wiring = JSON.parse(fs.readFileSync(path.join(treeOf('plain'), 'factory.json'), 'utf8')) as {
    firstWorkflow?: string;
    radius?: { agentFacing: string[]; checkAffecting: string[]; lessons: string[] };
  };
  assert.equal(wiring.firstWorkflow, 'quick');
  assert.ok(wiring.radius?.agentFacing.includes('**/CLAUDE.md'), JSON.stringify(wiring.radius));
  assert.ok(wiring.radius?.checkAffecting.includes('**/package.json'), JSON.stringify(wiring.radius));
  assert.ok(wiring.radius?.lessons.includes('docs/'), JSON.stringify(wiring.radius));
});
