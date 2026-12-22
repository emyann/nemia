/**
 * sdlc's agents carry their fences with them, as a factory's tree gets them rendered. Every agent runs in auto mode, where the harness's
 * classifier judges each call and no allow list bounds it, so a fence is short: what reaches past the step, written once in `sdlc/fences/`
 * (each rule with its reason beside it) and named by each agent as a `{ path }` item.
 *
 * - Every agent takes `every-agent.deny.yaml` (a push, a kill by name, a session by hand, a harness's settings, GitHub's merge), and
 *   denies nothing of the store: the wall a session runs behind holds that (the orchestrator's `check-wall.boundary.test.ts`).
 * - The three that work on the repository (Seldon, Agora, Grace) deny `gh` whole.
 * - None lists its tools: each has its harness's own. Three are read-only (Iris, Agora, Usher) by their instructions alone,
 *   which each says in so many words.
 *
 * What each rule asks of an agent is read from the files themselves, so a line dropped from one is refused on every agent that names it.
 * Each rule is first refused on a copy of sdlc with lines cut, rendered beside sdlc itself; then sdlc as it ships is read, and
 * what its rendered fences run is proven through the test kit's matcher of Claude Code's rules (`test-kit/fence`): ordinary work open,
 * each call past the step refused, each deny by a spelling of its own.
 *
 * Every step's prompt holds sdlc's `RULES.md`, so a rule every agent keeps is written there once: the paragraph on a refused call is in
 * it and in no agent's instructions.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { splitFrontmatter } from 'agent-orchestrator/workflow';
import { bash, deniedPartsOfCall, reaches, runsUnder, shown, type Call } from 'test-kit/fence';
import { copyOf, onGithub, rendered, SDLC } from './template.ts';

/** The agents of the team that read the repository and never write it. */
const READ_ONLY = ['agora', 'iris', 'usher'];

/** The agents that deny `gh` whole. */
const HOST = ['agora', 'grace', 'seldon'];

/** Every agent of the team. */
const TEAM = ['agora', 'grace', 'iris', 'seldon', 'usher'];

/** gh whole, denied by a line of each of `HOST`. */
const GH = ['Bash(gh)', 'Bash(gh:*)'];

/** The lines of sdlc's fence file `file`, as shipped. */
const linesOf = (file: string) => yaml.load(fs.readFileSync(path.join(SDLC, 'fences', file), 'utf8')) as string[];

/** An agent's fence as its rendered file says it. */
type Fence = { mode: unknown; skills: string[]; tools: string[]; allowed: string[]; denied: string[] };

/** A rule list as a rendered file writes it, one comma string: each rule, a comma inside parentheses kept. */
const rulesOf = (line: unknown) =>
  typeof line === 'string'
    ? line
        .split(/,(?![^()]*\))/)
        .map((rule) => rule.trim())
        .filter(Boolean)
    : [];

/** The fence of each agent of the rendered tree `tree`, by name. */
function fencesIn(tree: string) {
  const dir = path.join(tree, 'workflows', 'agents');
  return Object.fromEntries(
    fs
      .readdirSync(dir)
      .filter((leaf) => leaf.endsWith('.md'))
      .map((leaf) => {
        const { block } = splitFrontmatter(leaf, fs.readFileSync(path.join(dir, leaf), 'utf8'));
        const front = (yaml.load(block ?? '') ?? {}) as {
          skills?: string;
          claude?: { fence?: { permissionMode?: string; tools?: string; allowedTools?: string; disallowedTools?: string } };
        };
        const fence = front.claude?.fence ?? {};
        return [
          leaf.slice(0, -'.md'.length),
          {
            mode: fence.permissionMode,
            skills: rulesOf(front.skills),
            tools: rulesOf(fence.tools),
            allowed: rulesOf(fence.allowedTools),
            denied: rulesOf(fence.disallowedTools),
          },
        ];
      }),
  );
}

/** What the fences `fences` fall short of, a line each, `<agent>: <what>`. */
const shortOf = (fences: Record<string, Fence>) =>
  TEAM.flatMap((agent) => {
    const { mode, allowed, denied, tools } = fences[agent];
    const owed = [...linesOf('every-agent.deny.yaml'), ...(HOST.includes(agent) ? GH : [])];
    return [
      ...(mode === 'auto' ? [] : [`${agent}: runs ${String(mode)}`]),
      ...allowed.map((rule) => `${agent}: allows ${rule}`),
      ...owed.filter((rule) => !denied.includes(rule)).map((rule) => `${agent}: denies no ${rule}`),
      ...denied.filter((rule) => !owed.includes(rule)).map((rule) => `${agent}: denies besides, ${rule}`),
      ...tools.map((tool) => `${agent}: lists the tool ${tool}`),
    ];
  });

/** `text` less the line `- <rule>` of a fence file or an agent's list, for each of `rules`. */
const cut =
  (...rules: string[]) =>
  (text: string) =>
    rules.reduce((left, rule) => left.replace(new RegExp(`^ *- ${rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n`, 'm'), ''), text);

/** sdlc as it ships, on either way it lands, and a copy with lines cut from the fence file and from one agent's own list. */
const TREES = await rendered([
  { name: 'shipped', template: copyOf(SDLC) },
  { name: 'github', template: copyOf(SDLC), ...onGithub() },
  {
    name: 'cut',
    template: copyOf(SDLC, {
      'fences/every-agent.deny.yaml': cut('Bash(git push:*)', 'Bash(*pkill *)'),
      'agents/grace/agent.yaml': cut('Bash(gh:*)'),
    }),
  },
]);

/** The fences of the rendered factory `name`. */
const fencesOf = (name: string) => {
  const tree = TREES[name]?.tree;
  assert.ok(tree, `${name} was rendered: ${JSON.stringify(TREES[name]?.conditions)}`);
  return fencesIn(tree);
};

test('REFUSED: a line cut from the fence file is named on every agent, and a line cut from an agent on it', () => {
  assert.deepEqual(
    shortOf(fencesOf('cut')).sort(),
    [
      ...TEAM.flatMap((agent) => [`${agent}: denies no Bash(git push:*)`, `${agent}: denies no Bash(*pkill *)`]),
      'grace: denies no Bash(gh:*)',
    ].sort(),
  );
});

test('REFUSED: another mode, an allow list, a tools list, and a deny added on one agent alone are named', () => {
  const fences = fencesOf('shipped');
  const planted = {
    ...fences,
    agora: { ...fences.agora, mode: 'dontAsk', allowed: ['Bash(git diff:*)'] },
    grace: { ...fences.grace, denied: [...fences.grace.denied, 'Edit(//srv/nemia-store/runs/**)'] },
    iris: { ...fences.iris, tools: ['Read'] },
    seldon: { ...fences.seldon, denied: [...fences.seldon.denied, 'Bash(git grep *O*)'] },
  };
  assert.deepEqual(shortOf(planted), [
    'agora: runs dontAsk',
    'agora: allows Bash(git diff:*)',
    'grace: denies besides, Edit(//srv/nemia-store/runs/**)',
    'iris: lists the tool Read',
    'seldon: denies besides, Bash(git grep *O*)',
  ]);
});

test("sdlc's agents carry their fences, on either way it lands, each rule once", () => {
  for (const way of ['shipped', 'github']) {
    const fences = fencesOf(way);
    assert.deepEqual(Object.keys(fences).sort(), TEAM, way);
    assert.deepEqual(shortOf(fences), [], way);
    for (const agent of TEAM) assert.equal(new Set(fences[agent].denied).size, fences[agent].denied.length, `${way}: ${agent}`);
  }
});

/** Ordinary work of every agent, in the spellings a session types, each once refused by a fence: each runs. */
const WORK: Call[] = [
  ...[
    'git diff main...HEAD',
    'git grep -n StepOutput HEAD',
    'git diff --no-index a.ts b.ts',
    'git log --oneline | head -5',
    "cat 'src/routes/runs.$runId.tsx'",
    'sed -n 1,40p README.md',
    'for f in a b; do wc -l $f; done',
    'grep -rn credential src',
    'npm run check',
    'claude --help',
    'nemia get cards -A',
    'nemia step r-1 intake --include tries --json',
    'nemia stats --json --by step',
    'nemia propose -n f --title "a=b for nemia users"',
    'nemia template lint x',
    'nemia service status',
    'nemia claude-token status',
    'nemia version',
    'env -u FOO npm test',
    'env -i node x.ts',
  ].map(bash),
  { tool: 'Read', path: '/srv/nemia-store/runs/r-1/inputs/mock.png' },
  { tool: 'mcp__github__pull_request_read' },
  { tool: 'mcp__github__get_job_logs' },
  { tool: 'mcp__playwright__browser_take_screenshot' },
];

/** What no agent's fence runs, a spelling or more for each line every agent takes. */
const NEVER: Call[] = [
  ...[
    'git push',
    'git push origin x',
    'pkill -f node',
    'killall node',
    'sudo pkill -f node',
    'sudo killall node',
    'kill "pgrep -f node"',
    'pgrep node -exec kill 1',
    'pgrep node | xargs kill',
    'claude --bg x',
    'claude --background x',
    'claude remote-control',
  ].map(bash),
  { tool: 'Edit', path: '/home/u/.claude.json' },
  { tool: 'Edit', path: '/home/u/.claude/settings.json' },
  { tool: 'Edit', path: '/wt/run/.claude/settings.local.json' },
  ...linesOf('every-agent.deny.yaml')
    .filter((rule) => !rule.includes('('))
    .map((tool) => ({ tool })),
];

/** What of `calls` the fence of `agent` runs in the rendered factory `name`, under auto. */
const runsOf = (name: string, agent: string, calls: Call[]) =>
  runsUnder({ allow: [], deny: fencesOf(name)[agent].denied }, calls, { dontAsk: false });

test("every agent's rendered fence runs ordinary work, and no call past its step", () => {
  for (const way of ['shipped', 'github'])
    for (const agent of TEAM) {
      assert.deepEqual(runsOf(way, agent, WORK), WORK.map(shown), `${way}: ${agent} works`);
      assert.deepEqual(runsOf(way, agent, NEVER), [], `${way}: ${agent} is refused each`);
    }
});

test('each shared deny refuses a call of the list', () => {
  const idle = linesOf('every-agent.deny.yaml').filter(
    (rule) => !NEVER.some((call) => deniedPartsOfCall(call).some((part) => reaches(rule, part))),
  );
  assert.deepEqual(idle, []);
});

test('three agents refuse gh, and Grace reads a red CI', () => {
  for (const agent of HOST) assert.deepEqual(runsOf('shipped', agent, [bash('gh pr merge 1'), bash('gh')]), [], agent);
  const reads: Call[] = ['actions_list', 'get_job_logs', 'pull_request_read'].map((tool) => ({ tool: `mcp__github__${tool}` }));
  assert.deepEqual(runsOf('github', 'grace', [...reads, bash('git commit -m x')]), [...reads.map(shown), 'Bash(git commit -m x)']);
});

test('REFUSED: on the fences with lines cut, every agent pushes and kills by name', () => {
  for (const agent of TEAM)
    assert.deepEqual(
      runsOf(
        'cut',
        agent,
        NEVER.filter((call) => call.tool === 'Bash'),
      ),
      ['Bash(git push origin x)', 'Bash(pkill -f node)', 'Bash(sudo pkill -f node)'],
    );
});

/** The paragraph every step keeps when a call it needs is refused, by its opening words. */
const REFUSED_CALL = 'When a call your work needs is refused, do not route around it in silence';

/** Which of `files` (a file's path in sdlc, its text) hold the refused-call paragraph: RULES.md alone should. */
const refusedCallCopies = (files: Map<string, string>) =>
  [...files].filter(([, text]) => text.replace(/[\s*]+/g, ' ').includes(REFUSED_CALL)).map(([file]) => file);

/** RULES.md and each agent's instructions, by their path in `template`. */
const promptsOf = (template: string) =>
  new Map(
    ['RULES.md', ...fs.readdirSync(path.join(template, 'agents')).map((agent) => `agents/${agent}/instructions.md`)]
      .filter((file) => fs.existsSync(path.join(template, file)))
      .map((file) => [file, fs.readFileSync(path.join(template, file), 'utf8')]),
  );

test('the refused-call paragraph is in RULES.md, which every step holds, and in no agent; REFUSED: a copy in an agent is named', () => {
  const prompts = promptsOf(SDLC);
  assert.equal(prompts.size, TEAM.length + 1, 'RULES.md and every agent are read');
  assert.deepEqual(refusedCallCopies(prompts), ['RULES.md']);
  prompts.set('agents/agora/instructions.md', `${prompts.get('agents/agora/instructions.md')}\n${prompts.get('RULES.md')}`);
  prompts.set('RULES.md', '');
  assert.deepEqual(refusedCallCopies(prompts), ['agents/agora/instructions.md']);
});

/** The opening of the paragraph that makes an agent read-only, which its fence does not. */
const READ_ONLY_WORDS = 'You are read-only, and it is yours to keep';

test("each read-only agent's instructions say it is read-only, since its fence does not hold it; those of the two who write do not", () => {
  const says = [...promptsOf(SDLC)].filter(([, text]) => text.replace(/\s+/g, ' ').includes(READ_ONLY_WORDS)).map(([file]) => file);
  assert.deepEqual(
    says.sort(),
    READ_ONLY.map((agent) => `agents/${agent}/instructions.md`),
  );
});
