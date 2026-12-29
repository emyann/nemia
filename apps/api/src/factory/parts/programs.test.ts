/**
 * A factory's programs as the api serves them (`GET /api/namespaces/<factory>/programs`): a program whose task the runtime holds waiting
 * to be admitted reads Waiting, with why, and Running once the runtime has started it. On the stand-ins: the runtime's test engine, whose
 * task the test holds back by planting the wait a pass would journal (`plantWait`), and the test place, under a factory made from a
 * template whose tree declares one program, filed by one beat of the programs' controller. And what the program printed, read by its
 * route and by the port's tool, `programs_log`, under the caller's roles; what a page holds is the package's
 * (`program-log.verb.test.ts`).
 */
import { PERSON_TOKEN, root, userToken } from '../../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Effect, Schema } from 'effect';
import { RoleDoor, StoreRoot } from 'agent-orchestrator';
import { Program, ProgramList, ProgramLog } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { addFactory, factoriesDir, programsBeat, testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest, engineFor } from '../../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

/** What the program `teller` says it listens to. */
const LISTENS = [{ event: 'StepSignedOff', workflow: 'dev', step: 'build', labels: { team: 'web' } }];

const FACTORY = 'presswork';
addFactory({ name: FACTORY, volumes: [], template: { source: 'press', version: '1.0.0' } });
fs.mkdirSync(path.join(factoriesDir(), FACTORY, 'tree'), { recursive: true });
fs.writeFileSync(
  path.join(factoriesDir(), FACTORY, 'tree', 'factory.json'),
  JSON.stringify({
    workflows: [],
    hires: {},
    programs: { 'ci-writer': { run: 'node writer.ts', writes: ['ci'] } },
  }),
);
/** Another factory, whose one program listens and writes nothing. */
const LISTENER = 'shelving';
addFactory({ name: LISTENER, volumes: [], template: { source: 'press', version: '1.0.0' } });
fs.mkdirSync(path.join(factoriesDir(), LISTENER, 'tree'), { recursive: true });
fs.writeFileSync(
  path.join(factoriesDir(), LISTENER, 'tree', 'factory.json'),
  JSON.stringify({ workflows: [], hires: {}, programs: { teller: { run: 'node teller.ts', writes: [], listens: LISTENS } } }),
);
const url = `/api/namespaces/${FACTORY}/programs`;

/** The program `ci-writer` as the api serves it now. */
const served = async () => {
  const res = await app().request(`${url}/ci-writer`);
  assert.equal(res.status, 200);
  return Schema.decodeUnknownSync(Program)(await res.json());
};

test('a program whose task is held back by a ceiling reads Waiting with why, never Running, and Running once the runtime started it', async () => {
  assert.equal((await served()).status?.phase, 'Pending', 'before its task is filed');
  await programsBeat(engineFor(standIn()));
  const [spec] = standIn().specs;
  assert.ok(spec, 'one beat filed its task');
  standIn().plantWait(spec.id, { for: 'slot', pool: 'command', ceiling: 3 });
  const waiting = await served();
  assert.equal(waiting.status?.phase, 'Waiting');
  assert.match(waiting.status?.message ?? '', /slot/);
  const listed = Schema.decodeUnknownSync(ProgramList)(await (await app().request(url)).json());
  assert.deepEqual(
    listed.items.map((p) => [p.metadata.name, p.status?.phase]),
    [['ci-writer', 'Waiting']],
  );
  standIn().settle(spec.id, 'working');
  const running = await served();
  assert.equal(running.status?.phase, 'Running');
  assert.equal(running.status?.message, undefined);
});

test('a program is served with what it listens to before it has run, and one that listens to nothing without the field', async () => {
  const res = await app().request(`/api/namespaces/${LISTENER}/programs/teller`);
  assert.deepEqual(Schema.decodeUnknownSync(Program)(await res.json()).spec.listens, LISTENS);
  assert.equal('listens' in (await served()).spec, false);
});

/** The program's task filed by a beat and at work, having printed `stdout`. */
const printed = async (stdout: string) => {
  await programsBeat(engineFor(standIn()));
  const id = standIn().specs[0]?.id ?? assert.fail('one beat filed its task');
  standIn().settle(id, 'working', { printed: { stdout } });
};

/** The Role `name` of the factory, which reads `resources`, and a token of a user bound to it alone. */
const readerOf = (name: string, resources: string[]) => {
  Effect.runSync(
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      const at = { namespace: FACTORY, name, since: '2026-12-03T00:00:00.000Z' };
      yield* door.roles.write({ ...at, spec: { rules: [{ resources, resourceNames: [], verbs: ['get'] }] } });
      yield* door.bindings.write({ ...at, spec: { roleRef: { kind: 'Role', name }, subjects: [{ kind: 'User', name }] } });
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
  return userToken(`token-${name}`, name);
};
const LOG_READER = readerOf('log-reader', ['programs/log']);
const PROGRAM_READER = readerOf('program-reader', ['programs']);

/** What the program's log answers the holder of `token`, at `query`. */
const logRead = (token: string, query = '') =>
  app().request(`${url}/ci-writer/log${query}`, { headers: { authorization: `Bearer ${token}` } });

/** What the port's `programs_log` answers the holder of `token`. */
const toolRead = async (token: string, args: Record<string, unknown> = {}) => {
  const client = new Client({ name: 'programs-test', version: '0.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch: async (to, init) => app().request(to, init),
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  const answer = await client.callTool({ name: 'programs_log', arguments: { namespace: FACTORY, name: 'ci-writer', ...args } });
  await client.close();
  const [first] = answer.content as { text?: string }[];
  return { refused: answer.isError === true, text: first?.text ?? '' };
};

test('the last lines a program printed, and those before them by the position the page gave', async () => {
  await printed('one\ntwo\nthree\n');
  const last = Schema.decodeUnknownSync(ProgramLog)(await (await logRead(PERSON_TOKEN, '?limit=2')).json());
  assert.deepEqual([last.attempt, last.running, last.lines], [1, true, ['two', 'three']]);
  const earlier = await logRead(PERSON_TOKEN, `?limit=2&before=${last.before}`);
  assert.deepEqual(Schema.decodeUnknownSync(ProgramLog)(await earlier.json()).lines, ['one']);
});

test('on the port, a caller whose role reads the log of programs is told its last lines', async () => {
  await printed('one\ntwo\nthree\n');
  const { refused, text } = await toolRead(LOG_READER, { limit: '2' });
  assert.equal(refused, false, text);
  assert.deepEqual(Schema.decodeUnknownSync(ProgramLog)(JSON.parse(text)).lines, ['two', 'three']);
});

test('REFUSED: a caller whose role reads programs and not their log, by the route and on the port', async () => {
  await printed('one\n');
  assert.equal((await logRead(PROGRAM_READER)).status, 403);
  assert.equal((await toolRead(PROGRAM_READER)).refused, true);
});
