/**
 * The session token, as a run meets it: a step's session is filed a token of its try's own in its environment (`SESSION_TOKEN`), the
 * store keeps only its digest's record, and the api's question — who a request is from (`sessionCaller`) — answers the step's agent while
 * the try is the live one, `session-ended` once it settled or a later try replaced it, `unknown-token` for one the store never minted,
 * and the person for none. Nemia's session is filed one too, in no factory. A standing token is its holder — the person, or an agent —
 * whatever the route needs, until it is retired by name; none, where the route needs one, is refused. `nemia token add`, `ls` and `rm` as
 * the api calls them. A step's check and a command node are filed a token of their own, their agent's, refused once their task settled.
 * Kinds are asserted, never sentences.
 *
 * Its store is its own at `ROOT`, given as `ENV`.
 */
import { dropRecord, keysUnder, plantRecord, recordText, runRecord } from '../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { teamCopy } from './team.ts';
import { staged, story } from './story.ts';
import { advanceRun, startRun, runWith, retryRun } from '../src/runner.ts';
import { SESSION_TOKEN } from '../src/filed/filed.ts';
import { artifactsDir } from '../src/record/record.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { sessionCaller } from '../src/token/caller.verb.ts';
import type { TokenNeed } from '../src/token/token.ts';
import { tokenDigest, mintToken, mintPersonToken, revokePersonToken } from '../src/token/token.store.ts';
import { TOKEN_ADD, TOKEN_LS, TOKEN_RM } from '../src/token/commands.verb.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { handled, typed } from './typed.ts';
import { SAY } from '../src/say/commands.verb.ts';
import { Conflict } from '../src/runner.ts';
import { COMMAND_WORDS } from 'objects';
import type { Place } from '../src/runner.ts';
import type { Engine } from '../src/cli/flags.ts';

const ROOT = scratch('wf-session-token-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
process.env.NEMIA_DAEMON_START = 'off';
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
/**
 * A command line as a person types it: a verb the client holds (`objects`' `COMMAND_WORDS`) run on its entry's handler (`typed`), as the
 * api runs it; any other through this CLI's `main`.
 */
const typedOrMain = (argv: string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) =>
  COMMAND_WORDS.some((w) => w.name === argv[0] || w.name.startsWith(`${argv[0]} `))
    ? typed(argv, e, undefined, place, env)
    : main(argv, e, undefined, place, env);
const stage = staged({ runWith, main: typedOrMain, engineOf, env: ENV });

/** A repository of the stage's place with one file, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  return repo;
};

/** A workflow folder of one step, `implement`, then `review` after it. */
const folder = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nplace: git\n---\nimplement it\n');
  fs.writeFileSync(path.join(dir, 'review.md'), '---\nafter: implement\nplace: git\n---\nreview it\n');
  return dir;
};

/** One pass over the run `id` on the stage's engine. */
const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));

/** The token the engine's task `id` was filed in its environment. */
const tokenOf = (id: string) => stage.board().tasks.get(id)?.spec.config?.env?.[SESSION_TOKEN];

/** Who a request presenting `token` is from, to a route that needs `need` of it, over the stage's engine and the store's root. */
const callerBy = (token: string | undefined, need?: TokenNeed) => stage.runWith(stage.board().e, sessionCaller(token, need));

/** Every session token's record the store keeps, by its digest, with its text. */
const tokenFiles = () =>
  keysUnder(ROOT, '/registry/tokens/').map((key) => ({
    name: key.slice('/registry/tokens/'.length),
    text: recordText(ROOT, key) ?? '',
  }));

describe('a step is filed a session token, which names its agent while its try is live and is refused once it ends', () => {
  const s = story(test);
  let id = '';
  let token = '';
  s.test("the filed session's environment carries a token of its own, 32 bytes in base64url", async () => {
    const run = await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: folder() }));
    id = run.id;
    assert.deepEqual((await pass(id)).filed, ['implement']);
    token = tokenOf(`${id}-implement`) ?? '';
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  });
  s.test('the store keeps only the record its digest names, never the token in the clear', () => {
    const files = tokenFiles();
    const mine = files.filter((f) => f.name === tokenDigest(token));
    assert.equal(mine.length, 1);
    const { workflow, ...kept } = JSON.parse(mine[0].text) as { workflow: string };
    assert.match(workflow, /^wf-/);
    assert.deepEqual(kept, {
      agent: 'implement',
      holds: 'step',
      factory: 'default',
      run: id,
      step: 'implement',
      attempt: 1,
      task: `${id}-implement`,
    });
    assert.ok(
      files.every((f) => !f.name.includes(token) && !f.text.includes(token)),
      'no file holds the token itself',
    );
  });
  s.test('a request presenting it is the agent of its step, in its factory and run', async () => {
    const caller = await callerBy(token);
    assert.ok(caller.kind === 'agent');
    assert.match(caller.workflow ?? '', /^wf-/);
    assert.deepEqual(caller, {
      kind: 'agent',
      agent: 'implement',
      holds: 'step',
      factory: 'default',
      run: id,
      workflow: caller.workflow,
      step: 'implement',
      token: null,
      roles: null,
      asks: false,
    });
  });
  s.test('a program presenting none, to what needs none, is the person under no token', async () => {
    assert.deepEqual(await callerBy(undefined), { kind: 'person', token: null });
  });
  s.test('once its try settled, the token is refused session-ended', async () => {
    stage.board().settle(`${id}-implement`, 'failed', { outcome: 'blocked', summary: 'stuck', artifacts: [], needs: null });
    assert.deepEqual(await callerBy(token), { kind: 'refused', reason: 'session-ended' });
  });
  s.test('a later try is filed a new token, live, while the first stays refused', async () => {
    await stage.runWith(stage.board().e, retryRun(id, 'implement', { mode: 'fresh' }));
    await pass(id);
    const second = tokenOf(`${id}-implement-try2`) ?? '';
    assert.match(second, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(second, token);
    assert.equal((await callerBy(second)).kind, 'agent');
    assert.deepEqual(await callerBy(token), { kind: 'refused', reason: 'session-ended' });
  });
  s.test('a token whose record the store does not hold is refused unknown-token', async () => {
    dropRecord(ROOT, `/registry/tokens/${tokenDigest(token)}`);
    assert.deepEqual(await callerBy(token), { kind: 'refused', reason: 'unknown-token' });
  });
});

describe("a step's check is filed a token of its own, which names the step's agent while the check runs and is refused once it ends", () => {
  const s = story(test);
  let id = '';
  let token = '';
  s.test("the check filed once its step signed off carries a token of its own, not its session's", async () => {
    const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
    fs.writeFileSync(path.join(dir, 'implement.md'), '---\nplace: git\ncheck: npm test\n---\nimplement it\n');
    id = (await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: dir }))).id;
    await pass(id);
    stage.board().settle(`${id}-implement`, 'succeeded', { outcome: 'done', summary: 'done', artifacts: [], needs: null });
    await pass(id);
    token = tokenOf(`${id}-implement-check`) ?? '';
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(token, tokenOf(`${id}-implement`));
  });
  s.test("a request presenting it is the step's agent, in its run", async () => {
    const caller = await callerBy(token);
    assert.deepEqual(caller.kind === 'agent' ? [caller.agent, caller.run, caller.step] : caller, ['implement', id, 'implement']);
  });
  s.test('once the check settled, its token is refused session-ended', async () => {
    stage.board().settle(`${id}-implement-check`, 'succeeded', undefined, 0);
    assert.deepEqual(await callerBy(token), { kind: 'refused', reason: 'session-ended' });
  });
});

describe('a command node is filed once its parent signed off, its line run on the command harness under a token of the agent it names', () => {
  const s = story(test);
  let id = '';
  const node = () => `${id}-file-notes`;
  s.test('implement signs off: the next pass files the node, its line run by sh, its answer file named in its environment', async () => {
    const dir = path.join(teamCopy(), 'notes');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'implement.md'), '---\nplace: git\nagent: implementer\n---\nimplement it\n');
    fs.writeFileSync(
      path.join(dir, 'file-notes.md'),
      '---\nafter: implement\nplace: git\nagent: implementer\nrun: node notes.ts file\n---\n',
    );
    id = (await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: dir }))).id;
    assert.deepEqual((await pass(id)).filed, ['implement']);
    assert.equal(stage.board().tasks.has(node()), false, 'a node waits on its parent');
    stage.board().settle(`${id}-implement`, 'succeeded', { outcome: 'done', summary: 'done', artifacts: [], needs: null });
    await pass(id);
    const spec = stage.board().tasks.get(node())?.spec;
    assert.deepEqual(spec?.config?.command, ['sh', '-c', 'node notes.ts file']);
    assert.ok(spec?.config?.env?.WF_ANSWER, 'the answer file the script writes is named in its environment');
    assert.equal(
      spec?.config?.env?.WF_PARENT_ARTIFACTS,
      path.resolve(artifactsDir(ROOT, { id }, 'implement')),
      "its first parent's files folder is named in its environment",
    );
  });
  s.test('a request presenting its token is the agent it names, at the node', async () => {
    const caller = await callerBy(tokenOf(node()));
    assert.deepEqual(caller.kind === 'agent' ? [caller.agent, caller.run, caller.step] : caller, ['implementer', id, 'file-notes']);
    assert.equal(
      caller.kind === 'agent' ? caller.token : 'not an agent',
      null,
      "no standing token: the api judges no verb's class for it, a removal included",
    );
  });
  s.test('once it settled, its token is refused session-ended', async () => {
    const token = tokenOf(node());
    stage.board().settle(node(), 'succeeded', undefined, 0);
    assert.deepEqual(await callerBy(token), { kind: 'refused', reason: 'session-ended' });
  });
});

describe("a session that is no run's is live while its task has not settled, in no factory", () => {
  test('live while filed and unsettled, ended once settled', async () => {
    const task = 'nemia-session-token';
    const token = mintToken(ROOT, {
      agent: 'nemia',
      holds: 'agent',
      factory: null,
      run: null,
      workflow: null,
      step: null,
      attempt: 1,
      task,
    });
    assert.deepEqual(await callerBy(token), { kind: 'refused', reason: 'session-ended' });
    await Effect.runPromise(stage.board().e.file({ id: task, brief: 'be on', cwd: ROOT, restartPolicy: 'Always' }));
    assert.deepEqual(await callerBy(token), {
      kind: 'agent',
      agent: 'nemia',
      holds: 'agent',
      factory: null,
      run: null,
      workflow: null,
      step: null,
      token: null,
      roles: null,
      asks: false,
    });
    stage.board().settle(task, 'succeeded', undefined);
    assert.deepEqual(await callerBy(token), { kind: 'refused', reason: 'session-ended' });
  });
});

describe('a standing token is its holder whatever the route needs, until retired by name; none is refused where a route needs one', () => {
  test('no token: the person where the route needs none, refused token-required where it needs any', async () => {
    assert.deepEqual(await callerBy(undefined, 'none'), { kind: 'person', token: null });
    for (const need of ['token', 'standing'] as const)
      assert.deepEqual(await callerBy(undefined, need), { kind: 'refused', reason: 'token-required' }, need);
  });
  test("a person's token is the person under its name, on a route that needs none, any token, or a standing one", async () => {
    const token = mintPersonToken(ROOT, 'laptop');
    for (const need of ['none', 'token', 'standing'] as const)
      assert.deepEqual(await callerBy(token, need), { kind: 'person', token: 'laptop' }, need);
    revokePersonToken(ROOT, 'laptop');
    for (const need of ['none', 'token', 'standing'] as const)
      assert.deepEqual(await callerBy(token, need), { kind: 'refused', reason: 'unknown-token' }, `${need}, once removed`);
  });
  test('a token minted before holders were said, a record with no holder, is the person under its name', async () => {
    const token = mintPersonToken(ROOT, 'old-laptop');
    const key = `/registry/persontokens/${tokenDigest(token)}`;
    assert.deepEqual(Object.keys(JSON.parse(recordText(ROOT, key) ?? '{}') as object).sort(), ['createdAt', 'name']);
    plantRecord(ROOT, key, JSON.stringify({ name: 'old-laptop', createdAt: '2026-01-01T00:00:00.000Z' }));
    assert.deepEqual(await callerBy(token, 'standing'), { kind: 'person', token: 'old-laptop' });
  });
  test("an agent's token is its agent under the token's name, in the factory it is bound to, holding its roles, in no run", async () => {
    const token = mintPersonToken(ROOT, 'ops', new Date(), {
      kind: 'agent',
      agent: 'operator',
      factory: 'a',
      roles: [{ kind: 'ClusterRole', name: 'edit' }],
    });
    for (const need of ['token', 'standing'] as const)
      assert.deepEqual(
        await callerBy(token, need),
        {
          kind: 'agent',
          agent: 'operator',
          holds: 'agent',
          factory: 'a',
          run: null,
          workflow: null,
          step: null,
          token: 'ops',
          roles: [{ kind: 'ClusterRole', name: 'edit' }],
          asks: false,
        },
        need,
      );
  });
  test("a live session's token is refused person-token-required where the route needs a standing one", async () => {
    const task = 'nemia-person-need';
    const token = mintToken(ROOT, {
      agent: 'nemia',
      holds: 'agent',
      factory: null,
      run: null,
      workflow: null,
      step: null,
      attempt: 1,
      task,
    });
    await Effect.runPromise(stage.board().e.file({ id: task, brief: 'be on', cwd: ROOT, restartPolicy: 'Always' }));
    assert.equal((await callerBy(token, 'token')).kind, 'agent');
    assert.deepEqual(await callerBy(token, 'standing'), { kind: 'refused', reason: 'person-token-required' });
  });
});

test('nemia token add mints a token for a holder, answered once; ls lists it by name and holder alone; rm retires it', async () => {
  const over = { env: ENV };
  const added = await handled(TOKEN_ADD, { name: 'cli-ops', agent: 'operator', clusterroles: 'view' }, over);
  assert.match(added.token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(
    { ...added, token: '', createdAt: '' },
    {
      name: 'cli-ops',
      holder: 'agent',
      agent: 'operator',
      roles: [{ kind: 'ClusterRole', name: 'view' }],
      token: '',
      createdAt: '',
      expired: false,
    },
  );
  assert.equal((await callerBy(added.token, 'standing')).kind, 'agent');

  const listed = await handled(TOKEN_LS, {}, over);
  const mine = listed.tokens.find((t) => t.name === 'cli-ops');
  assert.deepEqual(mine && { ...mine, createdAt: '' }, {
    name: 'cli-ops',
    holder: 'agent',
    agent: 'operator',
    roles: [{ kind: 'ClusterRole', name: 'view' }],
    createdAt: '',
    expired: false,
  });
  const text = JSON.stringify(listed);
  assert.ok(!text.includes(added.token) && !text.includes(tokenDigest(added.token)), 'neither the token nor its digest is listed');

  await assert.rejects(handled(TOKEN_ADD, { name: 'cli-ops' }, over), (err: unknown) => (err as { _tag?: string })._tag === 'Conflict');
  await assert.rejects(
    handled(TOKEN_ADD, { name: 'cli-x', factory: 'a' }, over),
    (err: unknown) => (err as { _tag?: string })._tag === 'Invalid',
  );
  for (const asked of [
    { name: 'cli-none', agent: 'operator' },
    { name: 'cli-unknown', agent: 'operator', clusterroles: 'no-such-role' },
    { name: 'cli-role', agent: 'operator', roles: 'reader' },
  ])
    await assert.rejects(
      handled(TOKEN_ADD, asked, over),
      (err: unknown) => (err as { _tag?: string })._tag === 'Invalid',
      JSON.stringify(asked),
    );
  await handled(TOKEN_RM, { name: 'cli-ops' }, over);
  assert.deepEqual(await callerBy(added.token), { kind: 'refused', reason: 'unknown-token' });
  await assert.rejects(handled(TOKEN_RM, { name: 'cli-ops' }, over), (err: unknown) => (err as { _tag?: string })._tag === 'Missing');
});

/**
 * `nemia say` to `runId`'s `implement` as the api takes it from a client presenting `token`: who calls read off the token
 * (`sessionCaller`, the need the api's routes ask: a token), refused (`Conflict`) where it names no live try, the caller as the api hands
 * it on.
 */
const sayAs = async (runId: string, token: string, ...words: string[]) => {
  const caller = await callerBy(token, 'token');
  if (caller.kind === 'refused') throw new Conflict({ message: `the token is refused: ${caller.reason}` });
  return stage.runWith(stage.board().e, SAY.handler({ runId, step: 'implement', text: words.join(' '), caller }));
};

describe("`nemia say` from a step's session says its words as its agent's, by the token in its environment; an ended one is refused", () => {
  const s = story(test);
  let id = '';
  let token = '';
  const heard = () =>
    stage
      .board()
      .tasks.get(`${id}-implement`)
      ?.said.map((x) => x.text) ?? [];
  s.test("a live step's token frames the words under its agent", async () => {
    const run = await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: folder() }));
    id = run.id;
    await pass(id);
    stage.board().settle(`${id}-implement`, 'working');
    token = tokenOf(`${id}-implement`) ?? '';
    await sayAs(id, token, 'Start', 'with', 'the', 'parser.');
    assert.deepEqual(heard(), ['The agent implement writes, not the person: Start with the parser.']);
  });
  s.test("an agent's standing token frames them under its agent; the person's token says them as ever", async () => {
    const ops = mintPersonToken(ROOT, 'say-ops', new Date(), {
      kind: 'agent',
      agent: 'operator',
      factory: null,
      roles: [{ kind: 'ClusterRole', name: 'edit' }],
    });
    const laptop = mintPersonToken(ROOT, 'say-laptop');
    await sayAs(id, ops, 'Cut', 'it.');
    await sayAs(id, laptop, 'Widen', 'it.');
    assert.deepEqual(heard().slice(1), ['The agent operator writes, not the person: Cut it.', 'Widen it.']);
  });
  s.test('REFUSED: a token whose try ended is a Conflict, never taken as the person, and nothing is said', async () => {
    stage.board().settle(`${id}-implement`, 'failed', { outcome: 'blocked', summary: 'stuck', artifacts: [], needs: null });
    await assert.rejects(sayAs(id, token, 'hello'), (err: Error & { exitCode?: number }) => {
      assert.equal(err.name, 'Conflict');
      assert.equal(err.exitCode, 2);
      return true;
    });
    assert.equal(heard().length, 3);
  });
});
