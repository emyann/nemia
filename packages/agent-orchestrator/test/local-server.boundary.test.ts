/**
 * A local MCP server on the real path, on real processes: a factory records a package, the keeper installs it behind the wall from a
 * registry of this file's own, and a step that names the server waits for it and is then filed with the installed program, its folders put
 * in. The package has a `postinstall` and a dependency with one, and neither runs; the program started inside the step's own wall reads its
 * folder and cannot write it; a version no record names is removed, once no session holds it. Skipped where the machine cannot wall, never
 * on CI.
 */
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { until } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { runRecord, writeFactoryServers } from '../testing.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { DEFAULT_NAMESPACE } from '../src/factory/factory.ts';
import { packagesHeld } from '../src/factory/local-servers/install.store.ts';
import { freshPackageMemory, packagesKept } from '../src/factory/local-servers/keep.verb.ts';
import { FACTORY_SERVERS } from '../src/factory/servers/servers.verb.ts';
import { gitPlaceLayer } from '../src/place/builtin.verb.ts';
import { advanceRun, engine, retryRun, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { runOver } from './placed.ts';
import { staged, story } from './story.ts';
import { settledOn, walls } from './walled.ts';

if (!walls && !process.env.CI) console.warn('local-server.boundary.test.ts is skipped: this machine cannot wall a command');

const ROOT = fs.realpathSync(scratch('wf-local-server-'));
const HERE = fs.realpathSync(scratch('wf-local-server-here-'));
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: '4', WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main, engineOf, env: ENV });
const over = runOver(runWith, gitPlaceLayer, ENV);

/** What the server's program does once started: says what it was given, whether it reads its folder and whether it can write there. */
const PROGRAM = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const own = path.join(__dirname, 'package.json');
let wrote = true;
try { fs.writeFileSync(path.join(__dirname, 'mine.txt'), 'x'); } catch { wrote = false; }
fs.writeFileSync(path.join(process.argv[2], 'seen.json'), JSON.stringify({ reads: JSON.parse(fs.readFileSync(own, 'utf8')).name, wrote, root: process.env.ROOT_AT }));
`;

/** The script an install would run: it writes a file into the package's folder. */
const SCRIPT = { postinstall: 'echo ran > ran.txt' };

/** Each package the registry serves, by name: its manifest and its files. */
const PACKAGES: Record<string, { version: string; bin?: Record<string, string>; dependencies?: Record<string, string> }> = {
  'acme-files': { version: '1.2.3', bin: { 'acme-files': 'cli.js' }, dependencies: { 'acme-lib': '^1.0.0' } },
  'acme-lib': { version: '1.0.0' },
};

/** The tarball of the package `name`, packed as npm packs one. */
const packed = (name: string) => {
  const dir = path.join(scratch('wf-local-server-pack-'), 'package');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, ...PACKAGES[name], scripts: SCRIPT }));
  fs.writeFileSync(path.join(dir, 'cli.js'), PROGRAM, { mode: 0o755 });
  return execFileSync('tar', ['-czf', '-', '-C', path.dirname(dir), 'package']);
};

const LOCAL = (version: string) =>
  ({
    type: 'stdio',
    package: { registryType: 'npm', identifier: 'acme-files', version },
    args: ['${WF_STEP_FILES}'],
    env: { ROOT_AT: '${WF_WORKSPACE:-/nowhere}/docs' },
  }) as const;

/** The factory's one server as its list serves it now, asked of the real engine. */
const listed = async (e: ReturnType<typeof engine>) => (await over(e, FACTORY_SERVERS.handler({ factory: DEFAULT_NAMESPACE }))).servers[0];

const specOf = (id: string) => stage.board().specs.find((s) => s.id === id);

describe.skipIf(!walls && !process.env.CI)('a local MCP server, from its record to the session of a step that names it', () => {
  let e!: ReturnType<typeof engine>;
  let id = '';
  let server!: http.Server;
  const memory = freshPackageMemory();
  beforeAll(() => {
    const tarballs = new Map(Object.keys(PACKAGES).map((name) => [name, packed(name)]));
    server = http.createServer((req, res) => {
      const [, name = '', file] = (req.url ?? '').split('/');
      const tar = tarballs.get(name);
      if (tar === undefined) return void res.writeHead(404).end('{}');
      if (file !== undefined) return void res.end(tar);
      const at = PACKAGES[name];
      const dist = {
        tarball: `http://127.0.0.1:${(server.address() as AddressInfo).port}/${name}/x.tgz`,
        integrity: `sha512-${createHash('sha512').update(tar).digest('base64')}`,
      };
      const one = { name, ...at, scripts: SCRIPT, hasInstallScript: true, dist };
      return void res.end(JSON.stringify({ name, 'dist-tags': { latest: at?.version }, versions: { [at?.version ?? '']: one } }));
    });
    fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'scout.md'), '---\nmcp: files\n---\nYou look.\n');
    const dir = path.join(ROOT, 'workflows', 'look');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: Looks.\n---\n');
    fs.writeFileSync(path.join(dir, 'see.md'), '---\nkind: step\nagent: scout\nworkspace: folder\n---\nLook.\n');
    return new Promise<void>((up) => {
      server.listen(0, '127.0.0.1', () => {
        vi.stubEnv('npm_config_registry', `http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
        e = engine({ ...ENV, npm_config_registry: process.env.npm_config_registry, NEMIA_PASS_ENV: 'npm_config_registry' });
        up();
      });
    });
  });
  afterAll(() => {
    server.close();
    vi.unstubAllEnvs();
  });
  const s = story(test);

  s.test('a step that names a server not installed yet is held with a note that names it, and comes again soon', async () => {
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, { files: LOCAL('1.2.3') });
    id = (await stage.runPlaced(startRun({ brief: 'look', repo: HERE, workflowDir: path.join(ROOT, 'workflows', 'look') }))).id;
    const { filed, notes, wakeAt } = await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
    assert.deepEqual(filed, []);
    assert.ok(
      notes.some((note) => note.startsWith('see:') && note.includes('files')),
      notes.join('\n'),
    );
    assert.equal(typeof wakeAt, 'number');
    assert.deepEqual((await listed(e))?.install, { phase: 'installing' });
  });

  s.test('the keeper installs it behind the wall, runs no script of it or of its dependency, and keeps its lockfile', async (t) => {
    await until(
      t,
      async () => {
        await over(e, packagesKept(memory));
        await over(e, e.tick());
        const install = (await listed(e))?.install;
        assert.notEqual(install?.phase, 'failed', install?.message);
        return install?.phase === 'installed';
      },
      'the package is installed',
      { everyMs: 200 },
    );
    const [hash = '', ...rest] = packagesHeld(ROOT);
    assert.deepEqual(rest, []);
    const folder = path.join(ROOT, 'tools', 'mcp', 'npm', hash);
    for (const name of Object.keys(PACKAGES)) {
      assert.ok(fs.existsSync(path.join(folder, 'node_modules', name, 'package.json')), `${name} is there`);
      assert.equal(fs.existsSync(path.join(folder, 'node_modules', name, 'ran.txt')), false, `no script of ${name} ran`);
    }
    assert.ok(fs.readFileSync(path.join(folder, 'package-lock.json'), 'utf8').includes('acme-lib'), 'the lockfile says which dependencies');
    assert.deepEqual(fs.readdirSync(path.dirname(folder)), [hash], 'and nothing of the install is left beside it');
  });

  s.test('a server taken off after the start holds the step with a note that names it, asking for no early pass', async () => {
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, {});
    const { filed, notes, wakeAt } = await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
    assert.deepEqual(filed, []);
    assert.ok(
      notes.some((note) => note.startsWith('see:') && note.includes('files')),
      notes.join('\n'),
    );
    assert.equal(wakeAt, undefined);
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, { files: LOCAL('1.2.3') });
  });

  s.test('a record that names a program the installed package lacks holds the step, and the note says the programs it has', async () => {
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, { files: { ...LOCAL('1.2.3'), command: 'nothing-of-it' } });
    const { filed, notes } = await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
    assert.deepEqual(filed, []);
    const { phase, message = '' } = (await listed(e))?.install ?? {};
    assert.equal(phase, 'failed');
    assert.match(message, /nothing-of-it.*acme-files/);
    assert.ok(
      notes.some((note) => note.startsWith('see:') && note.includes(message)),
      notes.join('\n'),
    );
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, { files: LOCAL('1.2.3') });
  });

  s.test(
    'the step is then filed with the installed program, its folders put in, which starts in its wall and cannot write itself',
    async (t) => {
      const { filed } = await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
      assert.deepEqual(filed, ['see']);
      const { config, cwd = '' } = specOf(`${id}-see`) ?? {};
      const handed = config?.mcp?.files as { command: string; args: string[]; env: Record<string, string> };
      const files = path.join(ROOT, 'runs', id, 'artifacts', 'see');
      const folder = path.join(ROOT, 'tools', 'mcp', 'npm', packagesHeld(ROOT)[0] ?? '');
      assert.equal(cwd, path.join(ROOT, 'runs', id, 'work', 'see'));
      assert.deepEqual(handed, {
        type: 'stdio',
        command: path.join(folder, 'node_modules', '.bin', 'acme-files'),
        args: [files],
        env: { ROOT_AT: `${cwd}/docs` },
      });
      assert.ok(config?.mounts?.some((m) => m.path === folder && m.readOnly && m.backendOnly));
      const command = [handed.command, ...handed.args];
      const ran = await settledOn(t, ROOT, {
        id: 'started',
        harness: 'command',
        brief: 'the server',
        cwd,
        config: { command, env: handed.env, mounts: config?.mounts?.map((m) => ({ ...m, backendOnly: true as const })) },
      });
      assert.ok(ran.ok, ran.said);
      const seen = JSON.parse(fs.readFileSync(path.join(files, 'seen.json'), 'utf8'));
      assert.deepEqual(seen, { reads: 'acme-files', wrote: false, root: `${cwd}/docs` });
    },
  );

  s.test('a try is held too, for a version not installed, and the package it came from is kept while a session holds it', async () => {
    const b = stage.board();
    b.settle(`${id}-see`, 'failed');
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, { files: LOCAL('9.9.9') });
    const before = b.specs.length;
    const retried = await stage.runWith(b.e, retryRun(id, 'see', { mode: 'fresh' })).catch((err: Error) => err);
    const { notes } = await stage.runWith(b.e, advanceRun(runRecord(ROOT, id)));
    assert.equal(b.specs.length, before, `nothing is filed: ${String(retried)}`);
    assert.ok(
      notes.some((note) => note.startsWith('see:') && note.includes('files')),
      notes.join('\n'),
    );
  });

  s.test('a version nobody names is removed after its wait, and not while an unfinished task was handed it', async () => {
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, {});
    const [hash = ''] = packagesHeld(ROOT);
    const folder = path.join(ROOT, 'tools', 'mcp', 'npm', hash);
    const long = () => ({ unnamedSince: new Map([[hash, 0]]) });
    const b = stage.board();
    const kept = (memoryNow: ReturnType<typeof long>) => stage.runWith(b.e, packagesKept(memoryNow));
    await kept(freshPackageMemory());
    assert.ok(fs.existsSync(folder), 'just unnamed: a pass may still file what it read');
    await stage.runWith(
      b.e,
      b.e.file({ id: 'held', brief: 'b', cwd: HERE, harness: 'claude', config: { mcp: { files: { command: `${folder}/x` } } } }),
    );
    await kept(long());
    assert.ok(fs.existsSync(folder), 'a session holds it');
    b.settle('held', 'succeeded');
    await kept(long());
    assert.deepEqual(packagesHeld(ROOT), []);
  });
});
