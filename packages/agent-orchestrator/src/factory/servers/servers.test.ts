/**
 * A factory's MCP server record: what it refuses, what its store keeps, and what its writes keep.
 *
 * Which header is refused, and for what, is proved (`contracts/server-header.contract.ts`): here, that a write asks it, names the header's
 * field and writes nothing. A bare command is refused against the same command given its package.
 *
 * The store takes its root as a required `home: string`, so every call here names this file's own scratch root and nothing reads the
 * person's: that is what `test/root-given.test.ts` holds for the whole package, and this file is the fixture that shows it.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { storeGiven } from '../../../test/config-given.ts';
import { DEFAULT_NAMESPACE } from '../factory.ts';
import { factoryServerRefusal, factoryServersRefusal, isLocalServer, serverNameRefusal } from './servers.ts';
import { builtinServers } from './servers.store.ts';
import { factoryText, plantKey, readFactoryServers, recordText, writeFactoryServers } from '../../../testing.ts';
import { serversKey } from '../door/index.ts';
import { Effect } from 'effect';
import { FORMER_HEADER_MASK } from '../../former/header-mask.ts';
import { FACTORY_SERVER_ADD, FACTORY_SERVER_RM } from './servers.verb.ts';
import { handled } from '../../../test/typed.ts';
import type { Env } from '../../config/config.store.ts';

const ROOT = scratch('wf-servers-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };

/** The hosted GitHub server as a factory records it: a toolset header, and the facts of an OAuth client with no secret. */
const GITHUB = {
  type: 'http',
  url: 'https://api.githubcopilot.com/mcp/',
  headers: { 'X-MCP-Toolsets': 'actions,repos' },
  oauth: { clientId: 'Iv23liQBfm9prqhvXkuY', callbackPort: 8791 },
} as const;

test("a factory's server record round-trips, and one with no server is removed rather than left empty", () => {
  assert.equal(recordText(ROOT, serversKey('pipao')), undefined, 'none written');
  assert.deepEqual(readFactoryServers(ROOT, 'pipao'), {}, 'and a reader that only reads takes an empty record');
  writeFactoryServers(ROOT, 'pipao', { github: GITHUB });
  assert.deepEqual(readFactoryServers(ROOT, 'pipao'), { github: GITHUB });
  writeFactoryServers(ROOT, 'pipao', {});
  assert.equal(recordText(ROOT, serversKey('pipao')), undefined, 'removed, so a re-read finds none rather than an empty map');
});

test('the store writes under the root it is given and no other: two roots, one factory name, two records', () => {
  const other = scratch('wf-servers-other-');
  writeFactoryServers(ROOT, 'twice', { github: GITHUB });
  writeFactoryServers(other, 'twice', { docs: { type: 'sse', url: 'https://docs.example/mcp' } });
  assert.deepEqual(Object.keys(readFactoryServers(ROOT, 'twice')), ['github'], "the first root's record");
  assert.deepEqual(Object.keys(readFactoryServers(other, 'twice')), ['docs'], "and the second root's, written beside it and not over it");
  writeFactoryServers(ROOT, 'twice', {});
  writeFactoryServers(other, 'twice', {});
});

test('the servers Nemia ships: an absent folder is none, a file that does not read is left out, and the rest are offered', () => {
  const dir = path.join(scratch('wf-shipped-'), 'servers');
  assert.deepEqual(builtinServers(dir), [], 'git commits no empty directory, so an absent folder is no error');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'github.json'), JSON.stringify(GITHUB));
  fs.writeFileSync(path.join(dir, 'broken.json'), 'not json');
  fs.writeFileSync(path.join(dir, 'local.json'), JSON.stringify({ command: 'npx' }));
  fs.writeFileSync(path.join(dir, 'two words.json'), JSON.stringify(GITHUB));
  fs.writeFileSync(path.join(dir, 'notes.md'), 'read me');
  assert.deepEqual(
    builtinServers(dir),
    [{ name: 'github', ...GITHUB }],
    'one bad shipped file blanks no form: the broken, the local and the ill-named are left out',
  );
});

test('a record a newer tick wrote keeps the keys this one does not name — beside a server, and beside the servers — through a write', () => {
  plantKey(
    ROOT,
    serversKey('later'),
    JSON.stringify({ servers: { github: { ...GITHUB, mood: 'bright' } }, checked: '2026-10-21T00:00:00.000Z' }),
  );
  const read = readFactoryServers(ROOT, 'later');
  assert.equal((read.github as unknown as { mood: string }).mood, 'bright', 'a Struct would strip it; a StructWithRest keeps it');
  const kept = () => JSON.parse(recordText(ROOT, serversKey('later')) ?? '{}') as { checked?: string; servers: Record<string, unknown> };
  assert.equal(kept().checked, '2026-10-21T00:00:00.000Z', 'and the key beside the servers is read too, not only the one inside one');

  writeFactoryServers(ROOT, 'later', { ...read, docs: { type: 'sse', url: 'https://docs.example/mcp' } });
  assert.equal(
    kept().checked,
    '2026-10-21T00:00:00.000Z',
    'a newer tick downgrades to this one and adds a server: what it wrote beside the servers is still there, which is what the rest is for',
  );
  assert.equal((kept().servers.github as { mood: string }).mood, 'bright', 'and so is the key beside that server');
  assert.deepEqual(Object.keys(kept().servers), ['github', 'docs'], 'with the server the write added');

  writeFactoryServers(ROOT, 'later', {});
  assert.equal(
    recordText(ROOT, serversKey('later')),
    undefined,
    'the last server gone, the record goes whole: no stamp of a record that is not there',
  );
});

test('REFUSED: a server record that does not read, naming the record, its wrong field and the command that writes it again', () => {
  plantKey(ROOT, serversKey('broken'), 'not json');
  assert.throws(
    () => readFactoryServers(ROOT, 'broken'),
    (e: Error & { _tag?: string; details?: unknown }) => {
      assert.deepEqual([e._tag, e.details], ['Invalid', { kind: 'Factory', name: 'broken' }]);
      return true;
    },
  );
  plantKey(ROOT, serversKey('broken'), JSON.stringify({ servers: { github: { type: 'ftp', url: 'x' } } }));
  assert.throws(
    () => readFactoryServers(ROOT, 'broken'),
    (e: Error & { _tag?: string; details?: unknown }) => {
      assert.deepEqual(
        [e._tag, e.details],
        ['Invalid', { kind: 'Factory', name: 'broken', causes: [{ reason: 'FieldValueInvalid', field: 'servers.github.type' }] }],
        'the first wrong field, as a cause',
      );
      return true;
    },
  );
});

test('the default factory is given a record of its own, and no factory record is written for it', () => {
  writeFactoryServers(ROOT, DEFAULT_NAMESPACE, { github: GITHUB });
  assert.deepEqual(readFactoryServers(ROOT, DEFAULT_NAMESPACE), { github: GITHUB }, 'every run and card that names no factory runs in it');
  assert.equal(factoryText(ROOT, DEFAULT_NAMESPACE), undefined, 'the default factory is still no record');
});

test('REFUSED: a bare command, told to give its package; the same command as a program of a package at an exact version is kept', () => {
  assert.match(factoryServerRefusal({ command: 'npx', args: ['-y', 'some-server'] })!, /"package"/);
  const pkg = { registryType: 'npm', identifier: 'some-server', version: '1.2.3' };
  assert.equal(factoryServerRefusal({ type: 'stdio', package: pkg, command: 'some-server', args: ['--headless'] }), undefined);
  assert.match(
    factoryServerRefusal({ type: 'stdio', package: { ...pkg, version: 'latest' } })!,
    /"package\.version"/,
    'read by the local rules',
  );
});

test("a local server's record round-trips beside a remote one's", () => {
  const files = {
    type: 'stdio',
    package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' },
    command: 'some-server',
    args: ['--output', '${WF_STEP_FILES}'],
    env: { LOG_LEVEL: 'debug' },
  } as const;
  writeFactoryServers(ROOT, 'local', { files, github: GITHUB });
  assert.deepEqual(readFactoryServers(ROOT, 'local'), { files, github: GITHUB });
});

test("REFUSED: a url that is no address, a transport the harness loads nothing from, headers that are no map, and a name that is no server's", () => {
  assert.match(factoryServerRefusal({ type: 'http', url: 'api.githubcopilot.com' })!, /`url` is the address it is reached at/);
  assert.match(factoryServerRefusal({ type: 'http' })!, /`url` is the address it is reached at/);
  assert.match(factoryServerRefusal({ type: 'http', url: '' })!, /`url` is the address it is reached at/);
  assert.match(factoryServerRefusal({ url: 'https://e.example/mcp' })!, /transport is "http" or "sse".*Give "type": "http"/s);
  assert.match(factoryServerRefusal({ type: 'ftp', url: 'https://e.example/mcp' })!, /transport is "http" or "sse"/);
  assert.equal(typeof factoryServerRefusal({ type: 'http', url: 'https://e.example/mcp', headers: 'X' }), 'string');
  assert.match(factoryServerRefusal('github')!, /A server is \{ "type": "http"/);
  assert.match(serverNameRefusal('two words')!, /is not a server's name: letters, digits, - and _/);
  assert.match(serverNameRefusal('')!, /A server is named, and this name is empty/);
  assert.equal(serverNameRefusal('local_docs'), undefined);
  assert.match(factoryServersRefusal({ github: GITHUB, 'two words': GITHUB })!, /`two words`: .*is not a server's name/);
  assert.equal(factoryServersRefusal({ github: GITHUB }), undefined);
});

describe("a server's headers as a write takes them: plain text or a key of a Secret, kept as written, any other refused by its field", () => {
  let root!: string;
  beforeAll(() => {
    root = scratch('wf-servers-headers-');
  });
  const REFERENCE = { valueFrom: { secretKeyRef: { name: 'docs', key: 'authorization' } } };
  type Refused = { _tag?: string; details?: { causes?: { field: string }[] } };
  const add = async (headers: Record<string, unknown>) => {
    const program = storeGiven(
      root,
      ENV,
    )(
      FACTORY_SERVER_ADD.handler({
        factory: DEFAULT_NAMESPACE,
        server: 'docs',
        url: 'https://docs.example/mcp',
        headers: headers as never,
      }),
    ) as unknown as Effect.Effect<{ server: { headers?: unknown } }, Refused>;
    return Effect.runPromise(program).then(
      (answer) => answer.server.headers,
      (err: Refused) => [err._tag, err.details?.causes?.[0]?.field],
    );
  };
  const recorded = () => recordText(root, serversKey(DEFAULT_NAMESPACE));

  test('plain text and an Authorization that names a key are answered and recorded as written', async () => {
    const headers = { 'X-Toolsets': 'repos', Authorization: REFERENCE };
    assert.deepEqual(await add(headers), headers);
    const { docs } = readFactoryServers(root, DEFAULT_NAMESPACE);
    assert.deepEqual(docs === undefined || isLocalServer(docs) ? undefined : docs.headers, headers);
  });

  for (const [why, name, value] of [
    ['a credential in plain text', 'Authorization', 'Bearer planted-value'],
    ['a credential in plain text, however it is cased', 'authorization', 'Bearer planted-value'],
    ['the mask a release before this one served', 'X-Key', FORMER_HEADER_MASK],
    ['a reference that names no key', 'X-Key', { valueFrom: {} }],
  ] as const)
    test(`REFUSED Invalid by the header's field, the record as it was: ${why}`, async () => {
      const before = recorded();
      assert.deepEqual(await add({ 'X-Toolsets': 'fresh', [name]: value }), ['Invalid', `spec.headers.${name}`]);
      assert.equal(recorded(), before);
    });

  test('REFUSED Invalid: one header given twice, by two spellings of its name', async () => {
    const before = recorded();
    assert.equal(((await add({ 'X-Key': 'a', 'x-key': 'b' })) as unknown[])[0], 'Invalid');
    assert.equal(recorded(), before);
  });

  test('a refusal never says the value it refuses', () => {
    const said = factoryServerRefusal({
      type: 'http',
      url: 'https://docs.example/mcp',
      headers: { Authorization: 'Bearer planted-value' },
    });
    assert.ok(said !== undefined && !said.includes('planted-value'));
  });
});

test('REFUSED: removing a server the record does not hold is NotFound naming the McpServer, and a factory not filed is NotFound naming the Factory', async () => {
  const refusedWith = (run: Promise<unknown>) =>
    run.then(
      () => assert.fail('it was not refused'),
      (err: { _tag?: string; details?: unknown }) => [err._tag, err.details],
    );
  assert.deepEqual(await refusedWith(handled(FACTORY_SERVER_RM, { factory: DEFAULT_NAMESPACE, server: 'ghost' }, { env: ENV })), [
    'NotFound',
    { kind: 'McpServer', name: 'ghost' },
  ]);
  assert.deepEqual(await refusedWith(handled(FACTORY_SERVER_RM, { factory: 'nowhere', server: 'ghost' }, { env: ENV })), [
    'NotFound',
    { kind: 'Factory', name: 'nowhere' },
  ]);
});
