/**
 * An agent written from a draft, renamed and removed at its version (`writeAgent`, `removeAgent`, and the board's entries `AGENTS_WRITE`,
 * `AGENTS_READ`, `AGENTS_REMOVE` that serve them), told as a person's story on the stage (`story.ts`): what the board's Agents page
 * saves, its result schema travelling with it. And a table: each write or removal the store refuses, by its kind and what it names, the
 * store left as it was. The render alone, `renderAgent`, is a table of `src/agents/agents.test.ts`.
 *
 * Its store is its own at `ROOT`, given as `ENV`. With `repo`, a version read one way and checked
 * the other is refused as stale though nothing changed, and an edit of the SKILL.md between the read and the write is a change.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { parseAgent, renderAgent, type Agent, type AgentDraft } from '../src/workflow.ts';
import { agentUsers } from '../src/folder/folder.store.ts';
import { agentVersion, loadAgents } from '../src/agents/read.store.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM } from './team.ts';
import { refusedAbout } from './assessed.ts';
import { staged, story } from './story.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { agentSkillsFound, isRefusal, runWith as runEngine, StoreRoot } from '../src/runner.ts';
import { addFactoryAt, knownAt } from '../testing.ts';
import { removeAgent, writeAgent } from '../src/agents/agents.store.ts';
import { besideOf } from '../src/agents/beside.ts';
import { definitionRevisionNow } from '../src/definition-index/definition-index.store.ts';
import { AGENTS_READ, AGENTS_REMOVE, AGENTS_WRITE } from '../src/agents/library.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-agent-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
type Refusal = import('../src/refusal/refusal.ts').Refusal;
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });

const STORE = path.join(ROOT, 'workflows');
const AGENTS = path.join(STORE, 'agents');

/** A store whose agents are the tests' team's, with `dev` beside them: its steps name them. */
function fresh() {
  fs.rmSync(STORE, { recursive: true, force: true });
  fs.cpSync(path.join(TEAM, 'agents'), AGENTS, { recursive: true });
  fs.cpSync(path.join(TEAM, 'skills'), path.join(STORE, 'skills'), { recursive: true });
  fs.cpSync(path.join(TEAM, 'dev'), path.join(STORE, 'dev'), { recursive: true });
}

function snapshot(dir: string) {
  return Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() || e.isSymbolicLink())
      .map((e) => {
        const at = path.join(e.parentPath, e.name);
        return [path.relative(dir, at), e.isSymbolicLink() ? `-> ${fs.readlinkSync(at)}` : fs.readFileSync(at, 'utf8')];
      }),
  );
}

/** `fn` refused as the kind `tag`, exit 2, whose details are `about` (object, first cause, steps that use it), and the store as it was. */
function refused(
  fn: () => unknown,
  tag: Refusal['_tag'],
  about: { kind?: string; name?: string; reason?: string; field?: string; users?: string[] } = {},
) {
  const before = snapshot(STORE);
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  assert.ok(isRefusal(caught), `expected a refusal, got ${caught === undefined ? 'none' : String(caught)}`);
  assert.deepEqual([caught._tag, caught.exitCode], [tag, 2], caught.message);
  const details = caught.details as
    | { kind?: string; name?: string; users?: string[]; causes?: { reason: string; field?: string }[] }
    | undefined;
  assert.deepEqual(
    {
      kind: details?.kind,
      name: details?.name,
      reason: details?.causes?.[0]?.reason,
      field: details?.causes?.[0]?.field,
      users: details?.users,
    },
    { kind: about.kind, name: about.name, reason: about.reason, field: about.field, users: about.users },
  );
  assert.deepEqual(snapshot(STORE), before, 'a refused write leaves the store as it was');
  return caught;
}

/** An agent's draft: `skills:` is the agent's own line, carried as the file writes it; what the agent can do is generated from it. */
const draftOf = (agent: Agent) => ({
  name: agent.name,
  role: agent.role,
  description: agent.description,
  skills: agent.skills?.join(', '),
  mcp: agent.mcp?.join(', '),
  keys: agent.keys,
  body: agent.body,
});
const plain = (agent: Agent) => ({
  name: agent.name,
  role: agent.role,
  description: agent.description,
  skills: agent.skills,
  ...(agent.mcp && { mcp: agent.mcp }),
  keys: agent.keys,
  body: agent.body,
});
const scribe: AgentDraft = {
  name: 'scribe',
  description: 'Use this when a change needs its notes written.',
  keys: { model: 'sonnet', effort: 'low', tools: 'Read, Write' },
  body: 'Write the notes.',
};
const FIELDS = JSON.stringify(
  { type: 'object', properties: { notes: { type: 'string' } }, required: ['notes'], additionalProperties: false },
  null,
  2,
);
const withOutput = { ...scribe, keys: { ...scribe.keys, output: 'scribe.schema.json' } };
const SCHEMA = { file: 'scribe.schema.json', text: FIELDS };
/** A view that places the fields named, each whole. */
const placing = (...fields: string[]) =>
  JSON.stringify({ root: 'all', elements: { all: { type: 'Stack', props: {}, children: fields.map((f) => `field:${f}`) } } });
const withViews = { ...scribe, keys: { ...withOutput.keys, view: 'scribe.view.json', gateView: 'scribe.gate-view.json' } };
const BESIDE = {
  output: SCHEMA,
  view: { file: 'scribe.view.json', text: placing('notes') },
  gateView: { file: 'scribe.gate-view.json', text: placing() },
};

/** The form of an agent named `name`, as the board sends it. */
const form = (name: string, effort = 'low') => ({
  name,
  description: 'Use this when a change needs its notes written.',
  keys: { effort },
  body: 'Write the notes.',
});

describe("write, rename and remove an agent at its version, as the board's Agents page saves it, its result schema travelling with it", () => {
  let repo!: string;
  beforeAll(() => {
    const t = teardowns();
    fresh();
    return t.end;
  });
  const s = story(test);
  s.test("every agent of the tests' team renders to a file that reads back as the same agent, and renders the same twice", () => {
    const agents = loadAgents(path.join(TEAM, 'agents'));
    assert.ok(agents.size >= 3);
    for (const [name, agent] of agents) {
      assert.ok(!(agent instanceof Error), `${name} reads`);
      const text = renderAgent(draftOf(agent));
      assert.deepEqual(plain(parseAgent(name, text, agent.read)), plain(agent), name);
      assert.equal(renderAgent(draftOf(parseAgent(name, text, agent.read))), text, `${name} renders the same twice`);
    }
  });
  s.test('a new agent is written, reads back, and changes no workflow beside it, which still loads', () => {
    const dev = snapshot(path.join(STORE, 'dev'));
    const done = writeAgent(ROOT, AGENTS, scribe, { version: null });
    assert.deepEqual(done.written, ['scribe.md']);
    assert.equal(done.version, agentVersion(AGENTS, 'scribe'));
    assert.deepEqual(plain(loadAgents(AGENTS).get('scribe') as Agent), {
      name: 'scribe',
      role: undefined,
      description: scribe.description,
      skills: undefined,
      keys: scribe.keys,
      body: scribe.body,
    });
    assert.deepEqual(snapshot(path.join(STORE, 'dev')), dev);
    assert.ok(loadWorkflows(path.join(STORE, 'dev')).length > 0);
  });
  s.test('a rename writes the new file and removes the old', () => {
    const done = writeAgent(ROOT, AGENTS, { ...scribe, name: 'notary' }, { version: agentVersion(AGENTS, 'scribe')!, from: 'scribe' });
    assert.deepEqual([done.written, done.removed], [['notary.md'], ['scribe.md']]);
    assert.equal(fs.existsSync(path.join(AGENTS, 'scribe.md')), false);
    assert.equal((loadAgents(AGENTS).get('notary') as Agent).body, scribe.body);
  });
  s.test("a result schema is written with its agent, and is part of the agent's version", () => {
    fresh();
    const done = writeAgent(ROOT, AGENTS, withOutput, { version: null, beside: { output: SCHEMA } });
    assert.deepEqual(done.written, ['scribe.schema.json', 'scribe.md']);
    assert.deepEqual((loadAgents(AGENTS).get('scribe') as Agent).read('scribe.schema.json'), FIELDS);
    fs.writeFileSync(path.join(AGENTS, 'scribe.schema.json'), FIELDS + '\n');
    assert.notEqual(agentVersion(AGENTS, 'scribe'), done.version, 'a change to the schema moves the version');
  });
  s.test('a schema another agent names too stays when one of them goes, and goes with the last', () => {
    writeAgent(ROOT, AGENTS, { ...withOutput, name: 'notary' }, { version: null });
    assert.deepEqual(removeAgent(ROOT, AGENTS, 'scribe', { version: agentVersion(AGENTS, 'scribe')! }).removed, ['scribe.md']);
    assert.deepEqual(removeAgent(ROOT, AGENTS, 'notary', { version: agentVersion(AGENTS, 'notary')! }).removed, [
      'notary.md',
      'scribe.schema.json',
    ]);
  });
  for (const [key, ext] of [
    ['view', 'view.json'],
    ['gateView', 'gate-view.json'],
  ] as const)
    s.test(`the file its \`${key}:\` names beside an agent is part of its version, and goes with the agent`, () => {
      fresh();
      const view = '{"root":"root","elements":{"root":{"type":"Stack","props":{},"children":[]}}}';
      fs.writeFileSync(path.join(AGENTS, `scribe.${ext}`), view);
      const done = writeAgent(
        ROOT,
        AGENTS,
        { ...withOutput, keys: { ...withOutput.keys, [key]: `scribe.${ext}` } },
        { version: null, beside: { output: SCHEMA } },
      );
      fs.writeFileSync(path.join(AGENTS, `scribe.${ext}`), view + '\n');
      assert.notEqual(agentVersion(AGENTS, 'scribe'), done.version, 'a change to the view moves the version');
      assert.deepEqual(
        removeAgent(ROOT, AGENTS, 'scribe', { version: agentVersion(AGENTS, 'scribe')! }).removed.sort(),
        ['scribe.md', 'scribe.schema.json', `scribe.${ext}`].sort(),
      );
    });
  s.test('its schema and both views are written with an agent and read back; a dry run names the same files and writes none', () => {
    fresh();
    const files = ['scribe.schema.json', 'scribe.view.json', 'scribe.gate-view.json', 'scribe.md'];
    const before = snapshot(STORE);
    assert.deepEqual(writeAgent(ROOT, AGENTS, withViews, { version: null, beside: BESIDE, dryRun: true }).written, files);
    assert.deepEqual(snapshot(STORE), before, 'a dry run writes nothing');
    assert.deepEqual(writeAgent(ROOT, AGENTS, withViews, { version: null, beside: BESIDE }).written, files);
    assert.deepEqual(besideOf(loadAgents(AGENTS).get('scribe') as Agent), BESIDE);
  });
  s.test('a write that sends none of them keeps each its lines name, and a rename does', () => {
    const at = () => agentVersion(AGENTS, 'scribe')!;
    writeAgent(
      ROOT,
      AGENTS,
      { ...withViews, body: 'Write less.' },
      { version: at(), beside: { output: null, view: null, gateView: null } },
    );
    writeAgent(ROOT, AGENTS, { ...withViews, name: 'notary' }, { version: at(), from: 'scribe' });
    assert.deepEqual(besideOf(loadAgents(AGENTS).get('notary') as Agent), BESIDE);
  });
  s.test('a file another agent names is taken as it is held, so an agent is written back as it was served', () => {
    const second = writeAgent(ROOT, AGENTS, { ...withViews, name: 'second' }, { version: null, beside: BESIDE });
    assert.deepEqual(second.written, ['second.md']);
  });
  s.test('an agent on disk whose view its own schema does not fit still reads: only a write judges it', () => {
    fresh();
    fs.writeFileSync(path.join(AGENTS, 'scribe.schema.json'), FIELDS);
    fs.writeFileSync(path.join(AGENTS, 'scribe.view.json'), placing('added'));
    fs.writeFileSync(path.join(AGENTS, 'scribe.md'), '---\noutput: scribe.schema.json\nview: scribe.view.json\n---\nWrite.\n');
    assert.ok(!(loadAgents(AGENTS).get('scribe') instanceof Error));
  });
  s.test("a key's line taken off, or pointed at another file, leaves the file it named: a save never deletes what a person wrote", () => {
    fresh();
    const made = writeAgent(ROOT, AGENTS, withOutput, { version: null, beside: { output: SCHEMA } });
    const bare = writeAgent(ROOT, AGENTS, scribe, { version: made.version });
    assert.deepEqual(bare.removed, [], 'a field cleared on the board and saved removes nothing');
    assert.equal(fs.readFileSync(path.join(AGENTS, 'scribe.schema.json'), 'utf8'), FIELDS);
    assert.equal(parseAgent('scribe', fs.readFileSync(path.join(AGENTS, 'scribe.md'), 'utf8')).keys.output, undefined);
    fresh();
    writeAgent(ROOT, AGENTS, withOutput, { version: null, beside: { output: SCHEMA } });
    const moved = writeAgent(
      ROOT,
      AGENTS,
      { ...withOutput, keys: { ...withOutput.keys, output: 'scribe.notes.json' } },
      { version: agentVersion(AGENTS, 'scribe')!, beside: { output: { ...SCHEMA, file: 'scribe.notes.json' } } },
    );
    assert.deepEqual(moved.removed, []);
    assert.ok(fs.existsSync(path.join(AGENTS, 'scribe.notes.json')), 'the new one written');
    assert.ok(fs.existsSync(path.join(AGENTS, 'scribe.schema.json')), 'the one it named before still there');
    const gone = removeAgent(ROOT, AGENTS, 'scribe', { version: agentVersion(AGENTS, 'scribe')! }).removed.sort();
    assert.deepEqual(gone, ['scribe.md', 'scribe.notes.json'], 'the one it names now goes with it');
    assert.ok(fs.existsSync(path.join(AGENTS, 'scribe.schema.json')), 'the one it no longer names is not its to take');
  });
  s.test('a write that fails puts each file beside the agent back as it was', () => {
    fresh();
    fs.mkdirSync(path.join(AGENTS, 'scribe.md'));
    fs.writeFileSync(path.join(AGENTS, 'scribe.view.json'), 'mine');
    assert.throws(() => writeAgent(ROOT, AGENTS, withViews, { version: null, beside: BESIDE }));
    assert.equal(fs.existsSync(path.join(AGENTS, 'scribe.schema.json')), false);
    assert.equal(fs.readFileSync(path.join(AGENTS, 'scribe.view.json'), 'utf8'), 'mine');
    fs.rmdirSync(path.join(AGENTS, 'scribe.md'));
  });
  s.test("with `repo`, a write's and a removal's version is read with the skills a start there finds, as the board lists it", () => {
    fresh();
    const repo = scratch('wf-agent-repo-');
    const skill = path.join(repo, '.claude', 'skills', 'pass-a-note');
    fs.mkdirSync(skill, { recursive: true });
    fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\nname: pass-a-note\ndescription: Hands a note on.\n---\nHand it on.\n');
    const courier: AgentDraft = {
      name: 'courier',
      description: 'Carries notes.',
      skills: 'pass-a-note',
      keys: { tools: 'Read, Skill' },
      body: 'Carry it.',
    };
    const made = writeAgent(ROOT, AGENTS, courier, { version: null, repo });
    const found = () => Effect.runSync(agentSkillsFound(AGENTS, repo, ROOT).pipe(Effect.provideService(StoreRoot, ROOT)));
    const listed = agentVersion(AGENTS, 'courier', found());
    assert.equal(made.version, listed, 'the version a write answers is the one the listing reads');
    assert.notEqual(listed, agentVersion(AGENTS, 'courier'), 'the skill is found only in the repository, so the two readings differ');
    refused(() => writeAgent(ROOT, AGENTS, courier, { version: agentVersion(AGENTS, 'courier')!, repo }), 'Conflict', {
      kind: 'Agent',
      name: 'courier',
    });
    const saved = writeAgent(ROOT, AGENTS, { ...courier, description: 'Carries notes on.' }, { version: listed!, repo });
    fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\nname: pass-a-note\ndescription: Hands a note along.\n---\nHand it on.\n');
    refused(() => removeAgent(ROOT, AGENTS, 'courier', { version: saved.version, repo }), 'Conflict', { kind: 'Agent', name: 'courier' });
    const now = agentVersion(AGENTS, 'courier', found())!;
    assert.deepEqual(removeAgent(ROOT, AGENTS, 'courier', { version: now, repo }).removed, ['courier.md']);
  });
  s.test("an agent's version counts a link as where it points, not as what it points at", () => {
    const outside = path.join(ROOT, 'outside-version.md');
    fs.writeFileSync(outside, 'one\n');
    fs.symlinkSync(outside, path.join(AGENTS, 'linked.md'));
    const was = agentVersion(AGENTS, 'linked');
    fs.writeFileSync(outside, 'two\n');
    assert.equal(agentVersion(AGENTS, 'linked'), was);
    fs.rmSync(path.join(AGENTS, 'linked.md'));
  });
  const board = <A, E>(program: Parameters<typeof stage.runWith<A, E>>[1]) => stage.runWith(stage.board().e, program);
  const revisionOf = async (name: string) => String(await board(definitionRevisionNow('Agent', undefined, name)));
  const read = async (name: string) => (await board(AGENTS_READ.handler({ from: 'user', name, dir: AGENTS, repo }))).agent;
  s.test(
    "the board's entries: an agent written from its form reads back for its page, renamed from the name on its path, and removed",
    async () => {
      repo = scratch('wf-library-repo-');
      const made = await board(AGENTS_WRITE.handler({ from: 'user', repo, draft: form('clerk') }));
      assert.deepEqual(made.written, ['clerk.md']);
      assert.equal(made.version, await revisionOf('clerk'), 'a write answers the revision the agent stands at');
      const renamed = await board(
        AGENTS_WRITE.handler({ from: 'user', name: 'clerk', repo, draft: form('archivist'), version: made.version }),
      );
      assert.deepEqual([renamed.written, renamed.removed], [['archivist.md'], ['clerk.md']]);
      assert.equal(await read('clerk'), null, 'the name it was renamed from is gone');
      const removed = await board(AGENTS_REMOVE.handler({ from: 'user', name: 'archivist', repo, version: renamed.version }));
      assert.deepEqual(removed.removed, ['archivist.md']);
      assert.equal(fs.existsSync(path.join(AGENTS, 'archivist.md')), false);
    },
  );
  s.test(
    "REFUSED: the board's write and removal of an agent changed since it was read, naming both versions, and the agent kept",
    async () => {
      const made = await board(AGENTS_WRITE.handler({ from: 'user', repo, draft: form('archivist') }));
      const edited = await board(
        AGENTS_WRITE.handler({
          from: 'user',
          name: 'archivist',
          repo,
          draft: form('archivist', 'high'),
          version: made.version,
        }),
      );
      await assert.rejects(
        board(AGENTS_WRITE.handler({ from: 'user', name: 'archivist', repo, draft: form('archivist'), version: made.version })),
        refusedAbout('Conflict', { kind: 'Agent', name: 'archivist' }),
      );
      await assert.rejects(
        board(AGENTS_REMOVE.handler({ from: 'user', name: 'archivist', repo, version: made.version })),
        refusedAbout('Conflict', { kind: 'Agent', name: 'archivist' }),
      );
      assert.equal(await revisionOf('archivist'), edited.version);
    },
  );
});

describe('REFUSED: a write or a removal the store will not make, by its kind and what it names, and the store as it was', () => {
  const v = { version: null };
  const ok = <T>(name: string, fn: () => T) => test(name, () => (fresh(), void fn()));

  ok("what the parser refuses, in the parser's words: a context, a schema not there, wiring, `agent:`", () => {
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, keys: { context: 'lots' } }, v), 'Invalid', {
      reason: 'FieldValueInvalid',
      field: 'context',
    });
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, keys: { output: 'nothing.schema.json' } }, v), 'Invalid', {
      reason: 'FieldValueNotFound',
      field: 'output',
    });
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, keys: { check: 'npm test' } as AgentDraft['keys'] }, v), 'Invalid', {
      reason: 'FieldValueInvalid',
      field: 'check',
    });
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, keys: { agent: 'reviewer' } as AgentDraft['keys'] }, v), 'Invalid', {
      reason: 'FieldValueInvalid',
      field: 'agent',
    });
  });
  ok("a name that is no agent's: a file name, a path out of agents/, the folder's README", () => {
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, name: 'x.md' }, v), 'Invalid', { reason: 'FieldValueInvalid', field: 'name' });
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, name: '../dev/plan' }, v), 'Invalid', {
      reason: 'FieldValueInvalid',
      field: 'name',
    });
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, name: 'README' }, v), 'Invalid', { reason: 'Reserved', field: 'name' });
  });
  ok('outside the two places the board lists agents from, and outside a folder of agents; let through `anywhere`', () => {
    const elsewhere = path.join(ROOT, 'elsewhere', 'agents');
    fs.mkdirSync(elsewhere, { recursive: true });
    refused(() => writeAgent(ROOT, elsewhere, scribe, v), 'Invalid', { reason: 'FieldValueInvalid', field: 'dir' });
    assert.equal(fs.existsSync(path.join(elsewhere, 'scribe.md')), false);
    refused(() => writeAgent(ROOT, path.join(STORE, 'dev'), scribe, v), 'Invalid', { reason: 'FieldValueInvalid', field: 'dir' });
    refused(() => removeAgent(ROOT, elsewhere, 'scribe', { version: 'x' }), 'Invalid', { reason: 'FieldValueInvalid', field: 'dir' });
    writeAgent(ROOT, elsewhere, scribe, { version: null, anywhere: true });
    assert.ok(fs.existsSync(path.join(elsewhere, 'scribe.md')));
    fs.rmSync(path.join(ROOT, 'elsewhere'), { recursive: true });
  });
  ok(
    'at shipped defaults: into the workflows/ of a checkout no factory names; written once one names it, or the caller does as `repo`',
    () => {
      const checkout = scratch('wf-agent-checkout-');
      fs.mkdirSync(path.join(checkout, '.git'));
      const agents = path.join(checkout, 'workflows', 'agents');
      fs.mkdirSync(agents, { recursive: true });
      refused(() => writeAgent(ROOT, agents, scribe, v), 'Invalid', { reason: 'FieldValueInvalid', field: 'dir' });
      assert.equal(fs.existsSync(path.join(agents, 'scribe.md')), false, 'a .git beside it makes no repository known');
      writeAgent(ROOT, agents, scribe, { version: null, repo: checkout });
      assert.ok(fs.existsSync(path.join(agents, 'scribe.md')), 'the repository the caller names');
      fs.rmSync(path.join(agents, 'scribe.md'));
      addFactoryAt(ROOT, { name: 'agent-known', volumes: [checkout].map((r) => `${r}:rw`) });
      writeAgent(ROOT, agents, scribe, { ...v, known: knownAt(ROOT) });
      assert.ok(fs.existsSync(path.join(agents, 'scribe.md')), "a factory's repository");
    },
  );
  ok('through a link, a write and a removal, by name', () => {
    const outside = path.join(ROOT, 'outside.md');
    fs.writeFileSync(outside, 'mine\n');
    fs.symlinkSync(outside, path.join(AGENTS, 'scribe.md'));
    refused(() => writeAgent(ROOT, AGENTS, scribe, v), 'Invalid', { reason: 'FieldValueInvalid', field: 'name' });
    refused(() => removeAgent(ROOT, AGENTS, 'scribe', { version: 'x' }), 'Invalid', { reason: 'FieldValueInvalid', field: 'name' });
    assert.equal(fs.readFileSync(outside, 'utf8'), 'mine\n');
  });
  ok('a result schema through a link, and what the link points at left as it was', () => {
    const outside = path.join(ROOT, 'outside.schema.json');
    fs.writeFileSync(outside, '{"mine":true}\n');
    fs.symlinkSync(outside, path.join(AGENTS, 'scribe.schema.json'));
    refused(
      () => writeAgent(ROOT, AGENTS, withOutput, { version: null, beside: { output: { ...SCHEMA, text: '{"type":"object"}\n' } } }),
      'Invalid',
      {
        reason: 'FieldValueInvalid',
        field: 'output.file',
      },
    );
    assert.equal(fs.readFileSync(outside, 'utf8'), '{"mine":true}\n');
    assert.equal(fs.existsSync(path.join(AGENTS, 'scribe.md')), false);
  });
  for (const key of ['view', 'gateView'] as const) {
    ok(`a \`${key}:\` that places a field the schema lacks, naming the field, and one on an agent with no \`output:\``, () => {
      const beside = { ...BESIDE, [key]: { ...BESIDE[key], text: placing('notes', 'added') } };
      for (const dryRun of [true, false]) {
        const err = refused(() => writeAgent(ROOT, AGENTS, withViews, { version: null, beside, dryRun }), 'Invalid', {
          reason: 'FieldValueInvalid',
          field: key,
        });
        assert.match(err.message, /`field:added`/);
      }
      const bare = { ...scribe, keys: { [key]: BESIDE[key].file } };
      refused(() => writeAgent(ROOT, AGENTS, bare, { version: null, beside: { [key]: BESIDE[key] } }), 'Invalid', {
        reason: 'FieldValueInvalid',
        field: key,
      });
    });
    ok(`a schema sent alone that drops a field the \`${key}:\` on disk places`, () => {
      const keys = { output: 'scribe.schema.json', [key]: BESIDE[key].file };
      const text = placing('notes');
      const { version } = writeAgent(
        ROOT,
        AGENTS,
        { ...scribe, keys },
        { version: null, beside: { output: SCHEMA, [key]: { file: BESIDE[key].file, text } } },
      );
      const other = { ...SCHEMA, text: FIELDS.replaceAll('notes', 'remarks') };
      refused(() => writeAgent(ROOT, AGENTS, { ...scribe, keys }, { version, beside: { output: other } }), 'Invalid', {
        reason: 'FieldValueInvalid',
        field: key,
      });
    });
  }
  ok('a file another agent names, under any of the keys, sent with another text; two keys naming one file with two texts', () => {
    writeAgent(ROOT, AGENTS, withViews, { version: null, beside: BESIDE });
    for (const [key, file] of [
      ['view', 'scribe.view.json'],
      ['gateView', 'scribe.view.json'],
    ] as const) {
      const second = { ...scribe, name: 'second', keys: { output: 'second.schema.json', [key]: file } };
      const beside = { output: { file: 'second.schema.json', text: FIELDS }, [key]: { file, text: placing() } };
      refused(() => writeAgent(ROOT, AGENTS, second, { version: null, beside }), 'Invalid', {
        reason: 'FieldValueDuplicate',
        field: `${key}.file`,
      });
    }
    const both = { ...scribe, name: 'second', keys: { output: 'second.schema.json', view: 'v.json', gateView: 'v.json' } };
    const beside = {
      output: { file: 'second.schema.json', text: FIELDS },
      view: { file: 'v.json', text: placing('notes') },
      gateView: { file: 'v.json', text: placing() },
    };
    refused(() => writeAgent(ROOT, AGENTS, both, { version: null, beside }), 'Invalid', {
      reason: 'FieldValueDuplicate',
      field: 'gateView.file',
    });
  });
  ok('a result schema not its own: another file than its line names, a path, another agent’s, no schema of fields', () => {
    refused(
      () => writeAgent(ROOT, AGENTS, withOutput, { version: null, beside: { output: { file: 'other.schema.json', text: FIELDS } } }),
      'Invalid',
      {
        reason: 'FieldValueInvalid',
        field: 'output.file',
      },
    );
    refused(
      () => writeAgent(ROOT, AGENTS, withOutput, { version: null, beside: { output: { file: '../x.json', text: FIELDS } } }),
      'Invalid',
      {
        reason: 'FieldValueInvalid',
        field: 'output.file',
      },
    );
    refused(
      () =>
        writeAgent(
          ROOT,
          AGENTS,
          { ...scribe, keys: { output: 'review.schema.json' } },
          { version: null, beside: { output: { file: 'review.schema.json', text: FIELDS } } },
        ),
      'Invalid',
      { reason: 'FieldValueDuplicate', field: 'output.file' },
    );
    refused(
      () =>
        writeAgent(ROOT, AGENTS, withOutput, {
          version: null,
          beside: { output: { file: 'scribe.schema.json', text: '{"type":"object"}' } },
        }),
      'Invalid',
      { reason: 'FieldValueInvalid', field: 'output' },
    );
  });
  ok('at shipped defaults: a card sent with its agent, or sent as an own `undefined`, which is generated from its skills', () => {
    const text = '[{"id":"write-a-note","name":"Write a note","description":"Write the notes of a change.","tags":["note"]}]';
    const sent = { version: null, card: { file: 'scribe.skills.json', text } };
    const sentEmpty = { version: null, card: undefined };
    refused(() => writeAgent(ROOT, AGENTS, scribe, sent), 'Invalid', { reason: 'FieldValueNotSupported', field: 'card' });
    refused(() => writeAgent(ROOT, AGENTS, scribe, sentEmpty), 'Invalid', { reason: 'FieldValueNotSupported', field: 'card' });
    assert.equal(fs.existsSync(path.join(AGENTS, 'scribe.skills.json')), false);
  });
  ok('a remove or a rename of an agent a step still names, naming the steps — one in a folder that does not load too', () => {
    const reviewer = agentVersion(AGENTS, 'reviewer')!;
    const err = refused(() => removeAgent(ROOT, AGENTS, 'reviewer', { version: reviewer }), 'Conflict', {
      kind: 'Agent',
      name: 'reviewer',
      users: ['dev/review'],
    });
    assert.deepEqual(err._tag === 'Conflict' && err.details?.users, ['dev/review']);
    const agent = loadAgents(AGENTS).get('reviewer') as Agent;
    refused(() => writeAgent(ROOT, AGENTS, { ...draftOf(agent), name: 'critic' }, { version: reviewer, from: 'reviewer' }), 'Conflict', {
      kind: 'Agent',
      name: 'reviewer',
      users: ['dev/review'],
    });
    fs.mkdirSync(path.join(STORE, 'broken'));
    fs.writeFileSync(path.join(STORE, 'broken', 'a.md'), '---\nkind: step\nagent : reviewer\nafter: nowhere\n---\nx\n');
    assert.deepEqual(
      agentUsers(STORE, 'reviewer'),
      ['broken/a', 'dev/review'],
      'a folder that does not load still counts, and `agent : x` names x',
    );
    refused(() => removeAgent(ROOT, AGENTS, 'reviewer', { version: reviewer }), 'Conflict', {
      kind: 'Agent',
      name: 'reviewer',
      users: ['broken/a', 'dev/review'],
    });
  });
  ok('a rename onto another agent, and a new agent renamed from another', () => {
    const { version } = writeAgent(ROOT, AGENTS, scribe, v);
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, name: 'reviewer' }, { version, from: 'scribe' }), 'AlreadyExists', {
      kind: 'Agent',
      name: 'reviewer',
    });
    refused(() => writeAgent(ROOT, AGENTS, { ...scribe, name: 'x' }, { version: null, from: 'scribe' }), 'Invalid', {
      reason: 'FieldValueRequired',
      field: 'version',
    });
  });
});
