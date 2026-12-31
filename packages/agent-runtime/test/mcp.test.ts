/**
 * MCP servers, at shipped defaults: what a session is given — its task's `mcp` — and, the point, what it is not.
 *
 * Spawned with no MCP settings, a Claude Code session loads every server the operator has: user scope (`~/.claude.json`) and
 * their claude.ai connectors — mail, calendar, drive — beside the checkout's `.mcp.json`, none of which a task's session reads. Every
 * Claude Code session runs on the Agent SDK, so its servers are a value (`Options.mcpServers`, strict, Chrome left off), read here off the
 * options its own process builds (`attachedOptions`); a `HarnessSpec` handed a config file is given one written owner-only under the
 * engine's root, outside the workspace.
 *
 * Codex goes through the engine's own harness with a fake `codex` on PATH writing down the argv it was given, so what is checked
 * is what the engine really runs. The last table is of `mcpServerOf` alone: the bytes a recorded server is spelt in.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import type { McpServer, TaskSpec } from '../src/index.ts';
import { Engine } from '../src/index.ts';
import { attachedOptions } from '../src/harness/claude/session-options.ts';
import { detachedOps, type HarnessIO, type HarnessSpec } from '../src/harness/detached/detached.ts';
import { claudeJobSpec } from '../src/harness/claude/code.ts';
import { codex } from '../src/harness/codex/codex.ts';
import { codexMcpServerNames, codexMcpServers, mcpRefuses, mcpServerOf } from '../src/harness/mcp.ts';
import type { RemoteMcpServer } from '../src/harness/seam.ts';
import { scratch } from 'test-kit/scratch';
import { story, outlived } from 'test-kit/checkpoints';
import { builtEngine } from './engine.ts';
import { until, WAITED, type Waiter } from '../src/waits/index.ts';

const tmp = (label: string) => scratch(`ae-mcp-${label}-`);

/**
 * A fake `claude` and `codex`: each writes its argv, one line per argument, to `<bin>/<name>.argv` — written, then moved, so
 * no reader sees half. The `codex` answers `login status`, which the harness asks before a spawn, signed in and writing nothing.
 */
const fakeBin = () => {
  const bin = tmp('bin');
  for (const name of ['claude', 'codex']) {
    const out = path.join(bin, `${name}.argv`);
    const signedIn = name === 'codex' ? `if [ "$1" = login ]; then exit 0; fi\n` : '';
    fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${signedIn}printf '%s\\n' "$@" > '${out}.tmp' && mv '${out}.tmp' '${out}'\n`, {
      mode: 0o755,
    });
  }
  return bin;
};

const onPath = async <T>(bin: string, f: () => Promise<T>) => {
  const prev = process.env.PATH;
  process.env.PATH = `${bin}:${prev}`;
  try {
    return await f();
  } finally {
    process.env.PATH = prev;
  }
};

const argvIn = (file: string) => fs.readFileSync(file, 'utf8').replace(/\n$/, '').split('\n');

/**
 * File one task at shipped defaults, run one tick, and return the argv its harness was given — none
 * when the spawn was refused before anything ran. Codex reads its config from `codexHome`, an empty
 * one unless a test gives one, so no case depends on the servers this machine's own Codex has. A detached harness is run by
 * its worker a moment after the tick returns, so its argv is waited for in `t`'s test, unless the spawn was refused at the tick
 * and wrote none.
 */
const spawnAtDefaults = (t: Waiter, task: Omit<TaskSpec, 'brief'>, codexHome = tmp('codex-home')) => {
  const bin = fakeBin();
  const prevHome = process.env.CODEX_HOME;
  process.env.CODEX_HOME = codexHome;
  return onPath(bin, async () => {
    const root = tmp('root');
    const engine = builtEngine(Engine.layer({ root }));
    const id = await Effect.runPromise(engine.file({ brief: 'the prompt', ...task }));
    await Effect.runPromise(engine.tick());
    const attempt = (await Effect.runPromise(engine.view(id))).state.attempts[0];
    const file = path.join(bin, `${task.harness === 'codex' ? 'codex' : 'claude'}.argv`);
    if (attempt?.reason !== 'unstartable') await until(t, () => fs.existsSync(file), `${file} written by the harness`, { everyMs: 50 });
    return { root, attempt, args: fs.existsSync(file) ? argvIn(file) : undefined };
  }).finally(() => {
    if (prevHome === undefined) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = prevHome;
  });
};

/** MCP configs the runners wrote under the engine's root. */
const configsUnder = (root: string) =>
  (fs.readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith('.mcp.json') || f.split(path.sep)[0] === 'mcp');

/**
 * A placeholder token, which `claude auth status` reads as signed in (`docs/harness.md`): a spawn passes the sign-in check on a machine
 * signed out as on one signed in.
 */
const SIGNED_IN_BY_PLACEHOLDER = { CLAUDE_CODE_OAUTH_TOKEN: 'a-placeholder-token' };

/**
 * The servers a job is given, and how, read off the options its own process builds from its spawn request (`attachedOptions`):
 * `servers` is `Options.mcpServers`, `strict` whether nothing else loads, and `chrome` whether the operator's Chrome is left on.
 * A job names no `--mcp-config` at all — there is no argv of ours on that road — so what it loads is read here and the files it
 * writes are read under the engine's root.
 */
const jobServers = (cwd: string, config: TaskSpec['config'] = {}) => {
  const given = attachedOptions({ name: 'ae/t/1', brief: 'the prompt', cwd, config }, process.env);
  return {
    servers: given.mcpServers,
    strict: given.strictMcpConfig === true,
    chrome: !Object.hasOwn(given.extraArgs ?? {}, 'no-chrome'),
  };
};

const MCP = {
  browser: { command: 'npx', args: ['-y', '@playwright/mcp'], env: { HEADLESS: '1' } },
  docs: { type: 'http', url: 'https://docs.example/mcp', headers: { Authorization: 'Bearer t' } },
} satisfies Record<string, McpServer>;

const TWO = { a: { command: 'a-server', args: ['${HOME}/x'], extra: { kept: true } }, b: { type: 'http', url: 'https://b.example/mcp' } };

const checkoutOf = (servers: object = TWO) => {
  const cwd = tmp('checkout');
  fs.writeFileSync(path.join(cwd, '.mcp.json'), JSON.stringify({ mcpServers: servers }));
  return cwd;
};

/**
 * A factory's recorded server, the one the card is built for: the hosted GitHub server with a toolset header and the Nemia Factory
 * App's client. Its headers are given out of order on purpose, so what `mcpServerOf` answers proves it fixes the order.
 */
const RECORDED: RemoteMcpServer = {
  type: 'http',
  url: 'https://api.githubcopilot.com/mcp/',
  headers: { 'X-MCP-Toolsets': 'actions,repos', 'X-MCP-Readonly': 'false' },
  oauth: { clientId: 'Iv23liQBfm9prqhvXkuY', callbackPort: 8791 },
};

describe("a task's MCP servers reach each runner strictly, the task's own and never the checkout's or the operator's", WAITED, () => {
  const outer = outlived();
  const s = story(test);
  s.test("no mcp and no .mcp.json: Claude Code is given no server, strict — none of the operator's servers", () => {
    const job = jobServers(tmp('bare'));
    assert.equal(job.servers, undefined, 'no server is given in their place');
    assert.ok(job.strict, 'strict, so user scope and claude.ai connectors stay unloaded');
    assert.equal(job.chrome, false, "nor the operator's Chrome, which no config names and strict leaves on");
  });
  s.test("a checkout's .mcp.json is given to no session, with a task's own mcp or without, and nothing lands in the checkout", () => {
    const cwd = checkoutOf();
    const bare = jobServers(cwd);
    assert.equal(bare.servers, undefined, "the checkout's servers are not given");
    assert.ok(bare.strict && !bare.chrome, 'strict, so Claude Code does not load the file by itself either');
    const own = jobServers(cwd, { mcp: MCP });
    assert.deepEqual(own.servers, MCP, "the task's alone");
    assert.ok(own.strict && !own.chrome, "a task's servers do not bring the operator's Chrome back");
    assert.deepEqual(fs.readdirSync(cwd), ['.mcp.json'], 'nothing landed in the checkout');
  });
  s.test('a checkout whose .mcp.json is not JSON stops no spawn, on Claude Code or on Codex', async () => {
    const cwd = tmp('broken');
    fs.writeFileSync(path.join(cwd, '.mcp.json'), '{"mcpServers": nope');
    const prepared = claudeJobSpec().prepare?.(
      { name: 'ae/t/1', brief: 'x', cwd, config: { env: SIGNED_IN_BY_PLACEHOLDER } },
      (name) => path.join(cwd, name),
      process.env,
    );
    assert.deepEqual(prepared, {}, 'nothing of the checkout is prepared');
    assert.equal(jobServers(cwd).servers, undefined);
    const codexRun = await spawnAtDefaults(outer, { cwd, harness: 'codex' });
    assert.ok(codexRun.args, 'codex was spawned');
  });
  s.test("codex is given a task's servers as one mcp_servers override, and a task without mcp is given none", async () => {
    const given = await spawnAtDefaults(outer, { cwd: tmp('bare'), harness: 'codex', config: { mcp: MCP } });
    assert.ok(given.args, 'codex was spawned');
    const at = given.args.findIndex((a) => a.startsWith('mcp_servers='));
    assert.equal(given.args[at - 1], '-c');
    assert.equal(
      given.args[at],
      'mcp_servers={"browser"={"command"="npx","args"=["-y","@playwright/mcp"],"env"={"HEADLESS"="1"}},"docs"={"url"="https://docs.example/mcp","transport"="http","http_headers"={"Authorization"="Bearer t"}}}',
    );
    assert.equal(given.args.includes('--strict-mcp-config'), false, "Claude Code's flag is not Codex's");

    const plain = await spawnAtDefaults(outer, { cwd: tmp('bare'), harness: 'codex' });
    assert.ok(plain.args, 'codex was spawned');
    assert.equal(
      plain.args.some((a) => a.startsWith('mcp_servers')),
      false,
      'no map, no override',
    );
  });
  s.test("codex in a checkout with a .mcp.json is handed the task's servers alone, and none for a task without mcp", async () => {
    const cwd = checkoutOf({ a: { command: 'a-server' } });
    const own = await spawnAtDefaults(outer, { cwd, harness: 'codex', config: { mcp: { mine: { command: 'x' } } } });
    assert.equal(
      own.args?.find((a) => a.startsWith('mcp_servers=')),
      'mcp_servers={"mine"={"command"="x"}}',
    );
    const none = await spawnAtDefaults(outer, { cwd, harness: 'codex' });
    assert.ok(none.args, 'codex was spawned');
    assert.equal(
      none.args.some((a) => a.startsWith('mcp_servers')),
      false,
    );
  });
});

/** A spawn of `task` refused before anything ran: no argv, an `unstartable` attempt, and the words it was refused in. */
const unstartable = async (t: Waiter, task: Omit<TaskSpec, 'brief'>, codexHome?: string) => {
  const { args, attempt } = await spawnAtDefaults(t, task, codexHome);
  assert.equal(args, undefined, 'the CLI never ran');
  assert.equal(attempt?.reason, 'unstartable');
  return attempt?.error;
};

/** A Codex home whose `config.toml` holds `toml`. */
const codexHomeWith = (toml: string) => {
  const home = tmp('codex-home');
  fs.writeFileSync(path.join(home, 'config.toml'), toml);
  return home;
};

const OPERATOR = [
  '[mcp_servers.browser]',
  'url = "https://operator.example/mcp"',
  '',
  '[mcp_servers.docs]',
  'command = "operator-docs"',
  '',
  '[mcp_servers.docs.env]',
  'SECRET = "operator"',
  '',
].join('\n');

/** `mcpRefuses` of one server named `github`. */
const refusesOne = (server: unknown) => mcpRefuses({ github: server });
const REMOTE = { type: 'http', url: 'https://e.example/mcp' } as const;

type Refusal = { name: string; refused: (t: Waiter) => Promise<string | undefined> | string | undefined; names: readonly string[] };

const REFUSALS: readonly Refusal[] = [
  {
    name: "codex: a task's server named like one in the operator's Codex config — Codex would merge the two",
    refused: (t) => unstartable(t, { cwd: tmp('bare'), harness: 'codex', config: { mcp: MCP } }, codexHomeWith(OPERATOR)),
    names: ['`mcp.browser`, `mcp.docs`', 'config.toml already has a server by that name', "Give the task's server another name"],
  },
  {
    name: 'mcpRefuses: secretEnv that is no map of names',
    refused: () => refusesOne({ command: 'x', secretEnv: ['TOKEN'] }),
    names: ['secretEnv'],
  },
  {
    name: 'mcpRefuses: a variable of secretEnv that is no name',
    refused: () => refusesOne({ command: 'x', secretEnv: { 'A-B': 'a-secret' } }),
    names: ['secretEnv'],
  },
  {
    name: 'mcpRefuses: a variable of secretEnv that names no secret',
    refused: () => refusesOne({ command: 'x', secretEnv: { TOKEN: '' } }),
    names: ['secretEnv'],
  },
  {
    name: 'mcpRefuses: a variable given both as text and from a secret',
    refused: () => refusesOne({ command: 'x', env: { TOKEN: 'plain' }, secretEnv: { TOKEN: 'a-secret' } }),
    names: ['TOKEN'],
  },
  {
    name: 'mcpRefuses: secretHeaders that is no map of names',
    refused: () => refusesOne({ ...REMOTE, secretHeaders: ['Authorization'] }),
    names: ['secretHeaders'],
  },
  {
    name: 'mcpRefuses: a header of secretHeaders that names no secret',
    refused: () => refusesOne({ ...REMOTE, secretHeaders: { Authorization: '' } }),
    names: ['secretHeaders.Authorization'],
  },
  {
    name: 'mcpRefuses: a header given both as text and from a secret, whatever its case',
    refused: () => refusesOne({ ...REMOTE, headers: { 'x-team': 'plain' }, secretHeaders: { 'X-Team': 'a-secret' } }),
    names: ['x-team'],
  },
  {
    name: 'mcpRefuses: oauth that names no client',
    refused: () => refusesOne({ ...REMOTE, oauth: { callbackPort: 8791 } }),
    names: ['names no client', 'Set `clientId`'],
  },
  {
    name: 'mcpRefuses: an empty client id names none',
    refused: () => refusesOne({ ...REMOTE, oauth: { clientId: '' } }),
    names: ['names no client'],
  },
  {
    name: 'mcpRefuses: a callbackPort that is no number',
    refused: () => refusesOne({ ...REMOTE, oauth: { clientId: 'c', callbackPort: '8791' } }),
    names: ['callbackPort` is not a port', 'from 1 to 65535'],
  },
  {
    name: 'mcpRefuses: a callbackPort of 0',
    refused: () => refusesOne({ ...REMOTE, oauth: { clientId: 'c', callbackPort: 0 } }),
    names: ['is not a port'],
  },
  {
    name: 'mcpRefuses: a callbackPort past 65535',
    refused: () => refusesOne({ ...REMOTE, oauth: { clientId: 'c', callbackPort: 65536 } }),
    names: ['is not a port'],
  },
  {
    name: 'mcpRefuses: oauth that is no object',
    refused: () => refusesOne({ ...REMOTE, oauth: 'Iv23li' }),
    names: ['is not an OAuth client', 'Give it as'],
  },
  {
    name: 'mcpRefuses: a secret, by name — Claude Code reads one from its own store alone',
    refused: () => refusesOne({ ...REMOTE, oauth: { clientId: 'c', clientSecret: 's' } }),
    names: ['has `clientSecret`', 'no secret'],
  },
  {
    name: 'mcpRefuses: a local server takes no oauth — said in its own words, not as a stray',
    refused: () => refusesOne({ command: 'npx', oauth: { clientId: 'c' } }),
    names: ['has a `command` and `oauth`', 'signs in to nothing'],
  },
];

/** What is not refused beside them: each a spawn that starts, or a server accepted. */
const TAKEN: readonly { name: string; taken: (t: Waiter) => Promise<boolean> | boolean }[] = [
  {
    name: "codex: a name the operator's config does not use is given to codex",
    taken: async (t) =>
      (
        await spawnAtDefaults(
          t,
          { cwd: tmp('bare'), harness: 'codex', config: { mcp: { mine: { command: 'x' } } } },
          codexHomeWith(OPERATOR),
        )
      ).args?.some((a) => a.startsWith('mcp_servers={"mine"')) === true,
  },
  { name: 'mcpRefuses: a recorded server is accepted, its oauth no stray', taken: () => refusesOne(RECORDED) === undefined },
  { name: 'mcpRefuses: a clientId alone is enough', taken: () => refusesOne({ ...REMOTE, oauth: { clientId: 'c' } }) === undefined },
];

describe('MCP refusals: a server a session cannot be given is refused before anything runs, naming the fix', WAITED, () => {
  for (const row of REFUSALS)
    test(row.name, async (sub) => {
      const refused = await row.refused(sub);
      assert.notEqual(refused, undefined, 'refused');
      for (const name of row.names) assert.ok(refused?.includes(name), `${name} in: ${refused}`);
    });
  for (const row of TAKEN)
    test(row.name, async (sub) => {
      assert.equal(await row.taken(sub), true);
    });
});

describe("a spec's config file: the task's servers written owner-only outside the workspace, by an absolute path, and cleared when none", () => {
  let given!: HarnessIO | undefined;
  let spy!: HarnessSpec;
  beforeAll(() => {
    spy = {
      name: 'sh',
      can: [],
      command: (_r, io) => {
        given = io;
        return { cmd: 'sh', args: ['-c', 'exit 0'] };
      },
    };
  });
  test("written with the task's servers alone, owner-only, outside the workspace; cleared on a spawn without", async () => {
    const root = tmp('root');
    const cwd = checkoutOf();
    const detached = detachedOps(spy, root);
    const own = { mine: { command: 'x' } };
    await Effect.runPromise(detached.spawn({ name: 'ae/t/2', brief: 'x', cwd, config: { mcp: own } }));
    const written = given?.mcpConfigFile;
    assert.ok(written && fs.existsSync(written), 'written the first time');
    assert.deepEqual(JSON.parse(fs.readFileSync(written, 'utf8')), { mcpServers: own }, "the task's, none of the checkout's");
    assert.ok(path.relative(cwd, written).startsWith('..'), 'written outside the workspace');
    assert.equal(fs.statSync(written).mode & 0o077, 0, 'readable by its owner only — an env or a header may be a secret');
    assert.deepEqual(configsUnder(root).length, 1, 'one config, under the engine’s root');
    await Effect.runPromise(detached.spawn({ name: 'ae/t/2', brief: 'x', cwd }));
    assert.equal(given?.mcpConfigFile, undefined);
    assert.equal(fs.existsSync(written), false, 'cleared: no servers it was not given');
  });
  test('a relative root still names the config by an absolute path — a harness resolves the flag inside the cwd', async () => {
    const was = process.cwd();
    process.chdir(tmp('parent'));
    try {
      const here = process.cwd();
      fs.mkdirSync('repo');
      await Effect.runPromise(
        detachedOps(spy, 'board').spawn({ name: 'ae/t/1', brief: 'x', cwd: 'repo', config: { mcp: { a: { command: 'x' } } } }),
      );
      const written = given?.mcpConfigFile;
      assert.ok(written && path.isAbsolute(written), `absolute: ${written}`);
      assert.ok(written.startsWith(path.join(here, 'board') + path.sep), `under the root: ${written}`);
      assert.ok(fs.existsSync(path.resolve(here, 'repo', written)), `${written} is found from inside repo`);
    } finally {
      process.chdir(was);
    }
  });
});

describe("Codex's MCP config: a task's servers written as one TOML value, and the operator's server names read back", () => {
  test('codex quotes every name and value as TOML, and the override comes before `resume`', () => {
    const args = codex.command({
      name: 'ae/t/2',
      brief: 'the prompt',
      cwd: '/wt',
      resumeFrom: 'abc',
      config: { mcp: { 'a-b_c': { command: '/bin/x', args: ['say "hi"', 'back\\slash', 'two\nlines'], env: { 'K-1': 'v' } } } },
    }).args;
    const at = args.findIndex((a) => a.startsWith('mcp_servers='));
    assert.equal(args[at - 1], '-c');
    assert.equal(
      args[at],
      'mcp_servers={"a-b_c"={"command"="/bin/x","args"=["say \\"hi\\"","back\\\\slash","two\\nlines"],"env"={"K-1"="v"}}}',
      'one value, names quoted: Codex splits a dotted `-c` key on every dot, quotes or none, and `codex mcp get --json` reads this back as exactly these arguments',
    );
    assert.ok(at < args.indexOf('resume'), 'before resume, which rejects flags after its id');
    assert.equal(args.at(-1), 'the prompt');
  });
  test("codexMcpServers writes a remote server's transport, and writes no oauth table even when the record has one", () => {
    const toml = codexMcpServers({ github: RECORDED });
    assert.equal(
      toml,
      '{"github"={"url"="https://api.githubcopilot.com/mcp/","transport"="http","http_headers"={"X-MCP-Toolsets"="actions,repos","X-MCP-Readonly"="false"}}}',
      'a url with no transport is the half-formed entry mcpRefuses exists to prevent: Codex names the transport itself',
    );
    assert.equal(toml.includes('oauth'), false, 'nothing of Codex is measured, so no oauth table is guessed into its config');
    assert.equal(toml.includes('Iv23li'), false, 'and the client id reaches it nowhere');
    assert.equal(
      codexMcpServers({ sse: { type: 'sse', url: 'https://e.example/sse' } }),
      '{"sse"={"url"="https://e.example/sse","transport"="sse"}}',
      'sse says sse',
    );
  });
  test('the MCP server names a Codex config gives are read the way codex mcp add writes them, and only those', () => {
    const toml = [
      '[mcp_servers.probe]',
      'command = "echo"',
      '',
      '[mcp_servers.probe.env]',
      'K = "v"',
      '',
      '[mcp_servers."quoted-name"]',
      'url = "https://e.example/mcp"',
      '',
      '[projects."/r"]',
      'trust_level = "trusted"',
      '[mcp_servers_extra.nope]',
      'x = 1',
    ].join('\n');
    assert.deepEqual([...codexMcpServerNames(toml)].sort(), ['probe', 'quoted-name']);
  });
});

describe('mcpServerOf: a recorded server spelt by one producer', () => {
  const BYTES: readonly { name: string; server: McpServer; spelt: string }[] = [
    {
      name: 'a recorded server in one fixed key order, headers sorted — the bytes a sign-in is filed under',
      server: RECORDED,
      spelt:
        '{"type":"http","url":"https://api.githubcopilot.com/mcp/","headers":{"X-MCP-Readonly":"false","X-MCP-Toolsets":"actions,repos"},"oauth":{"clientId":"Iv23liQBfm9prqhvXkuY","callbackPort":8791}}',
    },
    {
      name: 'a server with neither headers nor oauth carries neither key — an empty map would be other bytes',
      server: { type: 'http', url: 'https://api.githubcopilot.com/mcp/' },
      spelt: '{"type":"http","url":"https://api.githubcopilot.com/mcp/"}',
    },
    {
      name: 'a callbackPort left out is left out, not written as undefined',
      server: { ...RECORDED, oauth: { clientId: 'Iv23liQBfm9prqhvXkuY' } },
      spelt:
        '{"type":"http","url":"https://api.githubcopilot.com/mcp/","headers":{"X-MCP-Readonly":"false","X-MCP-Toolsets":"actions,repos"},"oauth":{"clientId":"Iv23liQBfm9prqhvXkuY"}}',
    },
    {
      name: "the record's own header order is no part of the identity: a person who reorders two headers keeps their sign-in",
      server: { ...RECORDED, headers: { 'X-MCP-Readonly': 'false', 'X-MCP-Toolsets': 'actions,repos' } },
      spelt: JSON.stringify(mcpServerOf(RECORDED)),
    },
    {
      name: 'a local server is its type, command, args and env, in that order however it is given',
      server: { env: { LOG: 'debug' }, args: ['--out', '/x'], command: '/bin/server', type: 'stdio' },
      spelt: '{"type":"stdio","command":"/bin/server","args":["--out","/x"],"env":{"LOG":"debug"}}',
    },
    {
      name: 'a local server with no argument and no environment is its command alone',
      server: { command: '/bin/server' },
      spelt: '{"type":"stdio","command":"/bin/server"}',
    },
  ];
  for (const row of BYTES)
    test(`mcpServerOf: ${row.name}`, () => {
      assert.equal(JSON.stringify(mcpServerOf(row.server)), row.spelt);
    });
  test('the session is handed the bytes the one producer spells, which a sign-in is filed under', () => {
    const github = mcpServerOf(RECORDED);
    assert.equal(JSON.stringify(jobServers(tmp('one-producer'), { mcp: { github } }).servers), JSON.stringify({ github }));
  });
});
