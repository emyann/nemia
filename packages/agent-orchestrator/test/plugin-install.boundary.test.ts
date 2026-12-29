/**
 * A plugin of a marketplace installed into the library, on git for real: a scratch repository stands in for a marketplace holding
 * the plugin `kit` (a skill with a license, a remote and a stdio MCP server, a hook and a command) and `go-lsp` (a language server
 * declared in its entry alone), and the git place fetches it. The skill and the remote server land in the library with their pins
 * and their origin; the hook, the command and the stdio server are named as left out; a plugin with nothing to install, one
 * installed twice and a name the library holds are refused with nothing written; an update shows each part and writes nothing on a
 * dry run, writes the changes, and never writes over an edit made in the library unless told to. Its store is its own at `ROOT`.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { scratch } from 'test-kit/scratch';
import {
  runWith as runEngine,
  gitPlaceLayer,
  CATALOGS_ADD,
  CATALOGS_UPDATE,
  PLUGINS_INSTALL,
  PLUGINS_UPDATE,
  SKILLS_UPDATE,
  catalogGet,
  catalogsHeld,
  installedOf,
} from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { runOver } from './placed.ts';
import { staged } from './story.ts';
import { refusedAbout, refusedFor } from './assessed.ts';
import type { Env } from '../src/config/config.store.ts';
import { installedPlugins, installedSkills, libraryServers, writeLibraryAdds } from '../src/library/library.store.ts';
import { libraryServerObjects } from '../src/library/library-servers.verb.ts';

const ROOT = scratch('wf-plugin-install-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const runWith = runOver(runEngine, gitPlaceLayer, ENV);

/** Git in `repo`, as a fixed person, its output trimmed. */
const git = (repo: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' }).trim();

/** A file written into `repo` under `file`. */
function put(repo: string, file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), content);
}

/** The commit `repo` holds all its files in now, by a message. */
function committed(repo: string, message: string) {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
}

/** The greet skill's SKILL.md with `line` as its body. */
const greet = (line: string) => `---\nname: greet\ndescription: Greets.\n---\n${line}\n`;

/** The plugin's `.mcp.json`, holding the servers `docs` (remote) and `tool` (a program to start). */
const mcp = (remote: boolean) =>
  JSON.stringify({
    mcpServers: {
      ...(remote ? { docs: { type: 'http', url: 'https://example.test/mcp' } } : {}),
      tool: { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/s.js'] },
    },
  });

const library = () => path.join(ROOT, 'workflows', 'skills');

describe("a plugin installed from a marketplace catalog, and updated on the person's word", () => {
  let e!: import('agent-runtime').EngineShape;
  let market = '';
  beforeAll(() => {
    const t = teardowns();
    e = stage.board().e;
    market = path.join(fs.mkdtempSync(path.join(ROOT, 'upstream-')), 'plugmarket');
    fs.mkdirSync(market);
    git(market, 'init', '-q', '-b', 'main');
    put(
      market,
      '.claude-plugin/marketplace.json',
      JSON.stringify({
        name: 'plugmarket',
        plugins: [
          { name: 'kit', source: './plugins/kit' },
          { name: 'go-lsp', source: './plugins/go', strict: false, lspServers: { go: { command: 'gopls' } } },
        ],
      }),
    );
    put(market, 'plugins/kit/.claude-plugin/plugin.json', JSON.stringify({ name: 'kit', license: 'MIT' }));
    put(market, 'plugins/kit/skills/greet/SKILL.md', greet('Say hello.'));
    put(market, 'plugins/kit/skills/greet/LICENSE', 'MIT licence text\n');
    put(market, 'plugins/kit/.mcp.json', mcp(true));
    put(
      market,
      'plugins/kit/hooks/hooks.json',
      JSON.stringify({ hooks: { PostToolUse: [{ hooks: [{ type: 'command', command: 'true' }] }] } }),
    );
    put(market, 'plugins/kit/commands/hello.md', 'Say hello.\n');
    put(market, 'plugins/go/README.md', 'A language server.\n');
    committed(market, 'first');
    return t.end;
  });

  test('a catalog is added, and a plugin of it holding nothing the library takes is refused, writing nothing', async () => {
    await runWith(e, CATALOGS_ADD.handler({ source: market }));
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'go-lsp' })),
      refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Catalog', name: 'plugmarket', field: 'plugins[go-lsp]' }),
    );
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'nope' })),
      refusedFor('NotFound', 'FieldValueNotFound', { kind: 'Catalog', name: 'plugmarket', field: 'plugins[nope]' }),
    );
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'absent', plugin: 'kit' })),
      refusedAbout('NotFound', { kind: 'Catalog', name: 'absent' }),
    );
    assert.deepEqual(installedPlugins(ROOT), {});
  });

  test('REFUSED: a skill the library already holds refuses the whole install, and neither the server nor the lock is written', async () => {
    put(ROOT, 'workflows/skills/greet/SKILL.md', greet('Mine.'));
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'kit' })),
      refusedFor('AlreadyExists', 'FieldValueDuplicate', { kind: 'Skill', name: 'greet', field: 'skills[greet]' }),
    );
    assert.deepEqual(libraryServers(ROOT), {});
    assert.deepEqual(installedPlugins(ROOT), {});
    fs.rmSync(path.join(library(), 'greet'), { recursive: true });
  });

  test('the skill and the remote server land with their pins and origin; the hook, the command and the stdio server are named as left out', async () => {
    const commit = (await runWith(e, catalogGet('plugmarket'))).status.commit;
    const done = await runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'kit' }));
    assert.equal(done.plugin, 'kit@plugmarket');
    assert.deepEqual(done.skills, ['greet']);
    assert.deepEqual(done.servers, [{ name: 'docs', runs: 'https://example.test/mcp' }]);
    const left = done.left.map((l) => [l.kind, l.name, l.reason]);
    assert.deepEqual(
      left.sort((a, b) => String(a[1]).localeCompare(String(b[1]))),
      [
        ['command', 'hello', 'not-installed'],
        ['hook', 'PostToolUse', 'not-installed'],
        ['mcp-server', 'tool', 'local'],
      ],
    );
    const pin = installedSkills(ROOT).greet;
    assert.equal(pin?.plugin, 'kit@plugmarket');
    assert.equal(pin?.sourceUrl, market);
    assert.equal(pin?.commit, commit);
    assert.equal(pin?.skillPath, 'plugins/kit/skills/greet/SKILL.md');
    assert.equal(pin?.license.file, 'LICENSE');
    assert.ok(pin?.computedHash);
    assert.ok(fs.existsSync(path.join(library(), 'greet', 'SKILL.md')));
    assert.deepEqual(Object.keys(libraryServers(ROOT)), ['docs']);
    const held = installedPlugins(ROOT)['kit@plugmarket'];
    assert.deepEqual(Object.keys(held?.servers ?? {}), ['docs']);
    assert.deepEqual(Object.keys(held?.skills ?? {}), ['greet']);
    assert.equal(held?.license, 'MIT');
    assert.equal(held?.left.length, 3);
  });

  test('the origin is served on the skill, the server and the catalog item, and a plugin skill is updated by its plugin alone', async () => {
    const catalogs = await runWith(e, catalogsHeld);
    assert.equal(installedOf(ROOT, 'greet', catalogs)?.plugin, 'kit@plugmarket');
    assert.deepEqual(installedOf(ROOT, 'greet', catalogs)?.catalog, { name: 'plugmarket', trust: 'unreviewed' });
    const servers = await runWith(e, libraryServerObjects(ROOT));
    const docs = servers.find((s) => s.metadata.name === 'docs');
    assert.equal(docs?.status?.installed?.plugin, 'kit@plugmarket');
    assert.equal(docs?.status?.installed?.edited, false);
    const items = (await runWith(e, catalogGet('plugmarket'))).status.items;
    assert.deepEqual(
      items.map((i) => [i.name, i.installed]),
      [
        ['kit', true],
        ['go-lsp', false],
      ],
    );
    await assert.rejects(runWith(e, SKILLS_UPDATE.handler({ name: 'greet' })), refusedAbout('Invalid', { kind: 'Skill', name: 'greet' }));
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'kit' })),
      refusedFor('AlreadyExists', 'FieldValueDuplicate', { kind: 'Catalog', name: 'plugmarket', field: 'plugins[kit]' }),
    );
  });

  test('an update shows each part and writes nothing on a dry run, is refused while a factory adds a server it takes off, then writes the changes', async () => {
    put(market, 'plugins/kit/skills/greet/SKILL.md', greet('Say hello, warmly.'));
    put(market, 'plugins/kit/.mcp.json', mcp(false));
    committed(market, 'second');
    await runWith(e, CATALOGS_UPDATE.handler({ name: 'plugmarket' }));
    const before = [fs.readFileSync(path.join(library(), 'greet', 'SKILL.md'), 'utf8'), JSON.stringify(libraryServers(ROOT))];
    const dry = await runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit', dryRun: true }));
    assert.equal(dry.kind, 'updated');
    assert.deepEqual(
      dry.parts.map((p) => [p.kind, p.name, p.change]),
      [
        ['skill', 'greet', 'changed'],
        ['mcp-server', 'docs', 'removed'],
      ],
    );
    assert.deepEqual([fs.readFileSync(path.join(library(), 'greet', 'SKILL.md'), 'utf8'), JSON.stringify(libraryServers(ROOT))], before);
    writeLibraryAdds(ROOT, 'default', [{ kind: 'McpServer', name: 'docs' }]);
    await assert.rejects(
      runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit' })),
      refusedFor('Conflict', 'InUse', { kind: 'Catalog', name: 'plugmarket', field: 'servers[docs]', fixes: ['Take it off each factory'] }),
    );
    assert.deepEqual([fs.readFileSync(path.join(library(), 'greet', 'SKILL.md'), 'utf8'), JSON.stringify(libraryServers(ROOT))], before);
    writeLibraryAdds(ROOT, 'default', []);
    const done = await runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit' }));
    assert.deepEqual(
      done.parts.map((p) => p.change),
      ['changed', 'removed'],
    );
    assert.match(fs.readFileSync(path.join(library(), 'greet', 'SKILL.md'), 'utf8'), /warmly/);
    assert.deepEqual(libraryServers(ROOT), {});
    assert.deepEqual(Object.keys(installedPlugins(ROOT)['kit@plugmarket']?.servers ?? {}), []);
    const again = await runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit' }));
    assert.equal(again.kind, 'current');
  });

  test('a plugin fetched from another repository is pinned to that repository at its sha, whole or by a folder of it', async () => {
    const other = path.join(fs.mkdtempSync(path.join(ROOT, 'upstream-')), 'ext');
    fs.mkdirSync(other);
    git(other, 'init', '-q', '-b', 'main');
    put(other, 'skills/whole/SKILL.md', '---\nname: whole\ndescription: Whole.\n---\nWhole.\n');
    put(other, 'sub/plug/skills/deep/SKILL.md', '---\nname: deep\ndescription: Deep.\n---\nDeep.\n');
    const sha = committed(other, 'ext');
    put(other, 'skills/whole/SKILL.md', '---\nname: whole\ndescription: Whole.\n---\nMoved on.\n');
    committed(other, 'moved on');
    const file = JSON.parse(fs.readFileSync(path.join(market, '.claude-plugin/marketplace.json'), 'utf8'));
    file.plugins.push(
      { name: 'ext', source: { source: 'url', url: other, sha } },
      { name: 'sub', source: { source: 'git-subdir', url: other, path: 'sub/plug' } },
      { name: 'packed', source: { source: 'npm', package: 'packed' } },
    );
    put(market, '.claude-plugin/marketplace.json', JSON.stringify(file));
    committed(market, 'more plugins');
    await runWith(e, CATALOGS_UPDATE.handler({ name: 'plugmarket' }));
    const ext = await runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'ext' }));
    assert.deepEqual(ext.skills, ['whole']);
    assert.equal(installedSkills(ROOT).whole?.commit, sha, 'the sha pins the commit, whatever the branch holds now');
    assert.equal(installedSkills(ROOT).whole?.sourceUrl, other);
    assert.match(fs.readFileSync(path.join(library(), 'whole', 'SKILL.md'), 'utf8'), /^---[\s\S]*\nWhole\.\n$/);
    const sub = await runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'sub' }));
    assert.deepEqual(sub.skills, ['deep']);
    assert.equal(installedSkills(ROOT).deep?.skillPath, 'sub/plug/skills/deep/SKILL.md');
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'packed' })),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Catalog', name: 'plugmarket', field: 'plugins[packed]' }),
    );
  });

  test('REFUSED: an edit made in the library is never written over unless told to', async () => {
    fs.writeFileSync(path.join(library(), 'greet', 'SKILL.md'), greet('My own words.'));
    put(market, 'plugins/kit/skills/greet/SKILL.md', greet('Say hello, loudly.'));
    committed(market, 'third');
    await runWith(e, CATALOGS_UPDATE.handler({ name: 'plugmarket' }));
    await assert.rejects(
      runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit' })),
      refusedAbout('Conflict', { kind: 'Catalog', name: 'plugmarket' }),
    );
    assert.match(fs.readFileSync(path.join(library(), 'greet', 'SKILL.md'), 'utf8'), /My own words/);
    await runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit', discardEdits: true }));
    assert.match(fs.readFileSync(path.join(library(), 'greet', 'SKILL.md'), 'utf8'), /loudly/);
    await assert.rejects(
      runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'ghost' })),
      refusedFor('NotFound', 'FieldValueNotFound', { kind: 'Catalog', name: 'plugmarket', field: 'plugins[ghost]' }),
    );
  });

  test('REFUSED: a catalog of skills is no marketplace, and the refusal names the command for a skill', async () => {
    const skills = path.join(fs.mkdtempSync(path.join(ROOT, 'upstream-')), 'skillrepo');
    fs.mkdirSync(skills);
    git(skills, 'init', '-q', '-b', 'main');
    put(skills, 'skills/solo/SKILL.md', '---\nname: solo\ndescription: Solo.\n---\nSolo.\n');
    committed(skills, 'skills');
    await runWith(e, CATALOGS_ADD.handler({ source: skills }));
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'skillrepo', plugin: 'solo' })),
      refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Catalog', name: 'skillrepo', field: 'catalog' }),
    );
    assert.equal(installedPlugins(ROOT)['solo@skillrepo'], undefined);
  });

  test('REFUSED: a manifest and an entry that says strict false yet declares components conflict, as Claude Code finds them', async () => {
    const file = JSON.parse(fs.readFileSync(path.join(market, '.claude-plugin/marketplace.json'), 'utf8'));
    file.plugins.push(
      { name: 'dual', source: './plugins/dual', strict: false, themes: './extra' },
      { name: 'beside', source: './plugins/beside', mcpServers: { x: { type: 'http', url: 'https://example.test/x' } } },
      { name: 'styled', source: './plugins/styled', outputStyles: './styles' },
    );
    put(market, '.claude-plugin/marketplace.json', JSON.stringify(file));
    const one = '---\nname: s1\ndescription: One.\n---\nOne.\n';
    put(market, 'plugins/dual/.claude-plugin/plugin.json', JSON.stringify({ name: 'dual' }));
    put(market, 'plugins/dual/skills/s1/SKILL.md', one);
    put(market, 'plugins/beside/.claude-plugin/plugin.json', JSON.stringify({ name: 'beside' }));
    put(market, 'plugins/beside/skills/b1/SKILL.md', one.replace(/s1/, 'b1'));
    put(market, 'plugins/styled/skills/t1/SKILL.md', one.replace(/s1/, 't1'));
    put(market, 'plugins/styled/styles/calm.md', 'Calm.\n');
    committed(market, 'combined');
    await runWith(e, CATALOGS_UPDATE.handler({ name: 'plugmarket' }));
    await assert.rejects(
      runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'dual' })),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Catalog', name: 'plugmarket', field: 'plugins[dual]' }),
    );
    assert.equal(installedPlugins(ROOT)['dual@plugmarket'], undefined);
  });

  test('an entry beside a manifest adds only the keys Claude Code appends, and an entry with no manifest is the whole of it', async () => {
    const beside = await runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'beside' }));
    assert.deepEqual(beside.servers, [], "an entry's mcpServers beside a plugin.json is never loaded, so never installed");
    const styled = await runWith(e, PLUGINS_INSTALL.handler({ catalog: 'plugmarket', plugin: 'styled' }));
    assert.deepEqual(
      styled.left.map((l) => [l.kind, l.name]),
      [['output-style', 'calm']],
    );
  });

  test('a part removed from the library stays out across updates, however many the plugin moves on', async () => {
    fs.rmSync(path.join(library(), 'greet'), { recursive: true });
    put(market, 'plugins/kit/README.md', 'Moved on.\n');
    committed(market, 'readme');
    await runWith(e, CATALOGS_UPDATE.handler({ name: 'plugmarket' }));
    const first = await runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit' }));
    assert.deepEqual(
      first.parts.map((p) => [p.name, p.change]),
      [['greet', 'dropped']],
    );
    const second = await runWith(e, PLUGINS_UPDATE.handler({ catalog: 'plugmarket', plugin: 'kit' }));
    assert.equal(second.kind, 'current');
    assert.deepEqual(
      second.parts.map((p) => [p.name, p.change]),
      [['greet', 'dropped']],
    );
    assert.equal(fs.existsSync(path.join(library(), 'greet')), false);
  });
});
