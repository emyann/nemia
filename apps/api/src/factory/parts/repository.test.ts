/**
 * The volumes group's reads of a factory's repository (repository.ts) over the app: who may read them, the bytes' route and headers, and
 * a place that was not heard. What each read answers and refuses is the package's
 * (`packages/agent-orchestrator/src/repository/repository.test.ts`), and the same reads on the MCP port are `src/mcp/links.test.ts`'s.
 */
import { PERSON_TOKEN, root, userToken } from '../../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { PlaceService, RoleDoor, StoreRoot } from 'agent-orchestrator';
import { addFactory, testPlace } from 'agent-orchestrator/testing';
import type { Status } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../../test/placed.ts';

const AREA = scratch('nemia-api-repository-');
const REPO = path.join(AREA, 'app');
fs.mkdirSync(REPO);
addFactory({ name: 'mill', volumes: [`${REPO}:rw`] });

const stand = eachTest(() => {
  fs.rmSync(REPO, { recursive: true, force: true });
  fs.mkdirSync(REPO);
  const made = testPlace();
  made.world.repository(REPO, { 'a.txt': 'one\ntwo\n', 'docs/été 1.md': '# two\n', 'page.html': '<p>two</p>' });
  return made;
});
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const VOLUME = '/api/namespaces/mill/volumes/app';
const NESTED = `files/${encodeURIComponent('docs/été 1.md')}`;
const READS = ['files', 'files/a.txt', 'files/a.txt/content', 'search?pattern=two', 'commits'];

const got = (url: string, token = PERSON_TOKEN) => app().request(`${VOLUME}/${url}`, { headers: { authorization: `Bearer ${token}` } });

/** The user `user` bound in the factory `mill` to a Role that reads `resources` alone. */
const reader = (user: string, resources: string[]) => {
  Effect.runSync(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      const at = { namespace: 'mill', name: user, since: '2026-12-03T00:00:00.000Z' };
      yield* door.roles.write({ ...at, spec: { rules: [{ resources, resourceNames: [], verbs: ['get'] }] } });
      yield* door.bindings.write({ ...at, spec: { roleRef: { kind: 'Role', name: user }, subjects: [{ kind: 'User', name: user }] } });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
  return userToken(`repository-${user}`, user);
};

const statuses = async (token: string) => Promise.all(READS.map(async (url) => (await got(url, token)).status));

test('the built-in view reads all five; REFUSED 403, each, for a role that reads the volumes alone', async () => {
  const granted = await statuses(userToken('repository-viewer', 'viewer', 'view'));
  assert.deepEqual(granted, [200, 200, 200, 200, 200]);
  const alone = reader('alone', ['volumes']);
  assert.equal((await got('', alone)).status === 403, false);
  assert.deepEqual(await statuses(alone), [403, 403, 403, 403, 403]);
  const files = reader('files', ['volumes/files']);
  assert.deepEqual(await statuses(files), [200, 200, 403, 403, 403], 'each resource is granted by its own name');
});

test('a file is served as its bytes, sandboxed, with its own name and the address it stays at', async () => {
  const res = await got(`${NESTED}/content?ref=main`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '# two\n');
  assert.equal(res.headers.get('content-disposition'), "inline; filename*=UTF-8''%C3%A9t%C3%A9%201.md");
  const address = res.headers.get('content-location') ?? '';
  assert.equal(new URL(address, 'http://a').searchParams.get('ref'), stand().world.head(REPO));
  const again = await app().request(address, { headers: { authorization: `Bearer ${PERSON_TOKEN}` } });
  assert.equal(await again.text(), '# two\n', 'the address answers the same bytes');
  const page = await got('files/page.html/content');
  assert.match(page.headers.get('content-security-policy') ?? '', /sandbox/, 'a page of the repository runs nothing');
});

test('a place that was not heard is ReadFailed, to be asked again, and never an empty answer', async () => {
  const { place } = stand();
  const deaf = {
    ...stand(),
    layer: PlaceService.layer({
      ...place,
      ask: (verb, request) =>
        Effect.map(place.ask(verb, request), (outcome) =>
          verb === 'list' ? { unread: { verb, said: 'no answer', at: '2026-12-03T00:00:00.000Z' } } : outcome,
        ),
    }),
  };
  const res = await appOver(standIn(), deaf).request(`${VOLUME}/files`, { headers: { authorization: `Bearer ${PERSON_TOKEN}` } });
  const body = (await res.json()) as Status;
  assert.deepEqual([res.status, body.reason], [502, 'ReadFailed']);
});
