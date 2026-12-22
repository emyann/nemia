/**
 * The twenty routes that were the person's alone (the catalogs' writes, a factory's access mode, the folders, the pairing approval and
 * first-visit link, the readiness fixes and turn, the tokens, the upgrade, the word that sessions run with no wall) are `admin`'s alone
 * now, judged by roles like any call. One table walks each route for a session bound to nothing, a session bound to `edit`, a session
 * bound to `admin`, a user of each built-in role and the owner: before, any session was refused `person-only` and any user passed; now
 * only a caller an `admin` binding holds passes the roles, and a session is refused `NoUser` where the route mints a token for the user
 * who approves, and `PersonOnly` where it allows sessions to run with no wall or takes that back. Statuses and refusal words are
 * asserted, never a sentence. An allowed caller's request is shaped to do nothing (a catalog, a folder, a need, a tag that does not
 * exist), so its answer is whatever the route answers after the roles, never 403.
 *
 * On the stand-ins: the runtime's test engine and the test place.
 */
import { PERSON_TOKEN, root, userToken } from './harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { testEngine } from 'agent-runtime/testing';
import { Effect } from 'effect';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest, engineFor } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

/** A request as a client sends one, presenting `bearer`. */
const send = (method: string, url: string, bearer: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: { ...BOARD, authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const reasonOf = async (res: Response) =>
  ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
    ?.causes?.[0]?.reason;

/** A route: its method, its path and a body of its shape that does nothing; `mints` where it mints a token for the caller's
 * user, `person` where no session passes it, whatever its roles. */
type Route = { readonly method: string; readonly url: string; readonly body?: unknown; readonly mints?: true; readonly person?: true };

/** The twenty routes. */
const ROUTES = [
  { method: 'POST', url: '/api/catalogs', body: { source: '/no/such/repository' } },
  {
    method: 'PUT',
    url: '/api/catalogs/nosuch',
    body: { metadata: { name: 'nosuch' }, spec: { source: '/no/such/repository', trust: 'trusted' } },
  },
  { method: 'POST', url: '/api/catalogs/nosuch/update', body: {} },
  { method: 'POST', url: '/api/catalogs/nosuch/install', body: { plugin: 'nosuch' } },
  { method: 'POST', url: '/api/catalogs/nosuch/plugins/nosuch/update', body: {} },
  { method: 'DELETE', url: '/api/catalogs/nosuch' },
  { method: 'PUT', url: '/api/factories/default/access', body: { mode: 'record' } },
  { method: 'GET', url: '/api/folders?path=/no/such/folder' },
  { method: 'POST', url: '/api/folders/repository', body: { path: '/no/such/folder' } },
  { method: 'POST', url: '/api/repositories', body: { name: 'person-routes' } },
  { method: 'POST', url: '/api/pairings/approve', body: { code: 'no-such-code' }, mints: true },
  { method: 'POST', url: '/api/links', body: {}, mints: true },
  { method: 'POST', url: '/api/readiness/fixes', body: { need: 'nosuch' } },
  { method: 'POST', url: '/api/readiness/turns', body: { harness: 'nosuch' } },
  { method: 'GET', url: '/api/tokens' },
  { method: 'POST', url: '/api/tokens', body: { name: 'person-routes-minted', user: 'person-routes-nobody' } },
  { method: 'DELETE', url: '/api/tokens/nosuch' },
  { method: 'POST', url: '/api/upgrades', body: { tag: '../nosuch' } },
  { method: 'PUT', url: '/api/wall/bare', body: {}, person: true },
  { method: 'DELETE', url: '/api/wall/bare', person: true },
] satisfies readonly Route[];

/** A session of the agent `agent`, filed on the stand-in engine and working. */
const sessionOf = (agent: string) => {
  const task = `t-person-routes-${agent}`;
  const token = Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent,
        holds: 'agent',
        factory: null,
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );
  Effect.runSync(engineFor(standIn()).file({ id: task, brief: 'Be on.', cwd: root, harness: 'claude' }));
  standIn().settle(task, 'working');
  return token;
};

/** Binds the built-in ClusterRole `role` to the agent `agent`, written by the owner. */
const bindAgent = async (agent: string, role: string) => {
  const spec = { roleRef: { kind: 'ClusterRole', name: role }, subjects: [{ kind: 'Agent', name: agent }] };
  assert.equal((await send('PUT', `/api/clusterrolebindings/person-routes-${agent}`, PERSON_TOKEN, spec)).status, 200, agent);
};

/** A caller of the table: who it is, its token, whether an `admin` binding holds it, and whether it is a session. */
type Caller = { readonly label: string; readonly bearer: string; readonly admin: boolean; readonly session: boolean };

test('REFUSED 403: no route of the twenty is passed by a caller without an admin binding; each is passed by one that has it', async () => {
  const none = sessionOf('person-routes-none');
  const edit = sessionOf('person-routes-edit');
  const admin = sessionOf('person-routes-admin');
  await bindAgent('person-routes-edit', 'edit');
  await bindAgent('person-routes-admin', 'admin');
  const callers = [
    { label: 'a session bound to nothing', bearer: none, admin: false, session: true },
    { label: 'a session bound to edit', bearer: edit, admin: false, session: true },
    { label: 'a session bound to admin', bearer: admin, admin: true, session: true },
    { label: 'a user bound to view', bearer: userToken('person-routes-view', 'person-routes-view', 'view'), admin: false, session: false },
    {
      label: 'a user bound to edit',
      bearer: userToken('person-routes-editor', 'person-routes-editor', 'edit'),
      admin: false,
      session: false,
    },
    {
      label: 'a user bound to admin',
      bearer: userToken('person-routes-admin-user', 'person-routes-admin-user', 'admin'),
      admin: true,
      session: false,
    },
    { label: 'the owner', bearer: PERSON_TOKEN, admin: true, session: false },
  ] satisfies readonly Caller[];
  const wrong: string[] = [];
  for (const caller of callers)
    for (const route of ROUTES) {
      const res = await send(route.method, route.url, caller.bearer, route.body);
      const reason = res.status === 403 ? await reasonOf(res) : undefined;
      const expected = !caller.admin
        ? 'Ungranted'
        : caller.session && 'mints' in route
          ? 'NoUser'
          : caller.session && 'person' in route
            ? 'PersonOnly'
            : undefined;
      if (res.status === 403 ? reason !== expected : expected !== undefined)
        wrong.push(
          `${caller.label}: ${route.method} ${route.url} answered ${res.status} ${reason ?? ''}, expected ${expected ?? 'not 403'}`,
        );
    }
  assert.deepEqual(wrong, []);
});
