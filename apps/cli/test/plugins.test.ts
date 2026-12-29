/**
 * `nemia plugins add` and `nemia plugins update` typed against a served store, the marketplace a scratch git repository: a plugin holding
 * a skill, a remote and a stdio server, a hook and a command is installed and each part left out is named; an update with no id says
 * what each installed plugin would do and writes nothing; an id without its catalog is refused before any request is made.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-plugins-', () => {});
afterAll(store.stop);

const upstream = scratch('nemia-plugins-upstream-');

/** A git repository named `name` holding the files `files` (path to text), and its path. */
function repository(name: string, files: Readonly<Record<string, string>>) {
  const repo = path.join(upstream, name);
  fs.mkdirSync(repo);
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  for (const [file, text] of Object.entries(files)) write(path.join(repo, file), text);
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  return repo;
}

const market = repository('plugmarket', {
  '.claude-plugin/marketplace.json': JSON.stringify({ name: 'plugmarket', plugins: [{ name: 'kit', source: './plugins/kit' }] }),
  'plugins/kit/skills/greet/SKILL.md': '---\nname: greet\ndescription: Greets.\n---\nSay hello.\n',
  'plugins/kit/.mcp.json': JSON.stringify({
    mcpServers: {
      docs: { type: 'http', url: 'https://example.test/mcp' },
      files: { command: 'npx', args: ['-y', '@acme/files-server@1.2.3', '--read-only'], env: { LOG_LEVEL: 'info' } },
      tool: { command: 'node', args: ['s.js'] },
    },
  }),
  'plugins/kit/hooks/hooks.json': JSON.stringify({ hooks: { PostToolUse: [] } }),
  'plugins/kit/commands/hello.md': 'Say hello.\n',
});

test('a plugin is installed, each part it left out is named, and an update with no id writes nothing', async () => {
  const added = await store.nemia(['catalogs', 'add', market]);
  assert.equal(added.code, 0, added.err);
  const installed = await store.nemia(['plugins', 'add', 'kit@plugmarket']);
  assert.equal(installed.code, 0, installed.err);
  assert.match(installed.out, /kit@plugmarket.*1 skills, 2 servers/);
  assert.match(installed.out, /skill\s+greet/);
  assert.match(installed.out, /server\s+docs/);
  assert.match(installed.out, /server\s+files\s+@acme\/files-server@1\.2\.3/, 'a local server is printed at its exact version');
  assert.match(installed.out, /as written.*LOG_LEVEL/, 'and its environment by name, said to be kept as written');
  assert.match(installed.out, /left out\s+hook PostToolUse/);
  assert.match(installed.out, /left out\s+command hello/);
  assert.match(installed.out, /left out\s+mcp-server tool/);
  const looked = await store.nemia(['plugins', 'update']);
  assert.equal(looked.code, 0, looked.err);
  assert.match(looked.out, /kit@plugmarket.*current/);
  assert.match(looked.out, /nothing was written/);
  const again = await store.nemia(['plugins', 'add', 'kit@plugmarket']);
  assert.notEqual(again.code, 0);
  assert.match(again.err, /nemia plugins update kit@plugmarket/);
});

test('REFUSED: an id without its catalog is refused before a request is made, naming the form', async () => {
  const bad = await store.nemia(['plugins', 'add', 'kit']);
  assert.notEqual(bad.code, 0);
  assert.match(bad.err, /<plugin>@<catalog>/);
  const alone = await store.nemia(['plugins', 'update', '--discard-edits']);
  assert.notEqual(alone.code, 0);
  assert.match(alone.err, /--discard-edits/);
});
