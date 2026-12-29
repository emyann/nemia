/**
 * The published package's half of a release (`tools/release/sdk.ts`), run for real on a scratch repository against a registry on the
 * loopback, whose address each call is given: what `due` says of each state of npm and of the tag, and a tarball `publish` gives the
 * registry once. Nothing here reaches npm.
 */
import { onTestFinished, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { scratch } from 'test-kit/scratch';

const NAME = '@nemia/sdk';
const SCRIPT = path.join(import.meta.dirname, '../../release/sdk.ts');

/** A registry that holds the versions it is given, or no package, and takes a publish. */
const registry = async (versions: string[] | undefined) => {
  const held = { versions, published: [] as string[] };
  const server = http.createServer((request, response) => {
    if (request.method === 'PUT') {
      let body = '';
      request.on('data', (chunk) => (body += String(chunk)));
      request.on('end', () => {
        const sent = Object.keys((JSON.parse(body) as { versions: Record<string, unknown> }).versions);
        held.published.push(...sent);
        held.versions = [...(held.versions ?? []), ...sent];
        response.writeHead(201, { 'content-type': 'application/json' }).end('{}');
      });
      return;
    }
    const known = held.versions !== undefined && request.url?.toLowerCase().startsWith('/@nemia%2fsdk');
    response.writeHead(known ? 200 : 404, { 'content-type': 'application/json' });
    response.end(known ? JSON.stringify({ name: NAME, versions: Object.fromEntries((held.versions ?? []).map((v) => [v, {}])) }) : '{}');
  });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  onTestFinished(() => void server.close());
  return { held, port: (server.address() as AddressInfo).port, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
};

/** The environment of a call: nothing of the machine's npm or git settings. */
const envIn = (root: string) => ({
  PATH: process.env.PATH,
  HOME: root,
  GIT_CONFIG_GLOBAL: path.join(root, 'gitconfig'),
  GIT_CONFIG_NOSYSTEM: '1',
  GITHUB_OUTPUT: path.join(root, 'output'),
});

/** A clone of a repository at version 1.2.0, tagged or not, with the package in it or not. */
const clone = ({ tagged = true, holds = true }) => {
  const root = scratch('release-sdk-');
  const at = path.join(root, 'clone');
  const env = envIn(root);
  const git = (...args: string[]) => {
    const ran = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd: at,
      env,
      encoding: 'utf8',
      timeout: 30_000,
    });
    assert.equal(ran.status, 0, ran.stderr);
  };
  fs.mkdirSync(path.join(at, 'packages/sdk'), { recursive: true });
  fs.writeFileSync(path.join(at, 'package.json'), JSON.stringify({ name: 'nemia', version: '1.2.0' }));
  if (holds) fs.writeFileSync(path.join(at, 'packages/sdk/package.json'), JSON.stringify({ name: NAME, version: '1.2.0' }));
  git('init', '--quiet', '-b', 'main');
  git('add', '.');
  git('commit', '--quiet', '-m', 'release');
  if (tagged) git('tag', 'v1.2.0');
  git('remote', 'add', 'origin', '.');
  return { root, at, env };
};

/** A verb of `sdk.ts` run in a child, as a job runs it, while the registry answers here: its exit code and what it said. */
const sdk = (cwd: string, env: ReturnType<typeof envIn>, ...args: string[]) =>
  new Promise<{ code: number; said: string }>((ended) => {
    execFile(process.execPath, [SCRIPT, ...args], { cwd, env, timeout: 60_000 }, (error, said) =>
      ended({ code: error === null ? 0 : Number(error.code), said }),
    );
  });

/** `due` in the clone: its exit code, what it said and the output it wrote. */
const due = async (w: ReturnType<typeof clone>, url: string) => {
  const ran = await sdk(w.at, w.env, 'due', '--registry', url);
  return { ...ran, output: fs.existsSync(w.env.GITHUB_OUTPUT) ? fs.readFileSync(w.env.GITHUB_OUTPUT, 'utf8') : '' };
};

test('the package is due where the tag holds it and npm lacks that version alone', async () => {
  const lacks = await registry(['1.1.0']);
  assert.equal((await due(clone({}), lacks.url)).output, 'sdk=true\n', 'npm has another version');
  assert.equal((await due(clone({ holds: false }), lacks.url)).output, 'sdk=false\n', 'a release made before the package');
  assert.equal((await due(clone({ tagged: false }), lacks.url)).output, 'sdk=false\n', 'a version no tag names yet');
  assert.equal((await due(clone({}), (await registry(['1.1.0', '1.2.0'])).url)).output, 'sdk=false\n', 'npm has the version');
});

test('a package npm never had is not due: the release goes on, and the person is told the commands of the first publish', async () => {
  const { code, said, output } = await due(clone({}), (await registry(undefined)).url);
  assert.deepEqual({ code, output }, { code: 0, output: 'sdk=false\n' });
  for (const command of ['git checkout v1.2.0', 'node packages/sdk/pack.ts --out', 'npm publish'])
    assert.ok(said.includes(command), command);
});

test('REFUSED: a registry that does not answer is no answer, so no output says the package is there', async () => {
  const { code, output } = await due(clone({}), 'http://127.0.0.1:1');
  assert.deepEqual({ code, output }, { code: 1, output: '' });
});

test('the tarball is published once, and a rerun publishes nothing', async () => {
  const root = scratch('release-sdk-publish-');
  const { held, port, url } = await registry(['1.1.0']);
  fs.mkdirSync(path.join(root, 'package'));
  fs.writeFileSync(path.join(root, 'package/package.json'), JSON.stringify({ name: NAME, version: '1.2.0' }));
  const tarball = path.join(root, 'sdk.tgz');
  assert.equal(spawnSync('tar', ['-czf', tarball, '-C', root, 'package'], { timeout: 30_000 }).status, 0);
  fs.writeFileSync(path.join(root, '.npmrc'), `//127.0.0.1:${port}/:_authToken=stand-in\n`);
  const publish = () => sdk(root, envIn(root), 'publish', tarball, '--registry', url);
  assert.equal((await publish()).code, 0);
  assert.deepEqual(held.published, ['1.2.0']);
  assert.equal((await publish()).code, 0, 'a rerun is no failure');
  assert.deepEqual(held.published, ['1.2.0'], 'and gives npm nothing again');
});
