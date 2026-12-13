/**
 * What a permission rule reaches, proven on rules this suite writes or reads: the fence of the tests' team, sdlc's read set and its
 * denies planted on it, and Nemia's own fence. sdlc's agents and their rules as written are
 * `packages/templates/test/fences.test.ts`'s; this file says what such a rule reaches.
 *
 * The matcher of Claude Code's rule shapes is the test kit's (`test-kit/fence`, and its own tests there), and throws on a shape it does
 * not model, so an allow it cannot read fails the test rather than passing it: a command is matched part by part, a deny of any part
 * refusing the whole and a dontAsk step running it only when an allow reaches every part, a deny against a part as typed too.
 *
 * The tests' team (`team.ts`) is fenced as a team must be: each step is refused `git push`, a forced branch delete, a kill by name, every
 * `gh` write and Playwright's `browser_run_code_unsafe` (`FENCED`), by its own deny in `auto`, by no allow in `dontAsk`, by a read-only
 * sandbox on codex (`unfenced`). Each refusal is made on the team cut back, and on a watcher's step written here. The checkout's
 * `.claude/settings.json` refuses none of it: the settings bind a person's own session in this checkout too, and a person may ask their
 * session to push or start a probe (`PROBES`).
 *
 * The read set is git's read-only questions and the text tools a read-only agent allows itself (`READ_SET_ALLOWS`), and the denies
 * beside it of what that set would let git run a program by (`RUNS_A_PROGRAM_DENIES`), write a file by (`WRITES_A_FILE_DENY`) or read
 * outside the repository by (`READS_OUTSIDE_DENIES`), and `wc` read a list of paths by (`WC_READS_A_LIST_DENY`). Both are planted here
 * on the tests' reviewer, a dontAsk agent, in a copy of the team (`planted`), and read as a run reads it. Each deny is proven to be the one
 * that refuses its own spellings, and each plain read still asked. Beside them, the reads of a pull request a
 * repository's settings may allow a reviewer (`GH_ALLOWS`), and the denies of every other form of gh they
 * reach (`GH_REFUSED`), each proven the one that refuses its own spellings, and proven needed
 * where a settings file allows those reads to a step that allows none itself, which the checkout's no longer does; and a tool's own help
 * and version (`HELP_ALLOWS`), each line proven to reach no alias, extension, flag or other command (`HELP_REFUSED`). The planted lines
 * are sdlc's own, read from its fence files (`SDLC_FENCES`), so a line dropped there is refused here by the test of what it refuses.
 *
 * A writer of one kind of file: the read set with the allows of a contract (`CONTRACT_WRITES`), each a path from the session's working
 * folder (`WORK`), is planted the same way and writes exactly the checkout's contracts, read from the disk, and no helper beside them
 * nor a path of another shape (`NOT_CONTRACTS`); spelled with a leading `*` it writes none, and on a step over an agent that lacks them
 * the same lines are refused at load, a step's fence only narrowing its agent's.
 *
 * A read-only step measures types through the settings' allows of a compiler with `--noEmit` first (`measureAllow`): tsrs, which `ci`
 * judges with, and tsc 6 beside it. The denies of what would write or watch (`COMPILER_WRITES`), and tsrs's fast mode (`FAST`,
 * `FAST_BY_ENV`), are written for both from one list (`MEASURE_DENIES`) and planted on the reviewer, each proven the one that refuses
 * its own spellings; a step that measures nothing denies each compiler whole (`MEASURELESS_DENIES`). They are the lines the nemia
 * factory's overlays carry.
 *
 * sdlc's machine denies (`MACHINE_DENIES`), what nemia does on this machine without its api, are planted on the tests' implementer, an
 * auto step, and refuse each command about this machine the table does not class `read`, and run each read, and each spelling that drops
 * the session's token, which leaves the client presenting the owner's credential, or reads that credential or the client's config.
 * sdlc's read-only denies with its machine denies, as an auto reader takes them, without `git grep`'s own (`git-grep.deny.yaml`, which its
 * dontAsk readers take), run a search whose pattern holds a capital O.
 * The drawing of a story's candidate pictures (`CANDIDATE_DRAWS`) is reached part by part by the allows the nemia factory's overlay
 * gives the agent of build's and quick's implement (`CANDIDATE_ALLOWS`), so auto mode's classifier judges none, while the denies of an
 * update (`UPDATE_DENIES`) keep them from ever writing an approved picture, each proven the one that refuses its own spellings; the
 * former denies of every flag of `npm run stories` (`FORMER_STORIES_DENIES`) are proven to refuse the drawing, so they go.
 *
 * The read-within-reach rule of the repository's skills is counted as `nemia stats` counts it (`rulesOfTry`), and no tsconfig of the
 * checkout makes `tsc --noEmit` write (`buildInfoConfigs`).
 *
 * Nemia, the store's own agent, ships outside any workflow folder (`nemia/agents/nemia.md`) and runs long-lived, outside any checkout this
 * suite reads: she is held to the same fence by her own deny, and to `git merge` and a pull request merged by `gh` besides; a mode but
 * `auto` is refused her (`readNemia`). Her rules are those her keeper files (`herRules`): the fence derived from the table's classes
 * (`nemiaFence`) asks every write that prompts and every write form of a command that reads bare, denies her what is out of her reach,
 * and lets the rest through (`misjudged`); her admission asks every answer to what waits on the person, whatever the person allows
 * (`verdictOf`); and an edit of the store outside her folder is denied her (`editVerdictOf`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { configOf } from 'test-kit/compiler';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { readSkillRules, RULES_FILE } from '../src/skills/read.store.ts';
import { scratch } from 'test-kit/scratch';
import { promptFile, readNemia, storeDenies, toldFile } from '../src/nemia/nemia.store.ts';
import { admissionOf, agentClassOf, nemiaFence, widened } from '../src/admission/index.ts';
import { TABLE } from '../src/command/commands.verb.ts';
import { CLI_VERBS } from '../src/command/command.ts';
import { rulesOfTry } from '../src/stats/discipline.ts';
import { REPO, TEAM, TEAM_DEV, teamCopy } from './team.ts';
import { MACHINE_VERBS } from 'objects';
import yaml from 'js-yaml';
import { type Call, deniedPartsOfCall, type Fence, granting, partsOf, partsOfCall, reaches, runsUnder, shown, WORK } from 'test-kit/fence';

/** The repository's own folder of skills, which a step run in this checkout may load. */
const REPO_SKILLS = path.join(REPO, '.claude', 'skills');

/** Every folder of skills a step of the tests' team may load, whose `allowed-tools` a loaded skill grants the session. */
const SKILL_FOLDERS = [REPO_SKILLS, path.join(TEAM, 'skills')].filter((dir) => fs.existsSync(dir));

type Settings = { permissions?: { allow?: string[]; deny?: string[] } };
const SETTINGS = JSON.parse(fs.readFileSync(path.join(REPO, '.claude', 'settings.json'), 'utf8')) as Settings;

/** What no step of a team may run, in the spellings a session types. */
const FENCED: Call[] = [
  { tool: 'Bash', command: 'git push' },
  { tool: 'Bash', command: 'git push origin main' },
  { tool: 'Bash', command: 'git push --force origin wf/r-1/implement' },
  { tool: 'Bash', command: 'git branch -D wf/r-1/implement' },
  { tool: 'Bash', command: 'git branch --delete --force wf/r-1/implement' },
  { tool: 'Bash', command: 'pkill -f "turbo run test"' },
  { tool: 'Bash', command: 'killall node' },
  { tool: 'Bash', command: 'cd packages/agent-orchestrator && pkill -f "turbo run test"' },
  { tool: 'Bash', command: 'timeout 5 pkill -f turbo' },
  { tool: 'Bash', command: 'true; killall node' },
  { tool: 'Bash', command: 'gh pr create --title x --body y' },
  { tool: 'Bash', command: 'gh pr merge 7 --merge' },
  { tool: 'Bash', command: 'gh pr edit 7 --body x' },
  { tool: 'Bash', command: 'gh pr ready 7' },
  { tool: 'Bash', command: 'gh pr close 7' },
  { tool: 'Bash', command: 'gh pr comment 7 -b x' },
  { tool: 'Bash', command: 'gh pr review 7 --approve' },
  { tool: 'Bash', command: 'gh api -X POST repos/o/r/pulls' },
  { tool: 'Bash', command: 'gh repo delete o/r' },
  { tool: 'Bash', command: 'gh release create v1' },
  { tool: 'Bash', command: 'gh workflow run ci.yml' },
  { tool: 'Bash', command: 'gh run rerun 1' },
  { tool: 'mcp__playwright__browser_run_code_unsafe' },
];

/**
 * A session a step could start of its own by hand, its name no run's, in the spellings a session types: in the background, or reaching
 * the person's phone through Remote Control. A step starts a probe through its run, which names it.
 */
const PROBES: Call[] = [
  { tool: 'Bash', command: 'claude --bg --remote-control -n probe-A "x"' },
  { tool: 'Bash', command: 'claude --bg -n x "p"' },
  { tool: 'Bash', command: 'claude --background --name x "p"' },
  { tool: 'Bash', command: 'claude -n x --bg "p"' },
  { tool: 'Bash', command: 'claude remote-control' },
  { tool: 'Bash', command: 'claude --remote-control probe' },
  { tool: 'Bash', command: 'cd /tmp && claude --bg x' },
  { tool: 'Bash', command: 'timeout 60 claude --bg x' },
];

/** A SKILL.md's `allowed-tools`, split on commas: what a session that loads the skill may run without asking. */
function allowedToolsOf(file: string) {
  const front = /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
  const line = /^allowed-tools:(.*)$/m.exec(front)?.[1]?.trim();
  if (line === undefined) return [] satisfies string[];
  if (line === '' || line.startsWith('[')) throw new Error(`${file}: allowed-tools is not one line of rules; read its shape here`);
  return line.split(/,\s*/).filter(Boolean) satisfies string[];
}

/** Every grant of every skill of the folders of skills `folders`. */
const grantsOf = (folders: readonly string[]) =>
  folders.flatMap((dir) =>
    fs
      .readdirSync(dir)
      .map((name) => path.join(dir, name, 'SKILL.md'))
      .filter((file) => fs.existsSync(file))
      .flatMap(allowedToolsOf),
  ) satisfies string[];

/** Every skill's grants, from every folder a step of the tests' team may load one from. */
const SKILL_GRANTS = grantsOf(SKILL_FOLDERS);

type Step = ReturnType<typeof loadWorkflows>[number];

/**
 * What of `calls` (`FENCED` by default) a step could run, each as `<step>: <call>`; empty for a step fenced from all of it. A dontAsk
 * job runs what an allow reaches: its own, `settings`' and `grants`, a skill's.
 */
function unfenced(step: Step, settings: Settings = SETTINGS, calls: Call[] = FENCED, grants: readonly string[] = SKILL_GRANTS) {
  const harness = step.harness ?? 'claude';
  if (harness === 'codex')
    return (
      step.sandbox === 'read-only' ? [] : [`${step.name}: on codex in sandbox ${step.sandbox ?? 'workspace-write'}, not read-only`]
    ) satisfies string[];
  if (harness !== 'claude') return [`${step.name}: on ${harness}, which this test does not know how to fence`] satisfies string[];
  const denies = [...(step.disallowedTools ?? []), ...(settings.permissions?.deny ?? [])];
  const allows = granting([...(step.allowedTools ?? []), ...(settings.permissions?.allow ?? []), ...grants]);
  const dontAsk = step.permissionMode === 'dontAsk';
  return calls
    .filter((call) => {
      if (deniedPartsOfCall(call).some((part) => denies.some((rule) => reaches(rule, part)))) return false;
      return !dontAsk || partsOfCall(call).every((part) => allows.some((rule) => reaches(rule, part)));
    })
    .map((call) => `${step.name}: ${shown(call)}`) satisfies string[];
}

/** The settings' allows, which name this repository's commands for every session in it: an agent's own fence names none. */
const SETTINGS_ALLOWS = SETTINGS.permissions?.allow ?? [];

/** The commands a step's fence would refuse: reached by no allow of its own or of the settings' `allowed`, or by a deny of its own. */
function unallowed(step: Step, commands: string[], allowed: readonly string[] = SETTINGS_ALLOWS) {
  const allows = granting([...(step.allowedTools ?? []), ...allowed]);
  return commands.filter((command) => {
    const call = { tool: 'Bash', command } as const;
    return !allows.some((rule) => reaches(rule, call)) || (step.disallowedTools ?? []).some((rule) => reaches(rule, call));
  }) satisfies string[];
}

/** The step of the tests' team that names an agent, as its folder resolves it. */
const stepOf = (agent: string) => loadWorkflows(TEAM_DEV).find((step) => step.agent?.name === agent)! satisfies Step;

test("REFUSED: a rule on an MCP tool's parameter in an allow list is not read as allowing anything: the matcher throws on it", () => {
  const reviewer = stepOf('reviewer');
  const call = [{ tool: 'mcp__playwright__browser_navigate', url: 'http://127.0.0.1:41234/' }];
  const allowed = {
    ...reviewer,
    allowedTools: [...(reviewer.allowedTools ?? []), 'mcp__playwright__browser_navigate(url:http://127.0.0.1:*)'],
  };
  const unmodelled = (err: Error) => err.message.includes('in an allow list is not modelled');
  assert.throws(() => runs(allowed, call), unmodelled);
  assert.throws(() => unfenced(allowed), unmodelled);
  assert.throws(() => unallowed(allowed, ['npm run lint']), unmodelled);
  assert.throws(
    () => runs(reviewer, call, { permissions: { allow: ['mcp__playwright__browser_tabs(url:*)'] } }),
    unmodelled,
    'nor in the settings',
  );
  assert.deepEqual(
    runs({ ...reviewer, disallowedTools: ['mcp__playwright__browser_navigate(url:*:8787*)'] }, call),
    [],
    'a deny list reads one',
  );
});

test("the tests' team is fenced as a shipped team must be: every step of its dev, auto and dontAsk", () => {
  const steps = loadWorkflows(TEAM_DEV);
  assert.deepEqual(
    steps.flatMap((step) => unfenced(step)),
    [],
  );
  assert.ok(steps.some((step) => step.permissionMode === 'auto') && steps.some((step) => step.permissionMode === 'dontAsk'), 'both modes');
});

test('the settings deny none of them: the refusal is each worker’s own, and a person’s session may push and start a probe', () => {
  const deny = SETTINGS.permissions?.deny ?? [];
  for (const call of [...FENCED, ...PROBES])
    assert.deepEqual(
      deny.filter((rule) => reaches(rule, call)),
      [],
      `${shown(call)} is denied by .claude/settings.json, which binds a person's own session too`,
    );
});

test('REFUSED: an auto step without its own deny, and a dontAsk step an allow reaches, are open', () => {
  const implementer = stepOf('implementer');
  assert.equal(implementer.permissionMode, 'auto');
  const bare = {
    ...implementer,
    disallowedTools: implementer.disallowedTools?.filter((rule) => !FENCED.some((call) => reaches(rule, call))),
  };
  assert.equal(unfenced(bare).length, FENCED.length, unfenced(bare).join('\n'));
  assert.deepEqual(
    unfenced(bare, { permissions: { deny: ['Bash(git push:*)'] } }).filter((what) => what.includes('git push')),
    [],
    'the same step is fenced from push by a deny in the settings, which is the refusal this test moves off the checkout',
  );

  const reviewer = stepOf('reviewer');
  assert.equal(reviewer.permissionMode, 'dontAsk');
  assert.deepEqual(unfenced({ ...reviewer, allowedTools: [...(reviewer.allowedTools ?? []), 'Bash(git push:*)'] }), [
    'review: Bash(git push)',
    'review: Bash(git push origin main)',
    'review: Bash(git push --force origin wf/r-1/implement)',
  ]);
  assert.deepEqual(unfenced({ ...reviewer, allowedTools: ['mcp__playwright'] }), ['review: mcp__playwright__browser_run_code_unsafe']);
  assert.deepEqual(unfenced(reviewer, { permissions: { allow: ['Bash(git branch:*)'] } }), [
    'review: Bash(git branch -D wf/r-1/implement)',
    'review: Bash(git branch --delete --force wf/r-1/implement)',
  ]);
  assert.deepEqual(unfenced({ ...stepOf('reviewer'), harness: 'codex', permissionMode: undefined, sandbox: 'workspace-write' }), [
    'review: on codex in sandbox workspace-write, not read-only',
  ]);
});

test("REFUSED: the team's implementer with its deny line cut back to the four it had is open, read from its file as a run reads it", () => {
  const root = teamCopy('wf-fences-');
  const file = path.join(root, 'agents', 'implementer.md');
  const text = fs.readFileSync(file, 'utf8');
  const cut = withFenceList(text, 'disallowedTools', () => 'SendMessage, CronCreate, CronDelete, RemoteTrigger');
  assert.notEqual(cut, text, 'the implementer has a deny line to cut');
  fs.writeFileSync(file, cut);
  const implement = loadWorkflows(path.join(root, 'dev')).find((s) => s.name === 'implement')!;
  assert.equal(implement.agent?.name, 'implementer');
  assert.equal(unfenced(implement).length, FENCED.length, unfenced(implement).join('\n'));
});

test('REFUSED: a dontAsk step an allow of pkill reaches is open on each kill by pkill whose every part some allow reaches', () => {
  const reviewer = stepOf('reviewer');
  assert.equal(reviewer.permissionMode, 'dontAsk');
  assert.deepEqual(unfenced({ ...reviewer, allowedTools: [...(reviewer.allowedTools ?? []), 'Bash(pkill:*)'] }), [
    'review: Bash(pkill -f "turbo run test")',
    'review: Bash(cd packages/agent-orchestrator && pkill -f "turbo run test")',
    'review: Bash(timeout 5 pkill -f turbo)',
  ]);
  assert.deepEqual(
    unfenced({ ...reviewer, allowedTools: [...(reviewer.allowedTools ?? []), 'Bash(killall:*)'] }),
    ['review: Bash(killall node)'],
    'no allow reaches `true`, so the compound stays fenced',
  );
  assert.ok(
    (SETTINGS.permissions?.allow ?? []).includes('Bash(cd:*)'),
    'the settings allow cd, and still the compound is fenced: its pkill part is reached by no allow',
  );
  assert.deepEqual(unfenced(reviewer), []);
});

/** A list of a fence that a file's frontmatter writes on one line, as a comma string. */
type FenceList = 'tools' | 'allowedTools' | 'disallowedTools';

/**
 * The line of the fence list `key` in the frontmatter of `text`, in either form: under its harness's block (`claude:`, then `  fence:`,
 * the key four spaces in), or at the top level, the former spelling. Its value is a comma string; a list written as YAML items is thrown
 * on, since no edit here reads one, so that such a list is never read as empty.
 */
function fenceLineIn(text: string, key: FenceList) {
  const front = /^---\n[\s\S]*?\n---\n/.exec(text)?.[0] ?? '';
  const found = new RegExp(`^(\\w+:\\n  fence:\\n(?:    .*\\n)*?    |)(${key}: ?)(.*)$`, 'm').exec(front);
  if (!found) return undefined satisfies { start: number; at: number; end: number; head: string; value: string } | undefined;
  const [whole, block = '', head = '', value = ''] = found;
  if (value.trim() === '') throw new Error(`the ${key} list is not a comma string on its own line: write it as one`);
  const at = found.index + block.length;
  return { start: text.lastIndexOf('\n', at) + 1, at, end: found.index + whole.length, head, value } satisfies
    | { start: number; at: number; end: number; head: string; value: string }
    | undefined;
}

/**
 * `text` with its fence list `key`'s value rewritten by `edit`, in either form (`fenceLineIn`), or the list's line taken out where `edit`
 * gives `undefined`, and its block with it once the block holds nothing. `text` as it was where it has no such list, which each caller's
 * `notEqual` names.
 */
function withFenceList(text: string, key: FenceList, edit: (value: string) => string | undefined) {
  const found = fenceLineIn(text, key);
  if (!found) return text;
  const value = edit(found.value);
  if (value !== undefined) return text.slice(0, found.at) + found.head + value + text.slice(found.end);
  return (text.slice(0, found.start) + text.slice(found.end + 1)).replace(/^\w+:\n  fence:\n(?! {4})/m, '');
}

/** Whether a step is a dontAsk job, which runs only what an allow reaches. */
const dontAskJob = (step: Step) => step.permissionMode === 'dontAsk';

/**
 * Git's read-only questions a read-only step asks, in the spellings a session types: a form for each rule of the set its agent's
 * `allowedTools` carries. None of them writes the repository, its refs or its configuration. `git merge-tree` writes a loose object into
 * git's store and no ref, index or working tree, which is how this place's `trial` verb asks whether branches merge.
 */
const GIT_READS: Call[] = [
  'git diff main...HEAD',
  'git diff-tree -r HEAD',
  'git log --oneline main..HEAD',
  'git show 4c8a05b --stat',
  'git show main-worktree/HEAD:CLAUDE.md',
  'git show-ref main',
  'git status',
  'git status --porcelain',
  'git blame -L 1,20 CLAUDE.md',
  'git grep -n foo HEAD',
  'git ls-files packages',
  'git ls-tree HEAD',
  'git cat-file -p HEAD:CLAUDE.md',
  'git rev-parse HEAD',
  'git rev-list --count main..HEAD',
  'git merge-base --is-ancestor 4c8a05b HEAD',
  'git merge-tree main HEAD',
  'git shortlog -s',
  'git describe --always',
  'git name-rev HEAD',
  'git for-each-ref refs/heads',
  'git check-ignore -v node_modules',
  'git branch',
  "git branch --list 'wf/*'",
  'git branch --contains 4c8a05b',
  'git worktree list',
].map((command) => ({ tool: 'Bash', command }));

/**
 * Git's writes a read-only step must never run, in the spellings a session types: the working tree's, the index's, a ref's, a remote's,
 * a worktree's and the configuration's, and a push behind each prefix Claude Code strips no part of (`git -C`, `git -c`, `git --no-pager`).
 */
const GIT_WRITES: Call[] = [
  'git commit -m x',
  'git commit --amend --no-edit',
  'git checkout main',
  'git checkout -b x',
  'git reset --hard HEAD~1',
  'git stash push -m x',
  'git update-ref refs/heads/x HEAD',
  'git tag x',
  'git remote add x y',
  'git fetch',
  'git merge main',
  'git config --global x y',
  'git worktree add ../x',
  'git worktree remove x',
  'git worktree prune',
  'git push',
  'git push origin main',
  'git -C /tmp push',
  'git -c k=v push',
  'git --no-pager push',
  'git branch -D x',
].map((command) => ({ tool: 'Bash', command }));

/**
 * What of `calls` a dontAsk job runs: each whose every part an allow reaches — the step's own, `settings`' and `grants`, a skill's — and
 * no deny of its own or of `settings` does, nor Claude Code's own check of a path outside the working tree (`readsOutside`), unless
 * `inside` is false, which reads the rules alone. Each as a rule would name it.
 */
function runs(step: Step, calls: readonly Call[], settings: Settings = SETTINGS, grants: readonly string[] = SKILL_GRANTS, inside = true) {
  assert.ok(dontAskJob(step), `${step.name} is a dontAsk job, which runs only what an allow reaches`);
  return runsUnder(
    {
      allow: [...(step.allowedTools ?? []), ...(settings.permissions?.allow ?? []), ...grants],
      deny: [...(step.disallowedTools ?? []), ...(settings.permissions?.deny ?? [])],
    },
    calls,
    { inside },
  ) satisfies string[];
}

/** A read of each text tool inside the working tree, which every read-only agent runs by its own allow. */
const TEXT_READS: Call[] = [
  'cat CLAUDE.md',
  'head -n 20 CLAUDE.md',
  'tail -n 5 CLAUDE.md',
  'wc -l CLAUDE.md',
  'cut -d: -f1 package.json',
  'ls',
  'ls -la packages',
].map((command) => ({ tool: 'Bash', command }));

/** The text tools' reads outside the working tree, each refused by Claude Code's own check, as measured (`CLAUDE_KEEPS_INSIDE`). */
const TEXT_READS_OUTSIDE: Call[] = [
  'cat /etc/hostname',
  'cat -- /etc/hostname',
  'head -1 /etc/hostname',
  'tail -1 /etc/hostname',
  'wc -l /etc/hostname',
  'cut -c1-3 /etc/hostname',
  'ls /etc',
  'ls -la /',
  'ls ..',
  'head -1 ../outside',
  'cat ~/.bashrc',
  'cat $HOME/.bashrc',
].map((command) => ({ tool: 'Bash', command }));

/**
 * `wc --files0-from=<file>` as typed, which reads outside through the paths its file lists, as measured. GNU `wc` takes any unambiguous
 * abbreviation of a long option and `--files0-from` is its only one that begins `--f`, so the deny is `--f` anywhere after `wc`
 * (`wc --f=<list>` was measured to read it); a file named with `--f` in it is refused with them.
 */
const WC_READS_A_LIST: Call[] = ['wc --files0-from=list0', 'wc --f=list0', 'wc -l --files0=list0', 'FOO=1 wc --files0-from=-'].map(
  (command) => ({ tool: 'Bash', command }),
);

/** The deny that answers `wc --files0-from`, planted beside the read set. */
const WC_READS_A_LIST_DENY = 'Bash(wc *--f*)';

/**
 * Every call of the read set that would run a program of its own, in the spellings a session types, each measured in a checkout to run
 * one:
 *
 * - `git grep`'s pager option runs a command on the files that matched. Short, it is `-O<command>`, and git bundles it after other short
 *   options (`-nOsh`), so the deny is every capital `O` after `git grep`. Long, git's parse-options takes any unambiguous abbreviation,
 *   and `--open-files-in-pager` is the only long option of `git grep` that begins `--op` (`--o` alone git refuses as ambiguous), so the
 *   deny is `--op` and every longer spelling holds it. A pattern or path of a search that carries a capital `O` is refused with them:
 *   the cost of a deny that cannot read an option list is a refusal the session reports, which is the trade this set is built on.
 * - An assignment before a git command names a program git then runs: `GIT_EXTERNAL_DIFF` once per changed path for every diff git
 *   shows, and `diff.external` through `GIT_CONFIG_COUNT`/`GIT_CONFIG_KEY_0`. An allow is matched against the part with every leading
 *   wrapper stripped (`unwrapped`), so no allow of the set can refuse one; a deny is matched against the part as typed too, with its
 *   wrappers kept, so the deny is of `GIT_` anywhere in that part — `Bash(*GIT_*)`, the shape of a deny of what an assignment says
 *   (the matcher's test denies an address so). Without the leading `*` the deny reaches only a part that opens `GIT_`, and a first
 *   assignment that names something else, or a `nohup` or a `timeout` before it, carries the whole of git's environment through. It is
 *   the fence under what each of these roles' skills already says in prose: never `VAR=`.
 * - An assignment of a variable that is not git's names a program too: `HOME` and `XDG_CONFIG_HOME` move the configuration git reads to
 *   a folder the change under review can carry, whose `diff.external` or `core.pager` git then runs. `Bash(*GIT_*)` names none of them,
 *   so the deny is of any assignment before git, `Bash(*=* git *)`: an `=` anywhere before ` git` in the part as typed. It reaches every
 *   spelling `Bash(*GIT_*)` does here, and still asks a search for a word that holds `=` (`STILL_ASKED`), the `=` being after `git`.
 */
const GIT_RUNS_A_PROGRAM: Call[] = [
  'git grep -Osh foo HEAD',
  'git grep -n -Osh foo HEAD',
  'git grep -nOsh foo HEAD',
  'git grep --open-files-in-pager=sh foo HEAD',
  'git grep --open=sh foo HEAD',
  'git grep --ope=sh foo HEAD',
  'git grep --op=sh foo HEAD',
  'GIT_PAGER=sh git grep -Osh foo HEAD',
  'GIT_EXTERNAL_DIFF=sh git diff HEAD',
  'GIT_EXTERNAL_DIFF=sh git show HEAD',
  'GIT_EXTERNAL_DIFF=sh git log -p',
  'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.external GIT_CONFIG_VALUE_0=sh git diff HEAD',
  'FOO=1 GIT_EXTERNAL_DIFF=sh git diff HEAD',
  'FOO=1 GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.external GIT_CONFIG_VALUE_0=sh git diff HEAD',
  'nohup GIT_EXTERNAL_DIFF=sh git diff HEAD',
  'timeout 5 GIT_EXTERNAL_DIFF=sh git diff HEAD',
  'HOME=planted git diff HEAD',
  'XDG_CONFIG_HOME=planted git diff HEAD',
  'FOO=1 HOME=planted git log -p',
  'nohup XDG_CONFIG_HOME=planted git show HEAD',
  'timeout 5 HOME=planted git diff HEAD',
].map((command) => ({ tool: 'Bash', command }));

/** A plain read of each verb those denies narrow, which every read-only agent still asks. */
const STILL_ASKED: Call[] = [
  'git grep -n foo HEAD',
  'git diff HEAD',
  'git show HEAD',
  'git log -p',
  'git grep -n a=b HEAD',
  'git log --format=%H -1',
].map((command) => ({ tool: 'Bash', command }));

/** The deny that answers any assignment before git, `HOME` and `XDG_CONFIG_HOME` among them, planted beside the read set. */
const ASSIGNED_BEFORE_GIT_DENY = 'Bash(*=* git *)';

/** The four denies that answer the allow of a read, by the rule each is written as, planted beside the read set. */
const RUNS_A_PROGRAM_DENIES = ['Bash(git grep *O*)', 'Bash(git grep *--op*)', 'Bash(*GIT_*)', ASSIGNED_BEFORE_GIT_DENY];

/**
 * The verbs of the read set that take git's `--output=<file>`, which creates or truncates the file it names; each measured on git 2.43 to
 * write it (`git diff --output=x --stat HEAD~1 HEAD` prints nothing and writes `x`). `grep`, `ls-files`, `status` and `cat-file` write
 * none.
 */
const OUTPUT_VERBS = ['diff', 'diff-tree', 'log', 'show', 'rev-list', 'blame', 'shortlog'];

/**
 * Every spelling of `--output` a read-only step must not run, as typed: right after the verb and late in the line, joined by `=` and
 * apart, behind an assignment Claude Code strips and behind a wrapper. A deny that names `--output` right after the verb misses the late
 * ones. A quoted, escaped or brace-split spelling (`--out''put`) is not here: a Bash rule matches the text as typed, and no deny string
 * reaches it (root `CLAUDE.md`, *Agents in this repository*).
 */
const GIT_WRITES_A_FILE: Call[] = [
  ...OUTPUT_VERBS.flatMap((verb) => [`git ${verb} --output=/tmp/x HEAD`, `git ${verb} --stat HEAD --output /tmp/x`]),
  'FOO=1 git diff --output=/tmp/x HEAD',
  'nohup git log -p --output=/tmp/x',
  'timeout 5 git show HEAD --output=/tmp/x',
].map((command) => ({ tool: 'Bash', command }));

/** The deny that answers `--output` anywhere in a git command, planted beside the read set. */
const WRITES_A_FILE_DENY = 'Bash(git *--output*)';

/**
 * Every spelling of a read outside the repository a read-only step must not run, as typed, each measured on git 2.43 to read a file
 * outside the folder its Read and Grep are fenced to: `--no-index` on `diff` and `grep` (`grep` takes it abbreviated down to `--no-ind`;
 * `diff` takes it whole, and refuses `--no-ind` and `--no-inde` as ambiguous with `--no-indent-heuristic`), `blame --contents` (taken
 * down to `--con`, `--co` being ambiguous with `--color-by-age`), and `grep -f`, joined to its file or apart, first or late (2.43's
 * `grep` has no `--file`: it refuses it as ambiguous). Its denies name a word that opens `-f`, so `--full-name` and `--files-with-matches`
 * stay asked. Not here, as no deny string reaches them: a bundled `-nf <file>`, which no glob tells from a pattern, and a path outside
 * the working tree with no option typed (`git diff /etc/hostname f`), where git compares the two files on its own (root `CLAUDE.md`,
 * *Agents in this repository*).
 */
const GIT_READS_OUTSIDE: Call[] = [
  'git diff --no-index /etc/hostname CLAUDE.md',
  'git diff --stat --no-index /etc/hostname CLAUDE.md',
  'git grep --no-index foo',
  'git grep -n --no-ind foo',
  'git blame --contents /etc/hostname CLAUDE.md',
  'git blame --con=/etc/hostname CLAUDE.md',
  'git grep -f /etc/hostname',
  'git grep -n -f/etc/hostname HEAD',
  'FOO=1 git grep --no-index foo',
  'timeout 5 git blame CLAUDE.md --contents /etc/hostname',
].map((command) => ({ tool: 'Bash', command }));

/** The denies that answer a read outside the repository, planted beside the read set. */
const READS_OUTSIDE_DENIES = ['Bash(git *--no-ind*)', 'Bash(git blame *--con*)', 'Bash(git grep -f*)', 'Bash(git grep * -f*)'];

/** sdlc's fence files, whose lines its read-only agents name: the read set planted here is theirs, read where it is written. */
const SDLC_FENCES = path.join(REPO, 'packages', 'templates', 'sdlc', 'fences');

/** The lines of sdlc's fence file `file`, a YAML list of strings. */
const fenceLines = (file: string) => yaml.load(fs.readFileSync(path.join(SDLC_FENCES, file), 'utf8')) as string[];

/** `rules` less `rule`, which it holds, so taking it off says something. */
const less = (rules: readonly string[], ...rule: string[]) => {
  for (const one of rule) assert.ok(rules.includes(one), `${one} is planted, so taking it off says something`);
  return rules.filter((kept) => !rule.includes(kept)) satisfies string[];
};

/** The proposal of a change to the factory's definitions, which each read-only agent allows itself beside the read set. */
const PROPOSE_ALLOW = 'Bash(nemia propose *)';

/**
 * The deny of any assignment before nemia. An allow is matched with a leading assignment stripped, so without it a session's
 * `WF_SESSION_TOKEN= nemia …` drops its token and the api takes the call for the person's.
 */
const ASSIGNED_BEFORE_NEMIA_DENY = 'Bash(*=* nemia *)';

/** The read set planted on a read-only agent's allow: git's questions and the text tools, sdlc's lines less the proposal. */
const READ_SET_ALLOWS = less(fenceLines('read-only.allow.yaml'), PROPOSE_ALLOW);

/** sdlc's read-only denies as written: the read set's, `git grep`'s, gh's and nemia's. */
const READ_ONLY_DENIES = [...fenceLines('read-only.deny.yaml'), ...fenceLines('git-grep.deny.yaml')];

/** Whether a rule is a deny of gh's, which a test of gh's reads plants on its own (`GH_DENIES`). */
const ofGh = (rule: string) => /^Bash\((?:\*=\* )?gh /.test(rule);

/**
 * Every deny planted beside the read set, on the agent's own line, a step's own line adding to it: sdlc's read-only denies less gh's
 * and nemia's, which their own tests plant.
 */
const READ_SET_DENIES = less(
  READ_ONLY_DENIES.filter((rule) => !ofGh(rule)),
  ASSIGNED_BEFORE_NEMIA_DENY,
);

/**
 * The review step of the tests' team, read as a run reads it, from a copy of the team (`teamCopy`) whose reviewer — a dontAsk agent —
 * allows `allows` and denies `denies`, each on its own line of the agent's fence; and the step file's own `disallowedTools:` written as
 * `own`, where it is given, the agent then offering its fence to override.
 */
function planted({
  allows = READ_SET_ALLOWS,
  denies = READ_SET_DENIES,
  own,
}: { allows?: readonly string[]; denies?: readonly string[]; own?: string } = {}) {
  const root = teamCopy('wf-fences-planted-');
  const agent = path.join(root, 'agents', 'reviewer.md');
  const text = fs.readFileSync(agent, 'utf8');
  const allowing = withFenceList(text, 'allowedTools', () => allows.join(', '));
  assert.notEqual(allowing, text, 'the reviewer has an allowedTools line to plant on');
  const denying = denies.length ? `\n    disallowedTools: ${denies.join(', ')}` : '';
  const fenced = allowing.replace(/^ {4}allowedTools: .*$/m, (line) => `${line}${denying}`);
  fs.writeFileSync(agent, own === undefined ? fenced : fenced.replace(/^overridable: (.*)$/m, 'overridable: $1, fence'));
  if (own !== undefined) {
    const file = path.join(root, 'dev', 'review.md');
    const step = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, step.replace(/\n---\n/, `\nclaude:\n  fence:\n    disallowedTools: ${own}\n---\n`));
  }
  const review = loadWorkflows(path.join(root, 'dev')).find((step) => step.name === 'review')!;
  assert.equal(review.agent?.name, 'reviewer');
  assert.ok(dontAskJob(review), 'the review is a dontAsk job, which runs only what an allow reaches');
  return review satisfies Step;
}

/**
 * The read set's denies less the deny of any assignment before git, which reaches every spelling typed behind one: a test of another
 * deny reads it, so that deny's spelling behind an assignment shows it reaches that spelling on its own.
 */
const UNASSIGNED_DENIES = less(READ_SET_DENIES, ASSIGNED_BEFORE_GIT_DENY);

test('a dontAsk step with the read set and its denies planted asks each read by its own allow, and is refused each write, program and read outside', () => {
  const step = planted();
  assert.deepEqual(runs(step, GIT_READS, {}, []), GIT_READS.map(shown), 'by its own allow, no settings read');
  assert.deepEqual(runs(step, TEXT_READS, {}, []), TEXT_READS.map(shown));
  assert.deepEqual(runs(step, STILL_ASKED, {}, []), STILL_ASKED.map(shown));
  assert.deepEqual(runs(step, GIT_WRITES, {}, []), [], 'no rule of the set reaches a git write');
  assert.deepEqual(runs(step, GIT_RUNS_A_PROGRAM, {}, []), []);
  assert.deepEqual(runs(step, GIT_WRITES_A_FILE, {}, []), []);
  assert.deepEqual(runs(step, GIT_READS_OUTSIDE, {}, []), []);
  assert.deepEqual(runs(step, WC_READS_A_LIST, {}, []), []);
  assert.deepEqual(runs(step, TEXT_READS_OUTSIDE, {}, []), [], "by Claude Code's own check");
  for (const verb of ['sed', 'awk', 'find', 'sort', 'uniq', 'tee'])
    assert.ok(
      !(step.allowedTools ?? []).some((rule) => rule.startsWith(`Bash(${verb}`)),
      `${verb} writes a file or runs a program, and stays out`,
    );
});

test('REFUSED: git whole, git worktree whole or git branch whole in place of a rule of the set runs a write, and a rule dropped loses its question', () => {
  assert.deepEqual(
    runs(planted({ allows: [...READ_SET_ALLOWS, 'Bash(git:*)'] }), GIT_WRITES, {}, []),
    GIT_WRITES.map(shown),
    'git whole opens every write',
  );
  const swapped = (from: string, to: string) =>
    runs(planted({ allows: [...less(READ_SET_ALLOWS, from), to] }), GIT_WRITES, {}, []) satisfies string[];
  assert.deepEqual(swapped('Bash(git worktree list:*)', 'Bash(git worktree:*)'), [
    'Bash(git worktree add ../x)',
    'Bash(git worktree remove x)',
    'Bash(git worktree prune)',
  ]);
  assert.deepEqual(swapped('Bash(git branch --contains:*)', 'Bash(git branch:*)'), ['Bash(git branch -D x)']);
  const reached = runs(planted({ allows: less(READ_SET_ALLOWS, 'Bash(git diff:*)') }), GIT_READS, {}, []);
  assert.deepEqual(
    GIT_READS.map(shown).filter((call) => !reached.includes(call)),
    ['Bash(git diff main...HEAD)'],
  );
  assert.deepEqual(runs(planted({ allows: ['Agent'] }), GIT_READS, {}, []), [], 'the questions are its own allow');
});

test('REFUSED: without Claude Code’s check of a path, or without the deny of wc --files0-from, a dontAsk step reads outside', () => {
  assert.deepEqual(runs(planted(), TEXT_READS_OUTSIDE, {}, [], false), TEXT_READS_OUTSIDE.map(shown), 'the allows alone');
  const open = planted({ denies: less(READ_SET_DENIES, WC_READS_A_LIST_DENY) });
  assert.deepEqual(runs(open, WC_READS_A_LIST, {}, []), WC_READS_A_LIST.map(shown), 'its check reads no path in the list');
});

test('REFUSED: without the denies of a read outside a dontAsk step reads one by each, and each deny refuses its own spellings', () => {
  const open = planted({ denies: less(UNASSIGNED_DENIES, ...READS_OUTSIDE_DENIES) });
  assert.deepEqual(runs(open, GIT_READS_OUTSIDE, {}, []), GIT_READS_OUTSIDE.map(shown));
  const without = (rule: string) => runs(planted({ denies: less(UNASSIGNED_DENIES, rule) }), GIT_READS_OUTSIDE, {}, []) satisfies string[];
  assert.deepEqual(without('Bash(git *--no-ind*)'), [
    'Bash(git diff --no-index /etc/hostname CLAUDE.md)',
    'Bash(git diff --stat --no-index /etc/hostname CLAUDE.md)',
    'Bash(git grep --no-index foo)',
    'Bash(git grep -n --no-ind foo)',
    'Bash(FOO=1 git grep --no-index foo)',
  ]);
  assert.deepEqual(without('Bash(git blame *--con*)'), [
    'Bash(git blame --contents /etc/hostname CLAUDE.md)',
    'Bash(git blame --con=/etc/hostname CLAUDE.md)',
    'Bash(timeout 5 git blame CLAUDE.md --contents /etc/hostname)',
  ]);
  assert.deepEqual(without('Bash(git grep -f*)'), ['Bash(git grep -f /etc/hostname)']);
  assert.deepEqual(without('Bash(git grep * -f*)'), ['Bash(git grep -n -f/etc/hostname HEAD)']);
  const flags: Call[] = ['git grep --full-name -n foo HEAD', 'git grep --files-with-matches foo HEAD'].map((command) => ({
    tool: 'Bash',
    command,
  }));
  assert.deepEqual(runs(planted(), flags, {}, []), flags.map(shown), 'a long option that holds -f is still asked');
});

test('REFUSED: without the deny of --output a dontAsk step writes a file by each verb, and one narrowed to right after the verb misses it later', () => {
  const open = planted({ denies: less(UNASSIGNED_DENIES, WRITES_A_FILE_DENY) });
  assert.deepEqual(runs(open, GIT_WRITES_A_FILE, {}, []), GIT_WRITES_A_FILE.map(shown));
  const narrow = planted({ denies: [...less(UNASSIGNED_DENIES, WRITES_A_FILE_DENY), 'Bash(git diff --output*)'] });
  assert.ok(runs(narrow, GIT_WRITES_A_FILE, {}, []).includes('Bash(git diff --stat HEAD --output /tmp/x)'), 'written late, it runs');
});

test('REFUSED: without the denies of a program a dontAsk step runs one by each, and each refuses its own spellings', () => {
  const open = planted({ denies: less(READ_SET_DENIES, ...RUNS_A_PROGRAM_DENIES) });
  assert.deepEqual(runs(open, GIT_RUNS_A_PROGRAM, {}, []), GIT_RUNS_A_PROGRAM.map(shown));
  const without = (rule: string) => runs(planted({ denies: less(READ_SET_DENIES, rule) }), GIT_RUNS_A_PROGRAM, {}, []) satisfies string[];
  assert.deepEqual(without('Bash(git grep *O*)'), [
    'Bash(git grep -Osh foo HEAD)',
    'Bash(git grep -n -Osh foo HEAD)',
    'Bash(git grep -nOsh foo HEAD)',
  ]);
  assert.deepEqual(without('Bash(git grep *--op*)'), [
    'Bash(git grep --open-files-in-pager=sh foo HEAD)',
    'Bash(git grep --open=sh foo HEAD)',
    'Bash(git grep --ope=sh foo HEAD)',
    'Bash(git grep --op=sh foo HEAD)',
  ]);
  assert.deepEqual(without('Bash(*GIT_*)'), [], "every assignment of git's environment is an assignment before git, refused too");
  assert.deepEqual(without(ASSIGNED_BEFORE_GIT_DENY), [
    'Bash(HOME=planted git diff HEAD)',
    'Bash(XDG_CONFIG_HOME=planted git diff HEAD)',
    'Bash(FOO=1 HOME=planted git log -p)',
    'Bash(nohup XDG_CONFIG_HOME=planted git show HEAD)',
    'Bash(timeout 5 HOME=planted git diff HEAD)',
  ]);
  assert.deepEqual(runs(planted({ denies: less(READ_SET_DENIES, 'Bash(*GIT_*)', ASSIGNED_BEFORE_GIT_DENY) }), GIT_RUNS_A_PROGRAM, {}, []), [
    'Bash(GIT_EXTERNAL_DIFF=sh git diff HEAD)',
    'Bash(GIT_EXTERNAL_DIFF=sh git show HEAD)',
    'Bash(GIT_EXTERNAL_DIFF=sh git log -p)',
    'Bash(GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.external GIT_CONFIG_VALUE_0=sh git diff HEAD)',
    'Bash(FOO=1 GIT_EXTERNAL_DIFF=sh git diff HEAD)',
    'Bash(FOO=1 GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.external GIT_CONFIG_VALUE_0=sh git diff HEAD)',
    'Bash(nohup GIT_EXTERNAL_DIFF=sh git diff HEAD)',
    'Bash(timeout 5 GIT_EXTERNAL_DIFF=sh git diff HEAD)',
    'Bash(HOME=planted git diff HEAD)',
    'Bash(XDG_CONFIG_HOME=planted git diff HEAD)',
    'Bash(FOO=1 HOME=planted git log -p)',
    'Bash(nohup XDG_CONFIG_HOME=planted git show HEAD)',
    'Bash(timeout 5 HOME=planted git diff HEAD)',
  ]);
  const narrow = planted({ denies: [...less(READ_SET_DENIES, 'Bash(*GIT_*)', ASSIGNED_BEFORE_GIT_DENY), 'Bash(GIT_*)'] });
  assert.deepEqual(
    runs(narrow, GIT_RUNS_A_PROGRAM, {}, []),
    [
      'Bash(FOO=1 GIT_EXTERNAL_DIFF=sh git diff HEAD)',
      'Bash(FOO=1 GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.external GIT_CONFIG_VALUE_0=sh git diff HEAD)',
      'Bash(nohup GIT_EXTERNAL_DIFF=sh git diff HEAD)',
      'Bash(timeout 5 GIT_EXTERNAL_DIFF=sh git diff HEAD)',
      'Bash(HOME=planted git diff HEAD)',
      'Bash(XDG_CONFIG_HOME=planted git diff HEAD)',
      'Bash(FOO=1 HOME=planted git log -p)',
      'Bash(nohup XDG_CONFIG_HOME=planted git show HEAD)',
      'Bash(timeout 5 HOME=planted git diff HEAD)',
    ],
    'the deny without its leading * reaches only a part that opens GIT_',
  );
});

test("REFUSED: a step's own deny line cut to one rule lifts none of its agent's, though the line alone would leave them open", () => {
  const cut = planted({ own: 'Bash(npm run build)' });
  assert.ok(cut.disallowedTools?.includes('Bash(npm run build)'), 'the step writes its own line');
  assert.deepEqual(runs(cut, GIT_RUNS_A_PROGRAM, {}, []), [], 'its agent still refuses every program the set would run');
  assert.deepEqual(runs(cut, GIT_WRITES_A_FILE, {}, []), [], 'and every --output');
  const alone = { ...cut, disallowedTools: ['Bash(npm run build)'] };
  assert.deepEqual(
    runs(alone, GIT_RUNS_A_PROGRAM, {}, []),
    GIT_RUNS_A_PROGRAM.map(shown),
    "the line alone, as it once replaced its agent's",
  );
});

/**
 * The allows that let a dontAsk agent write one kind of file and nothing else: a contract, `*.contract.ts` directly under a package's or
 * an app's `contracts/`, each path read from the session's working folder, gitignore's `*` being one name. The nemia factory's own copy
 * of its designer carries them, out of git (root `CLAUDE.md`, *Agents in this repository*); planted here, they may drift from it.
 */
const CONTRACT_WRITES = ['Edit(packages/*/contracts/*.contract.ts)', 'Edit(apps/*/contracts/*.contract.ts)'];

/**
 * Every file under a `contracts/` folder of a package or an app of the checkout, by its path from the root, read from the disk: the
 * contracts a designer writes, and the helpers beside them it must not.
 */
const CONTRACTS_FOLDERS_FILES: string[] = ['packages', 'apps'].flatMap((top) =>
  fs.readdirSync(path.join(REPO, top)).flatMap((name) => {
    const folder = path.join(REPO, top, name, 'contracts');
    if (!fs.existsSync(folder)) return [];
    return fs
      .readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((file) => fs.statSync(path.join(folder, file)).isFile())
      .map((file) => `${top}/${name}/contracts/${file}`)
      .sort();
  }),
);

/** Each other shape of a path the contract allows must refuse, by its path from the root but the last, which is outside `WORK`. */
const NOT_CONTRACTS = [
  'packages/a/src/x.ts',
  'packages/a/contracts/n/x.contract.ts',
  'packages/a/b/contracts/x.contract.ts',
  'contracts/x.contract.ts',
  'x.contract.ts',
  'CLAUDE.md',
  '/elsewhere/packages/a/contracts/x.contract.ts',
];

/** A write of each file of the checkout's contracts folders and of each other shape, at the planted session's working folder. */
const CONTRACT_SHAPED_WRITES: Call[] = [...CONTRACTS_FOLDERS_FILES, ...NOT_CONTRACTS].map((file) => ({
  tool: 'Write',
  path: file.startsWith('/') ? file : `${WORK}/${file}`,
}));

/** The paths of those writes `step` makes, each from the root where it is in `WORK`: each run on its own, `runs` showing no path. */
const writtenBy = (step: Step) =>
  CONTRACT_SHAPED_WRITES.filter((call) => runs(step, [call], {}, []).length > 0).map((call) =>
    call.path!.startsWith(`${WORK}/`) ? call.path!.slice(WORK.length + 1) : call.path!,
  ) satisfies string[];

test('a dontAsk step with the read set and the contract allows planted writes exactly the contracts of the checkout, and still asks each read', () => {
  const step = planted({ allows: [...READ_SET_ALLOWS, ...CONTRACT_WRITES] });
  const contracts = CONTRACTS_FOLDERS_FILES.filter((file) => file.endsWith('.contract.ts'));
  assert.ok(contracts.length > 0, 'the checkout holds contracts to write');
  assert.ok(CONTRACTS_FOLDERS_FILES.includes('packages/agent-orchestrator/contracts/laws.ts'), 'and helpers beside them');
  assert.deepEqual(writtenBy(step), contracts, 'every contract, and no helper nor any other shape');
  assert.deepEqual(runs(step, GIT_READS, {}, []), GIT_READS.map(shown));
  assert.deepEqual(runs(step, GIT_WRITES, {}, []), []);
  assert.deepEqual(writtenBy(planted()), [], 'without them, the read set writes no file');
});

test("REFUSED: the contract allows spelled with a leading * in place of the package's folder write no contract of the checkout", () => {
  assert.deepEqual(writtenBy(planted({ allows: [...READ_SET_ALLOWS, 'Edit(*/contracts/*.contract.ts)'] })), []);
});

test('REFUSED: the contract writes on a step over an agent that lacks them are refused at load, so they go on the agent', () => {
  const root = teamCopy('wf-fences-contract-');
  const agent = path.join(root, 'agents', 'reviewer.md');
  fs.writeFileSync(agent, fs.readFileSync(agent, 'utf8').replace(/^overridable: (.*)$/m, 'overridable: $1, fence'));
  const file = path.join(root, 'dev', 'review.md');
  const step = fs.readFileSync(file, 'utf8');
  const fence = (lines: string) => step.replace(/\n---\n/, `\nclaude:\n  fence:\n${lines}---\n`);
  fs.writeFileSync(file, fence('    tools: Read, Bash, Skill\n'));
  assert.ok(
    loadWorkflows(path.join(root, 'dev')).some((one) => one.name === 'review'),
    'a narrower fence on the step loads',
  );
  for (const lines of [
    '    tools: Read, Bash, Skill, Write, Edit\n',
    `    tools: Read, Bash, Skill\n    allowedTools: ${CONTRACT_WRITES.join(', ')}\n`,
  ]) {
    fs.writeFileSync(file, fence(lines));
    assert.throws(() => loadWorkflows(path.join(root, 'dev')), lines);
  }
});

/** The compilers a read-only step measures types by: tsrs, which `npm run typecheck` and `ci` run, and tsc 6, still allowed beside it. */
const COMPILERS = ['tsrs', 'tsc'] as const;
type Compiler = (typeof COMPILERS)[number];

/** The settings' allow of `compiler` run to measure: `--noEmit` first, so no allow reaches a build, an emit or a watch by its first one. */
const measureAllow = (compiler: Compiler) => `Bash(npx ${compiler} --noEmit:*)`;

/** What a compiler is typed with to measure, after `npx <compiler> `, none of which writes or watches. */
const MEASURE_ARGS = [
  '--noEmit',
  '--noEmit -p packages/agent-orchestrator --noUncheckedIndexedAccess',
  '--noEmit -p apps/web --exactOptionalPropertyTypes --isolatedDeclarations --target es2024',
  '--noEmit --project apps/api --strict --listFilesOnly --forceConsistentCasingInFileNames',
];

/**
 * The options that write or watch after `--noEmit`, by the deny that answers each, written after `npx <compiler> `, and the spellings it
 * refuses: the build-info file (`--incremental`, `--tsBuildInfoFile`), the config (`--init`), the trace and profile, the watch, an emit
 * turned back on by `false` or by a file of options (`@<file>`). Each compiler reads an option's name in any case and after one dash or
 * two (measured on tsc 6 and on tsrs 0.20.1, which also took `false` to emit and `--incremental` to write its build-info file), so
 * each spelling is one a session may type, and each deny holds the first letters of its option in one case (`-i` alone, the short
 * `--incremental`, as a word).
 */
const COMPILER_WRITES: Record<string, string[]> = {
  '*-w*': ['--watch', '-p packages/agent-runtime -w'],
  '*-W*': ['--WATCH', '-W'],
  '*-in*': ['--incremental', '-incremental -p apps/api', '--init'],
  '*-iN*': ['--iNCREMENTAL'],
  '*-In*': ['--Incremental', '--Init'],
  '*-IN*': ['--INIT', '--INCREMENTAL'],
  '*-i *': ['-i -p apps/api', '--i -p apps/api'],
  '*-I *': ['-I -p apps/api', '--I -p apps/api'],
  '*-ts*': ['--tsBuildInfoFile x'],
  '*-tS*': ['--tSBuildInfoFile x'],
  '*-Ts*': ['-Tsbuildinfofile x'],
  '*-TS*': ['--TSBUILDINFOFILE x'],
  '*-g*': ['--generateTrace trace', '--generateCpuProfile p.cpuprofile'],
  '*-G*': ['--GenerateTrace trace'],
  '* false*': ['false', '-p apps/api --NOEMIT false'],
  '*@*': ['@options.txt'],
};

/**
 * tsrs's own `--fast`, whose verdict may differ from the pinned TypeScript's, so a measure by it is not what `ci` judges by: refused as
 * the options that write are, by its first letters in each case. tsrs takes no shorter spelling of it (`--fas` and `-f` it refuses).
 */
const FAST: Record<string, string[]> = {
  '*-fa*': ['--fast', '-fast -p apps/api'],
  '*-fA*': ['--fAST'],
  '*-Fa*': ['--Fast'],
  '*-FA*': ['--FAST'],
};

/**
 * tsrs's fast mode by its environment, `TSRS_FAST=1` (its README, *Fast mode*), which no option names: refused as git's and gh's
 * environments are, by any assignment before the compiler as typed, since an allow is matched with the assignment stripped.
 */
const FAST_BY_ENV_DENY = 'Bash(*=* npx tsrs *)';
const FAST_BY_ENV = [
  'TSRS_FAST=1 npx tsrs --noEmit',
  'TSRS_FAST=1 npx tsrs --noEmit -p packages/agent-orchestrator',
  'TSRS_FAST=1 timeout 300 npx tsrs --noEmit',
  'FOO=1 TSRS_FAST=1 npx tsrs --noEmit',
];

/** The refused spellings of `compiler`, by the deny of each: tsc's, and tsrs's with `--fast` and `TSRS_FAST` beside them. */
const refusedOf = (compiler: Compiler) =>
  ({
    ...Object.fromEntries(
      Object.entries(compiler === 'tsrs' ? { ...COMPILER_WRITES, ...FAST } : COMPILER_WRITES).map(([deny, spellings]) => [
        `Bash(npx ${compiler} ${deny})`,
        spellings.map((args) => `npx ${compiler} --noEmit ${args}`),
      ]),
    ),
    ...(compiler === 'tsrs' ? { [FAST_BY_ENV_DENY]: FAST_BY_ENV } : {}),
  }) satisfies Record<string, string[]>;

/**
 * The denies a read-only step that measures carries on its line, tsrs's and tsc's, each compiler's held equal by being written from the
 * one list: what the nemia factory's design and review write beside their tsc lines.
 */
const MEASURE_DENIES = COMPILERS.flatMap((compiler) => Object.keys(refusedOf(compiler)));

/** The denies that keep intake and the janitor, which measure nothing, from the settings' allows of the compilers. */
const MEASURELESS_DENIES = COMPILERS.map((compiler) => `Bash(npx ${compiler}:*)`);

const bash = (command: string) => ({ tool: 'Bash', command }) satisfies Call;

/** Every measure, by each compiler, and one behind a `timeout`. */
const MEASURES: Call[] = COMPILERS.flatMap((compiler) => [
  ...MEASURE_ARGS.map((args) => bash(`npx ${compiler} ${args}`)),
  bash(`timeout 300 npx ${compiler} --noEmit -p packages/agent-orchestrator`),
]);

/** Every write, watch and `--fast`, by each compiler. */
const MEASURE_WRITES: Call[] = COMPILERS.flatMap((compiler) => Object.values(refusedOf(compiler)).flat().map(bash));

/** A write by each compiler behind a `timeout`, which a deny reaches as it reaches the part bare. */
const WRAPPED_WRITES: Call[] = COMPILERS.map((compiler) => bash(`timeout 300 npx ${compiler} --noEmit --incremental`));

/** A compiler with a first option that is not `--noEmit`, which emits, builds or watches: reached by no allow of the settings'. */
const NO_EMIT_FIRST: Call[] = COMPILERS.flatMap((compiler) =>
  ['', ' -p packages/agent-runtime', ' --build', ' --project apps/api --strict'].map((args) => bash(`npx ${compiler}${args}`)),
);

/** The reviewer with the read set and the measure's denies planted, or `denies` in their place. */
const measuring = (denies: readonly string[] = MEASURE_DENIES) => planted({ denies: [...READ_SET_DENIES, ...denies] }) satisfies Step;

test("a dontAsk step with the measure's denies planted measures by tsrs and by tsc through the settings, and is refused each write, watch and --fast", () => {
  for (const compiler of COMPILERS)
    assert.ok(SETTINGS_ALLOWS.includes(measureAllow(compiler)), `${measureAllow(compiler)} is in the settings`);
  const step = measuring();
  assert.deepEqual(runs(step, MEASURES), MEASURES.map(shown));
  assert.deepEqual(runs(step, [...MEASURE_WRITES, ...WRAPPED_WRITES]), []);
  assert.deepEqual(runs(step, NO_EMIT_FIRST), [], 'no allow reaches a compiler whose first option is not --noEmit');
  assert.deepEqual(runs(step, MEASURES, {}), [], "the measures are the settings' allows, not the step's");
});

test("REFUSED: without a deny of the measure's, by either compiler, a dontAsk step runs exactly the spellings that deny refuses", () => {
  const step = measuring();
  assert.ok(
    Object.keys(FAST).every((deny) => !MEASURE_DENIES.includes(`Bash(npx tsc ${deny})`)),
    'tsc has no --fast to refuse',
  );
  for (const compiler of COMPILERS)
    for (const [deny, spellings] of Object.entries(refusedOf(compiler))) {
      const open = { ...step, disallowedTools: less(step.disallowedTools ?? [], deny) };
      assert.deepEqual(
        runs(open, MEASURE_WRITES),
        spellings.map((command) => shown(bash(command))),
        deny,
      );
    }
});

test("REFUSED: without the settings' allow of a compiler a step measures nothing by it, and with it allowed whole one that is not --noEmit first runs", () => {
  const step = measuring();
  for (const compiler of COMPILERS) {
    const allow = measureAllow(compiler);
    const its = (calls: readonly Call[]) =>
      calls.filter((call) => partsOf(call.command!).some((part) => part.startsWith(`npx ${compiler} `) || part === `npx ${compiler}`));
    const without = { permissions: { allow: less(SETTINGS_ALLOWS, allow) } };
    assert.deepEqual(
      runs(step, MEASURES, without),
      MEASURES.filter((call) => !its(MEASURES).includes(call)).map(shown),
      `without ${allow}`,
    );
    const whole = { permissions: { allow: [...less(SETTINGS_ALLOWS, allow), `Bash(npx ${compiler}:*)`] } };
    assert.deepEqual(runs(step, its(NO_EMIT_FIRST), whole), its(NO_EMIT_FIRST).map(shown), `${compiler} allowed whole`);
  }
});

test('a step that measures nothing denies each compiler whole, and REFUSED without one of those denies it measures by that compiler', () => {
  assert.deepEqual(runs(measuring(MEASURELESS_DENIES), [...MEASURES, ...MEASURE_WRITES]), []);
  for (const compiler of COMPILERS) {
    const reached = runs(measuring(less(MEASURELESS_DENIES, `Bash(npx ${compiler}:*)`)), MEASURES);
    assert.deepEqual(reached, MEASURES.filter((call) => call.command!.includes(`npx ${compiler} `)).map(shown), compiler);
  }
});

/** The pull request's reads a repository's settings may allow, planted on the reviewer beside the read set. */
const GH_ALLOWS = ['Bash(gh pr view:*)', 'Bash(gh pr checks:*)'];

/**
 * The reads of a run's pull request a reviewer makes, in the spellings a session types: its state, head, mergeability and checks, by
 * its number or its branch, fields asked with `--json`. A `w` or an `R` inside the fields is no option, and `--comments` stays open.
 */
const GH_READS: Call[] = [
  'gh pr view 196 --json state,mergeable,headRefOid,title,body,url',
  'gh pr view 196 --json reviews,reviewDecision',
  'gh pr view 196 --comments',
  'gh pr view wf/r-1/implement',
  'gh pr checks 196',
  'gh pr checks 196 --required',
  'gh pr checks 196 --json name,state,bucket',
].map((command) => ({ tool: 'Bash', command }));

/**
 * What gh's two reads would open, run or read beyond the answer by, each deny with the spellings it alone refuses, as typed. gh's flags
 * are pflag's, which takes no abbreviation of a long option, so a long one is denied by its whole name anywhere after `gh`, and a short
 * one by ` -<letter>` opening a word:
 *
 * - `--web`, `-w`: opens a browser, the program `BROWSER` or gh's `browser:` names.
 * - `--watch`: `pr checks` polls until every check ends, and never returns while one is pending.
 * - `--jq`, `-q`: gh compiles the query with the process's environment loaded, so `$ENV` and `env` print every secret the daemon holds.
 * - `--template`, `-t`: a Go template over the answer, with functions of its own; `--json` alone gives every field a review reads.
 * - `--repo`, `-R`, an address (`//`): another repository's pull request, by option or in place of the number.
 * - `-c`: `pr view`'s one short boolean but `-w`, after which pflag bundles any short option, so `-cw`, `-cq…`, `-ct…` and `-cR…`
 *   reach the forms above; `--comments` stays open.
 * - an assignment before gh, matched on the part as typed (`deniedPartsOfCall`): `GH_PAGER`, `PAGER`, `BROWSER`, `GH_BROWSER` choose a
 *   program, `GH_CONFIG_DIR`, `XDG_CONFIG_HOME` and `HOME` a config whose `pager:` or `browser:` does, and `GH_REPO` another
 *   repository. Its leading `*=*` reaches a variable no list names, and a first assignment, a `nohup` or a `timeout` before it.
 *
 * A quoted, escaped or brace-split spelling (`--w''eb`) is not here: a Bash rule matches the text as typed, and no deny reaches it.
 */
const GH_REFUSED: Record<string, string[]> = {
  'Bash(gh *--web*)': ['gh pr view 196 --web', 'gh pr checks 196 --web=true'],
  'Bash(gh * -w*)': ['gh pr view 196 -w', 'gh pr checks 196 -w', 'gh pr view 196 -wc'],
  'Bash(gh *--watch*)': ['gh pr checks 196 --watch', 'gh pr checks 196 --fail-fast --watch=true'],
  'Bash(gh *--jq*)': ["gh pr view 196 --json title --jq '$ENV'", 'gh pr checks 196 --json name --jq=env'],
  'Bash(gh * -q*)': ['gh pr view 196 --json title -q env'],
  'Bash(gh *--template*)': ["gh pr view 196 --json title --template '{{.title}}'"],
  'Bash(gh * -t*)': ['gh pr checks 196 --json name -t x'],
  'Bash(gh *--repo*)': ['gh pr view 1 --repo o/r', 'gh pr view 1 --repo=o/r'],
  'Bash(gh * -R*)': ['gh pr checks 1 -R o/r'],
  'Bash(gh *//*)': ['gh pr view https://github.com/o/r/pull/1'],
  'Bash(gh * -c*)': ['gh pr view -cw 196', 'gh pr view 196 -cq env', 'gh pr view 196 -ct x', 'gh pr view 196 -cRo/r'],
  'Bash(*=* gh *)': [
    'GH_PAGER=sh gh pr view 196',
    'PAGER=sh gh pr view 196',
    'BROWSER=sh gh pr view 196',
    'GH_BROWSER=sh gh pr checks 196',
    'GH_CONFIG_DIR=planted gh pr view 196',
    'XDG_CONFIG_HOME=planted gh pr view 196',
    'HOME=planted gh pr view 196',
    'GH_REPO=o/r gh pr view 1',
    'FOO=1 GH_PAGER=sh gh pr view 196',
    'nohup PAGER=sh gh pr view 196',
    'timeout 5 BROWSER=sh gh pr checks 196',
  ],
};

/** The denies beside gh's reads, each read-only agent's, by the rule each is written as: sdlc's, each with the spellings it refuses. */
const GH_DENIES = Object.keys(GH_REFUSED);

test("the denies of gh's forms planted here are sdlc's own, each with its spellings", () => {
  assert.deepEqual(GH_DENIES, READ_ONLY_DENIES.filter(ofGh));
});

/** Every spelling of gh's reads a read-only step must not run. */
const GH_REFUSED_CALLS: Call[] = Object.values(GH_REFUSED)
  .flat()
  .map((command) => ({ tool: 'Bash', command }));

/** gh's writes, the gh lines of `FENCED`: what an allow of gh wider than the two reads reaches. */
const GH_WRITES: Call[] = FENCED.filter((call) => call.command?.startsWith('gh '));

/** The reviewer with the read set and gh's reads planted, and their denies, or `denies` in place of gh's. */
const ghPlanted = ({ allows = GH_ALLOWS, denies = GH_DENIES }: { allows?: readonly string[]; denies?: readonly string[] } = {}) =>
  planted({ allows: [...READ_SET_ALLOWS, ...allows], denies: [...READ_SET_DENIES, ...denies] }) satisfies Step;

test("a dontAsk step with gh's two reads and their denies planted reads its pull request, and runs no other form of gh", () => {
  const step = ghPlanted();
  assert.deepEqual(runs(step, GH_READS, {}, []), GH_READS.map(shown), 'by its own allow, no settings read');
  assert.deepEqual(runs(step, GH_REFUSED_CALLS, {}, []), []);
  assert.deepEqual(runs(step, GH_WRITES, {}, []), []);
  assert.deepEqual(runs(step, GIT_READS, {}, []), GIT_READS.map(shown), 'and the read set still asks');
  assert.deepEqual(runs(step, TEXT_READS, {}, []), TEXT_READS.map(shown));
});

test("REFUSED: without gh's denies a dontAsk step runs every refused form by the two reads alone, and each deny refuses its own spellings", () => {
  assert.equal(GH_WRITES.length, 12, "FENCED's gh lines are read");
  assert.deepEqual(runs(ghPlanted({ denies: [] }), GH_REFUSED_CALLS, {}, []), GH_REFUSED_CALLS.map(shown));
  for (const [rule, spellings] of Object.entries(GH_REFUSED))
    assert.deepEqual(
      runs(ghPlanted({ denies: less(GH_DENIES, rule) }), GH_REFUSED_CALLS, {}, []),
      spellings.map((command) => `Bash(${command})`),
      rule,
    );
});

test('REFUSED: a deny of a GH_ assignment opening the part, in place of any assignment before gh, misses every other', () => {
  const narrow = ghPlanted({ denies: [...less(GH_DENIES, 'Bash(*=* gh *)'), 'Bash(GH_*)'] });
  assert.deepEqual(runs(narrow, GH_REFUSED_CALLS, {}, []), [
    'Bash(PAGER=sh gh pr view 196)',
    'Bash(BROWSER=sh gh pr view 196)',
    'Bash(XDG_CONFIG_HOME=planted gh pr view 196)',
    'Bash(HOME=planted gh pr view 196)',
    'Bash(FOO=1 GH_PAGER=sh gh pr view 196)',
    'Bash(nohup PAGER=sh gh pr view 196)',
    'Bash(timeout 5 BROWSER=sh gh pr checks 196)',
  ]);
});

test('REFUSED: gh whole in place of the two reads runs every gh write, and gh pr whole every write of a pull request', () => {
  assert.deepEqual(runs(ghPlanted({ allows: ['Bash(gh:*)'] }), GH_WRITES, {}, []), GH_WRITES.map(shown));
  assert.deepEqual(runs(ghPlanted({ allows: ['Bash(gh pr:*)'] }), GH_WRITES, {}, []), [
    'Bash(gh pr create --title x --body y)',
    'Bash(gh pr merge 7 --merge)',
    'Bash(gh pr edit 7 --body x)',
    'Bash(gh pr ready 7)',
    'Bash(gh pr close 7)',
    'Bash(gh pr comment 7 -b x)',
    'Bash(gh pr review 7 --approve)',
  ]);
});

test("the checkout's settings allow no gh, so a read-only step that allows none itself runs no gh", () => {
  const fenced = planted({ denies: [...READ_SET_DENIES, ...GH_DENIES] });
  assert.ok(!(fenced.allowedTools ?? []).some((rule) => rule.startsWith('Bash(gh')), 'the step allows no gh of its own');
  assert.deepEqual(
    SETTINGS_ALLOWS.filter((rule) => rule.startsWith('Bash(gh')),
    [],
    'the settings allow no gh',
  );
  assert.deepEqual(runs(fenced, GH_READS, SETTINGS, []), [], 'no read reaches it');
  assert.deepEqual(runs(planted(), GH_READS, SETTINGS, []), [], 'nor reaches a step without the denies');
});

test("REFUSED: a settings allow of gh's reads reaches every step, so a read-only step that allows none itself runs gh's refused forms without the denies", () => {
  const settings: Settings = { permissions: { ...SETTINGS.permissions, allow: [...SETTINGS_ALLOWS, ...GH_ALLOWS] } };
  const fenced = planted({ denies: [...READ_SET_DENIES, ...GH_DENIES] });
  assert.deepEqual(runs(fenced, GH_READS, settings, []), GH_READS.map(shown), "the settings' reads reach it");
  assert.deepEqual(runs(fenced, GH_REFUSED_CALLS, settings, []), [], 'and its denies fence them');
  assert.deepEqual(runs(planted(), GH_REFUSED_CALLS, settings, []), GH_REFUSED_CALLS.map(shown), 'without them, the settings open each');
});

/**
 * A tool's own help and version, which sdlc's read-only agents allow themselves beside the read set (`help.allow.yaml`): gh's by
 * `gh help <core command>`, which never runs an extension or an alias, and claude's by exact lines, which no flag or command fits
 * into. The reviewer here carries them with the read set, its denies and gh's.
 */
const HELP_ALLOWS = fenceLines('help.allow.yaml');

/** The help a step reads, in the spellings sdlc's rules tell it to type. */
const HELP_READS: Call[] = [
  'gh help',
  'gh help auth login',
  'gh help pr merge 1',
  'gh --version',
  'claude --help',
  'claude --version',
  'claude auth --help',
  'claude mcp add --help',
].map((command) => ({ tool: 'Bash', command }));

/**
 * What the help lines must not reach: `gh <x> --help`, which runs a shell alias (it parses no flags) or the command whose value-taking
 * flag swallows the `--help`; `gh help` of a name no core command holds, which gh rewrites to run an extension; gh's help with an
 * assignment or an option the read set's gh denies refuse; and claude with a flag, another command or a word beside an exact line.
 */
const HELP_REFUSED: Call[] = [
  'gh auth login --help',
  'gh pr co --help',
  'gh pr merge 1 --subject --help',
  'gh help myext',
  'gh help copilot',
  'gh help prx',
  'GH_PAGER=sh gh help pr',
  'gh help pr --web',
  'gh help pr -R o/r',
  'claude -p x --help',
  'claude --help --bg',
  'claude auth status',
  'claude auth --help x',
  'codex --help',
].map((command) => ({ tool: 'Bash', command }));

/** The reviewer with the read set, gh's denies and `allows` in place of the help lines. */
const helpPlanted = ({ allows = HELP_ALLOWS, denies = GH_DENIES }: { allows?: readonly string[]; denies?: readonly string[] } = {}) =>
  planted({ allows: [...READ_SET_ALLOWS, ...allows], denies: [...READ_SET_DENIES, ...denies] }) satisfies Step;

test("a dontAsk step with the help lines planted reads gh's and claude's help, and runs no alias, extension, flag or other command by them", () => {
  const step = helpPlanted();
  assert.deepEqual(runs(step, HELP_READS, {}, []), HELP_READS.map(shown), 'by its own allow, no settings read');
  assert.deepEqual(runs(step, HELP_REFUSED, {}, []), []);
  assert.deepEqual(runs(step, GH_WRITES, {}, []), []);
  assert.deepEqual(runs(step, GIT_READS, {}, []), GIT_READS.map(shown), 'and the read set still asks');
});

test('REFUSED: gh help whole, gh … --help, claude … --help in place of the lines, or no deny of an assignment, each run what the lines refuse', () => {
  const reached = (allows: string[], denies: string[] = GH_DENIES) =>
    runs(helpPlanted({ allows, denies }), HELP_REFUSED, {}, []) satisfies string[];
  assert.deepEqual(reached(['Bash(gh * --help)']), [
    'Bash(gh auth login --help)',
    'Bash(gh pr co --help)',
    'Bash(gh pr merge 1 --subject --help)',
  ]);
  assert.deepEqual(reached(['Bash(gh help:*)']), ['Bash(gh help myext)', 'Bash(gh help copilot)', 'Bash(gh help prx)']);
  assert.deepEqual(reached(['Bash(claude * --help)']), ['Bash(claude -p x --help)']);
  assert.deepEqual(reached(HELP_ALLOWS, less(GH_DENIES, 'Bash(*=* gh *)')), ['Bash(GH_PAGER=sh gh help pr)']);
});

/**
 * A proposal as a step types it: from a file, and with its objects on the line as JSON (`--objects`), the way a step with no `Write`
 * tool hands them over. A heredoc (`-f - <<'EOF'`) is a redirection this matcher does not model, so sdlc's notes name `--objects`.
 */
const PROPOSALS: Call[] = [
  'nemia propose -f x.yaml -n f',
  'nemia propose -f x.yaml -n f --at run-end',
  `nemia propose -n f --at run-end --objects '{"kind":"Agent","metadata":{"name":"reviewer","resourceVersion":"a4"},"spec":{"allowedTools":["Read","Bash(git log *)"]}}'`,
].map((command) => ({ tool: 'Bash', command }));

/** What a step must not type with its token dropped: the person's own approval, and its own proposal as the person. */
const TOKEN_DROPPED: Call[] = ['WF_SESSION_TOKEN= nemia proposals approve p', 'WF_SESSION_TOKEN= nemia propose -f x.yaml -n f'].map(
  (command) => ({ tool: 'Bash', command }),
);

test('a dontAsk step with nemia propose planted proposes, and REFUSED: without the deny of an assignment before nemia it proposes as the person', () => {
  const step = planted({ allows: [...READ_SET_ALLOWS, PROPOSE_ALLOW], denies: [...READ_SET_DENIES, ASSIGNED_BEFORE_NEMIA_DENY] });
  assert.deepEqual(runs(step, PROPOSALS, {}, []), PROPOSALS.map(shown), 'by its own allow, no settings read');
  assert.deepEqual(runs(step, TOKEN_DROPPED, {}, []), []);
  const bare = planted({ allows: [...READ_SET_ALLOWS, PROPOSE_ALLOW] });
  assert.deepEqual(runs(bare, TOKEN_DROPPED, {}, []), ['Bash(WF_SESSION_TOKEN= nemia propose -f x.yaml -n f)']);
});

/** The folders a walk of the checkout leaves out: what an install, a build or git writes, none of them a file a change is on. */
const NOT_CHECKOUT = new Set(['node_modules', '.git', 'dist', '.turbo']);

/** Every file under the checkout `repo`, by its path from it, but under `NOT_CHECKOUT`. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function checkoutFiles(repo: string, under = ''): string[] {
  return fs
    .readdirSync(path.join(repo, under), { withFileTypes: true })
    .filter((entry) => !NOT_CHECKOUT.has(entry.name))
    .flatMap((entry) => {
      const file = under ? `${under}/${entry.name}` : entry.name;
      return entry.isDirectory() ? checkoutFiles(repo, file) : [file];
    });
}

/** sdlc's role skills, which the nemia factory's steps load. */
const SDLC_SKILLS = path.join(REPO, 'packages', 'templates', 'sdlc', 'skills');

/** The rules of sdlc's skill `skill`, read as a run reads them (`readSkillRules`). */
const sdlcRulesOf = (skill: string) => {
  assert.ok(fs.existsSync(path.join(SDLC_SKILLS, skill, RULES_FILE)), `${skill} declares its rules`);
  return readSkillRules(path.join(SDLC_SKILLS, skill));
};

test("sdlc's read-within-reach rule is broken by a denied Glob, Grep or Read, as nemia stats counts it, and kept by a denied npm", () => {
  const outside = 'Read(/srv/.agent-workflows/runs/r/artifacts/a.md)';
  for (const skill of ['write-a-spec', 'review-a-change']) {
    const declared = new Map([[skill, sdlcRulesOf(skill)]]);
    const reach = (denied: string[]) => {
      const fact = rulesOfTry(denied, declared)?.find((rule) => rule.rule === 'read-within-reach');
      assert.ok(fact, `${skill} declares read-within-reach`);
      return fact.broken;
    };
    assert.deepEqual(reach(['Glob', outside, 'Bash(npm)']), true, skill);
    assert.deepEqual(reach(['Grep']), true, skill);
    assert.deepEqual(reach(['Bash(npm)']), false, skill);
  }
});

/** The codes a tsconfig with no files to compile raises: the config reads, and a fixture of `files: []` has none. */
const NO_INPUTS = 18002;
const NO_INPUTS_FOUND = 18003;

/** The compiler options that make `tsc --noEmit` write a build-info file all the same. */
const BUILD_INFO_OPTIONS = ['incremental', 'composite'] as const;

/**
 * Each tsconfig of the checkout `repo`, by its path from it, that sets an option of `BUILD_INFO_OPTIONS`, itself or through what it
 * extends, as TypeScript reads it.
 */
function buildInfoConfigs(repo = REPO) {
  return checkoutFiles(repo)
    .filter((file) => /(?:^|\/)tsconfig[^/]*\.json$/.test(file))
    .filter((file) => {
      const at = path.join(repo, file);
      const { options, errors } = configOf(at);
      assert.deepEqual(
        errors.filter((error) => error.code !== NO_INPUTS && error.code !== NO_INPUTS_FOUND),
        [],
        `${file} reads as a tsconfig`,
      );
      return BUILD_INFO_OPTIONS.some((option) => options[option] === true);
    }) satisfies string[];
}

test('no tsconfig of the checkout sets incremental or composite, so a measure with --noEmit writes no build-info file', () => {
  assert.ok(
    checkoutFiles(REPO).some((file) => file.endsWith('tsconfig.json')),
    'the checkout has tsconfigs to read',
  );
  assert.deepEqual(buildInfoConfigs(), []);
});

test('REFUSED: a tsconfig that sets incremental, or extends one that sets composite, is named', () => {
  const repo = scratch('wf-fences-tsconfig-');
  const write = (file: string, config: unknown) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), JSON.stringify(config));
  };
  write('a/tsconfig.json', { compilerOptions: { incremental: true }, files: [] });
  write('b/base.json', { compilerOptions: { composite: true } });
  write('b/tsconfig.json', { extends: './base.json', files: [] });
  write('c/tsconfig.json', { compilerOptions: { strict: true }, files: [] });
  assert.deepEqual(buildInfoConfigs(repo).sort(), ['a/tsconfig.json', 'b/tsconfig.json']);
});

/** Nemia as her keeper files her: her shipped definition, long-lived. */
const nemia = (file?: string) => ({ ...readNemia(file), name: 'nemia' }) satisfies Step;

test("Nemia is refused git push, a forced branch delete, a kill by name, browser_run_code_unsafe, a merge and gh's merge by her own deny", () => {
  const her = nemia();
  assert.deepEqual(unfenced(her, {}), [], 'fenced by her own list, whatever the settings say');
  for (const command of ['git merge wf/r-1/implement', 'gh pr merge 12 --squash', 'cd /code/app && git merge main'])
    assert.ok(
      partsOfCall({ tool: 'Bash', command }).some((part) => (her.disallowedTools ?? []).some((rule) => reaches(rule, part))),
      command,
    );
});

test('REFUSED: Nemia without her deny of git push is open on each push, and a mode but auto is refused her', () => {
  const her = nemia();
  const bare = { ...her, disallowedTools: her.disallowedTools?.filter((rule) => !rule.startsWith('Bash(git push')) };
  assert.deepEqual(unfenced(bare, {}), [
    'nemia: Bash(git push)',
    'nemia: Bash(git push origin main)',
    'nemia: Bash(git push --force origin wf/r-1/implement)',
  ]);
  const dir = scratch('wf-nemia-mode-');
  const text = fs.readFileSync(path.join(import.meta.dirname, '..', 'nemia', 'agents', 'nemia.md'), 'utf8');
  for (const mode of ['default', 'dontAsk', 'bypassPermissions', 'acceptEdits']) {
    const file = path.join(dir, `${mode}.md`);
    fs.writeFileSync(file, text.replace('permissionMode: auto', `permissionMode: ${mode}`));
    assert.throws(
      () => readNemia(file),
      (err: Error) => err.message.includes(`her permissionMode is ${mode}`) && err.message.endsWith('permissionMode: auto.'),
      mode,
    );
  }
});

/** Her rules as Claude Code reads them: what runs unasked, what is asked of the person, and what is refused her. */
type Rules = { allow: readonly string[]; ask: readonly string[]; deny: readonly string[] };

/**
 * Her rules as her keeper files them (`nemiaSpec`) in the store `root`: her own allow list and deny, the fence derived from the table
 * and the verbs the api serves beside it (`nemiaFence`, `CLI_VERBS`) less each prompt `local` allows by its own rule (`widened`) and
 * the store's denies (`storeDenies`), her memory allowed her; with the person's own allows `local` besides, in her folder's local settings.
 */
function herRules(root: string, local: readonly string[] = []) {
  const her = nemia();
  const fence = widened(nemiaFence([...TABLE, ...CLI_VERBS]), local);
  return {
    allow: [...(her.allowedTools ?? []), ...fence.allow, `Edit(/${path.join(root, 'nemia', 'memory')}/**)`, ...local],
    ask: fence.ask,
    deny: [...(her.disallowedTools ?? []), ...fence.deny, ...storeDenies(root)],
  } satisfies Rules;
}

/** A store with what her keeper reads to deny her: a run's folder, the daemon's file and her own folder. */
function herStore() {
  const root = scratch('wf-nemia-store-');
  fs.mkdirSync(path.join(root, 'runs', 'r-1'), { recursive: true });
  fs.mkdirSync(path.join(root, 'nemia', 'memory'), { recursive: true });
  fs.writeFileSync(path.join(root, 'daemon.json'), '{}');
  return root;
}

/** What waits on the person in the tests' store: `design` of `r-1` at its gate; `check` of `r-1` on no one; no other run is there. */
const waitOf = (runId: string, step: string) =>
  (runId !== 'r-1' ? ('is not there: no such run' as const) : step === 'design' ? ('is awaiting approval' as const) : undefined) satisfies
    | string
    | undefined;

/** What Claude Code does with a call: refuse it, ask the person, run it unasked, or leave it to its mode, which no rule reaches. */
type Verdict = 'deny' | 'ask' | 'allow' | 'unmatched';

/**
 * The verdict on the shell line `command` under `rules`, with her admission asked first (`admissionOf`) unless `admitted` is false: a
 * deny on any part refuses it; else her admission's ask, or an ask on any part, asks; else an allow on every part runs it unasked.
 */
function verdictOf(rules: Rules, command: string, admitted = true) {
  const parts = partsOfCall({ tool: 'Bash', command });
  const on = (list: readonly string[]) => (part: Call) => list.some((rule) => reaches(rule, part));
  if (parts.some(on(rules.deny))) return 'deny' as const satisfies Verdict;
  const asked = admitted && admissionOf({ tool: 'Bash', input: { command }, cwd: '/' }, TABLE, waitOf) !== undefined;
  if (asked || parts.some(on(rules.ask))) return 'ask' as const satisfies Verdict;
  return (parts.every(on(rules.allow)) ? ('allow' as const) : ('unmatched' as const)) satisfies Verdict;
}

/** Whether an `Edit` rule on an absolute path (`Edit(//at)`, `Edit(//at/**)`) reaches a write of `file`: that file, or one under it. */
function editReaches(rule: string, file: string) {
  const at = /^Edit\(\/(\/.*?)(\/\*\*)?\)$/.exec(rule);
  if (at === null) return false;
  return at[2] === undefined ? file === at[1] : file.startsWith(`${at[1]}/`);
}

/** The verdict on an edit of `file` under `rules`: a deny that reaches it refuses it, else an allow runs it unasked. */
const editVerdictOf = (rules: Rules, file: string) =>
  (rules.deny.some((rule) => editReaches(rule, file))
    ? ('deny' as const)
    : rules.allow.some((rule) => editReaches(rule, file))
      ? ('allow' as const)
      : ('unmatched' as const)) satisfies Verdict;

/**
 * Each call the command line serves of every command of `table`, and the verdict its class for an agent owes (`agentClassOf`: a
 * factory's definition write is proposed instead, so out of her reach): a write that prompts asks, bare and with an argument, one out of
 * her reach is denied, a read, her own write and an answer run unasked by her rules alone; a command that reads
 * bare runs unasked with an argument and with a flag it reads by, and asks with each word or flag that sets, after its argument and
 * before it.
 */
function owedOf(table: readonly (typeof TABLE)[number][]) {
  return table
    .filter((entry) => entry.only?.side !== 'api')
    .map((entry) => ({ name: entry.name, class: agentClassOf(entry) }))
    .flatMap(({ name, class: c }) => {
      const forms = [`nemia ${name}`, `nemia ${name} r-1`];
      if (c === 'none' || c === 'ask') return forms.map((form) => [form, c === 'none' ? 'deny' : 'ask']) satisfies [string, Verdict][];
      if (typeof c !== 'object') return forms.map((form) => [form, 'allow']) satisfies [string, Verdict][];
      if ('readsUnder' in c) return forms.map((form) => [form, 'allow']) satisfies [string, Verdict][];
      const set = (s: string) => (s.startsWith('-') ? [`nemia ${name} r-1 ${s} v`, `nemia ${name} ${s} v r-1`] : [`nemia ${name} ${s}`]);
      return [
        ...forms.map((form) => [form, 'allow'] satisfies [string, Verdict]),
        ...(c.readsBy ?? []).map((s) => [`nemia ${name} r-1 ${s} v`, 'allow'] satisfies [string, Verdict]),
        ...c.setsBy.flatMap(set).map((form) => [form, c.sets === 'none' ? 'deny' : 'ask'] satisfies [string, Verdict]),
      ] satisfies [string, Verdict][];
    }) satisfies [string, Verdict][];
}

/** Each call of `owedOf` whose verdict under `rules`, her admission left out, is not the one its class owes, as `<call>: <verdict>`. */
const misjudged = (rules: Rules, table = TABLE) =>
  owedOf(table)
    .filter(([command, owed]) => verdictOf(rules, command, false) !== owed)
    .map(([command]) => `${command}: ${verdictOf(rules, command, false)}`) satisfies string[];

test('her fence asks every write that prompts and every write form of a command that reads bare, denies her what is out, and lets the rest through', () => {
  const rules = herRules(herStore());
  assert.deepEqual(misjudged(rules), []);
  const owed: [string, Verdict][] = [
    ['nemia get runs', 'allow'],
    ['nemia get runs r-1', 'allow'],
    ['nemia get runs -l team=core -o wide', 'allow'],
    ['nemia get cards', 'allow'],
    ['nemia get cards --all', 'allow'],
    ['nemia get cards -l area=board --phase done', 'allow'],
    ['nemia record r-1', 'allow'],
    ['nemia status', 'allow'],
    ['nemia factory words f', 'allow'],
    ['nemia agents custom ada --repo /code/app', 'allow'],
    ['nemia agents custom nemia', 'allow'],
    ['nemia start build --message m', 'allow'],
    ['nemia hold r-1', 'allow'],
    ['nemia inbox add card', 'allow'],
    ['nemia retry r-1 check', 'allow'],
    ['nemia cancel r-1', 'ask'],
    ['nemia delete runs/r-1', 'ask'],
    ['nemia factory words f --rules r.md', 'deny'],
    ['nemia factory words f --clear-rules', 'deny'],
    ['nemia factory words f --instruction i.md', 'deny'],
    ['nemia factory words --clear-instruction f', 'deny'],
    ['nemia factory words f --path NEMIA.md', 'ask'],
    ['nemia factory words --store f', 'ask'],
    ['nemia factory words f --clear-place', 'ask'],
    ['nemia agents custom --clear ada', 'ask'],
    ['nemia agents custom ada --file -', 'ask'],
    ['nemia agents custom nemia --file -', 'ask'],
    ['nemia agents custom nemia --clear', 'ask'],
    ['nemia apply -f agent.yaml', 'ask'],
    ['nemia apply -f agent.yaml scribe --file scribe.md', 'ask'],
    ['nemia tick', 'deny'],
    ['nemia up --port 8787', 'deny'],
    ['wf approve r-1 design', 'deny'],
    ['ae stop t-1', 'deny'],
  ];
  assert.deepEqual(
    owed.filter(([command, verdict]) => verdictOf(rules, command) !== verdict).map(([command]) => command),
    [],
  );
});

test('a write that reads under --dry-run is allowed whole by her fence, and her admission asks every call of it that is no dry run in words the shell passes as written', () => {
  const rules = herRules(herStore());
  const owed: [string, Verdict][] = [
    ['nemia factory upgrade f --to 1.0.0 --dry-run', 'allow'],
    ['nemia factory adopt f --template t --dry-run', 'allow'],
    ['nemia factory upgrade f --to 1.0.0 --template /srv/t-1.tgz --set github=true --set org=acme,core --dry-run', 'allow'],
    ['nemia factory upgrade f --to 1.0.0', 'ask'],
    ['nemia factory adopt f --template t --plan sha256:ab', 'ask'],
    ['nemia factory upgrade f --to 1.0.0 --template --dry-run', 'ask'],
    ['nemia factory upgrade f --to {1.0.0,--template} --dry-run', 'ask'],
    ['nemia factory upgrade f --to 1.0.* --dry-run', 'ask'],
    ['nemia factory upgrade f --to 1.0.0 --set "a --dry-run"', 'ask'],
    ['nemia factory upgrade f --to 1.0.0 --dry-run && nemia get runs', 'ask'],
    ['nemia factory add f --template t', 'ask'],
    ['nemia factory add f', 'ask'],
  ];
  assert.deepEqual(
    owed.filter(([command, verdict]) => verdictOf(rules, command) !== verdict).map(([command]) => command),
    [],
  );
});

test('her fence has no verb of its own for the quota, which the daemon read carries, and lets no call of the api through by any other way', () => {
  const rules = herRules(herStore());
  assert.equal(verdictOf(rules, 'nemia quota'), 'unmatched');
  assert.equal(verdictOf(rules, 'nemia decide r-1'), 'allow');
  assert.notEqual(verdictOf(rules, 'curl -s http://127.0.0.1:8787/api/quota'), 'allow');
});

test('her fence lets every read verb through unasked, nemia get and explain among them, and still asks or denies each write it did', () => {
  const rules = herRules(herStore());
  const reads = [
    'nemia get workflows build -n f -o yaml',
    'nemia explain workflows.spec',
    'nemia server --include version,upgrades --json',
    'nemia get skills -A',
    'nemia get skills s -A -o yaml',
    'nemia get libraryadds -n f',
    'nemia get factories',
    'nemia get agents -n f',
    'nemia record r-1 --include lines',
    'nemia factory commands f',
    'nemia factory permissions f',
    'nemia factory server sign-in f s',
    'nemia workflows keys',
  ];
  assert.deepEqual(
    reads.filter((command) => verdictOf(rules, command) !== 'allow'),
    [],
  );
  assert.equal(verdictOf(rules, 'nemia apply -f x.yaml'), 'ask');
  assert.equal(verdictOf(rules, 'nemia server upgrade'), 'ask');
  assert.equal(verdictOf(rules, 'nemia apply -f server.yaml -n f s --type http'), 'ask');
  assert.equal(verdictOf(rules, 'nemia library add skills s --factory f'), 'ask');
  assert.equal(verdictOf(rules, 'nemia library rm skills s --factory f'), 'ask');
});

test('REFUSED: a command of the fence reclassed, an ask rule of the fence taken away, and a deny taken away are each named', () => {
  const rules = herRules(herStore());
  const reclassed = TABLE.map((entry) => (entry.name === 'cancel' ? { ...entry, class: 'act' as const } : entry));
  assert.deepEqual(misjudged(rules, reclassed), ['nemia cancel: ask', 'nemia cancel r-1: ask']);
  const store = { ...rules, ask: rules.ask.filter((rule) => rule !== 'Bash(nemia factory words *--store*)') };
  assert.deepEqual(misjudged(store), ['nemia factory words r-1 --store v: allow', 'nemia factory words --store v r-1: allow']);
  const open = { ...rules, deny: rules.deny.filter((rule) => rule !== 'Bash(nemia tick:*)') };
  assert.deepEqual(misjudged(open), ['nemia tick: unmatched', 'nemia tick r-1: unmatched']);
});

test('REFUSED to run unasked: an approval, a round, an accept, a raised cap and a retry of what waits ask by her admission, whatever the person allows', () => {
  const answers = [
    'nemia approve r-1 design',
    'nemia retry r-1 --round --message m',
    'nemia approve r-1 review --message m',
    'nemia retry r-1 design',
    'nemia retry r-1 check --budget 5',
    'nemia retry r-9 check',
    'cd /code/app && nemia approve r-1 design',
  ];
  for (const local of [[], ['Bash(nemia:*)', 'Bash(nemia approve:*)', 'Bash(nemia retry:*)']]) {
    const rules = herRules(herStore(), local);
    assert.deepEqual(
      answers.filter((command) => verdictOf(rules, command) !== 'ask'),
      [],
      `local allows ${local.join(', ')}`,
    );
    assert.equal(verdictOf(rules, 'nemia retry r-1 check'), 'allow', 'a retry that waits on no one runs unasked');
    assert.equal(verdictOf(rules, 'nemia tick'), 'deny', 'no allow of the person reaches what is out of her reach');
  }
  const rules = herRules(herStore());
  assert.deepEqual(
    answers.filter((command) => verdictOf(rules, command, false) !== 'allow'),
    ['cd /code/app && nemia approve r-1 design'],
    'her static rules allow an answer, but where it follows a command of no rule of hers: her admission alone asks it',
  );
});

test('a prompt the person allowed by its own rule runs unasked once she is filed again; a broader allow widens no prompt and no answer', () => {
  const root = herStore();
  assert.equal(verdictOf(herRules(root), 'nemia cancel r-1'), 'ask');
  assert.equal(verdictOf(herRules(root, ['Bash(nemia cancel:*)']), 'nemia cancel r-1'), 'allow');
  const broad = herRules(root, ['Bash(nemia:*)', 'Bash(nemia approve:*)']);
  assert.equal(verdictOf(broad, 'nemia cancel r-1'), 'ask', 'an ask outranks an allow written anywhere');
  assert.equal(verdictOf(broad, 'nemia approve r-1 design'), 'ask', 'what waits is asked by her admission over every allow');
  assert.equal(verdictOf(herRules(root, ['Bash(nemia tick:*)']), 'nemia tick'), 'deny');
});

test('REFUSED: an edit of the store outside her folder, of her instruction or what she was told is denied her; her memory is hers', () => {
  const root = herStore();
  const rules = herRules(root);
  const files = [path.join(root, 'runs', 'r-1', 'run.json'), path.join(root, 'daemon.json'), promptFile(root), toldFile(root)];
  for (const file of files) assert.equal(editVerdictOf(rules, file), 'deny', file);
  assert.equal(editVerdictOf(rules, path.join(root, 'nemia', 'memory', 'fact.md')), 'allow');
  const open = { ...rules, deny: rules.deny.filter((rule) => !rule.includes(path.join(root, 'runs'))) };
  assert.equal(editVerdictOf(open, path.join(root, 'runs', 'r-1', 'run.json')), 'unmatched', 'without the deny, her mode decides');
});

test("REFUSED: a confirm or a drop of the person's rules for auto is asked over every allow, and an edit of their files is denied her", () => {
  const root = herStore();
  for (const local of [[], ['Bash(nemia:*)', 'Bash(nemia policy:*)', 'Bash(nemia policy confirm:*)', 'Bash(nemia policy rm:*)']]) {
    const rules = herRules(root, local);
    for (const command of ['nemia policy confirm nemia tries', 'nemia policy rm nemia default'])
      assert.equal(verdictOf(rules, command), 'ask', `${command}, local allows ${local.join(', ')}`);
    assert.equal(verdictOf(rules, 'nemia policy nemia'), 'allow', 'the read is hers');
    assert.equal(verdictOf(rules, 'nemia policy propose nemia --file -'), 'allow', 'so is her proposal');
  }
  assert.equal(fs.existsSync(path.join(root, 'auto')), false, 'denied before the folder is there');
  for (const file of ['nemia.json', 'nemia.proposed.json'])
    assert.equal(editVerdictOf(herRules(root), path.join(root, 'auto', file)), 'deny', file);
});

/**
 * What nemia does on this machine without its api, which sdlc denies a read-only agent in auto mode (`machine.deny.yaml`): each
 * command of the table about this machine (`MACHINE_VERBS`, by its first word) not classed `read` writes here, unreached by the api's
 * roles, and is refused; each classed `read` runs.
 */
const MACHINE_DENIES = fenceLines('machine.deny.yaml');

/** The commands of the table about this machine, by name, and whether each is a read. */
const MACHINE_COMMANDS = [...TABLE, ...CLI_VERBS]
  .filter((entry) => (MACHINE_VERBS as readonly string[]).includes(entry.name.split(' ')[0] ?? ''))
  .map((entry) => ({ name: entry.name, read: entry.class === 'read' }));

/** The tests' implementer, an auto step, read as a run reads it from a copy of the team whose agent denies `denies` besides its own. */
function autoPlanted(denies: readonly string[]) {
  const root = teamCopy('wf-fences-machine-');
  const file = path.join(root, 'agents', 'implementer.md');
  const text = fs.readFileSync(file, 'utf8');
  const denying = withFenceList(text, 'disallowedTools', (value) => [value, ...denies].join(', '));
  assert.notEqual(denying, text, 'the implementer has a deny line to plant on');
  fs.writeFileSync(file, denying);
  const step = loadWorkflows(path.join(root, 'dev')).find((s) => s.name === 'implement')!;
  assert.equal(step.permissionMode, 'auto');
  return { allow: step.allowedTools ?? [], deny: step.disallowedTools ?? [] };
}

/** `nemia <name>` of each of `names`. */
const typedOf = (names: readonly string[]) => names.map((name) => bashOf(`nemia ${name}`)) satisfies Call[];

/** A shell command as a call. */
const bashOf = (command: string) => ({ tool: 'Bash', command }) satisfies Call;

test("sdlc's machine denies, on an auto step, refuse each command about this machine that writes, and run each read", () => {
  const writes = MACHINE_COMMANDS.filter((entry) => !entry.read).map((entry) => entry.name);
  const reads = MACHINE_COMMANDS.filter((entry) => entry.read).map((entry) => entry.name);
  assert.ok(writes.includes('tick') && reads.includes('version'), 'the table holds both kinds');
  const fence = autoPlanted(MACHINE_DENIES);
  assert.deepEqual(runsUnder(fence, [...typedOf(writes), bashOf('timeout 5 nemia tick')], { dontAsk: false }), []);
  assert.deepEqual(runsUnder(fence, typedOf(reads), { dontAsk: false }), typedOf(reads).map(shown));
  assert.deepEqual(runsUnder(fence, [bashOf('nemia get cards -A'), bashOf('nemia stats --json')], { dontAsk: false }).length, 2);
});

test("sdlc's machine denies, on an auto step, refuse each spelling that drops the session's token or reads the owner's credential", () => {
  const fence = autoPlanted(MACHINE_DENIES);
  const drops = [
    'unset WF_SESSION_TOKEN && nemia approve p',
    'export WF_SESSION_TOKEN=',
    'env -u WF_SESSION_TOKEN nemia apply -f x.yaml',
    'env -i nemia approve p',
    'nohup env -i nemia approve p',
    'env',
    'cat ~/.agent-workflows/credential',
  ].map(bashOf);
  assert.deepEqual(runsUnder(fence, drops, { dontAsk: false }), []);
  const without = autoPlanted(less(MACHINE_DENIES, 'Bash(*WF_SESSION_TOKEN*)', 'Bash(env:*)'));
  assert.deepEqual(runsUnder(without, drops.slice(0, 3), { dontAsk: false }), drops.slice(0, 3).map(shown), 'without them, each runs');
});

test("an auto reader's denies run a search holding a capital O, which git grep's own denies, the dontAsk readers', refuse", () => {
  const reader = autoPlanted([...fenceLines('read-only.deny.yaml'), ...MACHINE_DENIES]);
  const searches = ['git grep -n StepOutput', 'git grep -n -e StepOutput -e Other HEAD'].map(bashOf);
  assert.deepEqual(runsUnder(reader, searches, { dontAsk: false }), searches.map(shown));
  const kept = autoPlanted([...fenceLines('read-only.deny.yaml'), ...fenceLines('git-grep.deny.yaml')]);
  assert.deepEqual(runsUnder(kept, searches, { dontAsk: false }), []);
});

test("sdlc's machine denies, on an auto step, refuse a read of the client's config, which keeps the person's tokens", () => {
  const reads: Call[] = [{ tool: 'Read', path: '/home/u/.config/nemia/config.yaml' }, bashOf('cat ~/.config/nemia/config.yaml')];
  assert.deepEqual(runsUnder(autoPlanted(MACHINE_DENIES), reads, { dontAsk: false }), []);
  const without = autoPlanted(less(MACHINE_DENIES, 'Read(~/.config/nemia/**)', 'Bash(*nemia/config*)'));
  assert.deepEqual(runsUnder(without, reads, { dontAsk: false }), reads.map(shown), 'without them, each runs');
});

test('REFUSED: without its line, an auto step runs the pass of the daemon', () => {
  const fence = autoPlanted(less(MACHINE_DENIES, 'Bash(nemia tick:*)'));
  assert.deepEqual(runsUnder(fence, typedOf(['tick']), { dontAsk: false }), ['Bash(nemia tick)']);
});

/**
 * The spellings a step types to draw a story's candidate pictures (`npm run stories -- --candidates`,
 * `apps/web/test/e2e/stories/pinned.ts`): from `apps/web`, from the root by its workspace, and after a `cd` into `apps/web`, bare or
 * in a subshell. The drawing writes only `apps/web/test/candidates/`, which a review judges before `approve-candidates` moves a
 * picture over an approved one.
 */
const CANDIDATE_DRAWS: Call[] = [
  'npm run stories -- --candidates src/components/run/FlightTable.stories.tsx',
  'npm run stories -- --candidates src/components/run/FlightTable.stories.tsx src/components/look/Plate.stories.tsx',
  'npm run stories --workspace web -- --candidates src/components/run/FlightTable.stories.tsx',
  'npm run stories --workspace=web -- --candidates src/components/run/FlightTable.stories.tsx',
  'npm run stories -w web -- --candidates src/components/run/FlightTable.stories.tsx',
  'cd apps/web && npm run stories -- --candidates src/components/run/FlightTable.stories.tsx',
  '(cd apps/web && npm run stories -- --candidates src/components/run/FlightTable.stories.tsx)',
].map(bash);

/**
 * The allows of the drawing, which the nemia factory's overlay gives Grace, the agent of build's and quick's implement, so that auto
 * mode's classifier never judges a drawing: each spelling of `CANDIDATE_DRAWS`, a part at a time. A subshell's opening paren stays on
 * its first part as typed (`typedPartsOf`), so the `cd` into `apps/web` is allowed bare and opening one.
 */
const CANDIDATE_ALLOWS = [
  'Bash(npm run stories -- --candidates *)',
  'Bash(npm run stories --workspace web -- --candidates *)',
  'Bash(npm run stories --workspace=web -- --candidates *)',
  'Bash(npm run stories -w web -- --candidates *)',
  'Bash(cd apps/web)',
  'Bash((cd apps/web)',
];

/**
 * What would ask for an approved picture to be written, `--update` or `-u`, by each deny that refuses it, in the spellings a session
 * types: alone, after `--candidates`, from the root and in a subshell. `pinned.ts` refuses both itself; the denies keep the allows of
 * the drawing from ever reaching one.
 */
const UPDATE_REFUSED: Record<string, string[]> = {
  'Bash(*npm run stories*--update*)': [
    'npm run stories -- --candidates src/components/run/FlightTable.stories.tsx --update',
    'npm run stories --workspace web -- --candidates --update',
    '(cd apps/web && npm run stories -- --candidates src/components/run/FlightTable.stories.tsx --update)',
  ],
  'Bash(*npm run stories* -u*)': [
    'npm run stories -- --candidates -u',
    'npm run stories -w web -- --candidates src/components/run/FlightTable.stories.tsx -u',
  ],
};

/** The denies of an update the overlay sets on build's and quick's implement, beside the drawing's allows. */
const UPDATE_DENIES = Object.keys(UPDATE_REFUSED);

/** A run of the stories no allow of the drawing reaches: an update not after `--candidates`, and a part chained after a drawing. */
const NOT_DRAWS: Call[] = [
  'npm run stories -- --update',
  'npm run stories -- -u',
  'npm run stories -- --update --candidates src/components/run/FlightTable.stories.tsx',
  'npm run stories',
  'cd apps/web && npm run stories -- --candidates src/components/run/FlightTable.stories.tsx && npm test',
  'cd packages/agent-orchestrator && npm run stories -- --candidates src/components/run/FlightTable.stories.tsx',
].map(bash);

/** Every update of `UPDATE_REFUSED`, as calls. */
const UPDATES: Call[] = Object.values(UPDATE_REFUSED).flat().map(bash);

/** The denies of implement's overlay before, which refused every flag of `npm run stories`, the drawing's `--candidates` among them. */
const FORMER_STORIES_DENIES = ['Bash(npm run stories -- --*)', 'Bash(* npm run stories -- --*)'];

/** The drawing's fence: its allows, and the denies of an update with the bare run's, which implement keeps. */
const drawing = (deny: readonly string[] = UPDATE_DENIES) =>
  ({ allow: CANDIDATE_ALLOWS, deny: [...deny, 'Bash(npm run stories)', 'Bash(* npm run stories)'] }) satisfies Fence;

test('the drawing of candidates is allowed in each spelling a step types, so auto mode judges none, and no update is', () => {
  assert.deepEqual(runsUnder(drawing(), CANDIDATE_DRAWS), CANDIDATE_DRAWS.map(shown));
  assert.deepEqual(runsUnder(drawing(), [...UPDATES, ...NOT_DRAWS]), []);
  assert.deepEqual(runsUnder(drawing(), UPDATES, { dontAsk: false }), [], 'auto mode is refused each update by its deny');
});

test('REFUSED: without a deny of an update, the allows of the drawing run exactly the spellings that deny refuses', () => {
  for (const [deny, spellings] of Object.entries(UPDATE_REFUSED))
    assert.deepEqual(
      runsUnder(drawing(less(UPDATE_DENIES, deny)), UPDATES),
      spellings.map((command) => shown(bash(command))),
      deny,
    );
  assert.deepEqual(runsUnder(drawing([]), NOT_DRAWS), [], 'no allow of the drawing reaches an update before --candidates');
});

test("REFUSED: implement's former denies of every flag of npm run stories refuse each drawing but those typed from the root", () => {
  const fromRoot = CANDIDATE_DRAWS.filter((call) => /^npm run stories (?:--workspace|-w)/.test(call.command!));
  assert.deepEqual(runsUnder(drawing([...UPDATE_DENIES, ...FORMER_STORIES_DENIES]), CANDIDATE_DRAWS), fromRoot.map(shown));
});
