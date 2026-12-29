/**
 * A step built whole by an operator outside the store, over `/mcp` alone, as the builtin skill `build-a-step` says: the skill read with
 * its worked example, the example's agent and workflow checked and saved in the library, the workflow attached to a factory and run, its
 * closeout and its gate each read as the view the example wrote, and the gate approved with another budget. The example is the one the
 * port answers, never the file on the disk, so the skill cannot say what the doors refuse.
 *
 * One story, by the SDK's own client, on the stand-ins: the runtime's test engine, where the survey is signed off by hand, and the test
 * place. No session runs, and no store but the harness's scratch one is read.
 */
import { root, userToken } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { Effect } from 'effect';
import { parseAllDocuments } from 'yaml';
import { testEngine } from 'agent-runtime/testing';
import { addFactory, approvalAsk, askText, plantRun, runText, testPlace } from 'agent-orchestrator/testing';
import type { Factory, Skill, StepRead } from 'objects';
import { story } from 'test-kit/checkpoints';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const FACTORY = 'barns';
addFactory({ name: FACTORY, volumes: [`${scratch('nemia-api-build-a-step-')}:rw`] });

const operator = userToken('build-operator', 'build-operator', 'admin');

/** The tool `name` called with `args` by the SDK's client, connected to `/mcp` as the operator. */
async function called(name: string, args: Record<string, unknown>) {
  const client = new Client({ name: 'build-a-step-test', version: '0.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch: async (url: string | URL, init?: RequestInit) => app().request(url, init),
      requestInit: { headers: { authorization: `Bearer ${operator}` } },
    }),
  );
  const answer = await client.callTool({ name, arguments: args });
  await client.close();
  return answer;
}

/** What the tool `name` answers, thrown for where it is refused. */
async function answered(name: string, args: Record<string, unknown>) {
  const answer = await called(name, args);
  assert.notEqual(answer.isError, true, `${name}: ${JSON.stringify(answer.content)}`);
  return answer.structuredContent;
}

type Example = { kind: string; metadata: { name: string } };

/** What the survey of the example hands on: a room to repair, and a budget for the step after it. */
const SURVEYED = {
  report: 'The roof leaks over the loft.',
  rooms: [{ room: 'Loft', state: 'broken', work: 'Mend the roof.', hours: 6 }],
  budgets: [{ step: 'repair', usd: 3, why: 'Six hours of work to order.' }],
};

describe('an operator over the MCP port builds the step of build-a-step: read, checked, saved, attached, run, and its gate answered', () => {
  const s = story(test);
  let agent!: Example;
  let workflow!: Example;
  let run = '';

  s.test('the skill is read with its worked example, an agent and a workflow', async () => {
    const skill = (await answered('get', { resource: 'skills', name: 'build-a-step' })) as Skill;
    assert.ok(skill.spec.body.includes('example.yaml'), 'its body names the example');
    const example = skill.spec.files?.find((file) => file.path === 'example.yaml');
    const objects = parseAllDocuments(example?.text ?? '').map((doc) => doc.toJS() as Example);
    assert.deepEqual(
      objects.map((object) => object.kind),
      ['Agent', 'Workflow'],
    );
    [agent, workflow] = objects as [Example, Example];
  });
  s.test('REFUSED: the workflow checked before its agent is written, naming the step that names it', async () => {
    const early = await called('apply', { object: workflow, dryRun: true });
    assert.equal(early.isError, true);
    assert.ok(JSON.stringify(early).includes('steps[survey].agent'), JSON.stringify(early.content));
  });
  s.test('the agent, checked then saved with its schema and its views, then the workflow', async () => {
    await answered('apply', { object: agent, dryRun: true });
    await answered('apply', { object: agent });
    await answered('apply', { object: workflow, dryRun: true });
    await answered('apply', { object: workflow });
  });
  s.test('the factory attaches the workflow, a hire fills the step that names no agent, and a run starts', async () => {
    const factory = (await answered('get', { resource: 'factories', name: FACTORY })) as Factory;
    const workflows = [...(factory.spec.workflows ?? []), workflow.metadata.name];
    await answered('apply', { object: { ...factory, spec: { ...factory.spec, workflows } } });
    const spec = { workflow: workflow.metadata.name, step: 'repair', agent: agent.metadata.name };
    const hire = { apiVersion: 'nemia/v1', kind: 'Hire', metadata: { name: `${spec.workflow}.repair`, namespace: FACTORY }, spec };
    await answered('apply', { object: hire });
    const started = await answered('start', { namespace: FACTORY, workflow: workflow.metadata.name, brief: 'Survey the barn.' });
    run = (started as { id: string }).id;
    assert.ok(runText(root, run) !== undefined, 'the run is in the store');
  });
  s.test('the survey signed off, its closeout and its gate are each read as the view the example wrote', async () => {
    const record = JSON.parse(runText(root, run) ?? '') as { workspace: string };
    const cwd = path.join(record.workspace, 'survey');
    fs.mkdirSync(cwd, { recursive: true });
    Effect.runSync(engineFor(standIn()).file({ id: 't-survey', brief: 'Survey it.', cwd, harness: 'claude' }));
    const closeout = { apiVersion: 'nemia/v1', outcome: 'done', summary: 'One room.', body: null, needs: null, artifacts: [], ...SURVEYED };
    standIn().settle('t-survey', 'succeeded', { exitCode: 0, closeout });
    plantRun(root, run, JSON.stringify({ ...record, steps: { survey: { taskId: 't-survey', workspace: cwd } } }));

    const read = (await answered('step', { runId: run, step: 'survey', fields: '*' })) as StepRead;
    const signed = read.tries?.at(-1)?.closeout;
    assert.equal(signed?.view?.source, 'authored');
    assert.equal(signed?.view?.elements.table?.type, 'Table', 'the rooms are the table of the example');
    assert.equal(signed?.gateView?.source, 'authored');
    assert.ok(signed?.gateView?.elements['field:budgets'] !== undefined, 'the budget is at the gate');
    assert.equal(signed?.gateView?.elements['field:report'], undefined, 'and the report, which the example leaves out, is not');
  });
  s.test("the gate approved with another budget makes it the next step's cap", async () => {
    await answered('approve', { namespace: FACTORY, name: run, step: 'survey', budgets: [{ step: 'repair', usd: 4 }] });
    const written = JSON.parse(askText(root, run, approvalAsk('survey', 1)) ?? '') as { budgets?: unknown };
    assert.deepEqual(written.budgets, { repair: 4 });
  });
});
