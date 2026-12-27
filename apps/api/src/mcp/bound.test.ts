/**
 * What a host reads off the MCP port, on a store of a planted size: every list `get` folds in, called with no more than its resource,
 * stays under the port's bound (`ANSWER_BOUND`); `get` of runs answers a run a line, as `nemia get runs -o wide` prints them, a page at a
 * time; `get` of cards the cards still in play where the field selector says so, a card a line and never its body; a list of
 * long items is asked a page short enough to fit; `step` reads a closeout narrowly, its output's fields asked by name;
 * and a read that is no page, past the bound, is answered in parts, each naming the next and how to narrow the read, never cut. The
 * bound's own decision is proved by its contract (`contracts/answer-fit.contract.ts`); words are not asserted, only that a refusal's
 * named call answers.
 *
 * On the stand-ins: the runtime's test engine, its tasks filed and settled by hand, and the test place, under the records this file
 * seeds; driven by the SDK's own `Client`, as `port.test.ts` drives it.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer, Predicate, Schema } from 'effect';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { testEngine } from 'agent-runtime/testing';
import { addFactoryAt, keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { CLI_VERBS, Informer, informerMemo, TABLE, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { Api, CHECK_OUTPUT_PAGE } from 'objects';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';
import { ANSWER_BOUND, answerPartOf, PORT_PAGE } from './bound.ts';
import { portTools } from './tools.ts';
import { called } from './port.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const informer = eachTest(() => informerMemo());
const app = eachTest(() => appOver(standIn(), stand(), Layer.succeed(Informer)(informer())));

/** A token of the person's, minted for this file through the package's token door. */
const personToken = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).standing.mint('bound-laptop', 'owner', 'owner');
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

/** `n` characters of words, so no text compresses to nothing. */
const words = (n: number, seed: string) => `${seed} `.repeat(Math.ceil(n / (seed.length + 1))).slice(0, n);

/** The closeout of the first try in a step read's structured answer. */
const firstCloseout = (structured: unknown) =>
  (structured as { tries: [{ closeout: { summary: string; output: object; outputLeftOut: string[] } }] }).tries[0].closeout;

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** The `steps` steps of the run `id`, one after another, each with `bodySize` characters of instructions. */
const chain = (id: string, steps: number, bodySize: number) =>
  Array.from({ length: steps }, (_, i) => ({
    name: `step-${i}`,
    after: i === 0 ? [] : [`step-${i - 1}`],
    body: words(bodySize, `step ${i} of ${id}`),
    harness: 'claude',
  }));

/** A run's record: `steps` steps of `bodySize`-character instructions, each step's task its own where `tasked`, from `card` where given. */
const record = (id: string, steps: number, bodySize: number, tasked: boolean, card?: string) => ({
  id,
  repo: '/code/app',
  workspace: '/code/app',
  baseRef: 'abc123',
  branch: 'main',
  isolate: true,
  brief: words(2_000, `brief of ${id}`),
  workflowDir: path.join(root, 'no-such-workflow'),
  createdAt: '2026-11-11T09:00:00.000Z',
  stepsFiles: keepSteps(root, chain(id, steps, bodySize)),
  steps: Object.fromEntries(Array.from({ length: steps }, (_, i) => [`step-${i}`, { taskId: tasked ? `t-${id}-${i}` : null }])),
  ...(card === undefined ? {} : { from: { inbox: card } }),
});

const BIG_RUNS = Array.from({ length: 30 }, (_, i) => `r-big-${String(i).padStart(2, '0')}`);
const PARKED = Array.from({ length: 20 }, (_, i) => `parked-${String(i).padStart(2, '0')}`);
const ENDED = Array.from({ length: 10 }, (_, i) => `ended-${String(i).padStart(2, '0')}`);
const CARD_BODY = (name: string) => words(3_000, `the body of ${name}`);
const LONG_CLOSEOUT = 'r-long-closeout';
const WIDE_CLOSEOUT = 'r-wide-closeout';

for (const id of BIG_RUNS) plantRun(root, id, JSON.stringify(record(id, 8, 20_000, false)));
for (const name of [...PARKED, ...ENDED]) write(path.join(root, 'inbox', `${name}.md`), `# ${name}\n\n${CARD_BODY(name)}\n`);
for (const name of ENDED) plantRun(root, `r-${name}`, JSON.stringify(record(`r-${name}`, 1, 100, true, name)));
plantRun(root, LONG_CLOSEOUT, JSON.stringify(record(LONG_CLOSEOUT, 1, 100, true)));
/** A step whose output declares two fields, `plan` long and `budget` short, as a design's closeout carries them. */
const wide = record(WIDE_CLOSEOUT, 1, 100, true);
plantRun(
  root,
  WIDE_CLOSEOUT,
  JSON.stringify({
    ...wide,
    stepsFiles: keepSteps(
      root,
      chain(WIDE_CLOSEOUT, 1, 100).map((step) => ({
        ...step,
        output: {
          file: 'design.json',
          schema: {
            type: 'object',
            properties: { plan: { type: 'string' }, budget: { type: 'number' } },
            required: ['plan', 'budget'],
            additionalProperties: false,
          },
        },
      })),
    ),
  }),
);
/** How long each planted agent's one-line description is: a page of `PORT_PAGE` of their lines is past the bound. */
const AGENT_DESCRIPTION = Math.ceil((ANSWER_BOUND * 1.5) / PORT_PAGE);
for (let i = 0; i < 20; i++)
  write(
    path.join(root, 'workflows', 'agents', `agent-${String(i).padStart(2, '0')}.md`),
    `---\nharness: claude\ndescription: ${words(AGENT_DESCRIPTION, `described ${i}`)}\n---\n${words(8_000, `agent ${i}`)}\n`,
  );

/**
 * Each ended card's run, its one task settled failed; the long closeout's task settled with 60,000 characters it carries as it came (its
 * `raw`, which the step read answers whole); the wide closeout's with a long field of its output.
 */
const settled = () => {
  for (const name of ENDED) {
    Effect.runSync(engine().file({ id: `t-r-${name}-0`, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
    standIn().settle(`t-r-${name}-0`, 'failed', { exitCode: 1 });
  }
  Effect.runSync(engine().file({ id: `t-${LONG_CLOSEOUT}-0`, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(`t-${LONG_CLOSEOUT}-0`, 'succeeded', {
    exitCode: 0,
    closeout: {
      apiVersion: 'nemia/v1',
      outcome: 'done',
      summary: 'Wrote a lot.',
      needs: null,
      artifacts: [],
      body: words(60_000, 'a long account'),
    },
  });
  Effect.runSync(engine().file({ id: `t-${WIDE_CLOSEOUT}-0`, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(`t-${WIDE_CLOSEOUT}-0`, 'succeeded', {
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Planned.', needs: null, artifacts: [], plan: words(30_000, 'a wide plan'), budget: 30 },
  });
};

/**
 * The SDK's client connected to `/mcp` of this file's app, presenting the person's token: by `initialize` (the legacy era, the client's
 * default), or pinned to the modern revision where `modern`.
 */
async function connected(modern = false) {
  const on = app();
  const client = new Client(
    { name: 'bound-test', version: '0.0.0' },
    modern ? { versionNegotiation: { mode: { pin: '2026-07-28' } } } : {},
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch: async (url: string | URL, init?: RequestInit) => on.request(url, init),
      requestInit: { headers: { authorization: `Bearer ${personToken}` } },
    }),
  );
  return client;
}

/** A tool's result as the host reads it: its text, whether it is an error, its structured content, and the characters it holds. */
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const content = Array.isArray(result.content) ? (result.content as { type: string; text?: string }[]) : [];
  const text = content.map((c) => c.text ?? '').join('');
  const structured = result.structuredContent;
  return {
    text,
    isError: result.isError === true,
    structured,
    size: text.length + (structured === undefined ? 0 : JSON.stringify(structured).length),
  };
}

for (const modern of [false, true])
  test(`${modern ? '2026-07-28' : '2025-11-25'}: get of runs answers a run a line, its status, cost, waits and steps among the columns, a page at a time with the token of the next`, async () => {
    settled();
    const client = await connected(modern);
    assert.equal(client.getProtocolEra(), modern ? 'modern' : 'legacy');
    const first = await call(client, 'get', { resource: 'runs' });
    const lines = first.text.split('\n');
    const header = lines[0] ?? '';
    for (const column of ['NAME', 'STATUS', 'COST', 'WAITS', 'STEPS']) assert.ok(header.includes(column), `the header names ${column}`);
    assert.equal(first.structured, undefined, 'the lines alone, never the runs as objects');
    const more = lines.at(-1) ?? '';
    const token = /continue (\S+)$/.exec(more)?.[1];
    assert.ok(token, `a last line names the next page's token: ${more}`);
    const runLines = (text: string) => text.split('\n').filter((l) => l.startsWith('r-'));
    assert.equal(runLines(first.text).length, PORT_PAGE, 'a page of the port, where the call gives no limit');
    const names = new Set(runLines(first.text).map((l) => l.split(' ')[0]));
    for (let next: string | undefined = token; next !== undefined;) {
      const page = await call(client, 'get', { resource: 'runs', continue: next });
      for (const l of runLines(page.text)) names.add(l.split(' ')[0]);
      next = /continue (\S+)$/.exec(page.text.split('\n').at(-1) ?? '')?.[1];
    }
    for (const id of BIG_RUNS) assert.ok(names.has(id), `${id} is listed on some page`);
  });

test('get of cards answers the cards in play alone when asked for them, else every one, a card a line and never its body; get of one card reads it whole', async () => {
  settled();
  const client = await connected();
  const listed = (text: string) => new Set(text.split('\n').flatMap((l) => (/^(parked|ended)-/.test(l) ? [l.split(' ')[0]] : [])));
  const inPlay = new Set<string>();
  const every = new Set<string>();
  for (const [into, args] of [
    [inPlay, { fieldSelector: 'status.inPlay=true' }],
    [every, {}],
  ] as const) {
    let next: string | undefined;
    do {
      const page = await call(client, 'get', { resource: 'cards', ...args, limit: 50, ...(next === undefined ? {} : { continue: next }) });
      assert.equal(page.isError, false, page.text.slice(0, 300));
      assert.ok(!page.text.includes('the body of'), 'no card body is answered in a list');
      for (const name of listed(page.text)) into.add(name);
      next = /continue (\S+)$/.exec(page.text.split('\n').at(-1) ?? '')?.[1];
    } while (next !== undefined);
  }
  assert.deepEqual([...inPlay].sort(), PARKED, 'the cards in play, and none whose run ended');
  assert.deepEqual([...every].sort(), [...ENDED, ...PARKED].sort(), 'every card, asked with no field selector');
  const one = await call(client, 'get', { resource: 'cards', name: 'parked-03' });
  assert.equal(one.isError, false, one.text.slice(0, 300));
  assert.ok(one.text.includes(CARD_BODY('parked-03').slice(0, 200)), "a card's read answers its file as written");
});

const acmeRepo = path.join(root, 'acme-repo');
fs.mkdirSync(acmeRepo, { recursive: true });
addFactoryAt(root, { name: 'acme', volumes: [`${acmeRepo}:rw`] });

test('every list the general get folded in, called with its resource alone on the planted store, answers within the bound', async () => {
  const client = await connected();
  const library = ['skills', 'agents', 'mcpservers', 'workflows'];
  const reads = [
    ...library.flatMap((resource) => [
      { resource, namespace: 'default' },
      { resource, allNamespaces: true },
    ]),
    { resource: 'libraryadds', namespace: 'acme' },
    { resource: 'factories' },
  ];
  for (const args of reads) {
    const answer = await call(client, 'get', args);
    assert.equal(answer.isError, false, `${JSON.stringify(args)} answers: ${answer.text.slice(0, 300)}`);
    assert.ok(answer.size <= ANSWER_BOUND, `${JSON.stringify(args)} answered ${answer.size} characters`);
  }
});

test('a list of long lines with no limit is asked a page short enough to fit, the rest left to its token', async () => {
  const client = await connected();
  const answer = await call(client, 'get', { resource: 'agents', namespace: 'default' });
  assert.equal(answer.isError, false, answer.text.slice(0, 300));
  const agentLines = answer.text.split('\n').filter((l) => l.startsWith('agent-'));
  assert.ok(agentLines.length > 0 && agentLines.length < PORT_PAGE, `${agentLines.length} agents on the page`);
  assert.ok(/continue (\S+)$/.test(answer.text.split('\n').at(-1) ?? ''), 'the token of the next page');
  assert.ok(answer.size <= ANSWER_BOUND, `${answer.size} characters`);
});

test('get of agents answers an agent a line, its name, origin and description among the columns, and never its instructions', async () => {
  const client = await connected();
  const answer = await call(client, 'get', { resource: 'agents', namespace: 'default', limit: 2 });
  assert.equal(answer.isError, false, answer.text.slice(0, 300));
  assert.equal(answer.structured, undefined, 'the lines alone, never the agents as objects');
  const [header = '', ...rest] = answer.text.split('\n');
  for (const column of ['NAME', 'ORIGIN', 'DESCRIPTION']) assert.ok(header.includes(column), `the header names ${column}`);
  const agentLines = rest.filter((l) => l.startsWith('agent-'));
  assert.equal(agentLines.length, 2, 'an agent a line');
  assert.ok(agentLines[0]?.includes('described 0'), 'its description');
  assert.ok(!answer.text.includes('agent 0 agent 0'), 'nothing of its instructions');
});

/** The notes and slices of a long answer read in turn: each call after the first gives the `answerPart` the note before it names. */
async function readInParts(client: Client, name: string, args: Record<string, unknown>) {
  const slices: string[] = [];
  const sizes: number[] = [];
  let part: string | undefined;
  do {
    const result = await client.callTool({ name, arguments: part === undefined ? args : { ...args, answerPart: part } });
    const content = (result.content as { type: string; text?: string }[]).map((c) => c.text ?? '');
    assert.notEqual(result.isError, true, `a part: ${content.join('')}`);
    assert.equal(result.structuredContent, undefined, 'a part carries no structured content');
    assert.equal(content.length, 2, 'a note, then the slice');
    sizes.push(content.join('').length);
    slices.push(content[1] ?? '');
    part = /answerPart (\d+\.[0-9a-f]{16})/.exec(content[0] ?? '')?.[1];
  } while (part !== undefined);
  return { slices, sizes, joined: slices.join('') };
}

test('a closeout whose body alone is past the bound is read whole in parts, each naming the next and the keys that narrow it', async () => {
  settled();
  const client = await connected();
  const args = { runId: LONG_CLOSEOUT, step: 'step-0', try: '1', bodyLimit: '60000' };
  const first = await client.callTool({ name: 'step', arguments: args });
  assert.notEqual(first.isError, true, JSON.stringify(first.content).slice(0, 400));
  const note = (first.content as { text: string }[])[0]?.text ?? '';
  for (const key of ['answerPart', 'bodyFrom', 'bodyLimit']) assert.ok(note.includes(key), `it names ${key}`);
  assert.ok(!note.includes('fields'), 'never the fields, which the call sent naming none, the least it asks');
  const read = await readInParts(client, 'step', args);
  assert.ok(read.slices.length > 1, 'more than one part');
  for (const size of read.sizes) assert.ok(size <= ANSWER_BOUND, `a part of ${size} characters`);
  const direct = await app().request(`/api/runs/${LONG_CLOSEOUT}/steps/step-0?try=1&bodyLimit=60000`, {
    headers: { authorization: `Bearer ${personToken}` },
  });
  assert.equal(direct.status, 200);
  assert.deepEqual(JSON.parse(read.joined), JSON.parse(await direct.text()), 'every character of the answer, in order');
  const paged = await call(client, 'step', { runId: LONG_CLOSEOUT, step: 'step-0', try: '1', bodyLimit: '10000' });
  assert.equal(paged.isError, false, 'its body read by a page as it says fits');
  assert.equal(
    (paged.structured as { tries: Array<{ closeout: { bodyNext?: number } }> }).tries[0]?.closeout.bodyNext,
    10_000,
    'the page after it is named',
  );
});

const LONG_FLOW = 'longflow';
const LONG_STEP_BODY = words(60_000, 'a long step body');
const stepFile = path.join(root, 'workflows', LONG_FLOW, 'review.md');
write(path.join(root, 'workflows', LONG_FLOW, 'WORKFLOW.md'), '---\ndescription: A long flow.\n---\n');
write(stepFile, `---\nkind: step\nharness: claude\nplace: git\n---\n${LONG_STEP_BODY}\n`);
const STEP_ARGS = { namespace: 'default', name: LONG_FLOW, step: 'review', origin: 'user' };

test("a workflow's step whose page is past the bound is read whole in parts: its body is every character it was planted with", async () => {
  const client = await connected();
  const read = await readInParts(client, 'workflows_step', STEP_ARGS);
  assert.ok(read.slices.length > 1, 'more than one part');
  for (const size of read.sizes) assert.ok(size <= ANSWER_BOUND, `a part of ${size} characters`);
  const page = JSON.parse(read.joined) as { body: string };
  assert.equal(page.body.trim(), LONG_STEP_BODY.trim());
});

test('an answer that changed between parts is an error, and the same call without answerPart answers a new first part', async () => {
  const client = await connected();
  const first = await client.callTool({ name: 'workflows_step', arguments: STEP_ARGS });
  const part = /answerPart (\d+\.[0-9a-f]{16})/.exec((first.content as { text: string }[])[0]?.text ?? '')?.[1];
  assert.ok(part, 'the first part names the next');
  try {
    write(stepFile, `---\nkind: step\nharness: claude\nplace: git\n---\n${words(60_000, 'a changed step body')}\n`);
    const stale = await call(client, 'workflows_step', { ...STEP_ARGS, answerPart: part });
    assert.equal(stale.isError, true, 'the part of an answer that moved is refused');
    const again = await call(client, 'workflows_step', STEP_ARGS);
    assert.equal(again.isError, false, 'the call the refusal names answers');
    assert.ok(again.text.includes('a changed step body'), 'a new first part, of the new answer');
  } finally {
    write(stepFile, `---\nkind: step\nharness: claude\nplace: git\n---\n${LONG_STEP_BODY}\n`);
  }
});

test('an answerPart that names no part is an error, and the call without it is not', async () => {
  const client = await connected();
  const digest = '0123456789abcdef';
  const first = await client.callTool({ name: 'workflows_step', arguments: STEP_ARGS });
  const real = /answerPart (\d+)\.([0-9a-f]{16})/.exec((first.content as { text: string }[])[0]?.text ?? '');
  assert.ok(real, 'the first part names the next');
  for (const part of ['nonsense', `0.${digest}`, `999999999.${real[2]}`]) {
    const bad = await call(client, 'workflows_step', { ...STEP_ARGS, answerPart: part });
    assert.equal(bad.isError, true, `${part} is refused`);
  }
  assert.equal((await call(client, 'workflows_step', STEP_ARGS)).isError, false);
});

test('a step transcript is asked the one count its call gives, halved past the bound, and the first page where it gives none', async () => {
  const tool = portTools(TABLE, CLI_VERBS, Api)
    .filter((t) => t.kind === 'link')
    .find((t) => t.endpoint === 'steps.transcript');
  assert.ok(tool, 'a tool reads a step transcript');
  const asked: Array<Record<string, string>> = [];
  const fetching = {
    fetch: async (request: Request) => {
      const query = Object.fromEntries(new URL(request.url).searchParams);
      asked.push(query);
      const count = Number(query.last ?? query.limit ?? 200);
      const events = Array.from({ length: count }, (_, i) => ({ kind: 'text', text: words(600, `event ${i}`) }));
      return Response.json({ events, cursor: 'c', live: false, open: false });
    },
  };
  for (const [given, sent] of [
    [{ last: '50' }, [{ last: '50' }, { last: '25' }]],
    [{ limit: '50' }, [{ limit: '50' }, { limit: '25' }]],
    [{}, [{ limit: String(PORT_PAGE) }]],
  ] as const) {
    asked.length = 0;
    const result = await called(tool, { runId: 'r', step: 's', ...given }, new Request('http://127.0.0.1/mcp'), fetching);
    assert.equal(result.isError, undefined, 'answered once a page fits');
    assert.deepEqual(asked, sent, `${JSON.stringify(given)}: never a limit and a last together, which the read refuses`);
  }
});

/** Whether a JSON answer of the endpoint `endpoint` may hold the field `field`, a dotted path, read off the document of its schema. */
const answerHolds = (endpoint: string, field: string) => {
  const [group = '', name = ''] = endpoint.split('.');
  const found = Object.values(Api.groups)
    .filter((g) => g.identifier === group)
    .flatMap((g) => Object.values(g.endpoints))
    .find((e) => e.identifier === name);
  assert.ok(found, `${endpoint} is an endpoint of the Api`);
  return [...found.success].some((success) => {
    const { schema, definitions } = Schema.toJsonSchemaDocument(success);
    const whole = (at: unknown) =>
      Predicate.isObject(at) && typeof at.$ref === 'string'
        ? (definitions as Record<string, unknown>)[at.$ref.split('/').at(-1) ?? '']
        : at;
    const branches = (at: unknown) => {
      const one = whole(at);
      return Predicate.isObject(one) && Array.isArray(one.anyOf) ? one.anyOf.map(whole) : [one];
    };
    const under = (at: unknown, key: string) =>
      branches(at).flatMap((one) =>
        Predicate.isObject(one) && Predicate.isObject(one.properties) && key in one.properties
          ? [(one.properties as Record<string, unknown>)[key]]
          : [],
      );
    return field.split('.').reduce<unknown[]>((at, key) => at.flatMap((one) => under(one, key)), [schema]).length > 0;
  });
};

/** A list answered as lines, planted beside the port's own tools, of which only `get` is one today. */
const PLANTED_LIST = {
  name: 'planted',
  usage: '',
  help: ['a planted list'],
  class: 'read',
  served: [{ endpoint: 'runs.listAll' }],
} as const;

/** The page the api answers of a read the port sends no `limit` of, by its endpoint. */
const API_PAGES: Readonly<Record<string, number>> = { 'steps.checkOutput': CHECK_OUTPUT_PAGE.byDefault };

/** An api that answers every read with a next page: a `Table` where one is asked for, else an empty object; `asked` keeps each `limit`. */
const pagedApi = (asked: Array<string | null>) => ({
  fetch: async (request: Request) => {
    asked.push(new URL(request.url).searchParams.get('limit'));
    const table = { kind: 'Table', apiVersion: 'nemia/v1', metadata: { continue: 'the-next' }, columnDefinitions: [], rows: [] };
    return Response.json(request.headers.get('accept')?.includes('as=Table') ? table : {});
  },
});

test('every tool says the one page a call with no limit is answered, and names the next by what its answer really holds', async () => {
  const wrong: string[] = [];
  const paged: string[] = [];
  const asLines: string[] = [];
  for (const tool of portTools([...TABLE, PLANTED_LIST], CLI_VERBS, Api)) {
    if (!('limit' in tool.inputSchema.properties)) {
      if (/metadata\.continue|\d+ at most unless/.test(tool.description)) wrong.push(`${tool.name} takes no limit and says a page`);
      continue;
    }
    paged.push(tool.name);
    const asked: Array<string | null> = [];
    const args =
      tool.kind === 'link' ? Object.fromEntries(tool.pathKeys.map((key) => [key, '1'])) : { resource: 'runs', allNamespaces: true };
    const answer = await called(tool, args, new Request('http://127.0.0.1/mcp'), pagedApi(asked));
    assert.equal(asked.length, 1, `${tool.name} asks the api once`);
    const page = asked[0] ?? String(tool.kind === 'link' ? API_PAGES[tool.endpoint] : undefined);
    const said = [...tool.description.matchAll(/(\d+) at most unless|limit=(\d+)|(\d+) where absent/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    if (said.length === 0 || said.some((count) => count !== page))
      wrong.push(`${tool.name} says ${said.join(' and ') || 'no page'}, and is answered ${page}`);
    const ways = [...tool.description.matchAll(/its answer's (\S+) as (\w+)/g)].map(([, field = '', key = '']) => ({ field, key }));
    const fields = [...tool.description.matchAll(/its answer's (\S+)|a page's (next|before|cursor)\b|(metadata\.continue)/g)].map(
      (m) => m[1] ?? m[2] ?? m[3] ?? '',
    );
    const last = tool.description.includes('its last line names as continue');
    const [text] = answer.content;
    if (answer.structuredContent === undefined && text?.type === 'text' && text.text.endsWith('the-next')) {
      asLines.push(tool.name);
      if (!last) wrong.push(`${tool.name} is answered as lines, and does not say its last line names the next page`);
      for (const field of fields) wrong.push(`${tool.name} names ${field}, which the lines it answers have not`);
      continue;
    }
    if (last) wrong.push(`${tool.name} names a last line, and is not answered as lines`);
    if (fields.length === 0) wrong.push(`${tool.name} names no field for the next page`);
    const endpoint = tool.kind === 'link' ? tool.endpoint : '';
    for (const field of fields) if (!answerHolds(endpoint, field)) wrong.push(`${tool.name} names ${field}, which its answer has not`);
    for (const { key } of ways) if (!(key in tool.inputSchema.properties)) wrong.push(`${tool.name} gives ${key}, which it does not take`);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(asLines.sort(), ['get', 'planted'], 'the tools answered as lines');
  for (const name of ['audit', 'check-output', 'repo_lines', 'programs_log', 'daemon_log', 'step_transcript'])
    assert.ok(paged.includes(name), `${name} is among the paged tools read`);
});

test('a write whose answer is past the bound is sent once, asking return=minimal, and answered as written, naming what it wrote', async () => {
  const tool = portTools(TABLE, CLI_VERBS, Api)
    .filter((t) => t.kind === 'link')
    .find((t) => t.endpoint === 'cards.create');
  assert.ok(tool, 'a tool files a card');
  const body = words(30_000, 'a long idea');
  const sent: Request[] = [];
  const fetching = {
    fetch: async (request: Request) => {
      sent.push(request);
      return Response.json(
        {
          apiVersion: 'nemia/v1',
          kind: 'Card',
          metadata: { name: 'a-long-idea', namespace: 'default', resourceVersion: '42', creationTimestamp: '2026-12-06T00:00:00.000Z' },
          spec: { body },
          status: { source: body },
        },
        { status: 201 },
      );
    },
  };
  const result = await called(tool, { namespace: 'default', body }, new Request('http://127.0.0.1/mcp'), fetching);
  assert.equal(sent.length, 1, 'the write is sent once, never asked again shorter');
  assert.equal(sent[0]?.headers.get('prefer'), 'return=minimal', 'it asks the answer without its files content');
  assert.notEqual(result.isError, true, 'a write that happened is never answered as an error for its size');
  assert.deepEqual(
    result.structuredContent,
    { written: true, kind: 'Card', name: 'a-long-idea', namespace: 'default', resourceVersion: '42' },
    'it names what it wrote',
  );
  const [text] = result.content;
  assert.ok(
    text?.type === 'text' && text.text.includes('a-long-idea') && text.text.includes('get'),
    'its text names the card and the read',
  );
});

test("a write's dry run past the bound is read whole in parts, as a read is, and an answerPart alone sends no write", async () => {
  const tool = portTools(TABLE, CLI_VERBS, Api)
    .filter((t) => t.kind === 'link')
    .find((t) => t.endpoint === 'factories.upgrade');
  assert.ok(tool, 'a tool upgrades a factory');
  const plan = { kind: 'FactoryUpgraded', changes: words(60_000, 'a long plan') };
  const sent: Request[] = [];
  const fetching = {
    fetch: async (request: Request) => {
      sent.push(request);
      return Response.json(plan);
    },
  };
  const asked = (args: Record<string, unknown>) => called(tool, args, new Request('http://127.0.0.1/mcp'), fetching);
  const texts = (result: Awaited<ReturnType<typeof asked>>) => result.content.map((c) => (c.type === 'text' ? c.text : ''));
  const args = { factory: 'a', to: '2.0.0', dryRun: 'All' };
  const slices: string[] = [];
  let last = '';
  for (let part: string | undefined, at = 0; at === 0 || part !== undefined; at++) {
    const result = await asked(part === undefined ? args : { ...args, answerPart: part });
    const [note = '', slice = ''] = texts(result);
    assert.equal(result.structuredContent, undefined, 'nothing says it was written');
    slices.push(slice);
    last = part ?? last;
    part = /answerPart (\d+\.[0-9a-f]{16})/.exec(note)?.[1];
  }
  assert.deepEqual(JSON.parse(slices.join('')), plan, 'the parts join into the whole plan');
  assert.ok(
    sent.every((request) => new URL(request.url).searchParams.get('dryRun') === 'All'),
    'every call is the dry run',
  );
  const before = sent.length;
  const refused = await asked({ factory: 'a', to: '2.0.0', answerPart: last });
  assert.equal(refused.isError, true, 'a part asked without the dry run is refused');
  assert.match(texts(refused)[0] ?? '', /would write/);
  assert.equal(sent.length, before, 'and sends nothing');
});

test("step answers a closeout narrowly, its output's fields named and left out, each asked for by name", async () => {
  settled();
  const client = await connected();
  const whole = await app().request(`/api/runs/${WIDE_CLOSEOUT}/steps/step-0?try=1&fields=*`);
  assert.ok(
    (await whole.text()).length * 2 > ANSWER_BOUND,
    'the closeout read with every field is past the bound, as the port counts it: its text and its structured content',
  );
  for (const tool of ['step']) {
    const narrow = await call(client, tool, { runId: WIDE_CLOSEOUT, step: 'step-0', try: '1' });
    assert.equal(narrow.isError, false, narrow.text.slice(0, 300));
    assert.ok(narrow.size <= ANSWER_BOUND, `${tool} answered ${narrow.size} characters`);
    const read = { closeout: firstCloseout(narrow.structured) };
    assert.equal(read.closeout.summary, 'Planned.', `${tool}: what a person decides on is answered`);
    assert.deepEqual(read.closeout.output, {}, `${tool}: no output field unless named`);
    assert.deepEqual(read.closeout.outputLeftOut.sort(), ['budget', 'plan'], `${tool}: the fields left out are named`);
    const asked = await call(client, tool, { runId: WIDE_CLOSEOUT, step: 'step-0', try: '1', fields: 'budget' });
    const named = { closeout: firstCloseout(asked.structured) };
    assert.deepEqual([named.closeout.output, named.closeout.outputLeftOut], [{ budget: 30 }, ['plan']], `${tool}: a field asked by name`);
  }
});

test('answerPartOf never ends a part between the two halves of a character held as a pair', () => {
  const text = 'a😀b😀😀c'.repeat(20);
  for (const room of [2, 3, 4, 5, 7]) {
    for (let from: number | null = 0; from !== null;) {
      const part = answerPartOf(text, room, from);
      assert.equal(part.kind, 'part');
      if (part.kind !== 'part') return;
      assert.ok(!/[\u{D800}-\u{DBFF}]$/u.test(text.slice(from, part.to)), 'no part ends on the first half of a pair');
      from = part.next;
    }
  }
});
