/**
 * The harness folder as Claude Code reads it (`folder.ts`): the environment a folder gives a session, where the engine's credentials stay,
 * the variable that names a session's temp folder to it, and the needs-auth entries a folder forgets.
 */
import { afterEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { claudeTranscriptCarried } from './transcript.ts';
import type { ClaudeFlags } from './vocabulary.ts';
import { claudeCredentialsHome, claudeFolderEnv, claudeFolderOf, claudeReads, claudeTempEnv, forgetHeldNeedsAuth } from './folder.ts';

const KEYS = ['CLAUDE_CONFIG_DIR', 'CLAUDE_SECURESTORAGE_CONFIG_DIR'] as const;
const before = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

/** The two variables set to `values` for one body, each put back after. */
const withEnv = (values: Partial<Record<(typeof KEYS)[number], string>>, body: () => void) => {
  for (const key of KEYS) {
    const value = values[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  body();
};

afterEach(() => {
  for (const key of KEYS) {
    const value = before[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('claudeTempEnv: Claude Code is told of the temp folder its wall gave it', () => {
  const named = { CLAUDE_CODE_TMPDIR: '/its/own' };
  for (const [name, folder, task, expected] of [
    ['a session given no folder is told of none', undefined, {}, {}],
    ['a session given one is told of it', '/wall/temp', { config: { env: { OTHER: 'x' } } }, { CLAUDE_CODE_TMPDIR: '/wall/temp' }],
    ['a task that names its own in `env` keeps it', '/wall/temp', { config: { env: named } }, {}],
    ['a task that names its own in `secretEnv` keeps it', '/wall/temp', { secretEnv: named }, {}],
  ] as const)
    test(name, () => assert.deepEqual(claudeTempEnv(folder, task), expected));
});

describe('claudeReads: what a task has Claude Code read is said, for a wall to give it back', () => {
  const reads = (claude?: ClaudeFlags) => claudeReads({ cwd: '/work', config: claude === undefined ? {} : { claude } });
  test("the agent's prompt, in either form, its plugins and a settings file, each against the session's folder", () => {
    assert.deepEqual(reads({ appendSystemPromptFile: '/a/prompt.md', pluginDir: ['/a/one', 'two'], settings: 'set.json' }), [
      '/a/prompt.md',
      '/a/one',
      '/work/two',
      '/work/set.json',
    ]);
    assert.deepEqual(reads({ systemPromptFile: '/a/prompt.md' }), ['/a/prompt.md']);
  });
  test('settings given as JSON are no file, and a task that names nothing reads nothing', () => {
    assert.deepEqual(reads({ settings: '{"outputStyle":"plain"}' }), []);
    assert.deepEqual(reads(), []);
    assert.deepEqual(claudeReads({ cwd: '/work' }), []);
  });
});

describe("claudeFolderEnv: a task with a folder runs under it and keeps the engine's credentials", () => {
  test("no folder gives no variable, and the engine's own folder is its config folder", () => {
    withEnv({ CLAUDE_CONFIG_DIR: '/engine/claude' }, () => {
      assert.deepEqual(claudeFolderEnv(undefined), {});
      assert.equal(claudeFolderOf(undefined), '/engine/claude');
      assert.equal(claudeFolderOf('/store/f/harness/claude'), '/store/f/harness/claude');
    });
  });
  test('a walled session is pointed at the folder of its own copy', () => {
    withEnv({ CLAUDE_CONFIG_DIR: '/engine/claude', CLAUDE_SECURESTORAGE_CONFIG_DIR: '/engine/store' }, () => {
      assert.equal(claudeFolderEnv('/f', '/root/claude-login')['CLAUDE_SECURESTORAGE_CONFIG_DIR'], '/root/claude-login');
    });
  });
  test("a folder sets CLAUDE_CONFIG_DIR to it and the credentials' store to the engine's own, in the order the daemon's variables name it", () => {
    withEnv({ CLAUDE_CONFIG_DIR: '/engine/claude', CLAUDE_SECURESTORAGE_CONFIG_DIR: '/engine/store' }, () => {
      assert.deepEqual(claudeFolderEnv('/store/f/harness/claude'), {
        CLAUDE_CONFIG_DIR: '/store/f/harness/claude',
        CLAUDE_SECURESTORAGE_CONFIG_DIR: '/engine/store',
      });
    });
    withEnv({ CLAUDE_CONFIG_DIR: '/engine/claude' }, () => {
      assert.equal(claudeCredentialsHome(), '/engine/claude');
      assert.equal(claudeFolderEnv('/f')['CLAUDE_SECURESTORAGE_CONFIG_DIR'], '/engine/claude');
    });
    withEnv({}, () => {
      assert.equal(claudeFolderEnv('/f')['CLAUDE_SECURESTORAGE_CONFIG_DIR'], '', 'empty names the default sign-in, and no path does');
      assert.equal(claudeCredentialsHome(), path.join(process.env.HOME ?? '', '.claude'));
    });
  });
});

describe('forgetHeldNeedsAuth: the entries of servers whose token is held, and no other', () => {
  const cacheOf = (folder: string) => path.join(folder, 'mcp-needs-auth-cache.json');
  const entry = { timestamp: 1 };

  test('removes only the named entries', () => {
    const folder = scratch('claude-folder-');
    fs.writeFileSync(cacheOf(folder), JSON.stringify({ github: entry, other: entry }));
    forgetHeldNeedsAuth(folder, ['github']);
    assert.deepEqual(JSON.parse(fs.readFileSync(cacheOf(folder), 'utf8')), { other: entry });
  });
  test('a folder with no cache is left with none, and a name with no entry changes nothing', () => {
    const folder = scratch('claude-folder-');
    forgetHeldNeedsAuth(folder, ['github']);
    assert.equal(fs.existsSync(cacheOf(folder)), false);
    const text = JSON.stringify({ other: entry }, null, 4);
    fs.writeFileSync(cacheOf(folder), text);
    const at = fs.statSync(cacheOf(folder)).mtimeMs;
    forgetHeldNeedsAuth(folder, ['github']);
    assert.equal(fs.readFileSync(cacheOf(folder), 'utf8'), text);
    assert.equal(fs.statSync(cacheOf(folder)).mtimeMs, at);
  });
  test('a file that does not decode is left byte for byte', () => {
    const folder = scratch('claude-folder-');
    fs.writeFileSync(cacheOf(folder), '{"github": ');
    forgetHeldNeedsAuth(folder, ['github']);
    assert.equal(fs.readFileSync(cacheOf(folder), 'utf8'), '{"github": ');
  });
  test('no name given reads nothing', () => {
    forgetHeldNeedsAuth('/no/such/folder', []);
  });
});

describe('claudeTranscriptCarried: a session started before its task had a folder is found there, the folder it resumes under', () => {
  const carried = (body: (engine: string, folder: string) => void) => {
    const engine = scratch('ae-carried-engine-');
    const folder = scratch('ae-carried-folder-');
    withEnv({ CLAUDE_CONFIG_DIR: engine }, () => body(engine, folder));
  };
  const plant = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  test('its transcript and the folder beside it are copied to the same project of the task folder, once', () => {
    carried((engine, folder) => {
      plant(path.join(engine, 'projects', '-r', 'sess-1.jsonl'), 'engine words\n');
      plant(path.join(engine, 'projects', '-r', 'sess-1', 'subagents', 'a.jsonl'), 'beside\n');
      claudeTranscriptCarried(folder, 'sess-1');
      assert.equal(fs.readFileSync(path.join(folder, 'projects', '-r', 'sess-1.jsonl'), 'utf8'), 'engine words\n');
      assert.equal(fs.readFileSync(path.join(folder, 'projects', '-r', 'sess-1', 'subagents', 'a.jsonl'), 'utf8'), 'beside\n');
      plant(path.join(folder, 'projects', '-r', 'sess-1.jsonl'), 'task words\n');
      claudeTranscriptCarried(folder, 'sess-1');
      assert.equal(
        fs.readFileSync(path.join(folder, 'projects', '-r', 'sess-1.jsonl'), 'utf8'),
        'task words\n',
        'one already there is kept',
      );
    });
  });
  test('a task with no folder, and a session the engine does not hold, copy nothing', () => {
    carried((engine, folder) => {
      plant(path.join(engine, 'projects', '-r', 'sess-2.jsonl'), 'x\n');
      claudeTranscriptCarried(undefined, 'sess-2');
      claudeTranscriptCarried(folder, 'sess-3');
      assert.equal(fs.existsSync(path.join(folder, 'projects')), false);
    });
  });
});
