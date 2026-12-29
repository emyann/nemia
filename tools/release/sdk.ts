/**
 * The published package's half of a release: `due` says whether npm still lacks the version main names, and `publish` gives npm the
 * tarball of it. Both read npm and the release as they are, so a rerun with nothing changed does nothing. It imports nothing installed:
 * the job that publishes installs nothing (`.github/workflows/release.yml`, tools/release/README.md, *The package on npm*).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/** Where the package is, from the repository's root. */
const DIR = 'packages/sdk';

/** npm's public registry, which `--registry` replaces. */
const REGISTRY = 'https://registry.npmjs.org';

/** How long the registry has to answer a read, and a command to end. */
const READ_MS = 30_000;
const CALL_MS = 120_000;

const USAGE = 'usage: node tools/release/sdk.ts due | publish <tarball> [--registry <url>]';

type Out = (line: string) => void;
type Env = Record<string, string | undefined>;

/** A refusal: its message says what to do, and the verb exits 1 with it. */
class Refusal extends Error {}

const run = (command: string, args: string[], env: Env) =>
  spawnSync(command, args, { encoding: 'utf8', timeout: CALL_MS, env, maxBuffer: 64 << 20 });

/** The versions the registry holds of `name`: `undefined` where it has no such package. */
const versionsOf = async (registry: string, name: string) => {
  const url = `${registry}/${name.replace('/', '%2f')}`;
  const answer = await fetch(url, { signal: AbortSignal.timeout(READ_MS) }).catch((error: unknown) => {
    throw new Refusal(`${url} did not answer (${String(error)}): re-run the workflow once it does`);
  });
  if (answer.status === 404) return undefined;
  if (!answer.ok) throw new Refusal(`${url} answered ${answer.status}: re-run the workflow once it answers`);
  const { versions } = (await answer.json()) as { versions?: Record<string, unknown> };
  return Object.keys(versions ?? {});
};

/** What a person does to publish a package npm has never had, which no workflow may. */
const firstPublish = (name: string, tag: string) =>
  [
    `sdk: npm has no ${name}, and only a person can publish it the first time. From a clone, signed in to npm:`,
    `  git checkout ${tag} && npm ci`,
    `  node ${DIR}/pack.ts --out <dir>`,
    '  npm publish <the tarball it prints> --access public',
    'Then, just before merging the next release (npm drops a trusted publisher that has not published within 2 days):',
    `  npm trust github ${name} --file release.yml --repo emyann/nemia --env npm --allow-publish`,
    'Each later release publishes itself (tools/release/README.md, The package on npm).',
  ].join('\n');

/** Whether the version main names is tagged with the package in it, and npm has the package and lacks that version. */
const due = async (env: Env, out: Out, registry: string) => {
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8')) as { version?: string };
  const tag = `v${version}`;
  const ref = `refs/tags/${tag}`;
  if (run('git', ['fetch', '--quiet', 'origin', `+${ref}:${ref}`], env).status !== 0) {
    out(`sdk: ${tag} is not tagged: nothing to publish`);
    return false;
  }
  const held = run('git', ['show', `${ref}:${DIR}/package.json`], env);
  if (held.status !== 0) {
    out(`sdk: ${tag} was released without ${DIR}: nothing to publish`);
    return false;
  }
  const at = JSON.parse(held.stdout) as { name: string; version: string };
  const versions = await versionsOf(registry, at.name);
  if (versions === undefined) {
    out(firstPublish(at.name, tag));
    return false;
  }
  const lacks = !versions.includes(at.version);
  out(`sdk: npm ${lacks ? 'lacks' : 'has'} ${at.name}@${at.version}`);
  return lacks;
};

/** Publishes the tarball under the version its own manifest names, unless npm has it. */
const publish = async (env: Env, out: Out, registry: string, tarball: string) => {
  const read = run('tar', ['-xzOf', tarball, 'package/package.json'], env);
  if (read.status !== 0) throw new Refusal(`${tarball} holds no package: make it with node ${DIR}/pack.ts --out <dir>`);
  const { name, version } = JSON.parse(read.stdout) as { name: string; version: string };
  if ((await versionsOf(registry, name))?.includes(version)) {
    out(`sdk: npm has ${name}@${version}: nothing to publish`);
    return;
  }
  const ran = run('npm', ['publish', path.resolve(tarball), '--access', 'public', '--ignore-scripts', '--registry', registry], env);
  if (ran.status !== 0)
    throw new Refusal(`npm refused ${name}@${version}: read why, then re-run the workflow\n${ran.error?.message ?? ran.stderr}`);
  out(`sdk: published ${name}@${version}`);
};

/**
 * Runs a verb in the repository at the working directory: its exit code.
 * @param argv The verb and what it is given.
 * @param env The environment, whose `GITHUB_OUTPUT` file `due` writes `sdk=true` or `sdk=false` to.
 * @param out Where each line said goes.
 */
export const main = async (argv: string[], env: Env = process.env, out: Out = console.log) => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { registry: { type: 'string', default: REGISTRY } },
  });
  const [verb, tarball] = positionals;
  try {
    if (verb === 'due') {
      const lacks = await due(env, out, values.registry);
      if (env.GITHUB_OUTPUT) fs.appendFileSync(env.GITHUB_OUTPUT, `sdk=${lacks}\n`);
      return 0;
    }
    if (verb === 'publish' && tarball !== undefined) {
      await publish(env, out, values.registry, tarball);
      return 0;
    }
    out(USAGE);
    return 2;
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    out(error.message);
    return 1;
  }
};

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
