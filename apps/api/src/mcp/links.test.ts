/**
 * A repository read on the MCP port, by the SDK's own client: a search then a read at the commit it answered, and a file read as a
 * resource (links.ts), whose first content is the note of the commit it was read at, whole or in parts. What each read answers is the
 * package's (`packages/agent-orchestrator/src/repository/repository.test.ts`).
 */
import { PERSON_TOKEN } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { testEngine } from 'agent-runtime/testing';
import { addFactory, testPlace } from 'agent-orchestrator/testing';
import type { RepositoryLines, RepositoryMatches } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';
import { ANSWER_BOUND } from './bound.ts';

const REPO = path.join(scratch('nemia-api-links-'), 'app');
const LONG = Array.from({ length: 3_000 }, (_, i) => `line ${i} of the long file`).join('\n');
fs.mkdirSync(REPO);
addFactory({ name: 'mill', volumes: [`${REPO}:rw`] });

const stand = eachTest(() => {
  fs.rmSync(REPO, { recursive: true, force: true });
  fs.mkdirSync(REPO);
  const made = testPlace();
  made.world.repository(REPO, { 'a.txt': 'one\ntwo\n', 'docs/été 1.md': '# two\n', 'long.txt': LONG });
  return made;
});
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const VOLUME = '/api/namespaces/mill/volumes/app';
const NESTED = `files/${encodeURIComponent('docs/été 1.md')}`;

/** The SDK's client connected to the app's port as the person. */
async function connected() {
  const client = new Client({ name: 'repository-test', version: '0.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch: async (url, init) => app().request(url, init),
      requestInit: { headers: { authorization: `Bearer ${PERSON_TOKEN}` } },
    }),
  );
  return client;
}

/** What the tool `name` answered, read as JSON. */
const called = async <T>(client: Client, name: string, args: Record<string, unknown>) => {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as { text?: string }[];
  assert.notEqual(result.isError, true, first?.text);
  return JSON.parse(first?.text ?? '') as T;
};

test('on the port, a search then a read at the commit it answered, after the branch moved', async () => {
  const client = await connected();
  const at = { namespace: 'mill', name: 'app' };
  const found = await called<RepositoryMatches>(client, 'repo_search', { ...at, pattern: '^two', limit: 1 });
  const [match] = found.items;
  assert.ok(match);
  stand().world.branch(REPO, 'main', { 'a.txt': 'moved\n' });
  const read = await called<RepositoryLines>(client, 'repo_lines', {
    ...at,
    file: match.path,
    ref: found.at.commit,
    from: match.line,
    limit: 1,
  });
  assert.deepEqual([read.at.commit, read.lines.map((line) => line.text)], [found.at.commit, [match.text]]);
  await client.close();
});

test('on the port, a nested file by its plain path, and a long file line by line to its end at one commit, though the branch moved', async () => {
  const client = await connected();
  const at = { namespace: 'mill', name: 'app' };
  const nested = await called<RepositoryLines>(client, 'repo_lines', { ...at, file: 'docs/été 1.md' });
  assert.deepEqual(
    nested.lines.map((line) => line.text),
    ['# two'],
  );
  const commit = stand().world.head(REPO);
  const read: string[] = [];
  let page = await called<RepositoryLines>(client, 'repo_lines', { ...at, file: 'long.txt', limit: 2_000 });
  stand().world.branch(REPO, 'main', { 'long.txt': 'moved\n' });
  while (page.next !== undefined) {
    read.push(...page.lines.map((line) => line.text));
    page = await called<RepositoryLines>(client, 'repo_lines', {
      ...at,
      file: 'long.txt',
      limit: 2_000,
      ref: page.at.commit,
      from: page.next,
    });
    assert.equal(page.at.commit, commit);
  }
  assert.equal([...read, ...page.lines.map((line) => line.text)].join('\n'), LONG);
  await client.close();
});

type Part = { uri: string; mimeType?: string; text?: string };

test('a file read as a resource opens with the note of its commit, a path of encoded slashes and a long file in parts alike', async () => {
  const client = await connected();
  const commit = stand().world.head(REPO);
  const read = await client.readResource({ uri: `nemia://${VOLUME}/${NESTED}/content` });
  const [note, file, ...rest] = read.contents as Part[];
  assert.equal(rest.length, 0);
  assert.ok(note?.text?.includes(commit), 'the note names the commit');
  assert.equal(file?.text, '# two\n');
  const slices: string[] = [];
  let at: string | undefined = `nemia://${VOLUME}/files/long.txt/content`;
  while (at !== undefined) {
    const contents = (await client.readResource({ uri: at })).contents as Part[];
    assert.equal(contents.length, 3, 'the commit, the part, the slice');
    assert.ok(contents.reduce((size, one) => size + (one.text?.length ?? 0), 0) <= ANSWER_BOUND, 'within the bound');
    assert.ok(contents[0]?.text?.includes(commit), 'each part names the commit it was cut at');
    slices.push(contents[2]?.text ?? '');
    stand().world.branch(REPO, 'main', { 'long.txt': 'moved\n' });
    at = contents[1]?.text?.split('\n').find((line) => line.startsWith('nemia://'));
  }
  assert.equal(slices.join(''), LONG, 'the parts are of one commit, though the branch moved');
  await client.close();
});
