/**
 * `nemia factory <verb>` and its writes of a factory's own parts, told as a person types them under this machine's context: each parsed and
 * helped from `objects`' `COMMAND_WORDS`, run by the client's runner (`src/commands/factories/`) through the api serving a scratch store
 * (`served.ts`), and printed from what the api answers. A path the daemon keeps — a repository, a volume — typed relative to where the
 * command is typed is sent whole (`pathSent`); a file of words is read here, `-` from stdin, and its text sent. A write is seen in the
 * listing after it; each refusal asserts its exit code and the command or file it names, never its sentence.
 */
import { afterAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { METADATA_ACCEPT } from 'objects';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { deletionPassOver, type Said, servedStore, write } from './served.ts';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');

/** The store the factory is filed in, served before any test begins. */
const store = await servedStore('nemia-factories-', () => {});
afterAll(store.stop);

/** The folder a person types in: the factory's repository, `mill`, one workflow `make` of one step, and a folder `notes` to mount. */
const here = scratch('nemia-factories-here-');
const repo = path.join(here, 'mill');
write(path.join(repo, 'workflows', 'make', 'code.md'), '---\nkind: step\nplace: git\n---\nDo code.\n');
execFileSync('git', ['init', '-q'], { cwd: repo });
fs.mkdirSync(path.join(here, 'notes'));
execFileSync('git', ['init', '-q'], { cwd: path.join(here, 'notes') });
write(path.join(here, 'RULES.md'), 'Say what you changed.\n');
write(path.join(here, 'NEMIA.md'), 'The mill presses drafts.\n');

/** `nemia <argv>` typed in `here` on the store's environment, `stdin` its input, waited on for its end. */
function nemia(argv: readonly string[], stdin = '', env: NodeJS.ProcessEnv = {}) {
  const child = spawn(process.execPath, [CLI, ...argv], { cwd: here, env: { ...store.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  child.stdin.end(stdin);
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

/** A file holding one object of `kind` named `name`, in `namespace` where given, at `version` where given; its path. */
function filed(name: string, kind: string, spec: object, namespace?: string, version?: string) {
  const file = path.join(here, `${kind}-${name}.yaml`);
  const metadata = {
    name,
    ...(namespace === undefined ? {} : { namespace }),
    ...(version === undefined ? {} : { resourceVersion: version }),
  };
  write(file, stringify({ apiVersion: 'nemia/v1', kind, metadata, spec }));
  return Promise.resolve(file);
}

/** The file of the factory `name` as served, its spec changed by `change`. */
async function editedFile(name: string, change: (spec: Record<string, unknown>) => void) {
  const read = parse(await out(['get', 'factories', name, '-o', 'yaml']));
  change(read.spec);
  const file = path.join(here, `edited-${name}.yaml`);
  write(file, stringify(read));
  return file;
}

/** `apply` of the factory `name` as served, its spec changed by `change`: what it printed. */
async function edited(name: string, change: (spec: Record<string, unknown>) => void) {
  return out(['apply', '-f', await editedFile(name, change)]);
}

/** What `argv` printed, its exit 0 asserted. */
async function out(argv: readonly string[], stdin?: string) {
  const said = await nemia(argv, stdin);
  assert.equal(said.code, 0, `nemia ${argv.join(' ')}: ${said.err}`);
  return said.out;
}

/** That `argv` was refused with `code`, naming `named` on stderr. */
async function refused(argv: readonly string[], code: number, named: string) {
  const said = await nemia(argv);
  assert.equal(said.code, code, `nemia ${argv.join(' ')}: ${said.out}${said.err}`);
  assert.ok(said.err.includes(named), `nemia ${argv.join(' ')} names ${named}: ${said.err}`);
}

test('`factory add --help` prints the factory manual: every form of the factory verbs', async () => {
  const said = await out(['factory', 'add', '--help']);
  assert.ok(said.includes('nemia factory add <name> [--template'), said);
});

describe('a person files a factory, wires its parts, sees each in the listing, and removes it', () => {
  const s = story(test);
  s.test('`factory add` with a repository typed relative files it on the folder by its whole path', async () => {
    const said = await out(['factory', 'add', 'mill', '--volume', 'mill:rw', '--no-trust']);
    assert.match(said, new RegExp(`^mill  ${repo}$`, 'm'));
    assert.match(said, /^filed: \/registry\/factories\/mill$/m);
    assert.match(await out(['get', 'factories']), new RegExp(`^mill +${repo}( |$)`, 'm'));
    await refused(['factory', 'add', 'mill', '--volume', 'mill:rw', '--no-trust'], 2, 'mill');
  });
  s.test('a factory is written whole by apply: its workflows, settings and cost lines, at the version it was read at', async () => {
    const changed = await edited('mill', (spec) => {
      spec.workflows = ['make'];
      spec.harnessSettings = { claude: { language: 'french' } };
      spec.costLines = { make: 80 };
    });
    assert.match(changed, /^factories\/mill configured$/m);
    const listed = await out(['get', 'factories', '-o', 'wide']);
    assert.match(listed, /^mill .* make /m);
    assert.match(listed, /make \$80\.00/);
    assert.match(
      await out([
        'apply',
        '-f',
        await filed('mill', 'Factory', {
          workflows: ['make'],
          hires: {},
          volumes: [{ name: 'mill', path: repo, readOnly: false }],
          harnessSettings: { claude: { language: 'french' } },
          costLines: { make: 80 },
        }),
      ]),
      /^factories\/mill unchanged$/m,
    );
    await edited('mill', (spec) => {
      spec.revisions = 'follow';
      spec.harnessSettings = undefined;
      spec.costLines = { make: 12.5 };
    });
    const again = await out(['get', 'factories', '-o', 'wide']);
    assert.match(again, /make \$12\.50/);
    assert.doesNotMatch(again, /claude\.language/);
    await edited('mill', (spec) => {
      spec.revisions = 'pinned';
      spec.costLines = undefined;
    });
  });
  s.test('a hire is applied, seen in the listing, and taken back by delete', async () => {
    assert.match(
      await out(['apply', '-f', await filed('make.code', 'Hire', { workflow: 'make', step: 'code', agent: 'implementer' }, 'mill')]),
      /^hires\/make\.code (created|configured)$/m,
    );
    assert.match(
      await out(['apply', '-f', await filed('make.code', 'Hire', { workflow: 'make', step: 'code', agent: 'reviewer' }, 'mill')]),
      /^hires\/make\.code configured$/m,
    );
    assert.match(await out(['get', 'factories', '-o', 'wide']), /make\/code ← reviewer/);
    assert.equal(await out(['delete', 'hires/make.code', '-n', 'mill']), 'hires/make.code deleted\n');
  });
  s.test('a schedule is applied, the listing says its next fire, and delete takes it back; a second one finds none', async () => {
    const make = (cron: string) => filed('make', 'Schedule', { cron, brief: 'Read the stats' }, 'mill');
    assert.match(await out(['apply', '-f', await make('0 9 * * 1')]), /^schedules\/make created$/m);
    assert.match(await out(['apply', '-f', await make('0 8 * * 1')]), /^schedules\/make configured$/m);
    assert.match(await out(['get', 'schedules', '-n', 'mill']), /^make .*0 8 \* \* 1/m);
    assert.equal(await out(['delete', 'schedules/make', '-n', 'mill']), 'schedules/make deleted\n');
    assert.notEqual((await nemia(['delete', 'schedules/make', '-n', 'mill'])).code, 0);
  });
  s.test('a volume is applied by its whole path, its switches rewritten, and delete takes it off; a changed path is refused', async () => {
    const notes = path.join(here, 'notes');
    const name = 'notes';
    const volume = (spec: object) => filed(name, 'Volume', { path: notes, readOnly: false, ...spec }, 'mill');
    const misnamed = await nemia(['apply', '-f', await filed('docs', 'Volume', { path: notes, readOnly: true }, 'mill')]);
    assert.equal(misnamed.code, 2);
    assert.ok(misnamed.err.includes('metadata.name to notes'), misnamed.err);
    assert.match(await out(['apply', '--no-trust', '-f', await volume({})]), /^volumes\/notes created$/m);
    assert.match(await out(['get', 'factories']), new RegExp(`Claude Code: ${notes}`), '--no-trust leaves the writable volume untrusted');
    assert.match(await out(['apply', '-f', await volume({ claudeMd: true, skills: false })]), /^volumes\/notes configured$/m);
    assert.match(await out(['get', 'volumes/notes', '-n', 'mill', '-o', 'yaml']), /claudeMd: true\n[\s\S]*skills: false/);
    const elsewhere = await nemia(['apply', '-f', await filed(name, 'Volume', { path: repo, readOnly: false }, 'mill')]);
    assert.equal(elsewhere.code, 2);
    assert.ok(elsewhere.err.includes('nemia delete volumes/notes'), elsewhere.err);
    assert.equal(await out(['delete', 'volumes/notes', '-n', 'mill']), 'volumes/notes deleted\n');
  });
  s.test('a server is applied, `get mcpservers` lists it, and delete takes it off', async () => {
    const server = (url: string) => filed('docs', 'McpServer', { type: 'http', url, headers: { 'X-Team': 'mill' } }, 'mill');
    assert.match(await out(['apply', '-f', await server('https://a.example/mcp')]), /^mcpservers\/docs created$/m);
    assert.match(await out(['apply', '-f', await server('https://b.example/mcp')]), /^mcpservers\/docs configured$/m);
    const listed = await out(['get', 'mcpservers', '-n', 'mill']);
    assert.match(listed, /^NAME +ORIGIN +TYPE +RUNS +STATE +TOOLS +ERROR/m);
    assert.match(listed, /^docs +http +https:\/\/b\.example\/mcp +\S+/m);
    assert.equal(await out(['get', 'mcpservers/docs', '-n', 'mill', '-o', 'name']), 'mcpservers/docs\n');
    const seen: Array<{ url: string; accept: string }> = [];
    const lease = path.join(store.root, 'daemon.json');
    const proxy = http.createServer((req, res) => {
      seen.push({ url: req.url ?? '', accept: String(req.headers['accept'] ?? '') });
      const headers = Object.fromEntries(
        Object.entries(req.headers).flatMap(([k, v]) => (typeof v === 'string' && k !== 'host' ? [[k, v]] : [])),
      );
      void fetch(new URL(req.url ?? '/', store.url), { headers }).then(async (answered) => {
        res.writeHead(answered.status, { 'content-type': answered.headers.get('content-type') ?? 'application/json' });
        res.end(await answered.text());
      });
    });
    await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve));
    const address = proxy.address();
    assert.ok(address !== null && typeof address === 'object');
    fs.writeFileSync(lease, JSON.stringify({ url: `http://127.0.0.1:${address.port}` }));
    try {
      await out(['get', 'mcpservers/docs', '-n', 'mill', '-o', 'name']);
      await out(['get', 'mcpservers/docs', '-n', 'mill', '-o', 'json']);
    } finally {
      fs.writeFileSync(lease, JSON.stringify({ url: store.url }));
      proxy.closeAllConnections();
      await new Promise((resolve) => proxy.close(resolve));
    }
    const reads = seen.filter((s) => s.url.endsWith('/mcpservers/docs'));
    assert.equal(reads.length, 2, JSON.stringify(seen));
    assert.ok(reads[0]?.accept.startsWith(METADATA_ACCEPT), 'a name alone asks for the metadata');
    assert.ok(reads[0]?.accept.includes('application/json;q=0.9'), 'and offers the full object');
    assert.ok(!reads[1]?.accept.includes(METADATA_ACCEPT), 'a json read asks for the object whole');
    const none = await nemia(['get', 'mcpservers/none', '-n', 'mill', '-o', 'name']);
    assert.equal(none.code, 2, none.err);
    assert.equal(await out(['delete', 'mcpservers/docs', '-n', 'mill']), 'mcpservers/docs deleted\n');
    assert.doesNotMatch(await out(['get', 'mcpservers', '-n', 'mill']), /docs/);
  });
  s.test('`factory words --rules` writes the words of stdin, prints them bare, and removes them with --clear-rules', async () => {
    assert.match(await out(['factory', 'words', 'mill', '--rules', '-'], 'Keep it short.\n'), /^mill: rules written to /m);
    assert.match(await out(['factory', 'words', 'mill']), /^Keep it short\.$/m);
    assert.match(await out(['factory', 'words', 'mill', '--rules', 'RULES.md']), /^mill: rules written to /m);
    assert.match(await out(['factory', 'words', 'mill']), /^Say what you changed\.$/m);
    assert.match(await out(['factory', 'words', 'mill', '--clear-rules']), /^mill: rules removed, /m);
    assert.match(await out(['factory', 'words', 'mill', '--clear-rules']), /^mill has no rules to remove$/m);
  });
  s.test(
    '`factory words --store`, then `--instruction` writes its words from a file, and `--clear-instruction` takes them off once',
    async () => {
      assert.match(await out(['factory', 'words', 'mill', '--store']), /^mill: instruction kept in the store: /m);
      assert.match(await out(['factory', 'words', 'mill', '--instruction', 'NEMIA.md']), /^mill: instruction written to /m);
      assert.match(await out(['factory', 'words', 'mill']), /^The mill presses drafts\.$/m);
      assert.match(await out(['factory', 'words', 'mill', '--clear-instruction']), /^mill: instruction removed, /m);
      assert.match(await out(['factory', 'words', 'mill', '--clear-instruction']), /^mill has no instruction in the store to remove$/m);
    },
  );
  s.test('`trust` asks nothing of a harness here', async () => {
    assert.equal((await nemia(['factory', 'trust', 'mill'])).code, 0);
  });
  s.test('REFUSED, exit 2: a file that is not a spec, a rules file that is not there, before anything is asked', async () => {
    const notASpec = await nemia(['apply', '-f', await filed('docs', 'McpServer', { type: 'ftp', url: 'https://a.example/mcp' }, 'mill')]);
    assert.equal(notASpec.code, 2);
    const bare = await nemia(['apply', '-f', await filed('files', 'McpServer', { command: 'npx', args: ['some-server'] }, 'mill')]);
    assert.equal(bare.code, 2);
    assert.match(bare.err, /"package"/, 'a bare command is told to give its package');
    await refused(['factory', 'words', 'mill', '--rules', 'nowhere.md'], 2, path.join(here, 'nowhere.md'));
  });
  s.test(
    'REFUSED, exit 2, by the api: an apply of a factory whose hires differ is Invalid, and one that is not filed is refused',
    async () => {
      const differing = await nemia([
        'apply',
        '-f',
        await editedFile('mill', (spec) => {
          spec.hires = { 'make/code': 'implementer' };
        }),
      ]);
      assert.equal(differing.code, 2);
      assert.match(differing.err, /\(Invalid\)$/m);
      const hired = await nemia(['apply', '-f', await filed('mill', 'Factory', { hires: { 'make/code': 'implementer' }, volumes: [] })]);
      assert.equal(hired.code, 2);
      const ghost = await nemia(['apply', '-f', await filed('ghost', 'Factory', { hires: {}, volumes: [] })]);
      assert.equal(ghost.code, 2);
      const stale = await nemia([
        'apply',
        '-f',
        await filed('mill', 'Factory', { hires: {}, volumes: [{ name: 'mill', path: repo, readOnly: false }] }, undefined, '1'),
      ]);
      assert.equal(stale.code, 1, 'a stale version is a Conflict, exit 1');
    },
  );
  s.test('`nemia edit` opens the object in the editor and applies what it leaves; a file left as it was writes nothing', async () => {
    const same = await nemia(['edit', 'factories/mill'], '', { EDITOR: 'true' });
    assert.equal(same.code, 0, same.err);
    assert.match(same.out, /^factories\/mill unchanged/m);
    const script = path.join(here, 'editor.sh');
    write(script, '#!/bin/sh\nsed -i.bak "s/revisions: .*/revisions: follow/" "$1"\n');
    fs.chmodSync(script, 0o755);
    const changed = await nemia(['edit', 'factories/mill'], '', { EDITOR: script });
    assert.equal(changed.code, 0, changed.err);
    assert.match(changed.out, /^factories\/mill configured$/m);
    assert.match(await out(['get', 'factories', '-o', 'wide']), /\bfollow\b/);
  });
  s.test(
    '`factory secret set` keeps what stdin holds but its last line break, and says no value back; `unset` and `delete` take it',
    async () => {
      const VALUE = 'marker-52c1';
      const set = await nemia(['factory', 'secret', 'set', 'mill', 'github', 'token'], `${VALUE}\n`);
      assert.equal(set.code, 0, set.err);
      assert.equal(JSON.parse(fs.readFileSync(path.join(store.root, 'secrets', 'mill', 'github'), 'utf8')).token.value, VALUE);
      const listed = await out(['get', 'secrets', '-n', 'mill']);
      assert.match(listed, /^github /m);
      const typed = await nemia(['factory', 'secret', 'set', 'mill', 'github', 'token', VALUE], '');
      assert.equal(typed.code, 2, 'a value typed as an argument is refused');
      const empty = await nemia(['factory', 'secret', 'set', 'mill', 'github', 'token'], '\n');
      assert.equal(empty.code, 2);
      const terminal = { NODE_OPTIONS: '--import=data:text/javascript,process.stdin.isTTY=true' };
      const shown = await nemia(['factory', 'secret', 'set', 'mill', 'github', 'shown'], `${VALUE}\n`, terminal);
      assert.equal(shown.code, 2, 'a value typed at a terminal is refused');
      assert.doesNotMatch(await out(['get', 'secrets', '-n', 'mill', '-o', 'json']), /shown/);
      const removed = await nemia(['factory', 'secret', 'unset', 'mill', 'github', 'token']);
      assert.equal(removed.code, 0, removed.err);
      assert.equal((await nemia(['delete', 'secrets/github', '-n', 'mill'])).code, 2, 'nothing is left of it');
      assert.doesNotMatch(JSON.stringify([set, listed, empty, removed]), new RegExp(VALUE));
    },
  );
  s.test('a Secret deleted while a server names it says who waits', async () => {
    const server = {
      type: 'stdio',
      package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' },
      args: [],
      env: { TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } },
    };
    const recorded = await nemia(['apply', '-f', await filed('notes', 'McpServer', server, 'mill')]);
    assert.equal(recorded.code, 0, recorded.err);
    await nemia(['factory', 'secret', 'set', 'mill', 'github', 'token'], 'one');
    const said = await out(['delete', 'secrets/github', '-n', 'mill']);
    assert.match(said, /notes/);
    assert.match(await out(['get', 'secrets', '-n', 'mill']), /^github /m);
  });
  s.test('REFUSED: a fate that is no word of it, and the choices of another kind, exit 2 and delete nothing', async () => {
    for (const argv of [
      ['delete', 'factories/mill', '--products', 'some'],
      ['delete', 'factories/mill', '--delete-branches'],
      ['delete', 'secrets/github', '-n', 'mill', '--products', 'keep'],
      ['delete', 'runs/r-1', '--cancel-runs'],
    ])
      assert.equal((await nemia(argv)).code, 2, argv.join(' '));
    assert.match(await out(['get', 'factories']), /^mill /m);
  });
  s.test('`delete factories/mill` waits for the daemon to be done with it, and the listing holds the default alone', async () => {
    const deleted = out(['delete', 'factories/mill', '--products', 'delete']);
    const passed = () => deletionPassOver(store.env).then(() => undefined);
    let said: string | undefined;
    while (said === undefined) said = await Promise.race([deleted, passed()]);
    assert.equal(said, 'factories/mill deleted: 0 runs removed\n');
    const listed = await out(['get', 'factories']);
    assert.doesNotMatch(listed, /^mill /m);
    assert.match(listed, /^default +every run and card that names no factory/m);
  });
});
