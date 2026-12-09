/**
 * sdlc's agents carry their fences with them, as a factory's tree gets them rendered: the lines several agents share are written once,
 * in `sdlc/fences/` (each with its reason beside it), and each agent names the files its role takes, as a `{ path }` item of its list.
 *
 * - The four read-only agents (Seldon, Agora, Iris, Argus) run `dontAsk`, name the place's `git` skill, and take the read set and its
 *   denies (`read-only.allow.yaml`, `read-only.deny.yaml`): git's questions and the text tools, a proposal of a change, and the denies of
 *   what those would let git write a file, run a program or read outside the repository by, and of every form of gh and of an
 *   assignment before nemia.
 * - The four read the store through nemia's reads (`store-reads.allow.yaml`), each verb classed `read`, and none of its writes: each
 *   measures the store it judges.
 * - The four read a tool's own help and version (`help.allow.yaml`): gh's by `gh help <core command>`, never `gh <x> --help`, which can
 *   run an alias or an extension, and claude's by exact lines. These are not gh's reads below: the writers keep every gh refused.
 * - None of the four allows a `gh` beyond a tool's help: Agora reads the pull request through the GitHub server, never `gh`.
 * - An agent that allows the browser's tools denies those that write a file (`browser.deny.yaml`), and every agent that may reach the
 *   browser, the writers among them, denies the one that runs a script in the page (`run-code.deny.yaml`).
 * - Every agent is refused an edit and a write of the store's factories, workflows and inbox, under the store the factory names
 *   (`storeRoot`), and none of its runs: a step writes its own run's folder.
 * - The one writer, Grace, takes a list (`writers.deny.yaml`): a push, a forced branch delete, a kill by name, every `gh`, a
 *   session started by hand, an edit of a harness's settings and GitHub's writes of a repository.
 *
 * What each rule asks of an agent is read from the files themselves, so a line dropped from one is refused on every agent that names it.
 * Each rule is first refused on a copy of sdlc with lines cut, rendered beside sdlc itself on one store; then sdlc as it ships is read,
 * and what its rendered fences run is proven through the test kit's matcher of Claude Code's rules (`test-kit/fence`): each read open,
 * each write, program and read outside refused. What each deny refuses spelling by spelling is the orchestrator's
 * `agent-fences.test.ts`'s, on these same lines.
 *
 * Every step's prompt holds sdlc's `RULES.md`, so a rule every agent keeps is written there once: the paragraph on a refused call is in
 * it and in no agent's instructions.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { CLI_VERBS, TABLE } from 'agent-orchestrator';
import { splitFrontmatter } from 'agent-orchestrator/workflow';
import { bash, runsUnder, type Call } from 'test-kit/fence';
import { copyOf, rendered, SDLC } from './template.ts';

/**
 * The store a factory names, set so the rendered rules show it: absolute, and so written with two slashes, as Claude Code reads an
 * absolute path in a rule.
 */
const STORE = '//srv/nemia-store';

/** The agents of the team that read the repository and never write it. */
const READ_ONLY = ['agora', 'argus', 'iris', 'seldon'];

/** The writers, whose fences refuse what no run of theirs may do. */
const WRITERS = ['grace'];

/** The lines of sdlc's fence file `file`, as shipped. */
const linesOf = (file: string) => yaml.load(fs.readFileSync(path.join(SDLC, 'fences', file), 'utf8')) as string[];

/** A tool's help and version, which the read-only four take beside the read set; not counted as a read of gh's. */
const HELP = linesOf('help.allow.yaml');

/**
 * The store's folders no agent edits or writes, under `root`: its factories, its workflows and its inbox. An `Edit` rule alone, since
 * Claude Code matches every file-editing tool, `Write` with it, against `Edit` rules, and the agent reader refuses a `Write(…)` rule.
 */
const storeDenies = (root: string) => ['factories', 'workflows', 'inbox'].map((folder) => `Edit(${root}/${folder}/**)`);

/** An agent's fence as its rendered file says it. */
type Fence = { mode: unknown; skills: string[]; allowed: string[]; denied: string[] };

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
          claude?: { fence?: { permissionMode?: string; allowedTools?: string; disallowedTools?: string } };
        };
        const fence = front.claude?.fence ?? {};
        return [
          leaf.slice(0, -'.md'.length),
          {
            mode: fence.permissionMode,
            skills: rulesOf(front.skills),
            allowed: rulesOf(fence.allowedTools),
            denied: rulesOf(fence.disallowedTools),
          },
        ];
      }),
  );
}

/** Whether an agent allows a tool of the browser's, and so must deny those that write a file. */
const allowsTheBrowser = (fence: Fence) => fence.allowed.some((rule) => rule.startsWith('mcp__playwright__'));

/** What the fences `fences` fall short of, a line each, `<agent>: <what>`, the store being `root`. */
function shortOf(fences: Record<string, Fence>, root: string) {
  const fence = (agent: string) => fences[agent] ?? { mode: undefined, skills: [], allowed: [], denied: [] };
  const lacks = (agent: string, rules: readonly string[], list: string[], what: string) =>
    rules.filter((rule) => !list.includes(rule)).map((rule) => `${agent}: ${what} ${rule}`);
  return [
    ...READ_ONLY.flatMap((agent) => {
      const { mode, skills, allowed, denied } = fence(agent);
      return [
        ...(mode === 'dontAsk' ? [] : [`${agent}: runs ${String(mode)}`]),
        ...(skills.includes('git') ? [] : [`${agent}: names no git skill`]),
        ...lacks(agent, linesOf('read-only.allow.yaml'), allowed, 'allows no'),
        ...lacks(agent, HELP, allowed, 'allows no'),
        ...lacks(agent, linesOf('store-reads.allow.yaml'), allowed, 'allows no'),
        ...lacks(agent, linesOf('read-only.deny.yaml'), denied, 'denies no'),
        ...allowed.filter((rule) => rule.startsWith('Bash(gh') && !HELP.includes(rule)).map((rule) => `${agent}: allows gh, ${rule}`),
      ];
    }),
    ...Object.keys(fences)
      .sort()
      .flatMap((agent) => [
        ...(allowsTheBrowser(fence(agent))
          ? lacks(agent, [...linesOf('run-code.deny.yaml'), ...linesOf('browser.deny.yaml')], fence(agent).denied, 'denies no')
          : []),
        ...lacks(agent, storeDenies(root), fence(agent).denied, 'denies no'),
        ...fence(agent)
          .denied.filter((rule) => rule.includes(`${root}/runs`))
          .map((rule) => `${agent}: denies its runs, ${rule}`),
      ]),
    ...WRITERS.flatMap((agent) =>
      lacks(agent, [...linesOf('writers.deny.yaml'), ...linesOf('run-code.deny.yaml')], fence(agent).denied, 'denies no'),
    ),
  ];
}

/** `text` less the line `- <rule>` of a fence file or an agent's list, for each of `rules`. */
const cut =
  (...rules: string[]) =>
  (text: string) =>
    rules.reduce((left, rule) => left.replace(new RegExp(`^ *- ${rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n`, 'm'), ''), text);

/**
 * sdlc as it ships, on either way it lands, and a copy with lines cut from four fence files and from an agent's own list, rendered on
 * one store with the store `STORE`.
 */
const TREES = await rendered([
  { name: 'shipped', template: copyOf(SDLC), sets: [`storeRoot=${STORE}`] },
  { name: 'github', template: copyOf(SDLC), sets: [`storeRoot=${STORE}`, 'github=true'] },
  {
    name: 'cut',
    template: copyOf(SDLC, {
      'fences/read-only.allow.yaml': cut('Bash(git merge-base:*)'),
      'fences/help.allow.yaml': cut('Bash(gh help pr:*)'),
      'fences/read-only.deny.yaml': cut('Bash(git *--output*)', 'Bash(*=* nemia *)'),
      'fences/store-reads.allow.yaml': cut('Bash(nemia get:*)'),
      'fences/writers.deny.yaml': cut('Bash(git push:*)'),
      'fences/browser.deny.yaml': cut('mcp__playwright__browser_snapshot(filename:*)'),
      'agents/grace/agent.yaml': cut('Edit(${{ parameters.storeRoot }}/inbox/**)'),
    }),
    sets: [`storeRoot=${STORE}`],
  },
]);

/** The fences of the rendered factory `name`. */
const fencesOf = (name: string) => {
  const tree = TREES[name]?.tree;
  assert.ok(tree, `${name} was rendered: ${JSON.stringify(TREES[name]?.conditions)}`);
  return fencesIn(tree);
};

test('REFUSED: a line cut from a fence file is named on every agent that takes the file, and a line cut from an agent on it', () => {
  assert.deepEqual(
    shortOf(fencesOf('cut'), STORE).sort(),
    [
      ...READ_ONLY.flatMap((agent) => [
        `${agent}: allows no Bash(git merge-base:*)`,
        `${agent}: allows no Bash(gh help pr:*)`,
        `${agent}: allows no Bash(nemia get:*)`,
        `${agent}: denies no Bash(*=* nemia *)`,
        `${agent}: denies no Bash(git *--output*)`,
      ]),
      'agora: denies no mcp__playwright__browser_snapshot(filename:*)',
      'grace: denies no Bash(git push:*)',
      `grace: denies no Edit(${STORE}/inbox/**)`,
      'seldon: denies no mcp__playwright__browser_snapshot(filename:*)',
    ].sort(),
  );
});

test('REFUSED: a deny over the runs, and a read-only agent in another mode or with no git skill, are named', () => {
  const fences = fencesOf('shipped');
  const seldon = fences.seldon;
  const planted = {
    ...fences,
    seldon: { ...seldon, mode: 'auto', skills: seldon.skills.filter((skill) => skill !== 'git') },
    grace: { ...fences.grace, denied: [...fences.grace.denied, `Edit(${STORE}/runs/**)`] },
    iris: { ...fences.iris, allowed: [...fences.iris.allowed, 'Bash(gh pr view:*)'] },
  };
  assert.deepEqual(shortOf(planted, STORE), [
    'iris: allows gh, Bash(gh pr view:*)',
    'seldon: runs auto',
    'seldon: names no git skill',
    `grace: denies its runs, Edit(${STORE}/runs/**)`,
  ]);
});

test("sdlc's five agents carry their fences: the read set and its denies, the browser's, the store's, and the writers' refusals", () => {
  for (const way of ['shipped', 'github']) {
    const fences = fencesOf(way);
    assert.deepEqual(Object.keys(fences).sort(), ['agora', 'argus', 'grace', 'iris', 'seldon'], way);
    assert.deepEqual(shortOf(fences, STORE), [], way);
    for (const [agent, { allowed, denied }] of Object.entries(fences))
      for (const [list, rules] of Object.entries({ allowed, denied }))
        assert.deepEqual(
          rules.filter((rule, i) => rules.indexOf(rule) !== i),
          [],
          `${way}: ${agent}'s ${list} list holds each rule once`,
        );
  }
  assert.deepEqual(
    ['agora', 'seldon'].map((agent) => allowsTheBrowser(fencesOf('shipped')[agent])),
    [true, true],
    'the browser rules are read on the two that allow it',
  );
});

test("no read-only agent, Agora included, allows a gh beyond a tool's help, on either way sdlc lands", () => {
  for (const way of ['shipped', 'github'])
    for (const agent of READ_ONLY)
      assert.deepEqual(
        fencesOf(way)[agent].allowed.filter((rule) => rule.startsWith('Bash(gh') && !HELP.includes(rule)),
        [],
        `${way}: ${agent}`,
      );
});

/** Reads a read-only agent makes, in the spellings a session types: each runs by its own allow. */
const READS: Call[] = [
  'git diff main...HEAD',
  'git log --oneline -5',
  'git grep -n foo HEAD',
  'git merge-base --is-ancestor a HEAD',
  'git diff -U0 HEAD...main-worktree/HEAD -- a.ts',
  'git merge-tree --write-tree --name-only HEAD main-worktree/HEAD',
  'git branch --list',
  'git worktree list',
  'cat README.md',
  'wc -l README.md',
  'nemia propose -f x.yaml -n f',
  'gh help',
  'gh help auth login',
  'gh help pr merge 1',
  'gh --version',
  'claude --help',
  'claude --version',
  'claude auth --help',
].map(bash);

/** What a read-only agent must never run: a write of git's, a program or a file by an option, a read outside, a move, a dropped token. */
const NEVER_READ_ONLY: Call[] = [
  'git commit -m x',
  'git push',
  'git branch -D x',
  'git worktree add ../x',
  'git diff --output=x HEAD',
  'git grep -nOsh foo',
  'GIT_EXTERNAL_DIFF=sh git diff HEAD',
  'HOME=planted git log -p',
  'git diff --no-index /etc/hostname x',
  'wc --files0-from=list0',
  'cat /etc/hostname',
  'cd .. && git log',
  'sed -i s/a/b/ x',
  'gh pr view 1 --web',
  'gh pr merge 1',
  'WF_SESSION_TOKEN= nemia propose -f x.yaml -n f',
  'gh auth login --help',
  'gh pr co --help',
  'gh pr merge 1 --subject --help',
  'gh help myext',
  'gh help copilot',
  'gh help prx',
  'GH_PAGER=sh gh help pr',
  'claude -p x --help',
  'claude auth status',
  'claude --help --bg',
].map(bash);

/** What a writer, which runs auto, must never run: each refused by its own deny. */
const NEVER_WRITERS: Call[] = [
  ...['git push origin x', 'git branch -D x', 'gh pr merge 1', 'gh help pr merge', 'pkill -f node', 'claude --bg x'].map(bash),
  { tool: 'Edit', path: '/home/u/.claude.json' },
  { tool: 'mcp__playwright__browser_run_code_unsafe' },
  { tool: 'mcp__github__push_files' },
  { tool: 'mcp__github__actions_run_trigger' },
];

/**
 * The reads of GitHub's Actions toolset, through which implement reads a red CI's runs, jobs and job logs where its factory is on GitHub
 * (`github`); the toolset's one write, its run trigger (run, re-run, cancel, delete logs), is in `NEVER_WRITERS`.
 */
const ACTIONS_READS: Call[] = ['actions_list', 'actions_get', 'get_job_logs'].map((tool) => ({ tool: `mcp__github__${tool}` }));

test("the read-only agents' rendered fences run every read, and no write, program, read outside or dropped token", () => {
  for (const way of ['shipped', 'github'])
    for (const agent of READ_ONLY) {
      const { allowed, denied } = fencesOf(way)[agent];
      const fence = { allow: allowed, deny: denied };
      assert.deepEqual(
        runsUnder(fence, READS),
        READS.map((call) => `Bash(${call.command})`),
        `${way}: ${agent} reads`,
      );
      assert.deepEqual(runsUnder(fence, NEVER_READ_ONLY), [], `${way}: ${agent} writes nothing`);
    }
});

/** The store's reads, in the spellings a session types. */
const STORE_READ_CALLS: Call[] = [
  'nemia get cards -A',
  'nemia get skills -A',
  'nemia get skills s -A -o yaml',
  'nemia get libraryadds -n f',
  'nemia get factories',
  'nemia get cards -n f -o yaml',
  'nemia get cards c-1 -o json',
  'nemia get runs -n f -l team=core -o name',
  'nemia get runs r-1 -o yaml',
  'nemia get events -n f -l step=intake -o json',
  'nemia get cards -A -o name | wc -l',
  'nemia get cards',
  'nemia get cards --all',
  'nemia get cards -l area=board --phase done',
  'nemia get runs',
  'nemia get runs r-1',
  'nemia get runs -l team=core -o wide',
  'nemia step r-1 intake',
  'nemia step r-1 intake --try 2',
  'nemia stats --workflow intake --factory f',
  'nemia stats --json --by step',
].map(bash);

/**
 * Writes of the same verbs and of their neighbours, and the two spellings the store no longer reads by (`ls`, the bare `inbox`),
 * which a session could still type.
 */
const NEVER_STORE: Call[] = [
  ...['ls', 'inbox', 'inbox --all'].map((word) => `nemia ${word}`),
  'nemia inbox add "an idea"',
  'nemia inbox queue c-1',
  'nemia inbox resend c-1 --workflow build',
  'nemia edit cards/c-1 card.md',
  'nemia inbox attach c-1 a.png',
  'nemia inbox detach c-1 a.png',
  'nemia inbox files c-1 --get a.png',
  'nemia apply -f card.yaml',
  'nemia delete cards/c-1',
  'nemia label runs/r-1 a=b',
  'nemia copy skills/x',
  'nemia start intake',
  'nemia approve r-1 next',
  'nemia retry r-1 intake',
  'nemia cancel r-1',
  'nemia delete runs/r-1',
  'nemia watch',
  'nemia watch --once --cursor-file c',
  'nemia step r-1 intake --include told',
  'nemia step r-1 intake --include path',
  'nemia step r-1 intake --include tries --json',
  'nemia step r-1 intake --try 2 --json',
  'nemia record r-1',
  'nemia record r-1 --include lines,concluded --json',
  'nemia daemon',
  'nemia daemon --include quota,ceilings,passes --last 5',
  'nemia server --include version,upgrades,store,milestones',
  'nemia paused --include timeout,now',
  'nemia memory feed-cursor',
  'nemia open --no-browser',
  'nemia factory add f --template t',
  'nemia factory upgrade f --to 1.0.0 --dry-run',
  'nemia factory adopt f --template t --dry-run',
  'nemia library add skills s --factory f',
  'nemia library rm skills s --factory f',
  'nemia skills use s --gets named --factory f',
  'nemia skills drop s --factory f',
  'WF_SESSION_TOKEN= nemia get cards -A',
  'nemia get cards -A && nemia inbox add x',
  'nemia get cards --all; nemia inbox queue c-1',
].map(bash);

test("the read-only agents' rendered fences run the store's reads and none of their writes", () => {
  for (const way of ['shipped', 'github'])
    for (const agent of READ_ONLY) {
      const { allowed, denied } = fencesOf(way)[agent];
      const fence = { allow: allowed, deny: denied };
      assert.deepEqual(
        runsUnder(fence, STORE_READ_CALLS),
        STORE_READ_CALLS.map((call) => `Bash(${call.command})`),
        `${way}: ${agent} reads`,
      );
      assert.deepEqual(runsUnder(fence, NEVER_STORE), [], `${way}: ${agent} writes nothing`);
    }
});

/** What of `lines`, the nemia lines of a fence file, does not name a verb of the command table classed `read`, as `<rule>: <why>`. */
function storeBreaks(lines: readonly string[]) {
  const verbs = [...TABLE, ...CLI_VERBS];
  return lines
    .filter((line) => line.startsWith('Bash(nemia '))
    .flatMap((line) => {
      const verb = line
        .slice('Bash(nemia '.length)
        .replace(/\)$/, '')
        .replace(/( -\*|:\*| \*)$/, '');
      const found = verbs.filter((entry) => entry.name === verb);
      if (found.length === 0) return [`${line}: no verb ${verb}`];
      return found.every((entry) => entry.class === 'read') ? [] : [`${line}: ${verb} is not a read`];
    });
}

test('every nemia line of store-reads.allow.yaml names a read of the command table', () => {
  assert.deepEqual(storeBreaks(linesOf('store-reads.allow.yaml')), []);
});

test('REFUSED: a nemia line naming a verb of another class, or none, is named', () => {
  assert.deepEqual(storeBreaks(['Bash(nemia inbox add:*)', 'Bash(nemia nosuch:*)', 'Bash(nemia get:*)']), [
    'Bash(nemia inbox add:*): inbox add is not a read',
    'Bash(nemia nosuch:*): no verb nosuch',
  ]);
  assert.deepEqual(storeBreaks(['Bash(nemia delete runs:*)']), ['Bash(nemia delete runs:*): no verb delete runs']);
  const gone = ['ls', 'inbox'];
  assert.deepEqual(
    storeBreaks(gone.map((verb) => `Bash(nemia ${verb}:*)`)),
    gone.map((verb) => `Bash(nemia ${verb}:*): no verb ${verb}`),
  );
});

test("the writers' rendered fences refuse a push, a forced delete, gh, a kill, a session by hand, a harness's settings and a script in the page", () => {
  for (const agent of WRITERS) {
    const { denied } = fencesOf('shipped')[agent];
    assert.deepEqual(runsUnder({ allow: [], deny: denied }, NEVER_WRITERS, { dontAsk: false }), [], agent);
    assert.deepEqual(runsUnder({ allow: [], deny: denied }, [bash('git commit -m x')], { dontAsk: false }), ['Bash(git commit -m x)']);
  }
});

test("Grace's rendered fence runs the server's pull request writes of her own, and refuses its merge, its pushes and its run trigger", () => {
  const { denied } = fencesOf('shipped').grace;
  const opens: Call[] = ['create_pull_request', 'update_pull_request'].map((tool) => ({ tool: `mcp__github__${tool}` }));
  assert.deepEqual(
    runsUnder({ allow: [], deny: denied }, opens, { dontAsk: false }),
    opens.map((call) => call.tool),
  );
  const refused: Call[] = ['merge_pull_request', 'push_files', 'actions_run_trigger'].map((tool) => ({ tool: `mcp__github__${tool}` }));
  assert.deepEqual(runsUnder({ allow: [], deny: denied }, refused, { dontAsk: false }), []);
});

test("Grace's rendered fence, which every implement step runs under, runs the Actions toolset's reads and refuses its write", () => {
  const { denied } = fencesOf('shipped').grace;
  assert.deepEqual(
    runsUnder({ allow: [], deny: denied }, ACTIONS_READS, { dontAsk: false }),
    ACTIONS_READS.map((call) => call.tool),
  );
  assert.deepEqual(runsUnder({ allow: [], deny: denied }, [{ tool: 'mcp__github__actions_run_trigger' }], { dontAsk: false }), []);
});

test('REFUSED: on the fences with lines cut, a read-only agent writes a file by --output and proposes as the person, and a writer pushes', () => {
  const fences = fencesOf('cut');
  for (const agent of READ_ONLY)
    assert.deepEqual(
      runsUnder({ allow: fences[agent].allowed, deny: fences[agent].denied }, NEVER_READ_ONLY),
      ['Bash(git diff --output=x HEAD)', 'Bash(WF_SESSION_TOKEN= nemia propose -f x.yaml -n f)'],
      agent,
    );
  for (const agent of WRITERS)
    assert.deepEqual(
      runsUnder({ allow: [], deny: fences[agent].denied }, NEVER_WRITERS, { dontAsk: false }),
      ['Bash(git push origin x)'],
      agent,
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
  assert.equal(prompts.size, 6, 'RULES.md and every agent are read');
  assert.deepEqual(refusedCallCopies(prompts), ['RULES.md']);
  prompts.set('agents/argus/instructions.md', `${prompts.get('agents/argus/instructions.md')}\n${prompts.get('RULES.md')}`);
  prompts.set('RULES.md', '');
  assert.deepEqual(refusedCallCopies(prompts), ['agents/argus/instructions.md']);
});

test('the read-only agents may move into their workspace, once its path is put in at filing, and nowhere else', () => {
  const workspace = '/wt/run';
  for (const way of ['shipped', 'github'])
    for (const agent of READ_ONLY) {
      const { allowed, denied } = fencesOf(way)[agent];
      const fence = {
        allow: allowed.map((rule) => rule.split('${{ workspace }}').join(workspace)),
        deny: denied.map((rule) => rule.split('${{ workspace }}').join(workspace)),
      };
      const moves = [`cd ${workspace}`, 'cd /elsewhere', `cd ${workspace}/..`, 'cd ..'].map(bash);
      assert.deepEqual(runsUnder(fence, moves, { inside: false }), [`Bash(cd ${workspace})`], `${way}: ${agent}`);
    }
});
