/**
 * The refresh of the tokens the sessions at work use, on a pass (`tokensKept`): which tasks' tokens are refreshed, that one asked for
 * lately is not asked for again, and when the pass says the next is due. How long until a refresh is `refreshTurnOf`'s, proved by
 * `contracts/mcp-token.contract.ts`; that the engine's tick runs it is held by `test/mcp-token-helper.boundary.test.ts`.
 */
import { afterAll, afterEach, beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Exit, Scope } from 'effect';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { scratch } from 'test-kit/scratch';
import { fold, type Event } from '../core/index.ts';
import { heldToken, holdToken, REFRESH_MARGIN_MS, tokenFileOf } from '../harness/mcp-token.ts';
import type { RemoteMcpServer } from '../harness/seam.ts';
import { REFRESH_RETRY_MS, tokensKept } from './mcp-refresh.ts';

const provider = setupServer();
beforeAll(() => provider.listen({ onUnhandledFrame: 'error' }));
afterEach(() => provider.resetHandlers());
afterAll(() => provider.close());

const FROM = { tokenEndpoint: 'https://provider.example/token', clientId: 'cid' };
const HOUR_S = 3600;
const at = new Date(0).toISOString();
const serverAt = (host: string) =>
  ({ type: 'http', url: `https://${host}.example/mcp`, oauth: { clientId: 'cid' } }) satisfies RemoteMcpServer;

/** A task on `server`, as a pass views it: filed, then what `events` say. */
const viewed = (id: string, server: RemoteMcpServer, ...events: Event[]) => ({
  state: fold(id, [{ kind: 'filed', at, brief: 'work', cwd: '/x', queued: false, config: { mcp: { github: server } } }, ...events]),
});
const STARTED: Event = { kind: 'starting', at, attempt: 1 };
const SETTLED: Event = { kind: 'settled', at, outcome: 'stopped' };

/** A store with a token held for each of `servers`, living `seconds`, and a provider that answers with `answer`; what it was asked. */
const held = (servers: readonly RemoteMcpServer[], seconds: number, answer: () => Response) => {
  const root = scratch('ae-mcp-refresh-');
  const asked: (string | null)[] = [];
  provider.use(
    http.post(FROM.tokenEndpoint, async ({ request }) => {
      asked.push(new URLSearchParams(await request.text()).get('refresh_token'));
      return answer();
    }),
  );
  for (const s of servers) {
    const grant = { accessToken: 'at-1', refreshToken: `rt-${s.url}`, expiresInSeconds: seconds, refreshExpiresInSeconds: null };
    holdToken(root, 'github', s, grant, FROM);
  }
  return { root, asked };
};
const granted = () => HttpResponse.json({ access_token: 'at-2', refresh_token: 'rt-2', expires_in: 28_800 });

/** Each of `passes` run in one engine's scope, which is then closed and so has waited for the refreshes; what each answered. */
const passed = async (root: string, passes: readonly Parameters<ReturnType<typeof tokensKept>>[0][], retryMs?: number) => {
  const scope = Scope.makeUnsafe();
  const keep = tokensKept(root, scope, retryMs);
  const answers: (number | null)[] = [];
  for (const views of passes) answers.push(await Effect.runPromise(keep(views)));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  return answers;
};

describe('tokensKept: a pass refreshes the due tokens of the tasks in flight', () => {
  test('a due token of a task in flight is refreshed, not cut as the engine closes; one of a settled or a waiting task is not', async () => {
    const [working, settled, waiting] = [serverAt('working'), serverAt('settled'), serverAt('waiting')];
    const { root, asked } = held([working, settled, waiting], 60, granted);
    const views = [viewed('a', working, STARTED), viewed('b', settled, STARTED, SETTLED), viewed('c', waiting)];
    const answers = await passed(root, [views]);
    assert.deepEqual(answers, [REFRESH_RETRY_MS], 'the pass did not wait for it, and looks again after the pause');
    assert.deepEqual(asked, [`rt-${working.url}`]);
    assert.equal(await heldToken(tokenFileOf(root, 'github', working)), 'at-2');
  });

  test('two tasks on one server make one request', async () => {
    const server = serverAt('shared');
    const { root, asked } = held([server], 60, granted);
    await passed(root, [[viewed('a', server, STARTED), viewed('b', server, STARTED)]]);
    assert.equal(asked.length, 1);
  });

  test('a refresh that failed is not asked for again before the pause, and is after it', async () => {
    const server = serverAt('down');
    const views = [viewed('a', server, STARTED)];
    const before = held([server], 60, () => HttpResponse.error());
    const [, second] = await passed(before.root, [views, views], 60_000);
    assert.equal(before.asked.length, 1);
    assert.ok(typeof second === 'number' && second > 0 && second <= 60_000, String(second));
    const after = held([server], 60, () => HttpResponse.error());
    await passed(after.root, [views, views], 0);
    assert.equal(after.asked.length, 2);
  });

  test('it answers the time to the soonest refresh, and null where no token is held', async () => {
    const [soon, late] = [serverAt('soon'), serverAt('late')];
    const { root, asked } = held([soon], HOUR_S, granted);
    holdToken(
      root,
      'github',
      late,
      { accessToken: 'at', refreshToken: 'rt', expiresInSeconds: 8 * HOUR_S, refreshExpiresInSeconds: null },
      FROM,
    );
    const [due, none] = await passed(root, [
      [viewed('a', late, STARTED), viewed('b', soon, STARTED)],
      [viewed('c', serverAt('unsigned'), STARTED)],
    ]);
    const most = HOUR_S * 1000 - REFRESH_MARGIN_MS;
    assert.ok(typeof due === 'number' && due <= most && due > most - 60_000, String(due));
    assert.equal(none, null);
    assert.equal(asked.length, 0);
  });
});
