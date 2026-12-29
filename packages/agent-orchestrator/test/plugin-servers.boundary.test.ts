/**
 * The local MCP servers of a plugin, installed and updated with a real npm asking a registry of this file's own, whose cache is the
 * file's too: a server that names no version is recorded at the registry's latest, one that names an exact version is taken with no
 * question asked, a registry that does not answer refuses the whole with nothing written, and a package it lacks leaves its server out.
 * An update brings the version current then and never writes over an edit. How a call of npx is read is `npm-command.test.ts`'s; the rest
 * of an install is `plugin-install.boundary.test.ts`'s. Its store is its own at `ROOT`.
 */
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { PLUGIN_LEFT_SAID } from 'objects';
import { scratch } from 'test-kit/scratch';
import { CATALOGS_ADD, CATALOGS_UPDATE, gitPlaceLayer, PLUGINS_INSTALL, PLUGINS_UPDATE, runWith as runEngine } from '../src/runner.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { installedPlugins, installedSkills, libraryServers, writeLibraryServers } from '../src/library/library.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { runOver } from './placed.ts';
import { staged, story } from './story.ts';
import { refusedFor } from './assessed.ts';

const ROOT = scratch('wf-plugin-servers-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const runWith = runOver(runEngine, gitPlaceLayer, ENV);

/** Git in `repo`, as a fixed person. */
const git = (repo: string, ...args: string[]) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo });

/** The versions the registry serves of its one package, `acme-files`, its latest last. */
let versions = ['1.0.0', '1.2.3'];

/** What the registry answers of `url`. */
const answer = (url: string, res: http.ServerResponse) => {
  if (url.split('?')[0] !== '/acme-files') return res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not found"}');
  const held = Object.fromEntries(
    versions.map((version) => [version, { name: 'acme-files', version, dist: { tarball: 'http://127.0.0.1/x.tgz', shasum: 'x' } }]),
  );
  res.setHeader('content-type', 'application/json');
  return res.end(JSON.stringify({ name: 'acme-files', 'dist-tags': { latest: versions.at(-1) }, versions: held }));
};

/** What a plugin's server that runs `acme-files` at `version` is recorded as. */
const recorded = (version: string, more: object = {}) => ({
  type: 'stdio',
  package: { registryType: 'npm', identifier: 'acme-files', version },
  ...more,
});

describe("a plugin's local servers, installed from a catalog and updated", () => {
  let e!: import('agent-runtime').EngineShape;
  let registry!: http.Server;
  let market = '';
  let port = 0;

  const listening = (at: number) =>
    new Promise<void>((up) => {
      registry = http.createServer((req, res) => void answer(req.url ?? '', res));
      registry.listen(at, '127.0.0.1', () => {
        port = (registry.address() as AddressInfo).port;
        up();
      });
    });
  const stopped = () =>
    new Promise<void>((down) => {
      registry.close(() => down());
      registry.closeAllConnections();
    });
  const published = async (plugins: Record<string, object>) => {
    const list = Object.keys(plugins).map((name) => ({ name, source: `./${name}` }));
    fs.mkdirSync(path.join(market, '.claude-plugin'), { recursive: true });
    fs.writeFileSync(path.join(market, '.claude-plugin', 'marketplace.json'), JSON.stringify({ name: 'servmarket', plugins: list }));
    for (const [name, mcpServers] of Object.entries(plugins)) {
      const skills = path.join(market, name, 'skills', `${name}-skill`);
      fs.mkdirSync(name === 'keyed' ? path.join(market, name) : skills, { recursive: true });
      const skill = `---\nname: ${name}-skill\ndescription: Helps.\n---\nHelp.\n`;
      if (name !== 'keyed') fs.writeFileSync(path.join(skills, 'SKILL.md'), skill);
      fs.writeFileSync(path.join(market, name, '.mcp.json'), JSON.stringify({ mcpServers }));
    }
    git(market, 'add', '-A');
    git(market, 'commit', '-q', '--allow-empty', '-m', 'published');
  };
  const install = (plugin: string) => runWith(e, PLUGINS_INSTALL.handler({ catalog: 'servmarket', plugin }));
  const update = (plugin: string, dryRun = false) => runWith(e, PLUGINS_UPDATE.handler({ catalog: 'servmarket', plugin, dryRun }));
  const refusedAt = (plugin: string) =>
    refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Catalog', name: 'servmarket', field: `plugins[${plugin}]` });

  beforeAll(async () => {
    e = stage.board().e;
    await listening(0);
    vi.stubEnv('npm_config_registry', `http://127.0.0.1:${port}/`);
    vi.stubEnv('npm_config_cache', scratch('wf-plugin-servers-npm-'));
    market = path.join(scratch('wf-plugin-servers-market-'), 'servmarket');
    fs.mkdirSync(market);
    git(market, 'init', '-q', '-b', 'main');
    const npx = (...args: string[]) => ({ command: 'npx', args });
    await published({
      current: { files: { ...npx('-y', 'acme-files', '--root', '/srv'), env: { LEVEL: 'debug' } } },
      ranged: { ranged: npx('acme-files@^1.0.0') },
      exact: { exact: npx('-y', 'acme-files@1.0.0') },
      lacking: { lacking: npx('-y', 'acme-nowhere') },
      filled: {
        inArgs: npx('acme-files', '${CLAUDE_PLUGIN_ROOT}'),
        inEnv: { ...npx('acme-files'), env: { ROOT: '${CLAUDE_PLUGIN_ROOT}' } },
        inCommand: { command: '${CLAUDE_PLUGIN_ROOT}/run' },
      },
      keyed: { keyed: { ...npx('acme-files'), env: { API_KEY: '${API_KEY}' } } },
      others: {
        script: { command: 'node', args: ['s.js'] },
        placed: { ...npx('acme-files'), cwd: '/srv' },
        both: { ...npx('acme-files'), url: 'https://e.example/mcp' },
      },
    });
    await runWith(e, CATALOGS_ADD.handler({ source: market }));
  });
  afterAll(async () => {
    await stopped();
    vi.unstubAllEnvs();
  });
  const s = story(test);

  s.test('REFUSED with the registry stopped: a server with no version, and neither the library nor the lock is written', async () => {
    await stopped();
    await assert.rejects(install('current'), refusedAt('current'));
    assert.deepEqual([libraryServers(ROOT), installedPlugins(ROOT), installedSkills(ROOT)], [{}, {}, {}]);
  });

  s.test('a server that names one exact version is installed with the registry stopped', async () => {
    const done = await install('exact');
    assert.deepEqual(done.servers, [{ name: 'exact', runs: 'acme-files@1.0.0' }]);
    assert.deepEqual(libraryServers(ROOT).exact, recorded('1.0.0'));
  });

  s.test("a server with no version, or a range, is recorded at the registry's latest, and the answer names its environment", async () => {
    await listening(port);
    const done = await install('current');
    assert.deepEqual(done.servers, [{ name: 'files', runs: 'acme-files@1.2.3', env: ['LEVEL'] }]);
    assert.deepEqual(libraryServers(ROOT).files, recorded('1.2.3', { args: ['--root', '/srv'], env: { LEVEL: 'debug' } }));
    assert.deepEqual((await install('ranged')).servers, [{ name: 'ranged', runs: 'acme-files@1.2.3' }]);
  });

  s.test('a package the registry lacks leaves its server out, and the skill installs', async () => {
    const done = await install('lacking');
    assert.deepEqual([done.skills, done.servers], [['lacking-skill'], []]);
    assert.deepEqual(
      done.left.map((l) => [l.name, l.reason, l.message?.includes('acme-nowhere')]),
      [['lacking', 'refused', true]],
    );
  });

  s.test('a server that needs a value only Claude Code fills in is left out, wherever it holds it', async () => {
    const { left, servers } = await install('filled');
    assert.deepEqual(servers, []);
    assert.deepEqual(
      left.map((l) => [l.name, l.reason]),
      [
        ['inArgs', 'variables'],
        ['inEnv', 'variables'],
        ['inCommand', 'variables'],
      ],
    );
  });

  s.test('REFUSED: a plugin whose one part needs such a value, the refusal naming it and what to do', async () => {
    await assert.rejects(install('keyed'), (e: Error) => {
      const said = e.message;
      return '_tag' in e && e._tag === 'Invalid' && said.includes('mcp-server keyed') && said.includes(PLUGIN_LEFT_SAID.variables);
    });
  });

  s.test('a program that is no npm package, one in a folder of its own and one with a url are left out, each with words', async () => {
    const { left, servers } = await install('others');
    assert.deepEqual(servers, []);
    assert.deepEqual(
      left.map((l) => [l.name, l.reason, l.message !== null]),
      [
        ['script', 'local', true],
        ['placed', 'local', true],
        ['both', 'refused', true],
      ],
    );
  });

  s.test("the registry's latest moved: a dry run shows both versions and writes nothing, and the update writes the new one", async () => {
    versions = [...versions, '1.3.0'];
    const part = { kind: 'mcp-server', name: 'files', change: 'changed', was: 'acme-files@1.2.3', runs: 'acme-files@1.3.0' };
    const seen = await update('current', true);
    assert.deepEqual(seen.parts.at(-1), part);
    assert.deepEqual(libraryServers(ROOT).files, recorded('1.2.3', { args: ['--root', '/srv'], env: { LEVEL: 'debug' } }));
    assert.deepEqual((await update('current')).parts.at(-1), part);
    assert.deepEqual(libraryServers(ROOT).files, recorded('1.3.0', { args: ['--root', '/srv'], env: { LEVEL: 'debug' } }));
    assert.equal((await update('current')).kind, 'current');
  });

  s.test('REFUSED: an update over a version edited in the library, which stays as edited', async () => {
    const edited = { ...libraryServers(ROOT), files: recorded('1.0.0') as never };
    writeLibraryServers(ROOT, edited);
    versions = [...versions, '1.4.0'];
    await runWith(e, CATALOGS_UPDATE.handler({ name: 'servmarket' }));
    await assert.rejects(update('current'), (err: { _tag?: string }) => err._tag === 'Conflict');
    assert.deepEqual(libraryServers(ROOT).files, recorded('1.0.0'));
  });
});
