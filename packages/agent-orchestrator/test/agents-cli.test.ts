/**
 * `nemia get agents`, `nemia agents card` and a person's custom instructions for an agent, as their handlers answer them (`AGENTS`,
 * `AGENT_CARD`,
 * `AGENTS_CUSTOM`), told as a person's story: the two places agents are read from, each with what it can do; one agent's card and the
 * place it was found in; and custom instructions written, read, listed and cleared. The client (`apps/cli`) prints these and its test
 * (`apps/cli/test/definitions.test.ts`) holds the lines. And a table: each refusal of a handler at shipped defaults, by its exit code and
 * what it names. The test's store is its own, at `ROOT`, given as `ENV`.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { AGENTS_RUN_WORDS } from 'objects';
import { names } from './assessed.ts';
import { story } from './story.ts';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from './placed.ts';
import { heldUnasked } from './unasked.ts';
import { handled, typed } from './typed.ts';
import { Effect, Layer } from 'effect';
import { anAgent as aDraft } from './agent-walks.ts';
import { clearCustomInstructions, writeCustomInstructions } from '../src/custom/custom.store.ts';
import { AGENTS_CUSTOM } from '../src/custom/custom.verb.ts';
import { AGENTS } from '../src/roster/commands.verb.ts';
import { Invalid } from '../src/refusal/refusal.ts';
import { agentsRead } from '../src/roster/roster.store.ts';
import { BUILTIN_WORKFLOWS } from '../src/folder/folder.store.ts';
import type { AgentsRead, CardRead } from '../src/roster/roster.ts';
import { AgentDoor } from '../src/agents/agent-door.store.ts';
import { agentDoorMemory, MEMORY_AGENTS, MEMORY_ROOT } from '../src/agents/agent-memory.store.ts';
import { skillDoorMemory } from '../src/skills/skill-memory.store.ts';
import { AgentName } from '../src/agents/agents.model.ts';
import { TRY_BUDGET } from '../src/try/try.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-agents-cli-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };

const engine = eachTest(testEngine);
heldUnasked(engine);

/** The engine of this test: the stand-in, which no command here files on, stops, says to or forgets from (`heldUnasked`). */
const noEngine = () => engineOf(engine().layer);

/** What the handler of the entry `argv` names answers, read by its words (`typed`) over this test's engine and store. */
const asked = <D>(...argv: string[]) => typed(argv, noEngine(), undefined, undefined, ENV) as Promise<D>;

/** What `nemia agents custom`'s handler answers to `input`, words given as the client sends them. */
const custom = (input: { name: string; repo?: string; words?: string; clear?: true }) =>
  handled(AGENTS_CUSTOM, input, { e: noEngine(), env: ENV });

/** What a refusal carries of its code: its class, the object it names, and its first cause's reason and field. */
type Codes = { tag?: string; kind?: string; name?: string; reason?: string; field?: string };

/** `work` refused with exit 2, carrying `expected`: the class, the object it names, and the first cause. */
const refusedBy = async (work: () => Promise<unknown>, expected: Codes) => {
  await assert.rejects(
    work,
    (
      err: Error & {
        exitCode?: number;
        _tag?: string;
        details?: { kind?: string; name?: string; causes?: { reason: string; field?: string }[] };
      },
    ) => {
      assert.equal(err.exitCode, 2, err.message);
      const cause = err.details?.causes?.[0];
      assert.deepEqual(
        { tag: err._tag, kind: err.details?.kind, name: err.details?.name, reason: cause?.reason, field: cause?.field },
        { tag: expected.tag, kind: expected.kind, name: expected.name, reason: expected.reason, field: expected.field },
      );
      return true;
    },
  );
};

const SKILL =
  '---\nname: read-a-thing\ntitle: Read a thing\ndescription: Reads it.\ntags: ["note"]\nexamples: ["Use this when something must be read."]\n---\nRead it.\n';

/** An agent in a `<workflows>/agents`, composed from one skill in the `<workflows>/skills` beside it. */
const anAgent = (at: string, name: string, description: string, skill = SKILL, extra = '') => {
  fs.mkdirSync(at, { recursive: true });
  fs.writeFileSync(
    path.join(at, `${name}.md`),
    `---\ndescription: ${description}\nskills: read-a-thing\ntools: Read, Skill\n${extra}---\nDo the thing.\n`,
  );
  fs.mkdirSync(path.join(at, '..', 'skills', 'read-a-thing'), { recursive: true });
  fs.writeFileSync(path.join(at, '..', 'skills', 'read-a-thing', 'SKILL.md'), skill);
};

const YOURS = path.join(ROOT, 'workflows', 'agents');
const CUSTOM = path.join(ROOT, 'custom-instructions');
const repoAt = (name: string) => {
  const repo = fs.mkdtempSync(path.join(ROOT, `${name}-`));
  fs.mkdirSync(path.join(repo, 'workflows', 'agents'), { recursive: true });
  return repo;
};

describe("nemia agents' handlers: both places read with what each agent can do, one card with its place, and the person's custom words written, read, listed and cleared", () => {
  let repo!: string;
  let theirs!: string;
  let file!: string;
  beforeAll(() => {
    const t = teardowns();
    repo = repoAt('repo');
    theirs = path.join(repo, 'workflows', 'agents');
    anAgent(theirs, 'scribe', 'Writes it down.');
    file = path.join(CUSTOM, 'scribe.md');
    return t.end;
  });
  const s = story(test);
  const one = (read: AgentsRead, name: string) => read.agents.find((a) => a.name === name);
  s.test('nemia agents reads both places, the repository first, each agent by what it is for and what it says it can do', async () => {
    anAgent(YOURS, 'archivist', 'Files it away.');
    const read = await handled(AGENTS, { repo }, { e: noEngine(), env: ENV });
    assert.ok(
      read.agents.some((a) => a.from === 'builtin'),
      'the agents Nemia ships are read last, from the builtin place',
    );
    assert.deepEqual(
      read.agents.filter((a) => a.from !== 'builtin').map(({ name, from, description }) => ({ name, from, description })),
      [
        { name: 'scribe', from: 'repo', description: 'Writes it down.' },
        { name: 'archivist', from: 'user', description: 'Files it away.' },
      ],
      "the repository's place comes first, as it does on the board",
    );
    assert.deepEqual(
      one(read, 'scribe')?.card?.map(({ id, name, description }) => ({ id, name, description })),
      [{ id: 'read-a-thing', name: 'Read a thing', description: 'Reads it.' }],
    );
    fs.rmSync(path.join(YOURS, 'archivist.md'));
  });
  s.test('nemia agents reads through the Agent door: an agent its memory holds is listed, though no disk has its file', async () => {
    const read = await Effect.runPromise(
      Effect.gen(function* () {
        const door = yield* AgentDoor;
        yield* door.agents.write(AgentName.read('courier'), aDraft('courier'), undefined, { dir: MEMORY_AGENTS });
        return yield* agentsRead({ repo, home: MEMORY_ROOT, revisions: { of: () => 1 } });
      }).pipe(Effect.provide(Layer.merge(agentDoorMemory(), skillDoorMemory()))),
    );
    assert.deepEqual(
      read.agents.map(({ from, name, error, description }) => ({ from, name, error, description })),
      [{ from: 'user', name: 'courier', error: null, description: 'Use courier when a change needs its notes written.' }],
    );
    assert.equal(fs.existsSync(path.join(MEMORY_AGENTS, 'courier.md')), false, 'read from the door, not from a file');
  });
  s.test(
    'an agent with no skills is carded by the one thing its description says; one with no card says why; the servers an agent loads, and none for one naming none',
    async () => {
      fs.writeFileSync(path.join(theirs, 'plain.md'), '---\ndescription: Does one thing.\n---\nDo it.\n');
      fs.writeFileSync(path.join(theirs, 'mute.md'), '---\nmodel: opus\n---\nDo it.\n');
      anAgent(theirs, 'scout', 'Looks.', SKILL, 'mcp: playwright, docs\n');
      const read = await handled(AGENTS, { repo }, { e: noEngine(), env: ENV });
      assert.deepEqual(
        one(read, 'plain')?.card?.map(({ id, name, description }) => ({ id, name, description })),
        [{ id: 'plain', name: 'plain', description: 'Does one thing.' }],
      );
      names(one(read, 'mute')?.cardError ?? '', 'agents/mute.md has no `description:`');
      assert.deepEqual(
        read.agents.filter((a) => a.mcp !== null).map((a) => [a.name, a.mcp]),
        [['scout', 'playwright, docs']],
      );
      for (const agent of ['plain', 'mute', 'scout']) fs.rmSync(path.join(theirs, `${agent}.md`));
    },
  );
  s.test("nemia agents card answers the card in A2A's shape, and the place it was found in", async () => {
    const { card, from } = await asked<CardRead>('agents', 'card', 'scribe', '--repo', repo);
    assert.equal(from, 'repo');
    assert.equal(card.name, 'scribe');
    assert.deepEqual(
      card.skills.map((s) => s.id),
      ['read-a-thing'],
    );
    assert.deepEqual(card.capabilities, { streaming: false, pushNotifications: false, extendedAgentCard: false });
    assert.match(card.version, /^\d+$/, 'the card is at a revision, the number an object of it is served at');
  });
  s.test('nemia agents card takes --repo joined as it takes it apart', async () => {
    assert.deepEqual(await asked('agents', 'card', 'scribe', `--repo=${repo}`), await asked('agents', 'card', 'scribe', '--repo', repo));
  });
  s.test(
    'nemia agents custom writes your words for an agent into your store, reads them bare, lists them, and removes them with --clear',
    async () => {
      assert.deepEqual(await asked('agents', 'custom', 'scribe', '--repo', repo), { name: 'scribe', file, words: null, error: null });
      const written = await custom({ name: 'scribe', repo, words: 'Write it down in French.\n' });
      assert.deepEqual(written, { name: 'scribe', file, words: 'Write it down in French.', error: null });
      assert.equal(fs.readFileSync(file, 'utf8'), 'Write it down in French.\n');
      assert.deepEqual(await asked('agents', 'custom', 'scribe', '--repo', repo), written);
      assert.equal(one(await handled(AGENTS, { repo }, { e: noEngine(), env: ENV }), 'scribe')?.custom, file);
      assert.deepEqual(await asked('agents', 'custom', 'scribe', '--clear', '--repo', repo), {
        name: 'scribe',
        file,
        words: null,
        error: null,
        removed: true,
      });
      assert.equal(fs.existsSync(file), false);
      assert.deepEqual(await asked('agents', 'custom', 'scribe', '--clear', '--repo', repo), {
        name: 'scribe',
        file,
        words: null,
        error: null,
        removed: false,
      });
      assert.equal(one(await handled(AGENTS, { repo }, { e: noEngine(), env: ENV }), 'scribe')?.custom, null);
    },
  );
  s.test('a link at the file is replaced with the words, never written through', async () => {
    const outside = path.join(repo, 'outside.md');
    fs.writeFileSync(outside, 'Not yours to change.\n');
    fs.mkdirSync(CUSTOM, { recursive: true });
    fs.symlinkSync(outside, file);
    await custom({ name: 'scribe', repo, words: 'Write it down in French.\n' });
    assert.equal(fs.readFileSync(outside, 'utf8'), 'Not yours to change.\n');
    assert.equal(fs.lstatSync(file).isSymbolicLink(), false);
    assert.equal(fs.readFileSync(file, 'utf8'), 'Write it down in French.\n');
    fs.rmSync(file);
  });
  s.test(
    'REFUSED: words written over a directory at the file, naming it and the clear, the directory left as it was; once cleared, written',
    () => {
      fs.mkdirSync(file, { recursive: true });
      fs.writeFileSync(path.join(file, 'keep.txt'), 'kept\n');
      assert.throws(
        () => writeCustomInstructions(ROOT, 'scribe', 'Write in French.', repo),
        (err: Error & { details?: { causes?: { reason: string; field?: string }[] } }) => {
          assert.ok(err instanceof Invalid, err.message);
          assert.deepEqual(err.details?.causes, [{ reason: 'FieldValueInvalid', field: 'file' }]);
          return true;
        },
      );
      assert.ok(fs.statSync(file).isDirectory());
      assert.equal(fs.readFileSync(path.join(file, 'keep.txt'), 'utf8'), 'kept\n');
      assert.equal(clearCustomInstructions(ROOT, 'scribe', repo), true);
      assert.equal(writeCustomInstructions(ROOT, 'scribe', 'Write in French.', repo), file);
      assert.equal(fs.readFileSync(file, 'utf8'), 'Write in French.\n');
      fs.rmSync(file);
    },
  );
  s.test("an agent of the repository's .claude/agents is given words", async () => {
    fs.mkdirSync(path.join(repo, '.claude', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(repo, '.claude', 'agents', 'helper.md'), '---\ndescription: Helps.\n---\nHelp.\n');
    await custom({ name: 'helper', repo, words: 'Help in French.\n' });
    assert.equal(fs.readFileSync(path.join(CUSTOM, 'helper.md'), 'utf8'), 'Help in French.\n');
    fs.rmSync(path.join(CUSTOM, 'helper.md'));
  });
  s.test('nemia agents custom nemia is accepted, though no place names her: her words written and cleared', async () => {
    const nemia = path.join(CUSTOM, 'nemia.md');
    assert.equal((await custom({ name: 'nemia', repo, words: 'Answer in French.\n' })).file, nemia);
    assert.equal(fs.readFileSync(nemia, 'utf8'), 'Answer in French.\n');
    assert.deepEqual(await custom({ name: 'nemia', repo, clear: true }), {
      name: 'nemia',
      file: nemia,
      words: null,
      error: null,
      removed: true,
    });
    assert.equal(fs.existsSync(nemia), false);
  });
  s.test('the words of nemia agents run say the dollars a try is capped at, the budget a try is started with', () => {
    assert.ok(
      AGENTS_RUN_WORDS.help.some((line) => line.includes(`$${TRY_BUDGET}`)),
      AGENTS_RUN_WORDS.help.join(' '),
    );
  });
});

describe('REFUSED at shipped defaults: nemia agents card and its custom words, each by its exit code and what it names, writing nothing', () => {
  const repo = repoAt('refused');
  const theirs = path.join(repo, 'workflows', 'agents');
  anAgent(theirs, 'twin', 'The repository’s.');
  anAgent(theirs, 'scribe', 'Writes it down.');
  const row = (name: string, argv: string[], expected: Codes) =>
    test(name, async () => void (await refusedBy(() => asked(...argv), expected)));
  row('a card for an agent in neither place', ['agents', 'card', 'ghost', '--repo', repo], {
    tag: 'Invalid',
    reason: 'FieldValueNotFound',
  });
  row('a --from that is neither place', ['agents', 'card', 'twin', '--repo', repo, '--from', 'elsewhere'], {
    tag: 'Invalid',
    reason: 'FieldValueInvalid',
  });
  test('a card for an agent in both places with nothing saying which; said which, each place answers for its own', async () => {
    anAgent(YOURS, 'twin', 'Yours.');
    await refusedBy(() => asked('agents', 'card', 'twin', '--repo', repo), { tag: 'Invalid', reason: 'FieldValueDuplicate' });
    const mine = await asked<CardRead>('agents', 'card', 'twin', '--repo', repo, '--from', 'user');
    assert.equal(mine.card.description, 'Yours.');
    fs.rmSync(path.join(YOURS, 'twin.md'));
  });
  test('a card for an agent whose skill says no description, naming the line to write', async () => {
    const broken = repoAt('broken');
    anAgent(path.join(broken, 'workflows', 'agents'), 'scribe', 'Writes it down.', '---\nname: read-a-thing\n---\nRead it.\n');
    await refusedBy(() => asked('agents', 'card', 'scribe', '--repo', broken), {
      tag: 'Invalid',
      reason: 'FieldValueRequired',
      field: 'description',
    });
  });
  test("an agent of yours named like a builtin shadows it: its card with no place is yours, never an ambiguity, and the builtin's is read by --from", async () => {
    const [shipped = ''] = fs
      .readdirSync(path.join(BUILTIN_WORKFLOWS, 'agents'))
      .filter((file) => file.endsWith('.md'))
      .map((file) => path.basename(file, '.md'));
    assert.notEqual(shipped, '', 'the package ships an agent');
    anAgent(YOURS, shipped, 'Mine, of the same name.');
    try {
      assert.equal((await asked<CardRead>('agents', 'card', shipped)).from, 'user');
      assert.equal((await asked<CardRead>('agents', 'card', shipped, '--from', 'builtin')).from, 'builtin');
    } finally {
      fs.rmSync(path.join(YOURS, `${shipped}.md`));
    }
  });
  test('a card for an agent whose skill no place has, naming the file to write', async () => {
    const lost = repoAt('lost');
    fs.writeFileSync(
      path.join(lost, 'workflows', 'agents', 'scribe.md'),
      '---\ndescription: Writes it down.\nskills: gone-away\ntools: Read, Skill\n---\nDo it.\n',
    );
    await refusedBy(() => asked('agents', 'card', 'scribe', '--repo', lost), {
      tag: 'Invalid',
      reason: 'FieldValueNotFound',
      field: 'skills',
    });
  });
  test('custom words for no agent — written, read or cleared — in the same refusal', async () => {
    const ghost: Codes = { tag: 'NotFound', kind: 'Agent', name: 'ghost' };
    await refusedBy(() => custom({ name: 'ghost', repo, words: 'Boo.\n' }), ghost);
    await refusedBy(() => asked('agents', 'custom', 'ghost', '--repo', repo), ghost);
    await refusedBy(() => custom({ name: 'ghost', repo, clear: true }), ghost);
  });
  row(
    'custom words given --file and --clear both',
    ['agents', 'custom', 'scribe', '--file', path.join(repo, 'both.md'), '--clear', '--repo', repo],
    {
      tag: 'Invalid',
      reason: 'FieldValueInvalid',
    },
  );
  test('custom words that are blank', async () => {
    await refusedBy(() => custom({ name: 'scribe', repo, words: ' \n\n' }), {
      tag: 'Invalid',
      kind: 'Agent',
      name: 'scribe',
      reason: 'FieldValueRequired',
      field: 'text',
    });
  });
  test('custom words with a frontmatter block', async () => {
    await refusedBy(() => custom({ name: 'scribe', repo, words: '---\ntools: Bash\n---\nUse Bash.\n' }), {
      tag: 'Invalid',
      kind: 'Agent',
      name: 'scribe',
      reason: 'FieldValueInvalid',
      field: 'text',
    });
  });
  test('and no custom words were written by any of them', () => {
    assert.equal(fs.existsSync(path.join(CUSTOM, 'scribe.md')), false);
    assert.equal(fs.existsSync(path.join(CUSTOM, 'ghost.md')), false);
  });
});
