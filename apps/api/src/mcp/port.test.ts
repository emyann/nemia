/**
 * The MCP port at `/mcp` (`mcpPort`), spoken to by the SDK's own `Client` over a transport whose fetch goes into the app: with a person's
 * token it lists the generated tools and serves a call by the endpoint the tool is linked to, a refusal of that endpoint answered as a
 * tool's error; an agent's standing token, one the person minted for it, reaches it too; the gate in front of it refuses no token, a
 * session's token and a token never minted, each 401 by its word; and a call
 * still pending is told to its caller as progress, every interval, where the caller gave a progress token; and the feed's resources on
 * the modern era: declared subscribable, a listen of a view acknowledged and told of each new line, a read answering it, a URI no view
 * refused -32602 holding nothing, and a closed listen letting its view go; a file a tool reads handed over as a link, which a read of
 * the resource answers; and Nemia's skills by the Skills extension in both eras, every one of her skills folder listed, got and each
 * of its files read and checked against its digest and size, an unknown skill or file refused -32602. Statuses, refusal words and
 * whether an error carries words are asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine and the test place; a run planted as its record alone, nothing of it filed; the tokens
 * minted through the package's `TokenDoor` under the harness's store.
 */
import { NO_TOKEN, root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer, Schema } from 'effect';
import { Hono } from 'hono';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { SKILLS_EXTENSION_ID, SkillsClient } from '@modelcontextprotocol/client/ext/skills';
import { loadSkills } from '@modelcontextprotocol/server/ext/skills/node';
import { testEngine } from 'agent-runtime/testing';
import {
  approvalAsk,
  askText,
  keepSteps,
  markerText,
  plantFactory,
  plantKey,
  plantRun,
  runRecord,
  testPlace,
  plantCard,
} from 'agent-orchestrator/testing';
import { CLI_VERBS, NEMIA_SKILLS, storeConfigLayer, TABLE, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { parseWorkflow } from 'agent-orchestrator/workflow';
import { userToken } from '../../test/harness.ts';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';
import { until } from '../../test/waits.ts';
import { Beats } from '../layer.ts';
import {
  Api,
  type ApiGetName,
  type AuditEventList,
  type Decidable,
  EventList,
  isOutsideEdit,
  QUOTA_STATES,
  READS,
  RUN_STATES,
  type SelfSubjectAccessReview,
  Status,
} from 'objects';
import { ANSWER_BOUND, ANSWER_PART_KEY, PART_NOTE_ROOM, answerDigestOf, partTokenOf } from './bound.ts';
import { INSTRUCTIONS_BOUND } from './instructions.ts';
import { mcpPort, PORT_LIST_TTL_MS, SKILLS_CACHE_HINT } from './port.ts';
import { portTools } from './tools.ts';
import { FILES_EXTENSION } from './files.ts';
import { TASKS_EXTENSION } from './tasks.ts';
import { fileRead, fileUriOf } from './links.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

/** Nemia's skills as the port serves them, loaded strictly: a skill the catalog would drop with a warning fails the test instead. */
const SKILLS = loadSkills(NEMIA_SKILLS, { strict: true, cacheHint: SKILLS_CACHE_HINT });

/** A program over the token door of the harness's store, run. */
const door = <A, E>(use: (d: TokenDoorShape) => Effect.Effect<A, E>) =>
  Effect.runSync(
    Effect.gen(function* () {
      return yield* use(yield* TokenDoor);
    }).pipe(Effect.provide(tokenDoorAt(root))),
  );

/** The token door's shape, as the package's `TokenDoor` gives it. */
type TokenDoorShape = typeof TokenDoor extends { readonly defaultValue: () => infer S } ? S : never;

/** A token of the person's, minted for this file. */
const personToken = door((d) => d.standing.mint('port-laptop', 'owner', 'owner'));

/** A standing token the person minted for the user `operator`, bound to edit store-wide. */
const agentToken = userToken('port-ops', 'operator', 'edit');

/** A run planted as its record alone: one step, nothing of it filed yet. */
const planted = (id: string, taskId: string | null = null) => {
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Hold me',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-11-11T09:00:00.000Z',
      stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.' }]),
      steps: { implement: { taskId } },
    }),
  );
};

/**
 * A run of `design → implement`, started `--gate design`, whose design signed off asking two questions under its `open` field, one of which
 * takes several: it waits at its gate. With `checked`, its check ran beside it and passed; with `role`, its own gate names that role.
 */
const askingAtGate = (id: string, { checked = false, role }: { checked?: boolean; role?: string } = {}) => {
  const design = parseWorkflow(
    'design',
    `---\nkind: step\nplace: git\noutput: spec.schema.json\n${checked ? 'check: npm test\n' : ''}---\nDesign it.\n`,
    () =>
      JSON.stringify({
        type: 'object',
        properties: { open: { 'x-shape': 'questions', description: 'What is undecided.' } },
        required: ['open'],
        additionalProperties: false,
      }),
  );
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Ask at the gate',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-11-11T09:00:00.000Z',
      gates: ['design'],
      stepsFiles: keepSteps(root, [
        { ...design, after: [], ...(role === undefined ? {} : { gate: true as const, gateRole: role }) },
        { name: 'implement', after: ['design'], body: 'Implement it.' },
      ]),
      steps: {
        design: {
          taskId: `${id}-design`,
          branch: `wf/${id}/design`,
          ...(checked ? { check: { taskId: `${id}-design-check` } } : {}),
        },
        implement: { taskId: null },
      },
    }),
  );
  Effect.runSync(engineFor(standIn()).file({ id: `${id}-design`, brief: 'Design it.', cwd: '/code/app', harness: 'codex' }));
  standIn().settle(`${id}-design`, 'succeeded', {
    exitCode: 0,
    closeout: {
      outcome: 'done',
      summary: 'The design.',
      needs: null,
      artifacts: ['SPEC.md'],
      open: [
        {
          title: 'How is the card cut?',
          body: 'It is big.',
          options: [
            { label: 'small', meaning: 'The shape and the board first.' },
            { label: 'whole', meaning: 'All of it at once.' },
          ],
          recommended: 'small',
          multiple: false,
        },
        {
          title: 'Where do the answers go?',
          body: 'Either or both.',
          options: [
            { label: 'retry', meaning: 'Into the next try.' },
            { label: 'gate', meaning: 'With the approval.' },
          ],
          recommended: null,
          multiple: true,
        },
      ],
    },
  });
  if (!checked) return;
  Effect.runSync(engineFor(standIn()).file({ id: `${id}-design-check`, brief: 'npm test', cwd: '/code/app', harness: 'command' }));
  standIn().settle(`${id}-design-check`, 'succeeded', { exitCode: 0 });
};

/** A fetch of `on`, as a client off this machine's loopback sends it. */
const fetchInto =
  (on: () => { request: (input: string | URL, init?: RequestInit) => Response | Promise<Response> }) =>
  async (url: string | URL, init?: RequestInit) =>
    on().request(url, init);

/** The two eras a host speaks to the port in: the legacy by `initialize`, and the modern by `server/discover`. */
const ERAS = ['legacy', 'modern'] as const;
type Era = (typeof ERAS)[number];

/**
 * The SDK's client connected to `/mcp` of `on` in `era` (the client's default for `legacy`, pinned to the modern revision for `modern`),
 * presenting `token`, through `fetch` where given (a recording one), and checked to have arrived in that era.
 */
async function connected(
  on: Parameters<typeof fetchInto>[0],
  era: Era = 'legacy',
  token = personToken,
  fetch: (url: string | URL, init?: RequestInit) => Promise<Response> = fetchInto(on),
) {
  const client = new Client(
    { name: 'port-test', version: '0.0.0' },
    era === 'modern' ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {},
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch,
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  assert.equal(client.getProtocolEra(), era, `the client connected in the ${era} era`);
  return client;
}

/** A JSON-RPC message the port answered, read off a response as JSON or as the `data:` lines of a stream. */
type Answered = { id?: unknown; method?: string; result?: Record<string, unknown> };

/** Each message of a response's text, whether it is JSON or a stream of `data:` lines. */
const messagesOf = (text: string, contentType: string) =>
  contentType.includes('text/event-stream')
    ? text
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => JSON.parse(line.slice('data:'.length)) as Answered)
        .filter((m) => typeof m === 'object' && m !== null)
    : text.trim() === ''
      ? []
      : [JSON.parse(text) as Answered];

/** A fetch into `on` that keeps, for each request, the JSON-RPC method sent, the response's content type and the messages it answered. */
function recording(on: Parameters<typeof fetchInto>[0]) {
  const seen: { method: string | undefined; contentType: string; messages: Answered[] }[] = [];
  const into = fetchInto(on);
  const fetch = async (url: string | URL, init?: RequestInit) => {
    const res = await into(url, init);
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as { method?: string }) : {};
    const contentType = res.headers.get('content-type') ?? '';
    const text = await res.clone().text();
    seen.push({ method: body.method, contentType, messages: messagesOf(text, contentType) });
    return res;
  };
  return { fetch, seen, resultOf: (method: string) => seen.find((s) => s.method === method)?.messages.find((m) => m.result)?.result };
}

/** The first text a tool's result carries. */
const textOf = (result: object) => {
  const content = 'content' in result && Array.isArray(result.content) ? (result.content as { type: string; text?: string }[]) : [];
  return content.find((c) => c.type === 'text')?.text ?? '';
};

for (const era of ERAS)
  test(`${era}: with a person's token, tools/list lists the generated tools, wait, hold, cancel, decide and quota among them`, async () => {
    const client = await connected(app, era);
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const name of ['wait', 'hold', 'cancel', 'decide', 'daemon']) assert.ok(names.includes(name), name);
    const hold = tools.find((t) => t.name === 'hold');
    assert.equal(hold?.annotations?.readOnlyHint, false);
    assert.equal(hold?.inputSchema.type, 'object');
    await client.close();
  });

for (const era of ERAS)
  test(`${era}: tools/list offers a caller only the tools its roles grant: a view-bound caller is not offered token_ls, an admin-bound one is`, async () => {
    const offered = async (token: string) => {
      const client = await connected(app, era, token);
      const names = (await client.listTools()).tools.map((t) => t.name);
      await client.close();
      return names;
    };
    const viewer = await offered(userToken(`port-viewer-${era}`, `port-viewer-${era}`, 'view'));
    const admin = await offered(userToken(`port-admin-${era}`, `port-admin-${era}`, 'admin'));
    assert.ok(
      viewer.includes('get') && !viewer.includes('token_ls') && !viewer.includes('hold'),
      'a view-bound caller is offered reads alone',
    );
    assert.ok(admin.includes('token_ls') && admin.includes('hold'), 'an admin-bound caller is offered both');
  });

for (const era of ERAS)
  test(`${era}: no tool, for an admin-bound caller, reaches a harness's account sign-in or its code`, async () => {
    const client = await connected(app, era, userToken(`port-signin-${era}`, `port-signin-${era}`, 'admin'));
    const { tools } = await client.listTools();
    await client.close();
    const reaching = tools.filter((t) => JSON.stringify(t).includes('sign-ins')).map((t) => t.name);
    assert.deepEqual(reaching, []);
  });

for (const era of ERAS)
  test(`${era}: tools/call hold on a planted run holds it, through the endpoint the tool is linked to`, async () => {
    const id = `r-port-held-${era}`;
    planted(id);
    const client = await connected(app, era);
    const result = await client.callTool({ name: 'hold', arguments: { namespace: 'default', name: id, why: 'by the port' } });
    assert.notEqual(result.isError, true, textOf(result));
    assert.equal((result.structuredContent as { id?: string } | undefined)?.id, id);
    assert.ok(markerText(root, id, 'hold') !== undefined, 'the hold is written');
    await client.close();
  });

test("REFUSED: approve through the port is held to the role the gate names, an admin's as any other's, and the owner's is taken", async () => {
  const id = 'r-port-signed';
  askingAtGate(id, { role: 'signer' });
  const approve = async (token?: string) => {
    const client = await connected(app, 'legacy', token);
    const result = await client.callTool({
      name: 'approve',
      arguments: {
        namespace: 'default',
        name: id,
        step: 'design',
        message: 'Go.',
        answers: [
          { question: 'How is the card cut?', chose: ['small'] },
          { question: 'Where do the answers go?', chose: ['gate'] },
        ],
      },
    });
    await client.close();
    return result;
  };
  const refused = await approve(userToken('port-gate-admin', 'port-gate-admin', 'admin'));
  assert.equal(refused.isError, true);
  assert.ok(textOf(refused).includes('signer'), textOf(refused));
  assert.equal(askText(root, id, 'approve-design-1'), undefined);
  const taken = await approve();
  assert.notEqual(taken.isError, true, textOf(taken));
});

test('step carries no list of the files a try handed on, only how many, and with `keys` what they name alone', async () => {
  const id = 'r-port-narrow';
  askingAtGate(id, { checked: true });
  const client = await connected(app);
  const stepped = async (more: Record<string, string>) => {
    const result = await client.callTool({ name: 'step', arguments: { runId: id, step: 'design', ...more } });
    assert.notEqual(result.isError, true, textOf(result));
    return result.structuredContent as Record<string, unknown>;
  };
  const whole = (await stepped({})) as { tries: { closeout: { artifacts: unknown[]; artifactsLeftOut: number } }[] };
  assert.deepEqual([whole.tries[0]?.closeout.artifacts, whole.tries[0]?.closeout.artifactsLeftOut], [[], 1]);
  const narrow = await stepped({ keys: 'tries.check.verdict' });
  assert.deepEqual(narrow.answer, {
    tries: [{ try: 1, asked: { questions: 2, toDo: 0 }, check: { verdict: { result: 'passed', exit: 0 } } }],
  });
  await client.close();
});

test('say to a step nothing of which is filed keeps the words beside the run, for its first try', async () => {
  const id = 'r-port-said-ahead';
  planted(id);
  const client = await connected(app);
  const text = 'Keep it small.';
  const result = await client.callTool({ name: 'say', arguments: { namespace: 'default', name: id, step: 'implement', text } });
  assert.notEqual(result.isError, true, textOf(result));
  const answer = result.structuredContent as { try: number; kept?: unknown };
  assert.equal(answer.try, 1);
  assert.ok(answer.kept, 'kept, not said to a session');
  assert.deepEqual(
    runRecord(root, id).saidBefore?.implement?.map((said) => said.text),
    [text],
    'the store holds the words',
  );
  await client.close();
});

test('say to a step filed whose session has not begun keeps the words on its task, and says so', async () => {
  const id = 'r-port-said-queued';
  Effect.runSync(engineFor(standIn()).file({ id: 't-port-queued', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  planted(id, 't-port-queued');
  const client = await connected(app);
  const result = await client.callTool({
    name: 'say',
    arguments: { namespace: 'default', name: id, step: 'implement', text: 'Keep it small.' },
  });
  assert.notEqual(result.isError, true, textOf(result));
  const answer = result.structuredContent as { try: number; kept?: unknown; taskId?: string | null };
  assert.deepEqual([answer.kept, answer.try, answer.taskId], [true, 1, 't-port-queued']);
  await client.close();
});

test('REFUSED: a filing over the port is told the key of its tool to change and its values, also where the refusal is cut and its details left out', async () => {
  const keys = Array.from({ length: 600 }, (_, i) => `key-${i}`);
  const labelValues = { work: ['feature', 'fix'], ...Object.fromEntries(keys.map((key) => [key, ['a', 'b']])) };
  plantFactory(root, 'port-fixes', JSON.stringify({ volumes: [], labelValues }));
  const client = await connected(app);
  const filing = (label: string[]) =>
    client.callTool({ name: 'inbox_add', arguments: { namespace: 'port-fixes', body: 'port: Pick a value', label } });
  const one = await filing(['work=other']);
  assert.equal(one.isError, true);
  for (const said of ['inbox_add', 'label', '"work=feature"', '"work=fix"', '"work=other"'])
    assert.ok(textOf(one).includes(said), textOf(one));

  const many = await filing(keys.map((key) => `${key}=z`));
  const status = Schema.decodeUnknownSync(Status)(many.structuredContent);
  assert.equal(status.details, undefined, 'the details pass the bound');
  assert.ok(textOf(many).includes('"key-0=a", "key-0=b"'), 'the first way out is said all the same');
  assert.ok(textOf(many).length + JSON.stringify(many.structuredContent).length <= ANSWER_BOUND, 'within the bound');
  await client.close();
});

test('inbox_add files a card with the workflow it is given', async () => {
  const client = await connected(app);
  const result = await client.callTool({
    name: 'inbox_add',
    arguments: { namespace: 'default', body: '# port: Take a workflow\n\nBy its own key.\n', workflow: 'build' },
  });
  assert.notEqual(result.isError, true, textOf(result));
  const { metadata, spec } = result.structuredContent as { metadata: { name: string }; spec: { workflow?: string } };
  assert.ok(metadata.name);
  assert.equal(spec.workflow, 'build');
  await client.close();
});

test.for([
  ['workflow', 'workflow'],
  ['factory', 'namespace'],
] as const)('REFUSED: inbox_add given %s as a label names the key to give it by, %s', async ([key, given]) => {
  const client = await connected(app);
  const result = await client.callTool({
    name: 'inbox_add',
    arguments: { namespace: 'default', body: 'port: Label a card', label: [`${key}=x`] },
  });
  assert.equal(result.isError, true);
  assert.ok(textOf(result).includes(`\`${given}\``), textOf(result));
  await client.close();
});

for (const era of ERAS)
  test(`${era}: a tool's write is recorded once, as the person whose token the port was given; the port's own POST is not`, async () => {
    const id = `r-port-audited-${era}`;
    planted(id);
    const client = await connected(app, era);
    const result = await client.callTool({ name: 'hold', arguments: { namespace: 'default', name: id, why: 'to be recorded' } });
    assert.notEqual(result.isError, true, textOf(result));
    await client.close();
    const read = await app().request('/api/auditevents', { headers: { authorization: `Bearer ${personToken}` } });
    assert.equal(read.status, 200);
    const kept = ((await read.json()) as AuditEventList).items.flatMap((e) => (isOutsideEdit(e) ? [] : [e]));
    const mine = kept.filter((e) => e.objectRef?.name === id);
    assert.equal(mine.length, 1, 'the tool wrote once, and the record holds it once');
    assert.equal(mine[0]?.actor?.token, 'port-laptop');
    assert.equal(kept.filter((e) => e.requestURI.startsWith('/mcp')).length, 0, 'the port’s own POST wrote nothing');
  });

for (const era of ERAS)
  test(`${era}: tools/call daemon with include quota answers the subscription's quota, a state the api declares`, async () => {
    const client = await connected(app, era);
    const result = await client.callTool({ name: 'daemon', arguments: { include: 'quota' } });
    assert.notEqual(result.isError, true, textOf(result));
    const state = (result.structuredContent as { quota?: { state?: string } } | undefined)?.quota?.state ?? '';
    assert.ok((QUOTA_STATES as readonly string[]).includes(state), state);
    await client.close();
  });

for (const era of ERAS)
  test(`${era}: initialize or server/discover answers instructions under the bound a host keeps whole, every tool they name one tools/list lists`, async () => {
    const client = await connected(app, era);
    const instructions = client.getInstructions() ?? '';
    const { tools } = await client.listTools();
    const names = new Set(tools.map((t) => t.name));
    assert.ok(instructions.length > 0, 'the port sends instructions');
    assert.ok(instructions.length <= INSTRUCTIONS_BOUND, `${instructions.length} characters, at most ${INSTRUCTIONS_BOUND}`);
    const named = [...instructions.matchAll(/`([a-z][a-z_-]*)`/g)].map((m) => m[1]);
    for (const name of ['get', 'record', 'decide', 'approve', 'retry', 'inbox_add', 'inbox_start', 'say', 'step'])
      assert.ok(named.includes(name), `the instructions name ${name}`);
    for (const name of named) assert.ok(names.has(name), `${name}, named by the instructions, is a tool the port lists`);
    assert.ok(instructions.includes('skill://operate/SKILL.md'), 'the instructions point at the operate skill');
    const get = tools.find((t) => t.name === 'get');
    assert.ok(
      get !== undefined && 'fieldSelector' in (get.inputSchema.properties ?? {}),
      'get takes the fieldSelector the instructions give it',
    );
    const first = instructions.slice(instructions.indexOf('Start with:')).split('\n')[1] ?? '';
    assert.ok(first.startsWith('- `get`'), `the instructions start from get: ${first}`);
    for (const gone of ['ls', 'inbox']) assert.ok(!named.includes(gone), `the instructions name no ${gone} tool`);
    assert.ok(instructions.includes('fieldSelector: "status.state!=finished"'), 'the instructions select the runs in play');
    for (const state of RUN_STATES) assert.ok(instructions.includes(state), `the instructions say the state ${state}`);
    await client.close();
  });

test('the port says how a session is told of the feed without polling, most direct first, where an agent on wait or subscribe finds it', async () => {
  const client = await connected(app);
  const instructions = client.getInstructions() ?? '';
  const ways = ['nemia channel', 'notifications/resources/updated', '`wait` again from the cursor'].map((w) => instructions.indexOf(w));
  assert.ok(
    ways.every((at) => at >= 0),
    'the instructions name the channel, the listen stream and the fallback',
  );
  assert.deepEqual(
    [...ways].sort((a, b) => a - b),
    ways,
    'the channel first, then the listen stream, then waiting again',
  );
  assert.ok(ways[0] > instructions.indexOf('nemia:///api/events'), "said after the feed's resources");
  const { tools } = await client.listTools();
  const describedAs = (name: string) => tools.find((t) => t.name === name)?.description ?? '';
  const wait = describedAs('wait');
  assert.ok(wait.includes('fallback') && wait.includes('instructions'), 'wait says it is the fallback and the instructions name the rest');
  assert.ok(wait.includes('channel') && wait.includes('subscriptions/listen'), 'wait names the two ways that need no polling');
  await client.close();
});

test('the files a gate shows and does not ask about are read over the port apart from those asked about, each by its content, and one is declined by name', async () => {
  const id = 'r-port-files';
  const unasked = [{ path: 'docs/new.md', change: 'added', content: 'c0ffee' }];
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Show the files',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-11-11T09:00:00.000Z',
      stepsFiles: keepSteps(root, [
        { name: 'implement', after: [], body: 'Do it.', gate: true, gateFiles: { paths: ['docs/**'], changes: ['modified'] } },
        { name: 'land', after: ['implement'], body: 'Land it.' },
      ]),
      steps: {
        implement: {
          taskId: `${id}-implement`,
          branch: `wf/${id}/implement`,
          gateFiles: {
            taskId: `${id}-implement`,
            asked: '',
            base: 'abc123',
            head: 'def456',
            owed: [{ path: 'docs/a.md', change: 'modified', content: 'beef' }],
            unasked,
            unaskedMore: 3,
          },
        },
        land: { taskId: null },
      },
    }),
  );
  Effect.runSync(engineFor(standIn()).file({ id: `${id}-implement`, brief: 'Do it.', cwd: '/code/app', harness: 'codex' }));
  standIn().settle(`${id}-implement`, 'succeeded', {
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
  });
  const client = await connected(app);
  const decided = await client.callTool({ name: 'decide', arguments: { runId: id } });
  assert.notEqual(decided.isError, true, textOf(decided));
  const files = (decided.structuredContent as Decidable).gateFiles?.[0]?.files;
  const named = (list: readonly { path: string; change: string; content: string | null }[] = []) =>
    list.map(({ path: at, change, content }) => ({ path: at, change, content }));
  assert.deepEqual(named(files?.items), [{ path: 'docs/a.md', change: 'modified', content: 'beef' }]);
  assert.deepEqual([named(files?.unasked), files?.unaskedMore], [unasked, 3]);
  assert.match(files?.declineWith ?? '', /--decline-file/);
  assert.ok(textOf(decided).includes('docs/new.md'), 'the words of the answer name it too');
  const given = (answer: 'accept' | 'decline') => ({
    name: 'approve',
    arguments: {
      namespace: 'default',
      name: id,
      step: 'implement',
      decided: { how: 'relayed', of: 'ann' },
      files: [
        { path: 'docs/a.md', answer: 'accept' },
        { path: 'docs/new.md', answer, content: 'c0ffee', ...(answer === 'decline' && { message: 'say it plainly' }) },
      ],
    },
  });
  const yes = await client.callTool(given('accept'));
  assert.equal(yes.isError, true, 'a yes to a file nobody is asked about is refused');
  const no = await client.callTool(given('decline'));
  assert.notEqual(no.isError, true, textOf(no));
  const sent = no.structuredContent as { sentBack?: { step: string }; decided?: unknown };
  assert.equal(sent.sentBack?.step, 'implement');
  assert.deepEqual(sent.decided, { how: 'relayed', of: 'ann' }, 'the tool takes whose decision it was, and answers it');
  await client.close();
});

test("an agent answers a gate's questions over the port as the tools say: decide lists them, an approval of their titles and labels is taken", async () => {
  const id = 'r-port-asks';
  askingAtGate(id);
  const client = await connected(app);
  const { tools } = await client.listTools();
  for (const name of ['approve', 'retry']) {
    const said = (tools.find((t) => t.name === name)?.description ?? '').split('\n').find((line) => line.startsWith('answers: '));
    assert.ok(said?.includes('title') && said.includes('labels'), `${name}'s description says what answers is matched against`);
  }
  const approve = tools.find((t) => t.name === 'approve')?.inputSchema.properties ?? {};
  assert.ok('off' in approve, 'approve takes off: an approval taken back, as nemia approve --off');
  assert.ok('files' in approve, 'approve takes the answers of a gate that lists files, as --accept-file and --decline-file');
  const retry = tools.find((t) => t.name === 'retry')?.inputSchema;
  assert.ok('off' in (retry?.properties ?? {}), 'retry takes off: a try or a round taken back, as nemia retry --off');
  assert.ok(!(retry?.required ?? []).includes('mode'), 'retry asks no way of a take-back: mode is optional');
  const refresh = tools.find((t) => t.name === 'refresh')?.inputSchema.properties;
  if (refresh) assert.ok('off' in refresh, 'refresh takes off: a merge taken back, as nemia refresh --base --off');
  const decided = await client.callTool({ name: 'decide', arguments: { runId: id } });
  assert.notEqual(decided.isError, true, textOf(decided));
  const { questions } = decided.structuredContent as Decidable;
  assert.deepEqual(
    questions?.map((s) => ({
      step: s.step,
      asked: s.questions.map((q) => [q.number, q.title, q.options.map((o) => [o.letter, o.label])]),
    })),
    [
      {
        step: 'design',
        asked: [
          [
            1,
            'How is the card cut?',
            [
              ['a', 'small'],
              ['b', 'whole'],
            ],
          ],
          [
            2,
            'Where do the answers go?',
            [
              ['a', 'retry'],
              ['b', 'gate'],
            ],
          ],
        ],
      },
    ],
  );
  const [cut, where] = questions?.[0]?.questions ?? [];
  assert.deepEqual([cut?.options.map((o) => o.recommended), cut?.multiple, where?.multiple], [[true, false], false, true]);
  const answers = (questions?.[0]?.questions ?? []).map((q) => ({
    question: q.title,
    chose: q.options.filter((o) => o.recommended || q.multiple).map((o) => o.label),
  }));
  const approved = await client.callTool({
    name: 'approve',
    arguments: { namespace: 'default', name: id, step: 'design', answers },
  });
  assert.notEqual(approved.isError, true, textOf(approved));
  const written = JSON.parse(askText(root, id, approvalAsk('design', 1)) ?? '') as { message: string };
  for (const q of answers) assert.ok(written.message.includes(q.question), `the approval carries the answer to ${q.question}`);
  await client.close();
});

test('a gate that asks cannot be taken for one that does not over the port: the narrowest step read counts its questions, and an approval with no answers is refused with the calls that answer them', async () => {
  const id = 'r-port-unanswered';
  askingAtGate(id);
  const client = await connected(app);
  const read = async (more: object) => {
    const answer = await client.callTool({
      name: 'step',
      arguments: { runId: id, step: 'design', keys: 'tries.closeout.output', ...more },
    });
    return { refused: answer.isError === true, said: textOf(answer), answer: answer.structuredContent };
  };
  const guessed = await read({ fields: 'summary,questions,budgets' });
  assert.ok(
    guessed.refused && guessed.said.includes('open'),
    `a name it does not hold is refused, naming the one it does: ${guessed.said}`,
  );
  const narrow = await read({ fields: '' });
  assert.ok(!narrow.refused, narrow.said);
  const { tries } = (narrow.answer as { answer: { tries: { asked: unknown }[] } }).answer;
  assert.deepEqual(tries[0]?.asked, { questions: 2, toDo: 0 });

  const call = { namespace: 'default', name: id, step: 'design' };
  const bare = await client.callTool({ name: 'approve', arguments: { ...call, message: 'Approved as written.' } });
  assert.equal(bare.isError, true, 'the questions are open');
  const said = textOf(bare);
  for (const title of ['How is the card cut?', 'Where do the answers go?']) assert.ok(said.includes(title), said);
  const [first, second] = [said.indexOf('call decide with'), said.indexOf('call approve again with answers')];
  assert.ok(first >= 0 && first < second, `decide first, then the approval again: ${said}`);
  assert.ok(
    said.includes('"question"') && said.includes('"chose"') && !said.includes('letter'),
    `an answer as the tool takes one: ${said}`,
  );
  assert.equal(askText(root, id, approvalAsk('design', 1)), undefined, 'nothing was approved');
  const answers = [
    { question: 'How is the card cut?', chose: ['small'] },
    { question: 'Where do the answers go?', chose: ['gate'] },
  ];
  const taken = await client.callTool({ name: 'approve', arguments: { ...call, answers } });
  assert.notEqual(taken.isError, true, textOf(taken));
  await client.close();
});

test("every listed tool's description opens with its one-line summary, never a flag", async () => {
  const client = await connected(app);
  const { tools } = await client.listTools();
  for (const t of tools) {
    const first = (t.description ?? '').split('\n')[0] ?? '';
    assert.ok(first.trim().length > 0, `${t.name}'s description opens with a line`);
    assert.ok(!first.trimStart().startsWith('-'), `${t.name}'s description opens with a summary, not a flag: ${first}`);
  }
  await client.close();
});

for (const era of ERAS)
  test(`${era}: REFUSED as a tool's error: hold on a run the store has not, answered isError with the api's words`, async () => {
    const client = await connected(app, era);
    const result = await client.callTool({ name: 'hold', arguments: { namespace: 'default', name: 'r-port-nothing' } });
    assert.equal(result.isError, true);
    assert.ok(textOf(result).length > 0, 'the refusal carries words');
    const status = Schema.decodeUnknownSync(Status)(result.structuredContent);
    assert.equal(status.reason, 'NotFound', "the refusal is the api's Status, as structured content");
    assert.equal(markerText(root, 'r-port-nothing', 'hold') !== undefined, false, 'nothing written');
    await client.close();
  });

for (const [era, filler] of ERAS.flatMap(
  (era) =>
    [
      [era, 'x'],
      [era, '"'],
    ] as const,
))
  test(`${era}: REFUSED past the bound: a long refusal of ${filler === 'x' ? 'plain' : 'quoted'} words is cut, and its Status stays as structured content`, async () => {
    const client = await connected(app, era);
    const result = await client.callTool({
      name: 'hold',
      arguments: { namespace: 'default', name: `r-${filler.repeat(ANSWER_BOUND * 2)}` },
    });
    assert.equal(result.isError, true);
    assert.ok(!textOf(result).includes(filler.repeat(ANSWER_BOUND)), 'the words were longer than the port sends, and are cut');
    assert.ok(
      textOf(result).length + JSON.stringify(result.structuredContent).length <= ANSWER_BOUND,
      'the words and the Status together stay within the bound, as a host counts them',
    );
    const status = Schema.decodeUnknownSync(Status)(result.structuredContent);
    assert.ok(status.message.length <= ANSWER_BOUND, 'the Status carries the words as they were cut');
    assert.equal(status.kind, 'Status');
    await client.close();
  });

test("REFUSED 401 at the port: no token, a session's token, a token never minted, and one revoked", async () => {
  const sessionToken = door((d) =>
    d.tokens.mint({
      agent: 'nemia',
      holds: 'agent',
      factory: null,
      run: null,
      workflow: null,
      step: null,
      attempt: 1,
      task: 't-port-session',
    }),
  );
  Effect.runSync(engineFor(standIn()).file({ id: 't-port-session', brief: 'Be on.', cwd: root, harness: 'claude' }));
  standIn().settle('t-port-session', 'working');
  const revoked = door((d) => d.standing.mint('port-revoked', 'owner', 'owner'));
  door((d) => d.standing.revoke('port-revoked'));
  const initialize = JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'port-test', version: '0.0.0' } },
  });
  const discover = JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    method: 'server/discover',
    params: {
      _meta: {
        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
        'io.modelcontextprotocol/clientInfo': { name: 'port-test', version: '0.0.0' },
        'io.modelcontextprotocol/clientCapabilities': {},
      },
    },
  });
  for (const body of [initialize, discover])
    for (const [bearer, reason] of [
      [undefined, 'TokenRequired'],
      [sessionToken, 'UserTokenRequired'],
      ['never-minted', 'UnknownToken'],
      [revoked, 'UnknownToken'],
    ] as const) {
      const res = await app().request('/mcp', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...(bearer === undefined ? NO_TOKEN : { authorization: `Bearer ${bearer}` }),
        },
        body,
      });
      assert.equal(res.status, 401, reason);
      assert.equal(
        ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } })
          .details?.causes?.[0]?.reason,
        reason,
      );
    }
});

for (const era of ERAS)
  test(`${era}: a pending wait given a progress token is told progress every interval, the interval injected short`, async () => {
    const port = new Hono().all('/mcp', mcpPort(app, SKILLS, { progressEveryMs: 20 }));
    const client = await connected(() => port, era);
    const told: number[] = [];
    const result = await client.callTool(
      { name: 'wait', arguments: { for: '300ms' } },
      {
        onprogress: (progress) => told.push(progress.progress),
      },
    );
    assert.notEqual(result.isError, true, textOf(result));
    assert.equal((result.structuredContent as { ended?: string } | undefined)?.ended, 'bound');
    assert.ok(told.length >= 1, `progress told ${told.length} times`);
    assert.deepEqual(
      told,
      [...told].sort((a, b) => a - b),
      'progress only grows',
    );
    await client.close();
  });

test('on 2026-07-28 tools/list carries resultType complete, ttlMs PORT_LIST_TTL_MS and cacheScope private, and server/discover names 2026-07-28', async () => {
  const wire = recording(app);
  const client = await connected(app, 'modern', personToken, wire.fetch);
  await client.listTools();
  const listed = wire.resultOf('tools/list');
  assert.equal(listed?.resultType, 'complete');
  assert.equal(listed?.ttlMs, PORT_LIST_TTL_MS);
  assert.equal(listed?.cacheScope, 'private');
  const discovered = wire.resultOf('server/discover');
  assert.ok(
    Array.isArray(discovered?.supportedVersions) && discovered.supportedVersions.includes('2026-07-28'),
    'server/discover offers 2026-07-28',
  );
  assert.equal(discovered?.resultType, 'complete');
  assert.deepEqual(
    (discovered?.capabilities as { extensions?: unknown } | undefined)?.extensions,
    { ...FILES_EXTENSION, ...TASKS_EXTENSION, [SKILLS_EXTENSION_ID]: { directoryRead: true } },
    "server/discover advertises the files extension, inline, the tasks extension, and the skills extension, whose catalog reads a skill's folder",
  );
  await client.close();
});

test('tools/list answers the same tools in the same order on every request and in both eras, the order of the command table', async () => {
  const table = portTools(TABLE, CLI_VERBS, Api).map((t) => t.name);
  for (const era of ERAS) {
    const client = await connected(app, era);
    for (let i = 0; i < 2; i++)
      assert.deepEqual(
        (await client.listTools()).tools.map((t) => t.name),
        table,
        `${era}, list ${i + 1}`,
      );
    await client.close();
  }
});

test("in an exposed store a person's call reaches its endpoint with their token, in both eras", async () => {
  const exposed = appOver(standIn(), stand(), storeConfigLayer({ ...process.env, WF_ROOT: root, WF_EXPOSED: '1' }));
  for (const era of ERAS) {
    const client = await connected(() => exposed, era);
    const result = await client.callTool({ name: 'get', arguments: { resource: 'runs' } });
    assert.notEqual(result.isError, true, textOf(result));
    await client.close();
  }
});

test('a factory read through the port says which files of its home nobody owns, by its condition', async () => {
  const name = 'port-home';
  const homeOwned = {
    type: 'HomeOwned',
    status: 'False',
    reason: 'UnownedFiles',
    message: 'The home holds 1 file nobody owns: .mcp.json.',
  };
  plantFactory(root, name, JSON.stringify({ volumes: [], template: { source: '/t/team', version: '1.0.0', params: {} } }));
  plantKey(root, `/registry/applied/${name}`, JSON.stringify({ version: '1.0.0', digest: null, params: {}, conditions: [homeOwned] }));
  const client = await connected(app);
  const result = await client.callTool({ name: 'get', arguments: { resource: 'factories', name } });
  assert.notEqual(result.isError, true, textOf(result));
  const { status } = JSON.parse(textOf(result)) as { status?: { conditions?: readonly { type: string }[] } };
  assert.deepEqual(
    status?.conditions?.find((c) => c.type === 'HomeOwned'),
    homeOwned,
  );
  await client.close();
});

test("an agent's standing token reaches the port, the store marked exposed or not, and its call reaches its endpoint, in both eras", async () => {
  const exposed = appOver(standIn(), stand(), storeConfigLayer({ ...process.env, WF_ROOT: root, WF_EXPOSED: '1' }));
  for (const on of [app(), exposed])
    for (const era of ERAS) {
      const client = await connected(() => on, era, agentToken);
      assert.ok((await client.listTools()).tools.length > 0, `${era}: the tools listed to the agent`);
      const result = await client.callTool({ name: 'get', arguments: { resource: 'runs' } });
      assert.notEqual(result.isError, true, textOf(result));
      await client.close();
    }
});

test('a call given a progress token answers text/event-stream from its start; on 2026-07-28 one given none answers application/json', async () => {
  for (const era of ERAS) {
    const wire = recording(app);
    const client = await connected(app, era, personToken, wire.fetch);
    await client.callTool({ name: 'get', arguments: { resource: 'runs' } });
    await client.callTool({ name: 'get', arguments: { resource: 'runs' } }, { onprogress: () => {} });
    const calls = wire.seen.filter((s) => s.method === 'tools/call');
    assert.equal(calls.length, 2, era);
    if (era === 'modern') assert.ok(calls[0]?.contentType.includes('application/json'), `${era}, no token: ${calls[0]?.contentType}`);
    assert.ok(calls[1]?.contentType.includes('text/event-stream'), `${era}, a token: ${calls[1]?.contentType}`);
    assert.ok(
      calls[1]?.messages.some((m) => m.method === 'notifications/progress'),
      `${era}: the call is told progress at once`,
    );
    await client.close();
  }
});

test("GET /mcp with a person's token answers 405: the port keeps no stream", async () => {
  const res = await app().request('/mcp', {
    method: 'GET',
    headers: { accept: 'text/event-stream', authorization: `Bearer ${personToken}` },
  });
  assert.equal(res.status, 405);
});

/** The app with the feed read again every 50 ms, so a line appended reaches a watch without waiting out the default beat. */
const feedApp = eachTest(() =>
  appOver(standIn(), stand(), Layer.succeed(Beats)({ ...Beats.defaultValue(), feed: '50 millis', watch: '50 millis' })),
);

/** A run's line of the feed as the tick writes it, appended to the harness's store. */
const runLine = (run: string) =>
  fs.appendFileSync(
    path.join(root, 'feed.jsonl'),
    `${JSON.stringify({ at: '2026-11-12T10:00:00.000Z', run, word: 'approved', decided: { how: 'own' }, labels: { run, factory: 'mill' } })}\n`,
  );

test('in the modern era the port declares resources.subscribe and lists the feed templates; in the legacy era it declares resources alone', async () => {
  const modern = await connected(app, 'modern');
  assert.equal(modern.getServerCapabilities()?.resources?.subscribe, true, 'modern: resources.subscribe');
  const { resourceTemplates } = await modern.listResourceTemplates();
  assert.ok(
    resourceTemplates.some((t) => t.uriTemplate === 'nemia:///api/events{?labelSelector*}'),
    'the feed is a template',
  );
  assert.ok(
    resourceTemplates.some((t) => t.uriTemplate === 'nemia://{+path}'),
    'a file a tool hands over is a template',
  );
  await modern.close();
  const legacy = await connected(app, 'legacy');
  assert.ok(legacy.getServerCapabilities()?.resources !== undefined, 'legacy: resources');
  assert.notEqual(legacy.getServerCapabilities()?.resources?.subscribe, true, 'legacy: no subscribe');
  await legacy.close();
});

test("subscriptions/listen of nemia:///api/events is acknowledged, told of a new feed line, its read answers that line's Event, and its close lets the view go", async (t) => {
  const port = mcpPort(feedApp, SKILLS);
  const host = new Hono().all('/mcp', port);
  const client = await connected(() => host, 'modern');
  const uri = 'nemia:///api/events';
  const updated: string[] = [];
  client.setNotificationHandler('notifications/resources/updated', (n) => void updated.push(n.params.uri));
  const listening = await client.listen({ resourceSubscriptions: [uri] });
  assert.deepEqual(listening.honoredFilter.resourceSubscriptions, [uri], 'the URI acknowledged');
  assert.equal(port.liveViews(), 1, 'one view followed');
  runLine('r-port-feed');
  await until(t, () => updated.includes(uri), 'notifications/resources/updated for the URI', { everyMs: 20 });
  const read = await client.readResource({ uri });
  const content = read.contents[0];
  assert.ok(content !== undefined && 'text' in content, 'the read answers text');
  const list = Schema.decodeUnknownSync(EventList)(JSON.parse(content.text));
  const event = list.items.find((e) => e.involved.name === 'r-port-feed');
  assert.ok(event, "the read answers the line's Event");
  assert.deepEqual(event.decided, { how: 'own' }, 'with whose decision the answer was');
  await listening.close();
  await until(t, () => port.liveViews() === 0, 'the view let go once its listen closed', { everyMs: 20 });
  await client.close();
});

test('REFUSED -32602: a listen naming nemia:///api/runs, no view opened', async () => {
  const port = mcpPort(feedApp, SKILLS);
  const res = await new Hono().all('/mcp', port).request('/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${personToken}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 7,
      method: 'subscriptions/listen',
      params: {
        notifications: { resourceSubscriptions: ['nemia:///api/runs'] },
        _meta: {
          'io.modelcontextprotocol/protocolVersion': '2026-07-28',
          'io.modelcontextprotocol/clientInfo': { name: 'port-test', version: '0.0.0' },
          'io.modelcontextprotocol/clientCapabilities': {},
        },
      },
    }),
  });
  const answer = (await res.json()) as { id?: unknown; error?: { code?: number; message?: string } };
  assert.equal(answer.id, 7);
  assert.equal(answer.error?.code, -32602);
  assert.equal(port.liveViews(), 0, 'no view opened');
});

test("a tool that reads a file hands it over as a resource_link, never its bytes; resources/read of the link answers its text, or a picture's base64", async () => {
  const id = 'r-port-linked';
  planted(id);
  const files = path.join(root, 'runs', id, 'artifacts', 'implement');
  fs.mkdirSync(files, { recursive: true });
  const notes = '# Notes\n\nOne fact a line.\n';
  const picture = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
  fs.writeFileSync(path.join(files, 'notes.md'), notes);
  fs.writeFileSync(path.join(files, 'shot.png'), picture);
  const client = await connected(app);
  const result = await client.callTool({ name: 'step_file', arguments: { runId: id, step: 'implement', file: 'notes.md' } });
  assert.notEqual(result.isError, true, textOf(result));
  const content = result.content as { type: string; uri?: string; name?: string; mimeType?: string; text?: string }[];
  assert.deepEqual(
    content.map((c) => c.type),
    ['resource_link'],
  );
  const [link] = content;
  assert.equal(link?.uri, `nemia:///api/runs/${id}/steps/implement/files/notes.md`);
  assert.equal(link?.name, 'notes.md');
  assert.equal(JSON.stringify(result).includes('One fact a line'), false, 'no byte of the file in the answer');
  const read = await client.readResource({ uri: link?.uri ?? '' });
  assert.equal((read.contents[0] as { text?: string }).text, notes);
  const shot = await client.readResource({ uri: `nemia:///api/runs/${id}/steps/implement/files/shot.png` });
  assert.equal((shot.contents[0] as { blob?: string }).blob, picture.toString('base64'));
  await client.close();
});

test("a card's file is read whole from the link inbox_files answers, found by the id its card lists", async () => {
  const bytes = Buffer.from(Array.from({ length: 60_000 }, (_, i) => (i * 11) % 256));
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'application/zip' }), 'the plans.zip');
  const uploaded = await app().request('/api/namespaces/default/files', { method: 'POST', body: form });
  const { id } = (await uploaded.json()) as { id: string };
  plantCard(root, 'carries-plans', 'Read the plans.\n');
  const client = await connected(app);
  const attached = await client.callTool({
    name: 'inbox_attach',
    arguments: { namespace: 'default', name: 'carries-plans', files: [{ file: id }] },
  });
  assert.notEqual(attached.isError, true, textOf(attached));
  const card = await client.callTool({ name: 'get', arguments: { resource: 'cards', name: 'carries-plans', namespace: 'default' } });
  const [listed] = (card.structuredContent as { status: { files: { file: string; name: string }[] } }).status.files;
  assert.equal(listed?.name, 'the plans.zip');
  const answered = await client.callTool({ name: 'inbox_files', arguments: { namespace: 'default', id: listed.file } });
  const links = answered.content as { type: string; uri: string; name: string }[];
  assert.deepEqual(
    links.map((c) => [c.type, c.name]),
    [['resource_link', 'the plans.zip']],
  );
  const decoded: Buffer[] = [];
  let at: string | undefined = links[0]?.uri;
  while (at !== undefined) {
    const [note, slice] = (await client.readResource({ uri: at })).contents as Part[];
    decoded.push(Buffer.from(slice?.blob ?? '', 'base64'));
    at = nextUriOf(note?.text ?? '');
  }
  assert.ok(decoded.length >= 2, 'it is longer than one answer');
  assert.ok(Buffer.concat(decoded).equals(bytes));
  await client.close();
});

test('the audit is listed to a caller its roles grant it and answered; REFUSED: a view- or an edit-bound caller is offered none and answered none', async () => {
  const admin = await connected(app, 'legacy', userToken('port-audit-admin', 'port-audit-admin', 'admin'));
  assert.ok((await admin.listTools()).tools.some((t) => t.name === 'audit'));
  const record = await admin.callTool({ name: 'audit', arguments: { limit: 1 } });
  assert.notEqual(record.isError, true, textOf(record));
  assert.equal((record.structuredContent as { kind?: string }).kind, 'AuditEventList');
  await admin.close();
  for (const role of ['view', 'edit'] as const) {
    const client = await connected(app, 'legacy', userToken(`port-audit-${role}`, `port-audit-${role}`, role));
    assert.ok(!(await client.listTools()).tools.some((t) => t.name === 'audit'), role);
    const refused = await client.callTool({ name: 'audit', arguments: {} }).then(
      (result) => result.isError === true && (result.structuredContent as { items?: unknown } | undefined)?.items === undefined,
      () => true,
    );
    assert.ok(refused, `${role} is answered no record`);
    await client.close();
  }
});

test('auth_can-i answers who the caller is and the roles that would allow a call refused; auth_whoami is no tool', async () => {
  const client = await connected(app, 'legacy', agentToken);
  const names = (await client.listTools()).tools.map((t) => t.name);
  assert.deepEqual([names.includes('auth_can-i'), names.includes('auth_whoami')], [true, false]);
  const resourceAttributes = [{ verb: 'create', resource: 'runs', subresource: 'approve', namespace: 'default' }];
  const result = await client.callTool({ name: 'auth_can-i', arguments: { spec: { resourceAttributes } } });
  const { status } = result.structuredContent as SelfSubjectAccessReview;
  assert.equal(status.userInfo.username, 'operator');
  assert.deepEqual(
    status.decisions.map(({ allowed, roles }) => [allowed, roles.map((role) => role.name)]),
    [[false, ['admin']]],
  );
  await client.close();
});

test('REFUSED: a link the api refuses answers its status', async () => {
  const id = 'r-port-linked-bound';
  planted(id);
  const from = new Request('http://127.0.0.1:8787/mcp', { headers: { authorization: `Bearer ${personToken}` } });
  const gone = `nemia:///api/runs/${id}/steps/implement/files/gone.md`;
  const file = fileUriOf(gone) ?? assert.fail(`${gone} names a file the api serves`);
  const missing = await fileRead(gone, file, from, app());
  assert.equal(missing.kind, 'refused', 'a file the api does not have is refused, not read');
  assert.ok(missing.kind === 'refused' && missing.message.includes('404'), "with the api's status");
});

type Part = { uri: string; mimeType?: string; text?: string; blob?: string };

const plantFile = (id: string, name: string, bytes: Buffer | string) => {
  planted(id);
  const files = path.join(root, 'runs', id, 'artifacts', 'implement');
  fs.mkdirSync(files, { recursive: true });
  fs.writeFileSync(path.join(files, name), bytes);
  return { file: path.join(files, name), uri: `nemia:///api/runs/${id}/steps/implement/files/${name}` };
};

const longText = (seed: string) =>
  Array.from({ length: 2_500 }, (_, i) => `${seed} line ${i} ${i % 97 === 0 ? '🙂' : ''}`.padEnd(40, '.')).join('\n');

const nextUriOf = (note: string) => {
  const last = note.trimEnd().split('\n').at(-1) ?? '';
  return last.startsWith('nemia://') ? last : undefined;
};

test('a file of about 100,000 characters read through resources/read comes in parts that join back into the whole', async () => {
  const body = longText('long');
  assert.ok(body.length > 90_000, 'the file is long');
  const { uri } = plantFile('r-port-parts', 'long.md', body);
  const client = await connected(app);
  const slices: string[] = [];
  let at: string | undefined = uri;
  let reads = 0;
  while (at !== undefined) {
    reads += 1;
    assert.ok(reads < 10, 'the parts end');
    const read = await client.readResource({ uri: at });
    const [note, slice] = read.contents as Part[];
    assert.equal(read.contents.length, 2, 'a note, then the slice');
    assert.equal(note?.mimeType, 'text/plain');
    assert.ok((note?.text?.length ?? 0) + (slice?.text?.length ?? 0) <= ANSWER_BOUND, 'a part stays within the bound');
    slices.push(slice?.text ?? '');
    at = nextUriOf(note?.text ?? '');
  }
  assert.ok(reads >= 3);
  assert.equal(slices.join(''), body);
  await client.close();
});

test('a part of a file with a very long path still stays within the bound', async () => {
  const { uri } = plantFile('r-port-longpath', `${'長'.repeat(40)}.md`, longText('path'));
  const client = await connected(app);
  let at: string | undefined = uri;
  let reads = 0;
  while (at !== undefined) {
    reads += 1;
    assert.ok(reads < 10, 'the parts end');
    const [note, slice] = (await client.readResource({ uri: at })).contents as Part[];
    assert.ok((note?.text?.length ?? 0) + (slice?.text?.length ?? 0) <= ANSWER_BOUND, 'a part stays within the bound');
    at = nextUriOf(note?.text ?? '');
  }
  assert.ok(reads >= 3);
  await client.close();
});

test('a binary file past the bound comes in base64 parts that each decode alone, and their bytes join into the file', async () => {
  const bytes = Buffer.from(Array.from({ length: 60_000 }, (_, i) => (i * 7) % 256));
  const { uri } = plantFile('r-port-binary', 'big.png', bytes);
  assert.equal((ANSWER_BOUND - PART_NOTE_ROOM) % 4, 0, 'a part of base64 decodes alone only when it starts on a group of four');
  const client = await connected(app);
  const decoded: Buffer[] = [];
  let at: string | undefined = uri;
  while (at !== undefined) {
    const read = await client.readResource({ uri: at });
    const [note, slice] = read.contents as Part[];
    assert.equal(slice?.mimeType, 'image/png');
    decoded.push(Buffer.from(slice?.blob ?? '', 'base64'));
    at = nextUriOf(note?.text ?? '');
  }
  assert.ok(decoded.length >= 2);
  assert.ok(Buffer.concat(decoded).equals(bytes));
  await client.close();
});

test('a file that changes between parts is refused until it is read again from the start, and the read from the start answers a new first part', async () => {
  const { uri, file } = plantFile('r-port-changed', 'long.md', longText('first'));
  const client = await connected(app);
  const first = await client.readResource({ uri });
  const next = nextUriOf((first.contents[0] as Part).text ?? '') ?? assert.fail('the first part names the next');
  fs.writeFileSync(file, longText('other'));
  const err = await client.readResource({ uri: next }).then(
    () => assert.fail('a changed file is refused'),
    (e: { code?: number; message?: string }) => e,
  );
  assert.equal(err.code, -32602);
  const again = await client.readResource({ uri });
  assert.notEqual(nextUriOf((again.contents[0] as Part).text ?? ''), next, 'a new first part names a new next');
  await client.close();
});

test('an answerPart that names no part of the file is refused as invalid params', async () => {
  const { uri } = plantFile('r-port-unknown', 'long.md', longText('unknown'));
  const client = await connected(app);
  const first = await client.readResource({ uri });
  const next = nextUriOf((first.contents[0] as Part).text ?? '') ?? assert.fail('the first part names the next');
  const digest = new URL(next).searchParams.get('answerPart')?.split('.')[1] ?? '';
  for (const token of ['nonsense', `999999999.${digest}`]) {
    const err = await client.readResource({ uri: `${uri}?answerPart=${token}` }).then(
      () => assert.fail('a token that names no part is refused'),
      (e: { code?: number; message?: string }) => e,
    );
    assert.equal(err.code, -32602);
  }
  await client.close();
});

test('fileUriOf takes answerPart out of the path it hands the api, keeping the other keys', () => {
  const base = 'nemia:///api/runs/r/steps/s/files/a.md';
  const token = partTokenOf(39_000, answerDigestOf('a file'));
  assert.deepEqual(fileUriOf(`${base}?as=preview&answerPart=${token}`), {
    path: '/api/runs/r/steps/s/files/a.md?as=preview',
    part: token,
    whole: `${base}?as=preview`,
  });
  assert.deepEqual(fileUriOf(`${base}?answerPart=${token}`), { path: '/api/runs/r/steps/s/files/a.md', part: token, whole: base });
  assert.equal(fileUriOf(base)?.part, undefined);
});

test("no endpoint that serves a file's bytes takes answerPart in its query", () => {
  const bytes = portTools(TABLE, CLI_VERBS, Api).flatMap((tool) =>
    tool.kind === 'link' && READS[tool.endpoint as ApiGetName]?.shape === 'bytes' ? [tool] : [],
  );
  assert.ok(bytes.length > 0);
  for (const tool of bytes) assert.equal(tool.queryKeys.includes(ANSWER_PART_KEY), false, tool.name);
});

/** The folders of Nemia's skills folder, each a skill: what the port lists. */
const shippedSkills = () =>
  fs
    .readdirSync(NEMIA_SKILLS, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

for (const era of ERAS)
  test(`${era}: the port serves every skill of Nemia's folder, operate among them, each file read and checked against its digest and size`, async () => {
    const client = await connected(app, era);
    const skills = new SkillsClient(client);
    assert.equal(skills.supported, true, 'the skills extension is declared');
    const listing = await skills.list();
    const names = shippedSkills();
    assert.ok(names.includes('operate'), 'operate ships in her folder');
    assert.deepEqual(listing.skills.map((s) => s.uri).sort(), names.map((name) => `skill://${name}/SKILL.md`).sort());
    if (era === 'modern') {
      assert.equal(listing.ttlMs, PORT_LIST_TTL_MS);
      assert.equal(listing.cacheScope, 'private');
    } else assert.equal(listing.ttlMs, undefined, 'a legacy host is given no cache hint');
    for (const listed of listing.skills) {
      const { skill } = await skills.get(listed.uri);
      assert.equal(skill.uri, listed.uri);
      const files = skill.resources === 'dynamic' ? assert.fail(`${skill.uri} lists its files`) : skill.resources;
      for (const file of files) {
        const read = await skills.read(skill, file.uri);
        assert.equal(read.verified, true, `${file.uri} checked`);
      }
    }
    const verbs = listing.skills.find((s) => s.uri === 'skill://verbs/SKILL.md');
    assert.ok(
      Array.isArray(verbs?.resources) && verbs.resources.some((r) => r.uri === 'skill://verbs/tools.md'),
      "verbs' tools.md travels with it",
    );
    await client.close();
  });

/** The JSON-RPC code `run` was refused with, or none where it answered. */
const refusedCode = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return (error as { code?: unknown }).code;
  }
  return undefined;
};

test('REFUSED -32602: skills/get of a skill the port does not serve, and resources/read of a file no skill lists', async () => {
  const client = await connected(app, 'modern');
  assert.equal(await refusedCode(() => new SkillsClient(client).get('skill://none/SKILL.md')), -32602, 'an unknown skill');
  assert.equal(await refusedCode(() => client.readResource({ uri: 'skill://verbs/none.md' })), -32602, 'an unknown file');
  await client.close();
});
