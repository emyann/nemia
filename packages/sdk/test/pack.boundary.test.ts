/**
 * The package as npm would hand it over: packed, installed outside this repository, its declarations checked whole with the README's
 * programs against them, and a program built by its command. No registry is asked: the one dependency is given from this repository.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from 'test-kit/repo';
import { scratch } from 'test-kit/scratch';
import { packInto } from '../pack.ts';
import { readmeInto } from './readme.ts';

const MODULES = path.join(REPO, 'node_modules');

test('the packed package installs outside the repository, type-checks the README, and builds a program', async () => {
  const dir = fs.realpathSync(scratch('nemia-sdk-outside-'));
  const tarball = await packInto(path.join(dir, 'packed'));
  const programs = readmeInto(dir);
  assert.deepEqual(programs, ['teller.ts', 'preview.ts']);
  fs.writeFileSync(path.join(dir, 'package.json'), '{ "name": "outside", "type": "module", "private": true }\n');
  const given = ['esbuild', '@types/node', 'undici-types'].map((name) => path.join(MODULES, name));
  execFileSync(
    'npm',
    ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--registry', 'http://127.0.0.1:9', tarball, ...given],
    {
      cwd: dir,
      stdio: 'pipe',
      env: { ...process.env, npm_config_cache: path.join(dir, 'cache') },
    },
  );
  const installed = path.join(dir, 'node_modules/@nemia/sdk');
  assert.ok(!fs.lstatSync(installed).isSymbolicLink(), 'installed from the tarball, never linked');

  const manifest = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
  assert.deepEqual(Object.keys(manifest.dependencies), ['esbuild'], 'nothing of this repository is asked of npm');

  const declared = fs
    .readdirSync(path.join(installed, 'dist'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.d.ts'))
    .map((file) => fs.readFileSync(path.join(installed, 'dist', file), 'utf8'));
  assert.ok(declared.length > 0);
  for (const text of declared) assert.doesNotMatch(text, /from ['"](?:effect|objects|[^'"]*contracts)/);

  fs.writeFileSync(
    path.join(dir, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        skipLibCheck: false,
        target: 'ES2023',
        lib: ['ES2023'],
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        allowImportingTsExtensions: true,
        types: ['node'],
      },
      files: programs,
    }),
  );
  const types = spawnSync(path.join(MODULES, '.bin/tsrs'), ['-p', dir], { encoding: 'utf8' });
  assert.equal(types.status, 0, types.stdout);

  fs.mkdirSync(path.join(dir, 'add-on'));
  fs.writeFileSync(path.join(dir, 'add-on/nemia.yaml'), 'spec: { settings: { webhook: { type: string } } }\n');
  const built = spawnSync(path.join(dir, 'node_modules/.bin/nemia-sdk'), ['build', 'teller.ts', '--to', 'add-on'], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.equal(built.status, 0, built.stderr);
  const run = spawnSync(process.execPath, [path.join(dir, 'add-on/carried/teller.mjs')], { encoding: 'utf8', env: {} });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /NEMIA_SERVER/);
});
