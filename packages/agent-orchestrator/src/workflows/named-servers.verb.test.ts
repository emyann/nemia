/**
 * The wiring of a server's name to the factory that holds it (`named-servers.verb.ts`), on a scratch store over a factory made from a
 * template that records the server `a`: each door that writes a name asks before it writes, a proposal is judged over all its objects
 * together, at its filing and at its apply, and a server steps still name is not taken off. Which names are missing is proved
 * (`contracts/unheld-servers.contract.ts`). Kinds, codes and fields are asserted, never a sentence.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { ProposedObject, StatusDetails } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { plantFactory, readFactoryServers, writeFactoryServers } from '../../testing.ts';
import { AGENTS_WRITE } from '../agents/library.verb.ts';
import { objectWritten } from '../apply/write.verb.ts';
import { OWNER } from '../caller/index.ts';
import type { Env } from '../config/config.store.ts';
import { writeResolutions } from '../factory/applied/applied.store.ts';
import { FACTORY_HIRE } from '../factory/factory.verb.ts';
import { factoryObject } from '../factory/object/factory.verb.ts';
import { FACTORY_PUT } from '../factory/put.verb.ts';
import { FACTORY_SERVER_RM } from '../factory/servers/servers.verb.ts';
import { libraryAddWritten } from '../library/library.verb.ts';
import { readLibraryAdds, writeLibraryAdds, writeLibraryServers } from '../library/library.store.ts';
import { currentOf } from '../propose/current.verb.ts';
import { proposalMade } from '../propose/propose.verb.ts';
import { engineOf } from '../runtime-client.ts';
import { runWith as runEngine } from '../runner.ts';
import { WORKFLOWS_WRITE } from './workflows.verb.ts';

const ROOT = scratch('wf-named-servers-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(engine().layer), program) satisfies Promise<A>;
const PLACE = { home: ROOT, repo: ROOT };
const SERVER = { type: 'http', url: 'https://mcp.example.test' } as const;

/** The step `plan` as its file, filled by `scout`, its own `mcp:` line naming `mcp`. */
const stepNaming = (mcp: string) => `---\nkind: step\nplace: folder\nagent: scout\n${mcp && `mcp: ${mcp}\n`}---\nPlan the change.\n`;
const agentNaming = (mcp: string) => `---\nharness: claude\n${mcp && `mcp: ${mcp}\n`}---\nYou look.\n`;

/** A factory `name` that records `a`, its workflow `dev` one step `plan` that names `own`: its tree's workflows folder. */
function factory(name: string, own = 'a') {
  plantFactory(
    ROOT,
    name,
    JSON.stringify({
      volumes: [{ path: scratch('wf-named-servers-repo-'), readOnly: false }],
      template: { source: '/t/team', version: '0.1.0', params: {} },
    }),
  );
  const tree = path.join(ROOT, 'factories', name, 'tree');
  const workflows = path.join(tree, 'workflows');
  for (const at of ['dev', 'late', 'agents']) fs.mkdirSync(path.join(workflows, at), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  for (const at of ['dev', 'late']) fs.writeFileSync(path.join(workflows, at, 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n');
  fs.writeFileSync(path.join(workflows, 'dev', 'plan.md'), stepNaming(own));
  fs.writeFileSync(path.join(workflows, 'dev', 'open.md'), '---\nkind: step\nplace: folder\nafter: plan\n---\nGo on.\n');
  fs.writeFileSync(path.join(workflows, 'late', 'plan.md'), stepNaming('b'));
  fs.writeFileSync(path.join(workflows, 'agents', 'scout.md'), agentNaming(''));
  fs.writeFileSync(path.join(workflows, 'agents', 'seer.md'), agentNaming('b'));
  writeFactoryServers(ROOT, name, { a: SERVER });
  return workflows;
}

/** The spec of the factory `name` as it is served. */
const specOf = async (name: string) => (await run(factoryObject(ROOT, name))).spec;

/** The refusal `program` fails with, and its first cause's field. */
const refusalOf = async (program: Effect.Effect<unknown, unknown, any>) => {
  const err = (await run(Effect.flip(program))) as { _tag: string; details?: StatusDetails };
  return { kind: err._tag, field: err.details?.causes?.[0]?.field, users: err.details?.users };
};

const dev = (mcp: string) =>
  ({
    kind: 'Workflow',
    metadata: { name: 'dev' },
    verb: 'update',
    spec: { nodes: [{ name: 'plan', file: stepNaming(mcp) }] },
  }) satisfies ProposedObject;
const recorded = (name: string) => ({ kind: 'McpServer', metadata: { name }, verb: 'create', spec: SERVER }) satisfies ProposedObject;
const takenOff = (name: string) => ({ kind: 'McpServer', metadata: { name }, verb: 'delete' }) satisfies ProposedObject;

/** `objects` proposed in `name` at the versions they stand at, and then each applied in the order given. */
const filed = async (name: string, objects: readonly ProposedObject[]) => {
  const read: ProposedObject[] = [];
  for (const object of objects) {
    const { version } = await run(currentOf(PLACE, name, object.kind, object.metadata.name));
    read.push({ ...object, metadata: { ...object.metadata, ...(version !== null && { resourceVersion: version }) } });
  }
  return proposalMade(OWNER, name, { title: 'Change', objects: read }, PLACE);
};
const applied = async (name: string, objects: readonly ProposedObject[]) => {
  await run(await filed(name, objects));
  for (const object of objects) await run(objectWritten(PLACE, name, object, { together: objects }));
};

describe('a server that names a Secret is refused where a step on Codex would be handed it', () => {
  const secretive = {
    type: 'stdio',
    package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' },
    args: [],
    env: { TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } },
  } as const;
  const onCodex = (mcp: string) => stepNaming(mcp).replace('agent: scout', 'agent: scout\nharness: codex');
  const onClaude = { ...dev('a'), metadata: { name: 'dev' } };
  const codex = { ...dev('a'), spec: { nodes: [{ name: 'plan', file: onCodex('a') }] } } satisfies ProposedObject;

  test('REFUSED: the Workflow that names it on Codex, and written on Claude Code', async () => {
    factory('secretive');
    writeFactoryServers(ROOT, 'secretive', { a: secretive });
    assert.equal((await refusalOf(objectWritten(PLACE, 'secretive', codex))).field, 'steps[plan].mcp');
    await run(objectWritten(PLACE, 'secretive', onClaude));
  });
  test('REFUSED: an Agent on Codex that names it, written where a step works as it, or hired to one', async () => {
    const workflows = factory('hired', '');
    writeFactoryServers(ROOT, 'hired', { a: secretive });
    const agent: ProposedObject = {
      kind: 'Agent',
      metadata: { name: 'scout' },
      verb: 'update',
      spec: { keys: { harness: 'codex' }, mcp: 'a', instructions: 'Look.' },
    };
    assert.equal((await refusalOf(objectWritten(PLACE, 'hired', agent))).kind, 'Invalid');
    fs.writeFileSync(path.join(workflows, 'agents', 'seer.md'), agentNaming('a').replace('claude', 'codex'));
    assert.equal((await refusalOf(FACTORY_HIRE.handler({ factory: 'hired', step: 'dev/open', agent: 'seer' }))).kind, 'Invalid');
  });
  test('REFUSED: an Agent put on Codex that fills a step whose own line names it', async () => {
    factory('filled');
    writeFactoryServers(ROOT, 'filled', { a: secretive });
    await run(objectWritten(PLACE, 'filled', onClaude));
    const agent = (harness: string) =>
      ({
        kind: 'Agent',
        metadata: { name: 'scout' },
        verb: 'update',
        spec: { keys: { harness }, instructions: 'Look.' },
      }) satisfies ProposedObject;
    assert.equal((await refusalOf(objectWritten(PLACE, 'filled', agent('codex')))).kind, 'Invalid');
    await run(objectWritten(PLACE, 'filled', agent('claude')));
  });
  test('REFUSED: a server that starts naming one while a step on Codex names the server', async () => {
    factory('later');
    await run(objectWritten(PLACE, 'later', codex));
    const server = { ...recorded('a'), verb: 'update', spec: secretive } as never;
    assert.equal((await refusalOf(objectWritten(PLACE, 'later', server))).kind, 'Invalid');
  });
});

describe('a server a factory does not hold is refused where it is named', () => {
  test('REFUSED: a Workflow and an Agent written straight, a hire, an attach, each at its line, nothing written', async () => {
    const workflows = factory('straight');
    const before = fs.readFileSync(path.join(workflows, 'dev', 'plan.md'), 'utf8');
    const at = { from: 'factory', factory: 'straight' };
    const steps = [{ name: 'plan', text: stepNaming('b') }];
    assert.deepEqual(await refusalOf(WORKFLOWS_WRITE.handler({ ...at, name: 'dev', draft: steps })), {
      kind: 'Invalid',
      field: 'steps[plan].mcp',
      users: undefined,
    });
    const agent = { ...at, draft: { name: 'fresh', keys: {}, mcp: 'b', body: 'You look.' } };
    assert.deepEqual(await refusalOf(AGENTS_WRITE.handler(agent as never)), { kind: 'Invalid', field: 'mcp', users: undefined });
    assert.equal(fs.existsSync(path.join(workflows, 'agents', 'fresh.md')), false);
    const hire = FACTORY_HIRE.handler({ factory: 'straight', step: 'dev/open', agent: 'seer' });
    assert.equal((await refusalOf(hire)).field, 'steps[open].mcp');
    const attach: ProposedObject = {
      kind: 'Factory',
      metadata: { name: 'straight' },
      verb: 'update',
      spec: { workflows: ['dev', 'late'] },
    };
    assert.equal((await refusalOf(objectWritten(PLACE, 'straight', attach))).field, 'steps[plan].mcp');
    const put = FACTORY_PUT.handler({ factory: 'straight', spec: { ...(await specOf('straight')), workflows: ['dev', 'late'] } });
    assert.equal((await refusalOf(put)).field, 'steps[plan].mcp');
    assert.equal(fs.readFileSync(path.join(workflows, 'dev', 'plan.md'), 'utf8'), before);
  });
  test('each is written once the factory holds the name, by its record or from the library', async () => {
    factory('library');
    writeLibraryServers(ROOT, { b: SERVER });
    writeLibraryAdds(ROOT, 'library', [{ kind: 'McpServer', name: 'b' }]);
    await run(objectWritten(PLACE, 'library', dev('a, b')));
    await run(FACTORY_HIRE.handler({ factory: 'library', step: 'dev/open', agent: 'seer' }));
  });
  test('REFUSED at its filing: a proposal whose step names a server nobody holds, a hired agent of the same proposal among them', async () => {
    factory('filing');
    assert.equal((await refusalOf(await filed('filing', [dev('b')]))).field, 'steps[plan].mcp');
    const agent: ProposedObject = {
      kind: 'Agent',
      metadata: { name: 'fresh' },
      verb: 'create',
      spec: { keys: {}, mcp: 'b', instructions: 'Look.' },
    };
    assert.equal((await refusalOf(await filed('filing', [agent]))).field, 'mcp');
  });
});

describe('what one proposal writes together', () => {
  test('a server and the step that names it apply in either order', async () => {
    factory('first');
    await applied('first', [recorded('b'), dev('a, b')]);
    const workflows = factory('second');
    await applied('second', [dev('a, b'), recorded('b')]);
    assert.match(fs.readFileSync(path.join(workflows, 'dev', 'plan.md'), 'utf8'), /mcp: .*b/);
    assert.deepEqual(Object.keys(readFactoryServers(ROOT, 'second')).sort(), ['a', 'b']);
  });
  test('the name taken off its step and the server removed apply in either order', async () => {
    factory('off');
    await applied('off', [dev(''), takenOff('a')]);
    factory('off-first');
    await applied('off-first', [takenOff('a'), dev('')]);
    assert.deepEqual(readFactoryServers(ROOT, 'off-first'), {});
  });
});

const freshAgent = (mcp = '') =>
  ({
    kind: 'Agent',
    metadata: { name: 'fresh' },
    verb: 'create',
    spec: { keys: {}, ...(mcp !== '' && { mcp }), instructions: 'Look.' },
  }) satisfies ProposedObject;
const hired = (agent: string, workflow = 'dev', step = 'open') =>
  ({
    kind: 'Hire',
    metadata: { name: `${workflow}.${step}` },
    verb: 'update',
    spec: { workflow, step, agent },
  }) satisfies ProposedObject;

describe('a proposal is judged as all of it leaves the factory', () => {
  test('REFUSED: a server taken off, or a workflow attached, beside an agent the proposal creates and hires', async () => {
    const workflows = factory('created');
    const off = [takenOff('a'), freshAgent(), hired('fresh')];
    assert.deepEqual((await refusalOf(await filed('created', off))).users, ['dev/plan']);
    fs.writeFileSync(path.join(workflows, 'late', 'open.md'), '---\nkind: step\nplace: folder\nafter: plan\n---\nGo on.\n');
    const attach: ProposedObject = { kind: 'Factory', metadata: { name: 'created' }, verb: 'update', spec: { workflows: ['dev', 'late'] } };
    const attached = await filed('created', [attach, freshAgent(), { ...hired('fresh', 'late'), verb: 'create' }]);
    assert.equal((await refusalOf(attached)).field, 'steps[plan].mcp');
  });
  test('a hire taken back no longer fills its step: the agent its file names is judged, and the one hired is not', async () => {
    const back: ProposedObject = { kind: 'Hire', metadata: { name: 'dev.open' }, verb: 'delete' };
    const opened = (agent: string) =>
      ({
        ...dev(''),
        spec: { nodes: [{ name: 'open', file: `---\nkind: step\nplace: folder\nagent: ${agent}\n---\nGo on.\n` }] },
      }) satisfies ProposedObject;
    const hiring = (name: string, agent: string) => {
      const file = path.join(factory(name), '..', 'factory.json');
      fs.writeFileSync(file, JSON.stringify({ workflows: ['dev'], hires: { 'dev/open': agent } }));
    };
    hiring('back', 'scout');
    assert.equal((await refusalOf(await filed('back', [back, opened('seer')]))).field, 'steps[open].mcp');
    hiring('let-go', 'seer');
    writeFactoryServers(ROOT, 'let-go', { a: SERVER, b: SERVER });
    await run(await filed('let-go', [back, takenOff('b'), opened('scout')]));
  });
  test("an upgrade's conflict resolved keeps a name the agent had already, and is refused one it had not", async () => {
    const workflows = factory('resolving');
    const seer = (mcp: string) => ({ ...freshAgent(mcp), metadata: { name: 'seer' }, verb: 'update' }) satisfies ProposedObject;
    assert.equal((await refusalOf(await filed('resolving', [seer('b')]))).field, 'mcp');
    writeResolutions(ROOT, 'resolving', { to: '0.2.0', choices: { 'workflows/agents/seer.md': 'ours' } });
    await run(await filed('resolving', [seer('b')]));
    assert.equal((await refusalOf(await filed('resolving', [seer('b, c')]))).field, 'mcp');
    await run(objectWritten(PLACE, 'resolving', seer('b'), { resolving: true }));
    assert.match(fs.readFileSync(path.join(workflows, 'agents', 'seer.md'), 'utf8'), /mcp: b/);
  });
});

describe('a server steps still name is not taken off', () => {
  const HELD = { kind: 'Conflict', field: 'metadata.name', users: ['dev/plan'] };
  test('REFUSED: off the record straight and by a proposal, naming the step; let go where a library server stands behind it', async () => {
    factory('named');
    assert.deepEqual(await refusalOf(FACTORY_SERVER_RM.handler({ factory: 'named', server: 'a' })), HELD);
    assert.deepEqual(await refusalOf(await filed('named', [takenOff('a')])), HELD);
    assert.deepEqual(Object.keys(readFactoryServers(ROOT, 'named')), ['a']);
    writeLibraryServers(ROOT, { a: SERVER });
    writeLibraryAdds(ROOT, 'named', [{ kind: 'McpServer', name: 'a' }]);
    await run(FACTORY_SERVER_RM.handler({ factory: 'named', server: 'a' }));
    assert.deepEqual(await refusalOf(libraryAddWritten('named', 'remove', 'McpServer.a')), HELD, 'the add is now the last to hold it');
    assert.equal(readLibraryAdds(ROOT, 'named')?.length, 1);
  });
  test('a server no step names goes', async () => {
    factory('unnamed', '');
    await run(FACTORY_SERVER_RM.handler({ factory: 'unnamed', server: 'a' }));
    assert.deepEqual(readFactoryServers(ROOT, 'unnamed'), {});
  });
});
