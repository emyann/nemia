/**
 * What the tests of a template share: its folder, the orchestrator's CLI spawned on a scratch store (`nemia`), a scratch copy of a
 * template (`copyOf`), and a template applied and rendered as a factory's tree (`rendered`): filed by `nemia factory add --template`, then
 * rendered by the factory controller of a `nemia up` stopped as soon as each tree is seeded, since only the daemon renders a tree.
 *
 * Every spawn runs on a scratch store and a scratch home (`WF_ROOT`, `AE_ROOT`, `HOME`), so nothing of the person's is read or written.
 * The orchestrator is reached by its CLI alone, resolved by its entry (`BIN`): this file and the client (`apps/cli/src/local.ts`) are
 * the two that may name it (`packages/agent-orchestrator/test/contract.test.ts`), and nothing here takes a path into the package.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { Effect } from 'effect';
import { readStatus, writeFactoryServers } from 'agent-orchestrator/testing';
import {
  builtinGitPlace,
  engine,
  FACTORY_ADD,
  FACTORY_UPGRADE,
  parseArgv,
  PlaceService,
  runWith,
  type Served,
  SERVING_VARIABLES,
  SESSION_VARIABLES,
  storeConfigLayer,
} from 'agent-orchestrator';

/** This workspace: the folder each template is a folder of. */
export const TEMPLATES = path.join(import.meta.dirname, '..');

/** The template this workspace ships. */
export const SDLC = path.join(TEMPLATES, 'sdlc');

/** The folder of the add-ons this workspace ships, each a folder of it. */
export const ADD_ONS = path.join(TEMPLATES, 'add-ons');

/**
 * The command `entry`, typed with `words` after its name, on the store `env` names, run on its handler as the api runs it, over the real
 * engine and the built-in git place: a verb the client holds, which the orchestrator's CLI serves no more. Its data, or refused as the
 * handler refuses it.
 */
export async function handled<A extends object>(env: NodeJS.ProcessEnv, entry: Served<A>, words: readonly string[]) {
  const args = parseArgv(entry.spec, [...words]);
  if (args === undefined) throw new Error(`nemia ${entry.name} was given too little: ${words.join(' ')}`);
  const program = Effect.provide(Effect.provide(entry.handler(args as never), PlaceService.layer(builtinGitPlace)), storeConfigLayer(env));
  return runWith(engine(env), program);
}

/** The orchestrator's CLI, `nemia`, at the entry its package exports for a spawn (`agent-orchestrator/bin`). */
const BIN = fileURLToPath(import.meta.resolve('agent-orchestrator/bin'));

/**
 * An environment on its own scratch store and home, with nothing of the test runner's: no telemetry, and none of the daemon's
 * per-session variables (`SESSION_VARIABLES`, the orchestrator's one list), which CI never sets and a step's session does, nor its
 * serving ones (`SERVING_VARIABLES`).
 */
export function storeEnv(root: string) {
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

/** `nemia <args>` on the store of `env`, bounded: its exit and its streams. */
export function nemia(env: NodeJS.ProcessEnv, ...args: string[]) {
  const ran = spawnSync(process.execPath, [BIN, ...args], { env, encoding: 'utf8', timeout: 120_000 });
  return { code: ran.status, out: ran.stdout, err: ran.stderr } satisfies { code: number | null; out: string; err: string };
}

/** A scratch copy of the template `from`, as a folder of its own name, each file of it then changed by `edit`, which must change it. */
export function copyOf(from: string, edit: Record<string, (text: string) => string> = {}) {
  const folder = path.join(scratch('nemia-template-'), path.basename(from));
  fs.cpSync(from, folder, { recursive: true });
  for (const [file, change] of Object.entries(edit)) {
    const at = path.join(folder, file);
    const text = fs.readFileSync(at, 'utf8');
    if (change(text) === text) throw new Error(`${file} does not hold what the fixture changes: change the fixture`);
    fs.writeFileSync(at, change(text));
  }
  return folder;
}

/**
 * A factory to apply: its name, the template's folder, its `--set` words, each `<key>=<value>`, whether it records the `github` server
 * once added, and the `nemia factory upgrade` words filed one after the other, each by the plan its dry run answers, once the template is
 * rendered.
 */
export type Applied = { name: string; template: string; sets?: string[]; github?: boolean; upgrades?: readonly (readonly string[])[] };

/** The digest of the plan the upgrade `words` of `name` previews. */
const planOf = async (env: NodeJS.ProcessEnv, name: string, words: readonly string[]) => {
  const plan = await handled(env, FACTORY_UPGRADE, [name, ...words, '--dry-run']);
  if (!('next' in plan)) throw new Error(`nemia factory upgrade ${name} --dry-run answered no plan`);
  return (plan.next as { digest: string }).digest;
};

/**
 * Each of `factories` applied on one scratch store, each over a scratch repository of its own, then rendered by `nemia up`, stopped once
 * each factory has its status written: by name, its tree and its conditions. Throws where `nemia factory add --template` refuses one.
 */
export async function rendered(factories: readonly Applied[]) {
  const root = scratch('nemia-applied-');
  const env = storeEnv(root);
  for (const { name, template, sets = [], github = false } of factories) {
    const repo = path.join(root, 'repos', name);
    fs.mkdirSync(repo, { recursive: true });
    spawnSync('git', ['init', '-q'], { cwd: repo, env });
    await handled(env, FACTORY_ADD, [
      name,
      '--template',
      template,
      '--volume',
      `${repo}:rw`,
      '--no-trust',
      ...sets.flatMap((s) => ['--set', s]),
    ]);
    if (github) writeFactoryServers(env.WF_ROOT!, name, { github: { type: 'http', url: 'https://api.githubcopilot.com/mcp/' } });
  }
  const folderOf = (name: string) => path.join(env.WF_ROOT!, 'factories', name);
  const statusOf = (name: string) => readStatus(env.WF_ROOT!, name);
  const appliedOf = (name: string) => statusOf(name)?.conditions.some((c) => c.type === 'Applied' && c.status === 'True') ?? false;
  const treeOf = (name: string) => path.join(folderOf(name), 'tree');
  const settled = () =>
    factories.every(
      ({ name }) => statusOf(name) !== undefined && (!appliedOf(name) || fs.existsSync(path.join(treeOf(name), 'factory.json'))),
    );
  const up = spawn(process.execPath, [BIN, 'up'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let said = '';
  up.stderr.on('data', (chunk: Buffer) => (said += chunk.toString()));
  const exited = new Promise((resolve) => up.once('exit', resolve));
  const until = async (done: () => boolean) => {
    for (let polls = 0; !done(); polls++) {
      if (polls > 600 || up.exitCode !== null) throw new Error(`nemia up wrote no status for every factory: ${said}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };
  try {
    await until(settled);
    for (const { name, upgrades = [] } of factories)
      for (const words of upgrades) {
        const before = statusOf(name)?.digest;
        await handled(env, FACTORY_UPGRADE, [name, ...words, '--plan', await planOf(env, name, words)]);
        await until(() => statusOf(name)?.digest !== before);
      }
  } finally {
    up.kill('SIGTERM');
    await exited;
  }
  return Object.fromEntries(
    factories.map(({ name }) => [
      name,
      { tree: appliedOf(name) ? treeOf(name) : undefined, conditions: statusOf(name)?.conditions ?? [], store: env.WF_ROOT! },
    ]),
  );
}

/** The carried folder as a run of sdlc with github-landing freezes it: the template's scripts and the add-on's, side by side. */
export const GITHUB_CARRIED = scratch('wf-github-carried-');
for (const from of [path.join(SDLC, 'carried'), path.join(ADD_ONS, 'github-landing', 'carried')])
  fs.cpSync(from, GITHUB_CARRIED, { recursive: true });

/** The settings github-landing declares, which a factory can give only once the add-on is attached. */
const GITHUB_LANDING_SETTINGS = [
  'ciCheck',
  'roundCheck',
  'roundCheckMemoryRequest',
  'landingWaitsOnCi',
  'landingRefresh',
  'landingDerives',
  'landingInstall',
  'landingParallel',
  'pullRequestLabels',
];

/**
 * What makes a factory land on GitHub, as the starting add-on of a folder that was not cloned from github.com is local-landing: its
 * `sets` as the factory is made with them, the `github` server its steps name, recorded, and the upgrade that detaches local-landing and attaches github-landing with the landing
 * settings among them.
 * @param sets Every `--set` word of the factory, those github-landing declares among them.
 */
export function onGithub(sets: readonly string[] = []) {
  const landing = sets.filter((one) => GITHUB_LANDING_SETTINGS.includes(one.split('=')[0] ?? ''));
  return {
    sets: sets.filter((one) => !landing.includes(one)),
    github: true,
    upgrades: [['--detach', 'local-landing', '--add-on', 'github-landing', ...landing.flatMap((one) => ['--set', one])]],
  } satisfies Pick<Applied, 'sets' | 'github' | 'upgrades'>;
}

/**
 * sdlc as one factory gets it, a copy applied with `sets` and rendered (`rendered`): its tree, and the scratch store it is in.
 * @param sets The factory's `--set` words.
 * @param landing Which landing the factory has: local-landing, the start of a folder, or github-landing in its place.
 */
export async function renderedSdlc(sets: readonly string[] = [], landing: 'local' | 'github' = 'local') {
  const { sdlc } = await rendered([
    { name: 'sdlc', template: copyOf(SDLC), ...(landing === 'github' ? onGithub(sets) : { sets: [...sets] }) },
  ]);
  if (sdlc?.tree === undefined) throw new Error(`nemia up did not apply sdlc: ${JSON.stringify(sdlc?.conditions)}`);
  return { tree: sdlc.tree, store: sdlc.store } satisfies { tree: string; store: string };
}

/** Every file under `dir`, by its path from it, in order. */
export const filesUnder = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => fs.statSync(path.join(dir, file)).isFile())
    .map((file) => file.split(path.sep).join('/'))
    .sort() satisfies string[];
