/**
 * A factory's programs as the api serves them (`GET /api/namespaces/<factory>/programs`): a program whose task the runtime holds
 * waiting to be admitted reads Waiting, with why, and Running once the runtime has started it. On the stand-ins: the runtime's test
 * engine, whose task the test holds back by planting the wait a pass would journal (`plantWait`), and the test place, under a factory
 * made from a template whose tree declares one program, filed by one beat of the programs' controller.
 */
import '../../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { Program, ProgramList } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { addFactory, factoriesDir, programsBeat, testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest, engineFor } from '../../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const FACTORY = 'presswork';
addFactory({ name: FACTORY, volumes: [], template: { source: 'press', version: '1.0.0', params: {} } });
fs.mkdirSync(path.join(factoriesDir(), FACTORY, 'tree'), { recursive: true });
fs.writeFileSync(
  path.join(factoriesDir(), FACTORY, 'tree', 'factory.json'),
  JSON.stringify({ workflows: [], hires: {}, programs: { 'ci-writer': { run: 'node writer.ts', writes: ['ci'] } } }),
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
  standIn().plantWait(spec.id, undefined);
  const running = await served();
  assert.equal(running.status?.phase, 'Running');
  assert.equal(running.status?.message, undefined);
});
