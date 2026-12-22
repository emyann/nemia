/**
 * The served world the stats review's scripts are driven in (`stats-review-cards.boundary.test.ts`,
 * `stats-review-groom.boundary.test.ts`): a scratch store served by
 * the api, `--no-tick`, with `nemia` first on the PATH as a factory has it, the client asking that api, and the factories the cards
 * are read in. Shared by both, so the world is set up one way.
 */
import type { TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { REPO } from 'test-kit/repo';
import { SERVING_VARIABLES, SESSION_VARIABLES } from '../src/config/config.store.ts';
import { BUILTIN_WORKFLOWS } from '../src/folder/folder.store.ts';
import { cardNames, cardText, runsNow } from 'agent-orchestrator/testing';

/** The shipped workflow's scripts, by file: what the review's checks run (`$WF_WORKFLOW_FILES/<script>.ts`). */
export const SCRIPTS = path.join(BUILTIN_WORKFLOWS, 'stats-review');

/**
 * The environment a store under `root` is served and typed in: a store, an engine and a home of its own, with the daemon's per-session and
 * serving variables and the collector's address left out, as a run's own check reads it.
 * @param root The scratch folder the store lives in.
 */
function storeEnv(root: string) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    WF_ROOT: allowBare(path.join(root, 'store')),
    AE_ROOT: path.join(root, 'engine'),
    HOME: path.join(root, 'home'),
    CLAUDE_CONFIG_DIR: path.join(root, 'claude'),
    WF_MAX_CONCURRENT: '2',
    WF_MAX_RUNS: '2',
  };
  for (const name of [...SESSION_VARIABLES, ...SERVING_VARIABLES, 'OTEL_EXPORTER_OTLP_ENDPOINT']) delete env[name];
  fs.mkdirSync(env.HOME!, { recursive: true });
  return env satisfies NodeJS.ProcessEnv;
}

/** The client's bin (`apps/cli`), the `nemia` a factory's steps type, and the api it asks (`apps/api`), from the repository's root. */
const CLIENT = path.join(REPO, 'apps', 'cli', 'bin', 'nemia.ts');
const API = path.join(REPO, 'apps', 'api');

/**
 * The store's credential put in place under `root` as the daemon puts it at its start, which an api served `--no-tick` does not: a token
 * of the owner's named `local`, kept as its record by its sha-256 digest under `person-tokens/`, and itself in `credential` (0600),
 * which the client presents on this machine with nothing typed.
 */
function credentialIn(root: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const dir = path.join(root, 'person-tokens');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const digest = crypto.createHash('sha256').update(token).digest('hex');
  fs.writeFileSync(
    path.join(dir, `${digest}.json`),
    `${JSON.stringify({ name: 'local', createdAt: new Date().toISOString(), user: 'owner', mintedBy: 'owner' })}\n`,
    {
      mode: 0o600,
    },
  );
  fs.writeFileSync(path.join(root, 'credential'), `${token}\n`, { mode: 0o600 });
}

/**
 * The api served on the store `env` names, `--no-tick` on a free port, its lease written where the client reads it (`daemon.json`) and
 * the store's credential put in place (`credentialIn`): its url, once it listens, and stopped as the test ends.
 */
async function served(t: TestContext, env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, ['src/main.ts', '--no-tick'], { cwd: API, env: { ...env, PORT: '0' } });
  let said = '';
  const ended = new Promise<void>((resolve) => child.on('close', () => resolve()));
  t.onTestFinished(async () => {
    child.kill();
    await ended;
  });
  const url = await new Promise<string>((resolve, reject) => {
    const look = () => {
      const m = /api listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(said);
      if (m?.[1]) resolve(m[1]);
    };
    child.stdout.on('data', (chunk) => ((said += chunk), look()));
    child.stderr.on('data', (chunk) => ((said += chunk), look()));
    void ended.then(() => reject(new Error(`the api ended before it listened:\n${said}`)));
  });
  fs.mkdirSync(env.WF_ROOT!, { recursive: true });
  fs.writeFileSync(path.join(env.WF_ROOT!, 'daemon.json'), JSON.stringify({ url }));
  credentialIn(env.WF_ROOT!);
}

/**
 * A scratch world: its store's environment, served by the api, with `nemia` first on the PATH as a factory has it — the client, which
 * files a card through the api under this machine's context, its daemon never started on demand. `nemia stats` answers the file
 * `NEMIA_STATS_FIXTURE` names where the test sets it, so a card is held to stats the test writes: its tallies only those of the key
 * `--tally` asks whole, and none where none is asked, as a bounded answer may leave any value out.
 */
export async function world(t: TestContext) {
  const at = scratch('nemia-stats-review-');
  const env = storeEnv(at);
  for (const name of ['NEMIA_CONTEXT', 'XDG_CONFIG_HOME']) delete env[name];
  env.NEMIA_DAEMON_START = 'off';
  const bin = path.join(at, 'bin');
  fs.mkdirSync(bin);
  const stats = path.join(bin, 'stats.mjs');
  fs.writeFileSync(
    stats,
    [
      "import fs from 'node:fs';",
      "const args = process.argv.slice(2), at = args.indexOf('--tally'), key = at < 0 ? undefined : args[at + 1];",
      "const answer = JSON.parse(fs.readFileSync(process.env.NEMIA_STATS_FIXTURE, 'utf8'));",
      "if (answer.all) answer.all.tallies = key === undefined ? [] : (answer.all.tallies ?? []).filter((t) => t.tally.startsWith(key + '='));",
      'process.stdout.write(JSON.stringify(answer));',
    ].join('\n'),
  );
  fs.writeFileSync(
    path.join(bin, 'nemia'),
    `#!/bin/sh\nif [ "$1" = stats ] && [ -n "$NEMIA_STATS_FIXTURE" ]; then exec ${JSON.stringify(process.execPath)} ${JSON.stringify(stats)} "$@"; fi\n` +
      `exec ${JSON.stringify(process.execPath)} ${JSON.stringify(CLIENT)} "$@"\n`,
    { mode: 0o755 },
  );
  env.PATH = `${bin}${path.delimiter}${env.PATH ?? ''}`;
  await served(t, env);
  for (const [factory, workflows] of Object.entries(FACTORIES)) {
    const repo = path.join(at, 'repos', factory);
    fs.mkdirSync(repo, { recursive: true });
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@nemia.invalid', 'commit', '-q', '--allow-empty', '-m', 'start'], {
      cwd: repo,
    });
    nemia(env, ['factory', 'add', factory, '--volume', `${repo}:rw`, '--no-trust']);
    attach(env, factory, workflows);
  }
  nemia(env, ['factory', 'add', BARE, '--no-trust']);
  return { env, root: env.WF_ROOT! } satisfies { env: NodeJS.ProcessEnv; root: string };
}

/** The factory with no repository: it lists the shipped review and no workflow of its own, and is on no template. */
export const BARE = 'bare';

/**
 * The factories with a repository the inbox holds cards of, each with the workflows it attaches beside the shipped review: acme is the
 * review's own, and mill another's.
 */
const FACTORIES: Readonly<Record<string, readonly string[]>> = { acme: ['build'], mill: ['intake'] };

/** `nemia` typed in the world `env`, as a person sets the factory up: refused, the test fails with what it said. */
function nemia(env: NodeJS.ProcessEnv, argv: readonly string[]) {
  const ran = spawnSync(process.execPath, [CLIENT, ...argv], { env, encoding: 'utf8', timeout: 120_000 });
  assert.equal(ran.status, 0, `nemia ${argv.join(' ')}: ${ran.stdout}${ran.stderr}`);
  return ran.stdout;
}

/** `nemia apply -f` of the object `object`, written to a file beside the store, in the namespace `namespace` where it names one. */
function applied(env: NodeJS.ProcessEnv, object: object, namespace?: string) {
  const file = path.join(env.WF_ROOT!, `apply-${crypto.randomUUID()}.json`);
  fs.writeFileSync(file, JSON.stringify(object));
  nemia(env, ['apply', '-f', file, ...(namespace === undefined ? [] : ['-n', namespace])]);
}

/** The workflows `workflows` added to the factory `factory`'s own, as a person edits its file: read whole, written whole at its version. */
function attach(env: NodeJS.ProcessEnv, factory: string, workflows: readonly string[]) {
  const served = JSON.parse(nemia(env, ['get', `factories/${factory}`, '-o', 'json'])) as {
    metadata: object;
    spec: { workflows?: string[] };
  };
  applied(env, {
    apiVersion: 'nemia/v1',
    kind: 'Factory',
    metadata: served.metadata,
    spec: { ...served.spec, workflows: [...(served.spec.workflows ?? []), ...workflows] },
  });
}

/**
 * The label settings of the factory `factory` set as a person edits its file, read whole and written whole.
 * @param env The world's environment.
 * @param factory The factory.
 * @param labels Its `requiredLabels` and `labelValues`, either left out.
 */
function labelSettings(
  env: NodeJS.ProcessEnv,
  factory: string,
  labels: { requiredLabels?: readonly string[]; labelValues?: Readonly<Record<string, readonly string[]>> },
) {
  const served = JSON.parse(nemia(env, ['get', `factories/${factory}`, '-o', 'json'])) as { metadata: object; spec: object };
  applied(env, { apiVersion: 'nemia/v1', kind: 'Factory', metadata: served.metadata, spec: { ...served.spec, ...labels } });
}

/** The inbox's cards in `root`, by file name, with their text. */
export const inbox = (root: string) =>
  Object.fromEntries(cardNames(root).map((name) => [`${name}.md`, cardText(root, name) ?? ''])) satisfies Record<string, string>;

/** `nemia <argv>` typed by a person in the world `env`: its exit and streams. */
export const typed = (env: NodeJS.ProcessEnv, argv: string[]) => {
  const ran = spawnSync(process.execPath, [CLIENT, ...argv], { env, encoding: 'utf8', timeout: 120_000 });
  return { code: ran.status, out: ran.stdout, err: ran.stderr };
};

/**
 * The served world (`world`) with a run of the shipped review started in the factory `factory` (acme, with its repository, by default;
 * `BARE` has none, so its run is one of folders), never ticked: the run's name, which the check is handed as `WF_RUN` and reads its
 * factory by. The factory's label settings are set first where `labels` gives them.
 */
export async function reviewRun(t: TestContext, over: { factory?: string; labels?: Parameters<typeof labelSettings>[2] } = {}) {
  const { env, root } = await world(t);
  const factory = over.factory ?? 'acme';
  if (over.labels !== undefined) labelSettings(env, factory, over.labels);
  nemia(env, ['start', 'Read the stats', '--workflows', 'stats-review', '--factory', factory]);
  const ids = runsNow(root).runs.ids();
  const wf = ids[0] ?? '';
  assert.equal(ids.length, 1, `one run is started: ${ids.join(' ')}`);
  return { env, root, wf };
}
