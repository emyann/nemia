/**
 * A step's conversation over HTTP: GET …/transcript, and …/transcript/stream as server-sent events.
 *
 * At shipped defaults: the api's own engine over a store this file seeds, reading a transcript file where Claude Code keeps
 * one (CLAUDE_CONFIG_DIR). What the routes give is held to what the engine gives for the same task. The store and CLAUDE_CONFIG_DIR are
 * the harness's scratch ones (`root`, `config`). A live step followed as its session writes, and the stream let go once its reader
 * leaves, are `following.test.ts`'s.
 */
import { config, root } from '../../test/harness.ts';
import { keepSteps, plantRun, taskJournalWritten, taskJournalAppended } from 'agent-orchestrator/testing';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Status, StepTranscript } from 'objects';
import { app } from '../app.ts';
import { engine } from 'agent-orchestrator';

const T0 = Date.parse('2026-09-13T08:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');

/** Events on a task's journal, as the engine appends them. */
const journal = (taskId: string, events: object[]) => {
  taskJournalAppended(root, taskId, jsonl(events));
};
const filed = {
  kind: 'filed',
  at: at(0),
  brief: 'Write the word to WORD.txt, then give your closeout.',
  cwd: '/code/app',
  maxAttempts: 1,
  harness: 'claude',
};
const started = [filed, { kind: 'starting', at: at(0), attempt: 1 }, { kind: 'spawned', at: at(0), attempt: 1 }];
/** The end of a task's one attempt, with the session's id as the engine records it, and the task settled. */
const ending = (taskId: string, sessionId: string) => [
  { kind: 'ended', at: at(9), attempt: 1, sessionId: `ae/${taskId}/1`, nativeId: sessionId, observed: 'done', reason: 'harness' },
  { kind: 'settled', at: at(9), outcome: 'succeeded' },
];

const transcriptFile = (sessionId: string) => path.join(config, 'projects', '-code-app', `${sessionId}.jsonl`);
const writeTranscript = (sessionId: string, lines: object[]) => {
  fs.mkdirSync(path.dirname(transcriptFile(sessionId)), { recursive: true });
  fs.appendFileSync(transcriptFile(sessionId), jsonl(lines));
};

/**
 * A conversation as Claude Code 2.1.270 writes one: a title, the prompt, a thought, words, a Bash call and its failed result,
 * the StructuredOutput call and its result, and a system line. Nine lines, eight events: a title line is none.
 */
const conversation = (sessionId: string) => {
  const line = { sessionId, isSidechain: false, userType: 'external', cwd: '/code/app', version: '2.1.270', gitBranch: 'main' };
  const said = (type: string, uuid: string, s: number, content: unknown) => ({
    ...line,
    type,
    uuid,
    timestamp: at(s),
    message: { role: type, content },
  });
  return [
    { type: 'custom-title', customTitle: 'ae/t/1', sessionId },
    said('user', 'u-1', 1, 'Write the word to WORD.txt, then give your closeout.'),
    said('assistant', 'a-1', 2, [{ type: 'thinking', thinking: 'The word goes in a file.', signature: 'sig' }]),
    said('assistant', 'a-2', 3, [{ type: 'text', text: 'Writing it **now**.' }]),
    said('assistant', 'a-3', 4, [{ type: 'tool_use', id: 'toolu_bash', name: 'Bash', input: { command: 'echo word > WORD.txt' } }]),
    said('user', 'u-2', 5, [{ type: 'tool_result', tool_use_id: 'toolu_bash', content: 'WORD.txt: Permission denied', is_error: true }]),
    said('assistant', 'a-4', 6, [
      {
        type: 'tool_use',
        id: 'toolu_closeout',
        name: 'StructuredOutput',
        input: { outcome: 'blocked', summary: 'WORD.txt is not writable' },
      },
    ]),
    said('user', 'u-3', 7, [
      { type: 'tool_result', tool_use_id: 'toolu_closeout', content: [{ type: 'text', text: 'Structured output provided successfully' }] },
    ]),
    { ...line, type: 'system', uuid: 's-1', subtype: 'informational', content: 'Background session idle', timestamp: at(8) },
  ];
};

/** A task that ran once and settled, with its session's whole conversation on disk. Returns the session's id. */
const settledTask = (taskId: string, lines = conversation) => {
  const sessionId = randomUUID();
  writeTranscript(sessionId, lines(sessionId));
  journal(taskId, [...started, ...ending(taskId, sessionId)]);
  return sessionId;
};

/** A task whose attempt runs: journalled as spawned, and not ended. */
const runningTask = (taskId: string) => journal(taskId, started);

const RUN = 'r-talk';
fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
plantRun(
  root,
  RUN,
  JSON.stringify({
    id: RUN,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Talk it through',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(
      root,
      ['implement', 'held', 'closed', 'answered', 'resumed', 'broken', 'unread', 'lost', 'review'].map((name) => ({
        name,
        after: [],
        body: `${name} it.`,
      })),
    ),
    steps: {
      implement: { taskId: 't-implement' },
      /** `held`, `closed` and `answered`: held open, their one turn signed, and waiting on a person's word, closed on it, and answered. */
      held: { taskId: 't-held' },
      closed: { taskId: 't-closed' },
      answered: { taskId: 't-answered' },
      resumed: { taskId: 't-resumed' },
      broken: { taskId: 't-broken' },
      unread: { taskId: 't-unread' },
      /** Filed, and the engine has no record of its task. */
      lost: { taskId: 't-lost' },
      review: { taskId: null },
    },
  }),
);
settledTask('t-implement');

/** A task filed held open whose one turn signed, its conversation on disk, and nothing settled; then `after`, a person's word on it. */
const heldTask = (taskId: string, after: object[]) => {
  const sessionId = randomUUID();
  writeTranscript(sessionId, conversation(sessionId));
  journal(taskId, [{ ...filed, holdOpen: true }, ...started.slice(1), ending(taskId, sessionId)[0], ...after]);
};
heldTask('t-held', []);
heldTask('t-closed', [{ kind: 'closed', at: at(20) }]);
heldTask('t-answered', [{ kind: 'input', at: at(20), text: 'Warm colours.' }]);

/**
 * A finished run of a named factory in folders: `setup` and `try`, which works in the folder `setup` made. Each session's record is in the
 * factory's harness folder, under the project of the folder both ran in, as its run file in the engine's store says.
 */
const FOLDER_RUN = 'f-trial';
const setupFolder = path.join(root, 'runs', FOLDER_RUN, 'work', 'setup');
const factoryHarness = path.join(root, 'factories', 'trial', 'harness', 'claude');
plantRun(
  root,
  FOLDER_RUN,
  JSON.stringify({
    id: FOLDER_RUN,
    place: { kind: 'folder' },
    factory: 'trial',
    workspace: path.join(root, 'runs', FOLDER_RUN, 'work'),
    brief: 'Try it.',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(root, [
      { name: 'setup', after: [], body: 'Set it up.', harness: 'claude', workspace: 'folder' },
      { name: 'try', after: ['setup'], body: 'Try it.', harness: 'claude', workspace: 'folder' },
    ]),
    steps: { setup: { taskId: 't-setup', workspace: setupFolder }, try: { taskId: 't-try', workspace: setupFolder } },
  }),
);
for (const taskId of ['t-setup', 't-try']) {
  const sessionId = randomUUID();
  const project = path.join(factoryHarness, 'projects', setupFolder.replace(/[^A-Za-z0-9]/g, '-'));
  fs.mkdirSync(project, { recursive: true });
  fs.writeFileSync(path.join(project, `${sessionId}.jsonl`), jsonl(conversation(sessionId)));
  journal(taskId, [
    { ...filed, cwd: setupFolder, config: { harnessFolder: factoryHarness } },
    ...started.slice(1),
    ...ending(taskId, sessionId),
  ]);
  const runs = path.join(root, 'engine', 'runs', 'claude');
  fs.mkdirSync(runs, { recursive: true });
  const run = { name: `ae/${taskId}/1`, state: 'done', exitCode: 0, pid: 999_999, logFile: '/dev/null', nativeId: sessionId };
  fs.writeFileSync(
    path.join(runs, `ae_${taskId.replaceAll('-', '_')}_1.json`),
    JSON.stringify({ ...run, startedAt: at(0), heartbeatAt: at(9), harnessFolder: factoryHarness }),
  );
}

const url = (step: string, query = '') => `/api/runs/${RUN}/steps/${step}/transcript${query}`;
const streamUrl = (step: string, query = '') => `/api/runs/${RUN}/steps/${step}/transcript/stream${query}`;

type Block = { event?: string; data?: string; id?: string };
/** Server-sent events as a reader gets them: the fields of each block. */
const blocks = (text: string) =>
  text
    .split('\n\n')
    .filter((block) => block.trim())
    .map((block) =>
      Object.fromEntries(
        block.split('\n').map((line) => {
          const colon = line.indexOf(': ');
          return [line.slice(0, colon), line.slice(colon + 2)];
        }),
      ),
    );
const eventsIn = (said: Block[]) => said.filter((b) => b.event === 'transcript').map((b) => JSON.parse(b.data!));

describe("REFUSED: a step's conversation, read or streamed — a cursor no read gave, a run, step or task there is not, a conversation or a journal the engine cannot read", () => {
  test('a cursor no read gave is refused with a 400 that says what to pass — on the read and on the stream', async () => {
    for (const [route, headers] of [
      [url('implement', '?after=page-2'), {}],
      [streamUrl('implement', '?after=page-2'), {}],
      [streamUrl('implement'), { 'Last-Event-ID': 'page-2' }],
    ] as const) {
      const res = await app.request(route, { headers });
      assert.equal(res.status, 400, route);
      assert.match(res.headers.get('content-type') ?? '', /^application\/json/, `${route}: an answer, not a stream`);
      const refused = (await res.json()) as Status;
      assert.equal(refused.reason, 'BadRequest', route);
      assert.equal(refused.details?.causes?.[0]?.field, 'query.after', route);
    }
    const fromStart = await app.request(url('implement', '?after='));
    assert.equal(fromStart.status, 200, 'an empty `after` is none: read from the start');
    assert.equal(((await fromStart.json()) as StepTranscript).events.length, 8);
  });
  test('a run or a step that does not exist is a 404, worded as the log route words it; a task the engine lost is a 404 that names it', async () => {
    const log = await (await app.request(`/api/runs/${RUN}/steps/nope/log`)).json();
    for (const route of [url('nope'), streamUrl('nope')]) {
      const res = await app.request(route);
      assert.equal(res.status, 404, route);
      assert.deepEqual(await res.json(), log, route);
    }
    for (const route of [`/api/runs/r-nope/steps/implement/transcript`, `/api/runs/r-nope/steps/implement/transcript/stream`]) {
      const res = await app.request(route);
      assert.equal(res.status, 404, route);
      const refused = (await res.json()) as Status;
      assert.deepEqual([refused.reason, refused.details?.name], ['NotFound', 'r-nope'], route);
    }
    for (const route of [url('lost'), streamUrl('lost')]) {
      const res = await app.request(route);
      assert.equal(res.status, 404, route);
      const refused = (await res.json()) as Status;
      assert.equal(refused.reason, 'NotFound', route);
    }
  });
  test("a conversation the engine cannot read is a 502 that says how to read the step's output from the command line", async () => {
    const sessionId = settledTask('t-broken');
    fs.rmSync(transcriptFile(sessionId));
    fs.mkdirSync(transcriptFile(sessionId));
    const res = await app.request(url('broken'));
    assert.equal(res.status, 502, 'a directory where the transcript should be: found, opened, and not read');
    assert.equal(((await res.json()) as Status).reason, 'ReadFailed');
  });
  test('a live task whose journal cannot be read is a 502 on the read and on the stream, which says where the same record is read', async () => {
    runningTask('t-unread');
    taskJournalWritten(root, 't-unread', '{ this is no journal\n');
    for (const route of [url('unread'), streamUrl('unread')]) {
      const res = await app.request(route);
      assert.equal(res.status, 502, `${route}: a journal no runtime wrote, read before any stream opens`);
      assert.equal(((await res.json()) as Status).reason, 'ReadFailed', route);
    }
  });
});

describe("A person reads a step's conversation through its task's life: nothing before it is filed, the engine's read once it is, a held step waiting on them, live again once answered", () => {
  const s = story(test);
  s.test('a step not filed yet has no conversation and nothing to follow: neither live nor open', async () => {
    const res = await app.request(url('review'));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { events: [], cursor: null, live: false, open: false });
    const stream = await app.request(streamUrl('review'));
    assert.equal(stream.status, 404);
    const refused = (await stream.json()) as Status;
    assert.equal(refused.reason, 'NotFound');
  });
  s.test(
    "a step's transcript is the engine's read of its task's session — its events and cursor — neither live nor open once the task settled",
    async () => {
      const res = await app.request(url('implement'));
      assert.equal(res.status, 200);
      const body = await res.json();
      const engines = await Effect.runPromise(engine(process.env).transcript('t-implement'));
      assert.deepEqual(body, { ...engines, live: false, open: false }, 'a settled task is read whole, and says it will say nothing more');
      assert.deepEqual(
        body.events.map((e: { kind: string }) => e.kind),
        ['text', 'thinking', 'text', 'tool_use', 'tool_result', 'tool_use', 'tool_result', 'system'],
      );
      assert.equal(body.events[4].id, body.events[3].id, "a result carries its call's id");

      const again = await app.request(url('implement', `?after=${encodeURIComponent(body.cursor)}`));
      assert.equal(again.status, 200);
      assert.deepEqual(
        await again.json(),
        { events: [], cursor: body.cursor, live: false, open: false },
        'read again from the cursor it gave: nothing new',
      );
    },
  );
  s.test("a finished step of a folder run is read from its factory's harness folder, one that inherits another's folder too", async () => {
    for (const step of ['setup', 'try']) {
      const res = await app.request(`/api/runs/${FOLDER_RUN}/steps/${step}/transcript`);
      assert.equal(res.status, 200, step);
      assert.equal(((await res.json()) as StepTranscript).events.length, 8, step);
    }
  });
  s.test(
    'a held step that signed waits on a person, and nothing of it runs: its conversation is read, not live but open — and its stream, followed for its next turn, sends it and stays open',
    async () => {
      assert.equal(
        (await Effect.runPromise(engine(process.env).view('t-held'))).phase,
        'input-required',
        "the seed is the engine's held task, waiting",
      );
      assert.equal(
        (await Effect.runPromise(engine(process.env).view('t-closed'))).phase,
        'between-attempts',
        'closed and not yet settled: the engine calls it between attempts until its next pass',
      );
      for (const step of ['held', 'closed']) {
        const engines = await Effect.runPromise(engine(process.env).transcript(`t-${step}`));
        assert.equal(engines.events.length, 8, step);
        assert.deepEqual(await (await app.request(url(step))).json(), { ...engines, live: false, open: true }, step);
        const reader = (await app.request(streamUrl(step))).body!.getReader();
        const said = await readUntil(reader, { value: '' }, (got) => eventsIn(got).length >= engines.events.length);
        assert.deepEqual(said[0], { event: 'following', data: JSON.stringify({ streamed: true }) }, `${step}: its harness streams a turn`);
        assert.deepEqual(eventsIn(said), engines.events, step);
        assert.ok(!said.some((b) => b.event === 'settled'), `${step}: not settled, the stream open for the next turn`);
        await reader.cancel();
      }
    },
  );
  s.test('a held step a person answered is live again, under the same task: its next turn is to run', async () => {
    assert.equal((await Effect.runPromise(engine(process.env).view('t-answered'))).phase, 'between-attempts');
    const body = (await (await app.request(url('answered'))).json()) as StepTranscript;
    assert.equal(body.live, true);
    assert.equal(body.events.length, 8);
  });
});

describe(
  "A board follows a settled step's conversation: its task's events then `settled`, and a reconnect from Last-Event-ID",
  { timeout: 30_000 },
  () => {
    const s = story(test);
    s.test(
      "the stream of a settled task sends each event, the read's cursor as the id of the last, then `settled` — and closes",
      async () => {
        const engines = await Effect.runPromise(engine(process.env).transcript('t-implement'));
        const res = await app.request(streamUrl('implement'));
        assert.equal(res.status, 200);
        assert.match(res.headers.get('content-type') ?? '', /^text\/event-stream/);
        const said = blocks(await res.text());
        assert.deepEqual(eventsIn(said), engines.events, 'every event, off a body that resolves only once the api closes the stream');
        const sent = said.filter((b) => b.event === 'transcript');
        assert.deepEqual(
          sent.map((b) => b.id),
          [...Array(sent.length - 1).fill(undefined), engines.cursor],
          'the cursor rides on the last event of the read only',
        );
        assert.deepEqual(said.at(-1), { event: 'settled', data: JSON.stringify({ cursor: engines.cursor }), id: engines.cursor });
        assert.equal(said.length, engines.events.length + 1, 'nothing else is sent');
      },
    );
    s.test('a stream from the cursor a paged read answered sends only the events after it', async () => {
      const engines = await Effect.runPromise(engine(process.env).transcript('t-implement'));
      const paged = (await (await app.request(url('implement', '?limit=2'))).json()) as { cursor: string; more?: boolean };
      assert.equal(paged.more, true, 'the conversation is longer than the page');
      const res = await app.request(streamUrl('implement', `?after=${encodeURIComponent(paged.cursor)}`));
      assert.equal(res.status, 200);
      assert.deepEqual(eventsIn(blocks(await res.text())), engines.events.slice(2), 'none of the two the page answered, every one after');
      const badCount = await app.request(streamUrl('implement', `?after=${encodeURIComponent(`${engines.cursor}~x`)}`));
      assert.equal(badCount.status, 422, 'a cursor whose count is no whole number, as the read takes none');
    });
    s.test('a stream reconnected with Last-Event-ID resumes from that cursor, over any `after` in its address', async () => {
      const sessionId = randomUUID();
      const lines = conversation(sessionId);
      journal('t-resumed', [...started, ...ending('t-resumed', sessionId)]);
      writeTranscript(sessionId, lines.slice(0, 4));
      const first = await Effect.runPromise(engine(process.env).transcript('t-resumed'));
      assert.equal(first.events.length, 3, "the first connection was sent up to here, and was cut off; the session's transcript went on");
      writeTranscript(sessionId, lines.slice(4));

      const whole = await Effect.runPromise(engine(process.env).transcript('t-resumed'));
      const res = await app.request(streamUrl('resumed', '?after=not-a-cursor'), { headers: { 'Last-Event-ID': first.cursor } });
      assert.equal(res.status, 200);
      const said = blocks(await res.text());
      assert.deepEqual(eventsIn(said), whole.events.slice(3), 'only what came after the last event it was sent');
      assert.equal(said.filter((b) => b.id).at(-1)?.id, whole.cursor);
      assert.equal(said.at(-1)?.event, 'settled');
    });
  },
);

/** Read a stream until `until` holds for what it has sent, or it ends. */
async function readUntil(reader: ReadableStreamDefaultReader<Uint8Array>, text: { value: string }, until: (said: Block[]) => boolean) {
  const decoder = new TextDecoder();
  for (;;) {
    const complete = text.value.slice(0, text.value.lastIndexOf('\n\n') + 2);
    if (until(blocks(complete))) return blocks(complete);
    const { done, value } = await reader.read();
    if (done) return blocks(text.value);
    text.value += decoder.decode(value, { stream: true });
  }
}
