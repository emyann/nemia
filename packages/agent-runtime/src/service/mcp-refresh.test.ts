/**
 * The refresh of the tokens the sessions at work use, on a pass (`tokensKept`): which tasks' tokens are refreshed, that one asked for
 * lately is not asked for again, and when the pass says the next is due. How long until a refresh is `refreshTurnOf`'s, proved by
 * `contracts/mcp-token.contract.ts`; that the engine's tick runs it is held by `test/mcp-token-helper.boundary.test.ts`.
 */
import { afterAll, afterEach, beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { scratch } from 'test-kit/scratch';
import { fold, type Event } from '../core/index.ts';
import { heldToken, holdToken, REFRESH_MARGIN_MS, tokenFileOf } from '../harness/mcp-token.ts';
import { withClaudeHanded } from '../harness/claude/handed.ts';
import { codexSignInCopy } from '../harness/codex/handed.ts';
import { mcpKeyOf } from '../harness/claude/store.ts';
import type { RemoteMcpServer } from '../harness/seam.ts';
import { until } from '../waits/index.ts';
import { claudeSources, heldSources, homeSources, REFRESH_RETRY_MS, tokensKept } from './mcp-refresh.ts';

const provider = setupServer();
beforeAll(() => provider.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  provider.resetHandlers();
  vi.unstubAllEnvs();
});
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
  const keep = tokensKept(scope, heldSources(root), retryMs);
  const answers: (number | null)[] = [];
  for (const views of passes) answers.push(await Effect.runPromise(keep(views)));
  await Effect.runPromise(Scope.close(scope, Exit.void));
  return answers;
};

describe('claudeSources: a pass keeps the copies of the walled Claude Code sessions in flight', () => {
  test('a due browser sign-in is refreshed where its session was handed a copy, and asked of no unwalled one, other harness or settled task', async () => {
    const [root, store] = [scratch('ae-claude-refresh-'), scratch('ae-claude-refresh-store-')];
    vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', store);
    const [walled, bare, settled] = [serverAt('walled'), serverAt('bare'), serverAt('settled')];
    const expiresAt = 1;
    const entries = [walled, bare, settled].map((s) => [mcpKeyOf('github', s), { accessToken: 'at-1', refreshToken: 'rt', expiresAt }]);
    fs.writeFileSync(path.join(store, '.credentials.json'), JSON.stringify({ mcpOAuth: Object.fromEntries(entries) }));
    const asked: string[] = [];
    const asks = {
      server: async (_: unknown, __: string, server: RemoteMcpServer) => void asked.push(server.url),
      login: async () => void asked.push('login'),
    };
    const at = { root, asks };
    for (const s of [walled, settled]) await withClaudeHanded(at, { name: 'n', brief: '', cwd: root, config: { mcp: { github: s } } });
    asked.length = 0;
    const scope = Scope.makeUnsafe();
    const keep = tokensKept(
      scope,
      claudeSources(at, (harness) => harness === undefined),
    );
    const views = [viewed('a', walled, STARTED), viewed('b', bare, STARTED), viewed('c', settled, STARTED, SETTLED)];
    assert.equal(await Effect.runPromise(keep(views)), REFRESH_RETRY_MS, 'the pass looks again after the pause');
    const others = tokensKept(
      scope,
      claudeSources(at, () => false),
    );
    assert.equal(await Effect.runPromise(others(views)), null);
    await Effect.runPromise(Scope.close(scope, Exit.void));
    assert.deepEqual(asked, [walled.url]);
  });
});

describe('homeSources: a pass keeps the copy of the sign-in the walled sessions of one harness read', () => {
  const PLAIN: RemoteMcpServer = { type: 'http', url: 'https://plain.example/mcp' };
  const isCodex = (harness: string | undefined) => harness === undefined;

  test('kept for a task in flight on that harness; none for another harness, a settled task, or before one was handed it', async (t) => {
    const [root, host] = [scratch('ae-codex-refresh-'), scratch('ae-codex-refresh-host-')];
    vi.stubEnv('CODEX_HOME', host);
    const plant = (key: string) =>
      fs.writeFileSync(path.join(host, 'auth.json'), JSON.stringify({ auth_mode: 'apikey', OPENAI_API_KEY: key }));
    plant('sk-1');
    const copy = codexSignInCopy(() => 'codex')(root);
    const working = [viewed('a', PLAIN, STARTED)];
    assert.deepEqual(homeSources(copy, isCodex)(working), [], 'no walled session was handed it yet');
    fs.mkdirSync(path.dirname(copy.file));
    assert.deepEqual(homeSources(copy, () => false)(working), []);
    assert.deepEqual(homeSources(copy, isCodex)([viewed('b', PLAIN, STARTED, SETTLED)]), []);
    const scope = Scope.makeUnsafe();
    const keep = tokensKept(scope, homeSources(copy, isCodex), 0);
    const pass = async () => {
      await Effect.runPromise(keep(working));
      await until(t, () => fs.existsSync(copy.file) && copy.leftMs(Date.now()) === null, 'the copy to say what the host holds');
      return (JSON.parse(fs.readFileSync(copy.file, 'utf8')) as { OPENAI_API_KEY: string }).OPENAI_API_KEY;
    };
    assert.equal(await pass(), 'sk-1');
    plant('sk-2');
    assert.equal(await pass(), 'sk-2');
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });
});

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
