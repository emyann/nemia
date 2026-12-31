/**
 * A session the SDK runs is fenced the same for the same task — a held session and a job alike, since `bin/ae-claude-job.ts` builds
 * its options with this very function: every fact of a task is in `attachedOptions`, held here as written (the facts `claude -p`'s
 * argv carried for it, before that road was taken away), on the SDK's own option where it has one and on `extraArgs` where it has
 * none, the closing statement's schema is
 * handed on unread, and the session is given Claude Code's own system prompt, which a job has by default, with the agent's appended
 * to it.
 *
 * Which keys are on which is the subject: the servers and their fence, the agent's prompt and the context window are typed options,
 * and `extraArgs` holds exactly the two flags the SDK 0.3.358 has no option for beside whatever `config.claude` gives of its own, with
 * the window beside them for the one task whose settings are a file the runtime will not rewrite. So each typed
 * option is asserted by its own name, and the whole of `extraArgs` is read in one `deepEqual`: a key moved back onto the command line
 * fails by its own name, and a key added to the bag fails as a question — has the SDK an option for it?
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import { attachedOptions } from './session-options.ts';
import { MCP_HEADERS_BIN } from '../mcp-token.ts';
import { CLAUDE_JOB_ENV } from './job-env.ts';
import { claudeFolderOf } from './folder.ts';
import type { SpawnRequest } from '../seam.ts';
import type { ClaudeFlags } from './vocabulary.ts';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';

const SCHEMA = { type: 'object', properties: { anything: { 'x-no-runtime-reads-this': true } } };

/** The agent's own prompt, and a checkout's `.mcp.json`, which no session is given: a task's cwd, as a session really finds it. */
const CWD = scratch('ae-session-options-');
const APPEND = path.join(CWD, 'agent.md');
const REPLACE = path.join(CWD, 'whole.md');
fs.writeFileSync(APPEND, 'you are the agent');
fs.writeFileSync(REPLACE, 'you are nobody Claude Code knows');
fs.writeFileSync(path.join(CWD, 'beside.md'), 'you are the agent beside the work');
fs.writeFileSync(
  path.join(CWD, '.mcp.json'),
  JSON.stringify({ mcpServers: { repo: { command: 'repo-server' }, both: { command: 'theirs' } } }),
);

const RICH: SpawnRequest = {
  name: 'ae/t/1',
  brief: 'work',
  cwd: CWD,
  resumeFrom: 'parent-session',
  closeoutSchema: SCHEMA,
  config: {
    tools: ['Read', 'Bash'],
    disallowedTools: ['Bash(git push:*)', 'WebFetch'],
    allowedTools: ['Edit(**)', 'Bash(npm test)'],
    mounts: [
      { path: '/ro', readOnly: true },
      { path: '/rw', readOnly: false },
    ],
    permissionMode: 'dontAsk',
    model: 'opus',
    effort: 'high',
    contextTokens: 200_000,
    worktree: 'tree',
    budgetUsd: 3,
    env: { MINE: '1' },
    mcp: { mine: { command: 'my-server' }, both: { command: 'ours' } },
    claude: { settings: '{"env":{}}', appendSystemPromptFile: APPEND, pluginDir: ['plug'], mcpDebug: true },
  },
};

/** `RICH` with `claude` as given and nothing else of it changed. */
const withClaude = (claude: ClaudeFlags) => ({ ...RICH, config: { ...RICH.config, claude } });

describe('attachedOptions: a rich task is fenced on the SDK’s own options, each fact of it in its place', () => {
  let given!: ReturnType<typeof attachedOptions>;
  beforeAll(() => {
    const t = teardowns();
    given = attachedOptions(RICH, process.env);
    return t.end;
  });
  const s = story(test);
  s.test('the options carry these keys and no other: a key added is a question — what is it, and has the SDK an option for it?', () => {
    assert.deepEqual(Object.keys(given).sort(), [
      'additionalDirectories',
      'allowedTools',
      'cwd',
      'disallowedTools',
      'effort',
      'env',
      'extraArgs',
      'includePartialMessages',
      'maxBudgetUsd',
      'mcpServers',
      'model',
      'outputFormat',
      'permissionMode',
      'plugins',
      'resume',
      'settingSources',
      'settings',
      'settingsDelivery',
      'strictMcpConfig',
      'systemPrompt',
      'tools',
    ]);
  });
  s.test('the settings ride the initialize request, never the command line', () => {
    assert.equal(given.settingsDelivery, 'initialize');
  });
  s.test('every deny, allow, tool and added folder of the task is in the options, a mount an edit denied or allowed under it', () => {
    assert.deepEqual(given.disallowedTools, ['Bash(git push:*)', 'WebFetch', 'Edit(//ro/**)']);
    assert.deepEqual(given.allowedTools, ['Edit(**)', 'Bash(npm test)', 'Edit(//rw/**)']);
    assert.deepEqual(given.tools, ['Read', 'Bash', 'ToolSearch'], 'a closed list with servers, given the tool that defers theirs');
    assert.deepEqual(given.additionalDirectories, ['/ro', '/rw']);
  });
  s.test('the mode, model, effort, budget, resume, worktree, settings and window of the task are in the options', () => {
    assert.equal(given.permissionMode, 'dontAsk');
    assert.equal(given.model, 'opus');
    assert.equal(given.effort, 'high');
    assert.equal(given.maxBudgetUsd, 3);
    assert.equal(given.resume, 'parent-session');
    assert.deepEqual(given.settingSources, ['project']);
    assert.equal(given.extraArgs?.worktree, 'tree');
    assert.equal(
      attachedOptions({ name: 'ae/t-abc/2', brief: 'b', cwd: '/r', config: { worktree: true } }, process.env).extraArgs?.worktree,
      'ae-t-abc-2',
      'a worktree the task did not name is named after the session',
    );
    assert.deepEqual(
      given.settings,
      { env: {}, autoMemoryEnabled: false, autoCompactWindow: 200_000 },
      "the task's settings, on the SDK's own option, auto-memory off and the window in them",
    );
    assert.deepEqual(given.plugins, [{ type: 'local', path: path.resolve(CWD, 'plug') }]);
  });
  s.test('the closing statement schema is handed on as given, and the environment is a job’s with the task’s under it', () => {
    assert.equal(given.outputFormat?.type, 'json_schema');
    assert.equal(given.outputFormat?.schema, SCHEMA, 'the same object, unread');
    assert.equal(given.env?.MINE, '1');
    for (const [k, v] of Object.entries(CLAUDE_JOB_ENV)) assert.equal(given.env?.[k], v);
    assert.equal(
      given.env?.CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR,
      '1',
      'an action auto mode could not check is refused, and the session goes on',
    );
  });
  s.test('the session’s servers are the SDK’s own option, the task’s alone, in a checkout whose file declares others', () => {
    assert.deepEqual(
      given.mcpServers,
      { both: { command: 'ours' }, mine: { command: 'my-server' } },
      'nothing of the checkout’s `.mcp.json` — on `mcpServers`, never a `--mcp-config` file',
    );
  });
  s.test('the servers’ fence is the SDK’s own option, strict for every task', () => {
    assert.equal(given.strictMcpConfig, true, 'a job and a held session alike, on `strictMcpConfig`');
  });
  s.test('an attached session is given Claude Code’s own system prompt, the agent’s appended to it', () => {
    assert.deepEqual(
      given.systemPrompt,
      { type: 'preset', preset: 'claude_code', append: 'you are the agent' },
      'the preset, so Claude Code renders its own prompt, with the agent’s text appended to it — never the file’s path on a flag',
    );
  });
  s.test('the context window is a key of those same settings, and no flag of its own', () => {
    assert.equal(given.settings && typeof given.settings === 'object' && given.settings.autoCompactWindow, 200_000);
    assert.equal(given.extraArgs?.autocompact, undefined, 'the window is no longer spelled onto the command line');
  });
  s.test('extraArgs holds the flags the SDK has no option for, and nothing else', () => {
    assert.deepEqual(
      given.extraArgs,
      { 'mcp-debug': null, 'no-chrome': null, worktree: 'tree' },
      'the task’s own unmapped flag, and the two of 0.3.358: no Chrome and the worktree',
    );
  });
});

const ROWS: { name: string; check: () => void }[] = [
  {
    name: 'a task that closes its skills is given exactly those on `Options.skills`, and one that does not is left Claude Code’s own set',
    check: () => {
      const closed = attachedOptions({ ...RICH, config: { ...RICH.config, enabledSkills: ['plug:review', 'plug:ship'] } }, process.env);
      assert.deepEqual(closed.skills, ['plug:review', 'plug:ship']);
      assert.deepEqual(attachedOptions({ ...RICH, config: { ...RICH.config, enabledSkills: [] } }, process.env).skills, [], 'none at all');
      for (const open of [RICH, { ...RICH, config: { ...RICH.config, enabledSkills: 'default' as const } }]) {
        assert.equal(
          Object.hasOwn(attachedOptions(open, process.env), 'skills'),
          false,
          "left out, which is Claude Code's own set, never 'all'",
        );
      }
    },
  },
  {
    name: 'a closed tool list is given ToolSearch only where the session has a server, once, and no list is left no list',
    check: () => {
      const bare = scratch('ae-session-options-tools-');
      const unserved = { name: 'ae/t/1', brief: 'work', cwd: bare };
      assert.deepEqual(
        attachedOptions({ ...unserved, config: { tools: ['Read'] } }, process.env).tools,
        ['Read'],
        'no server: nothing to defer',
      );
      assert.deepEqual(
        attachedOptions({ ...RICH, config: { ...RICH.config, tools: ['ToolSearch', 'Read'] } }, process.env).tools,
        ['ToolSearch', 'Read'],
        'a list that names it already is left as it is',
      );
      const open = attachedOptions({ ...RICH, config: { ...RICH.config, tools: undefined } }, process.env);
      assert.equal(Object.hasOwn(open, 'tools'), false, "no list is Claude Code's own set, which has ToolSearch already");
      assert.deepEqual(
        attachedOptions({ ...RICH, config: { ...RICH.config, disallowedTools: ['ToolSearch'] } }, process.env).disallowedTools,
        ['ToolSearch', 'Edit(//ro/**)'],
        'a task that denies it keeps its deny, which wins over the list',
      );
    },
  },
  {
    name: 'a mount the task’s own rules rule is an added folder given neither the allow of a writable mount nor the deny of a read-only one',
    check: () => {
      const given = attachedOptions(
        {
          ...RICH,
          config: { ...RICH.config, mounts: [...(RICH.config?.mounts ?? []), { path: '/ws', readOnly: false, ruled: true }] },
        },
        process.env,
      );
      assert.deepEqual(given.additionalDirectories, ['/ro', '/rw', '/ws']);
      assert.equal(
        given.allowedTools?.some((rule) => rule.includes('//ws')),
        false,
      );
      assert.equal(
        given.disallowedTools?.some((rule) => rule.includes('//ws')),
        false,
      );
    },
  },
  {
    name: 'a mount that is the backend’s alone adds no folder, no allow and no deny',
    check: () => {
      const mounts = [
        { path: '/srv/a', readOnly: false, backendOnly: true as const },
        { path: '/srv/b', readOnly: true, backendOnly: true as const },
      ];
      assert.deepEqual(
        attachedOptions({ ...RICH, config: { ...RICH.config, mounts: [...(RICH.config?.mounts ?? []), ...mounts] } }, process.env),
        attachedOptions(RICH, process.env),
      );
      const alone = attachedOptions({ name: 'ae/t/1', brief: 'work', cwd: CWD, config: { mounts } }, process.env);
      assert.equal(Object.hasOwn(alone, 'additionalDirectories'), false);
    },
  },
  {
    name: 'a remote server named in `mcpTokenFiles` is handed a `headersHelper` and no `Authorization`, one not named is handed as before',
    check: () => {
      const bare = scratch('ae-session-options-token-');
      const mcp = {
        github: { type: 'http' as const, url: 'https://api.githubcopilot.com/mcp/', headers: { 'X-MCP-Readonly': 'false' } },
        other: { type: 'http' as const, url: 'https://other.example/mcp' },
      };
      const given = attachedOptions(
        {
          name: 'ae/t/1',
          brief: 'work',
          cwd: bare,
          config: { mcp },
          mcpTokenFiles: { github: '/store/github.json' },
        },
        process.env,
      );
      assert.deepEqual(given.mcpServers, {
        github: { ...mcp.github, headersHelper: `'${process.execPath}' '${MCP_HEADERS_BIN}' '/store/github.json'` },
        other: mcp.other,
      });
      assert.equal(JSON.stringify(given.mcpServers).includes('Authorization'), false);
      assert.deepEqual(
        attachedOptions({ name: 'ae/t/1', brief: 'work', cwd: bare, config: { mcp } }, process.env).mcpServers,
        mcp,
        'no token file, no helper',
      );
    },
  },
  {
    name: 'a task with no server of its own is given no servers at all, and no file is written for it',
    check: () => {
      const bare = scratch('ae-session-options-bare-');
      const given = attachedOptions({ name: 'ae/t/1', brief: 'work', cwd: bare }, process.env);
      assert.equal(given.mcpServers, undefined, 'absent, not an empty map: there is nothing to name');
      assert.equal(given.strictMcpConfig, true, 'still strict: no server is loaded for it either way');
      assert.deepEqual(fs.readdirSync(bare), [], 'and the options write no file: the servers are a value now');
    },
  },
  {
    name: 'a session in a folder handed to it is told to keep its transcripts past any use, over the task’s own word, and one in the user’s own folder is told nothing',
    check: () => {
      const claude = { settings: JSON.stringify({ cleanupPeriodDays: 3 }) };
      const handed = scratch('ae-session-options-handed-');
      const linked = path.join(handed, 'link');
      fs.symlinkSync(claudeFolderOf(undefined), linked);
      const daysOf = (harnessFolder?: string, sessionFolder?: string) => {
        const { settings } = attachedOptions(
          {
            ...RICH,
            config: { claude, ...(harnessFolder ? { harnessFolder } : {}) },
            ...(sessionFolder ? { sessionFolder } : {}),
          },
          process.env,
        );
        assert.ok(settings && typeof settings === 'object');
        return settings.cleanupPeriodDays;
      };
      assert.deepEqual([daysOf(handed), daysOf(undefined, handed)], [36_500, 36_500]);
      assert.deepEqual([daysOf(), daysOf(claudeFolderOf(undefined)), daysOf(linked)], [3, 3, 3], 'by its real path too');
    },
  },
  {
    name: 'a task with systemPromptFile is given that file’s text in place of Claude Code’s prompt',
    check: () =>
      assert.equal(
        attachedOptions(withClaude({ systemPromptFile: REPLACE }), process.env).systemPrompt,
        'you are nobody Claude Code knows',
        'the text alone replaces the preset, as `--system-prompt-file` replaced Claude Code’s prompt',
      ),
  },
  {
    name: 'a task naming no prompt file still asks for the bare preset: the SDK sends an empty system prompt when it is unasked',
    check: () => assert.deepEqual(attachedOptions(withClaude({}), process.env).systemPrompt, { type: 'preset', preset: 'claude_code' }),
  },
  {
    name: 'an appended prompt file named relatively is read from the session’s own cwd, as Claude Code read the flag’s path',
    check: () =>
      assert.deepEqual(
        attachedOptions(withClaude({ appendSystemPromptFile: 'beside.md' }), process.env).systemPrompt,
        { type: 'preset', preset: 'claude_code', append: 'you are the agent beside the work' },
        'the file in the task’s cwd, never one beside whatever process the engine runs in',
      ),
  },
  {
    name: 'and the same for the prompt that replaces Claude Code’s own',
    check: () =>
      assert.equal(
        attachedOptions(withClaude({ systemPromptFile: 'beside.md' }), process.env).systemPrompt,
        'you are the agent beside the work',
      ),
  },
  {
    name: 'REFUSED: a task giving both prompt files, naming both keys',
    check: () =>
      assert.throws(() => attachedOptions(withClaude({ appendSystemPromptFile: APPEND, systemPromptFile: REPLACE }), process.env)),
  },
  {
    name: 'REFUSED: a prompt file that cannot be read, naming the key and the path',
    check: () => {
      const absent = path.join(CWD, 'not-there.md');
      assert.throws(() => attachedOptions(withClaude({ appendSystemPromptFile: absent }), process.env));
    },
  },
  {
    name: 'a task whose settings are a file’s path keeps the window as a flag: the runtime rewrites no settings file',
    check: () => {
      const given = attachedOptions(withClaude({ settings: '/a/settings.json', appendSystemPromptFile: APPEND }), process.env);
      assert.equal(given.settings, '/a/settings.json', 'the path as given, as `auto-memory.test.ts` holds for the settings themselves');
      assert.equal(given.extraArgs?.autocompact, '200000', 'and the window on the one flag left that reaches it');
    },
  },
  {
    name: "a task's settings holding autoMode reach the SDK's settings whole, in order, and one that says none gives no such key",
    check: () => {
      const autoMode = { allow: ['$defaults', 'Running the tests is routine'], environment: ['$defaults', 'A sandbox'] };
      const given = attachedOptions(withClaude({ settings: JSON.stringify({ autoMode }), appendSystemPromptFile: APPEND }), process.env);
      assert.ok(given.settings && typeof given.settings === 'object');
      assert.deepEqual(given.settings.autoMode, autoMode);
      const none = attachedOptions(withClaude({ settings: '{}', appendSystemPromptFile: APPEND }), process.env);
      assert.ok(none.settings && typeof none.settings === 'object');
      assert.equal('autoMode' in none.settings, false);
    },
  },
  {
    name: "a task's settings holding attribution (a factory's harness setting) reach the SDK's settings unchanged, beside auto-memory off",
    check: () => {
      const attribution = { commit: '', pr: '' };
      const given = attachedOptions(withClaude({ settings: JSON.stringify({ attribution }), appendSystemPromptFile: APPEND }), process.env);
      assert.ok(given.settings && typeof given.settings === 'object');
      assert.deepEqual([given.settings.attribution, given.settings.autoMemoryEnabled], [attribution, false]);
    },
  },
  {
    name: "Code Mode asked in config.claude is the settings' env, never a flag or the process environment, and a closed tools list gains REPL",
    check: () => {
      const given = attachedOptions(
        {
          ...RICH,
          config: { tools: ['Read'], claude: { codeMode: true, settings: JSON.stringify({ env: { KEPT: '1' } }) } },
        },
        process.env,
      );
      assert.ok(given.settings && typeof given.settings === 'object');
      assert.deepEqual(given.settings.env, { KEPT: '1', CLAUDE_CODE_EXPERIMENTAL_CODE_MODE: '1' });
      assert.ok(Array.isArray(given.tools) && given.tools.includes('REPL'));
      assert.equal('code-mode' in (given.extraArgs ?? {}), false);
      assert.equal(given.env?.CLAUDE_CODE_EXPERIMENTAL_CODE_MODE, undefined);
    },
  },
  {
    name: "a variable of config.claude.env, one the runtime has never heard of, is the settings' env, and Code Mode's lies over it",
    check: () => {
      const given = attachedOptions(
        {
          ...RICH,
          config: { claude: { env: { SOME_HARNESS_SWITCH: '1' }, codeMode: true, settings: JSON.stringify({ env: { KEPT: '1' } }) } },
        },
        process.env,
      );
      assert.ok(given.settings && typeof given.settings === 'object');
      assert.deepEqual(given.settings.env, { KEPT: '1', SOME_HARNESS_SWITCH: '1', CLAUDE_CODE_EXPERIMENTAL_CODE_MODE: '1' });
      assert.equal('env' in (given.extraArgs ?? {}), false);
      assert.equal(given.env?.SOME_HARNESS_SWITCH, undefined);
    },
  },
  {
    name: 'a task that does not ask for Code Mode carries nothing of it',
    check: () => {
      const given = attachedOptions({ ...RICH, config: { tools: ['Read'], claude: { appendSystemPromptFile: APPEND } } }, process.env);
      assert.ok(given.settings && typeof given.settings === 'object');
      assert.equal('env' in given.settings, false);
      assert.equal(Array.isArray(given.tools) && given.tools.includes('REPL'), false);
    },
  },
  {
    name: 'REFUSED: a flag of config.claude given twice, naming the flag',
    check: () => assert.throws(() => attachedOptions({ ...RICH, config: { claude: { mcpDebug: ['a', 'b'] } } }, process.env)),
  },
];

describe('attachedOptions: a bare task, the prompt files and the refusals of what the options cannot carry', () => {
  for (const row of ROWS) test(row.name, row.check);
});

describe("attachedOptions: a task's harness folder is the session's config folder, its credentials staying in the engine's store", () => {
  const FOLDER = '/store/factories/f/harness/claude';
  const spawn = (config: SpawnRequest['config']) =>
    ({
      name: 'ae/t/folder',
      brief: 'work',
      cwd: CWD,
      ...(config ? { config } : {}),
    }) satisfies SpawnRequest;

  test("a task with a folder gets both variables, the second the engine's own folder", () => {
    const before = process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR;
    process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR = '/engine/store';
    try {
      const env = attachedOptions(spawn({ harnessFolder: FOLDER }), process.env).env;
      assert.equal(env?.CLAUDE_CONFIG_DIR, FOLDER);
      assert.equal(env?.CLAUDE_SECURESTORAGE_CONFIG_DIR, '/engine/store');
    } finally {
      if (before === undefined) delete process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR;
      else process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR = before;
    }
  });
  test("a task with none is given the engine's own environment and no variable of the runtime's", () => {
    const given = attachedOptions(spawn(undefined), process.env).env ?? {};
    assert.equal(given.CLAUDE_CONFIG_DIR, process.env.CLAUDE_CONFIG_DIR);
    assert.equal(given.CLAUDE_SECURESTORAGE_CONFIG_DIR, process.env.CLAUDE_SECURESTORAGE_CONFIG_DIR);
  });
});

test("a spawn's secret environment is in the session's environment, and in no settings or flag", () => {
  const options = attachedOptions({ ...RICH, secretEnv: { SECRET_VARIABLE: 'the-secret-value' } }, process.env);
  assert.equal(options.env?.SECRET_VARIABLE, 'the-secret-value');
  const rest = { ...options, env: undefined };
  assert.equal(JSON.stringify(rest).includes('the-secret-value'), false);
});
