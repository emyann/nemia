/**
 * `nemia copy agents/<name> --file <file>`, told as a person's stories on the stage (`story.ts`): an agent copied into the
 * library with its schema and skills,
 * hired into a step and frozen on a run under its new name, copied again as it is or once its source moved, and said on `nemia get agents`
 * with where it came from; then a repository's agents, listed by `nemia agents sources` and each copied as a start would find its skills.
 * And a table: each copy the library or its source cannot take, refused by its kind and exit 2 before a byte is written, and a write
 * that fails part-way, which removes what this copy wrote and no other.
 *
 * The test's store is its own, at `ROOT`, given to every program as `ENV`.

 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { REAL_HOME } from './ambient.ts';
import { userAgentFolders } from '../src/runtime-client.ts';
import { anAgent } from './agent-walks.ts';
import { aSkill } from './skill-walks.ts';
import { teamCopy } from './team.ts';
import { names } from './assessed.ts';
import { staged, story } from './story.ts';
import { configGiven } from './config-given.ts';
import { addFactoryAt, attachWorkflowAt, hireAgentAt, stepsOfRecord } from '../testing.ts';
import { runWith as runEngine, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { AGENTS_COPY } from '../src/sources/copy.verb.ts';
import { AGENTS_SOURCES } from '../src/sources/sources.verb.ts';
import { agentsRead as agentsReadAt } from '../src/roster/roster.store.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { agentSources } from '../src/sources/sources.store.ts';
import { AgentDoor } from '../src/agents/agent-door.store.ts';
import { agentDoorMemory } from '../src/agents/agent-memory.store.ts';
import { SkillDoor } from '../src/skills/skill-door.store.ts';
import { skillDoorMemory } from '../src/skills/skill-memory.store.ts';
import { AgentName, SkillName } from '../src/agents/agents.model.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-agents-copy-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });

/** `nemia get agents`' reading of `repo` and the store `home`, through the Agent and Skill doors at that store's root. */
const agentsRead = (at: { repo: string; home: string }) =>
  Effect.runSync(agentsReadAt({ ...at, revisions: { of: () => 1 } }).pipe(Effect.provideService(StoreRoot, at.home)));

/**
 * The fixture repository: `.claude/agents/` with `scout` and `counted`, `workflows/agents/` with `planner`, and a planted `docs/agents/`.
 */
const FIXTURE = path.join(import.meta.dirname, 'fixtures', 'agents-copy', 'repo');

/** The copy `args` asks for, into the library of the store `home`. */
const copy = (args: { file: string; as?: string; keep?: readonly string[] }, home: string) =>
  stage.runWith(
    stage.board().e,
    AGENTS_COPY.handler({ ...args, name: args.as ?? path.basename(args.file).replace(/\.md$/, '') }).pipe(
      Effect.provide(configGiven(home, ENV)),
    ),
  );

/** `nemia agents sources`' program over the store `home`, as its handler runs it: what it lists, or the refusal it fails with. */
const sourcesAt = (ask: { at?: string; home: string }) =>
  stage.runWith(stage.board().e, Effect.provideService(agentSources(ask), StoreRoot, ask.home));

/** Refused by kind, exit 2, naming each of `facts` — what it refused and the flag or the command that fixes it. */
const refusedWith =
  (tag: 'NotFound' | 'AlreadyExists' | 'Conflict' | 'Invalid', ...facts: string[]) =>
  (err: Error & { exitCode?: number; _tag?: string }) => {
    assert.deepEqual([err._tag, err.exitCode], [tag, 2], err.message);
    names(err.message, ...facts);
    return true;
  };

/** Refused by kind, exit 2, with these `details`: what a client reads, in no word of the message. */
const refusedAs =
  (tag: 'NotFound' | 'AlreadyExists' | 'Conflict' | 'Invalid', details: unknown) =>
  (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
    assert.deepEqual([err._tag, err.exitCode], [tag, 2], err.message);
    assert.deepEqual(err.details, details);
    return true;
  };

/** The refusal's details name the Agent and the field of each cause, whatever its words. */
const causedBy =
  (name: string, ...fields: string[]) =>
  (err: { details?: { kind?: string; name?: string; causes?: { field?: string }[] } }) => {
    assert.deepEqual([err.details?.kind, err.details?.name], ['Agent', name]);
    assert.deepEqual(
      err.details?.causes?.map((c) => c.field),
      fields,
    );
    return true;
  };

/** Every file under `dir`, by its path in it, with its inode and when it was last written: what a write would change. */
function snapshot(dir: string) {
  if (!fs.existsSync(dir)) return {};
  const files = (fs.readdirSync(dir, { recursive: true }) as string[]).sort();
  return Object.fromEntries(
    files.map((file) => {
      const stat = fs.lstatSync(path.join(dir, file));
      return [file, `${stat.ino}:${stat.mtimeMs}`];
    }),
  );
}

/** Every file a copy writes in the store `home` set back a minute, so a write the same millisecond as the copy still moves its time. */
function backdated(home: string) {
  const past = new Date(Date.now() - 60_000);
  for (const dir of Object.values(libraryOf(home)).filter((d) => fs.existsSync(d)))
    for (const file of fs.readdirSync(dir, { recursive: true }) as string[]) fs.lutimesSync(path.join(dir, file), past, past);
}

/** The library's own folder in the store `home`: its agents, its skills and the records of copies. */
const libraryOf = (home: string) => ({
  agents: path.join(home, 'workflows', 'agents'),
  skills: path.join(home, 'workflows', 'skills'),
  records: path.join(home, 'agent-sources'),
});

/** What the store `home` holds that a copy writes, whole. */
const written = (home: string) => {
  const { agents, skills, records } = libraryOf(home);
  return { agents: snapshot(agents), skills: snapshot(skills), records: snapshot(records) };
};
const NOTHING = { agents: {}, skills: {}, records: {} };

/** The reviewer's parts, as a copy of it lists them. */
const PARTS = (agent: string) => [`agents/${agent}.md`, 'ask-for-another-round', 'review-a-change', 'review.schema.json'];

describe('copy an agent into the library: hired and run under its new name, copied again as it is or once its source moved, and said where it came from', () => {
  let team!: string;
  let file!: string;
  let record!: string;
  let none!: string;
  beforeAll(() => {
    const t = teardowns();
    team = teamCopy();
    file = path.join(team, 'agents', 'reviewer.md');
    record = path.join(libraryOf(ROOT).records, 'critic.json');
    none = scratch('wf-agents-copy-none-');
    return t.end;
  });
  const s = story(test);
  const reading = () => agentsRead({ repo: none, home: ROOT }).agents.find((a) => a.name === 'critic')?.copied;
  let version = '';
  s.test(
    'copied under --as with its schema and its skills, a record of where from, and the folder copied from left as it was',
    async () => {
      const before = snapshot(team);
      const copied = await copy({ file, as: 'critic' }, ROOT);
      assert.deepEqual(copied.copied.sort(), PARTS('critic'));
      const { agents, skills } = libraryOf(ROOT);
      assert.match(fs.readFileSync(path.join(agents, 'critic.md'), 'utf8'), /^output: review\.schema\.json$/m);
      assert.equal(
        fs.readFileSync(path.join(agents, 'review.schema.json'), 'utf8'),
        fs.readFileSync(path.join(team, 'agents', 'review.schema.json'), 'utf8'),
      );
      for (const skill of ['review-a-change', 'ask-for-another-round'])
        assert.ok(fs.existsSync(path.join(skills, skill, 'SKILL.md')), skill);
      const read = JSON.parse(fs.readFileSync(record, 'utf8'));
      assert.deepEqual(Object.keys(read).sort(), ['at', 'source', 'version']);
      assert.equal(read.source, file);
      version = read.version;
      assert.deepEqual(snapshot(team), before);
    },
  );
  s.test('hired into a step, it runs as its new name on the frozen run', async () => {
    const build = path.join(team, 'build');
    fs.mkdirSync(build);
    fs.writeFileSync(path.join(build, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(build, 'implement.md'), '---\nkind: step\nplace: git\n---\nBuild what was asked.\n');
    fs.writeFileSync(path.join(build, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nReview it.\n');
    const repo = scratch('wf-agents-copy-repo-');
    fs.writeFileSync(path.join(repo, 'README.md'), 'x\n');
    stage.place().world.repository(repo, {});
    stage.place().world.commit(repo, 'base');
    addFactoryAt(ROOT, { name: 'acme', volumes: [repo].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory: 'acme', workflow: 'build' });
    hireAgentAt(ROOT, { factory: 'acme', agent: 'implementer', step: 'build/implement' });
    hireAgentAt(ROOT, { factory: 'acme', agent: 'critic', step: 'build/review' });
    const run = await stage.runPlaced(startRun({ brief: 'build it', repo, workflowDir: build, isolate: false, factory: 'acme' }));
    assert.equal(stepsOfRecord(ROOT, run.id).find((step) => step.name === 'review')?.agent?.name, 'critic');
  });
  s.test('a second copy of the same agent reuses every part, and writes nothing', async () => {
    backdated(ROOT);
    const before = written(ROOT);
    const again = await copy({ file, as: 'critic' }, ROOT);
    assert.deepEqual(again.copied, []);
    assert.deepEqual(again.reused.sort(), PARTS('critic'));
    assert.deepEqual(written(ROOT), before);
  });
  s.test('nemia agents says where it came from, at the version it was copied at', () => {
    assert.deepEqual(reading(), { source: file, version, now: 'same' });
  });
  s.test('its source changed: said so, a copy refused naming --keep, and the copy kept moving the record to the version now', async () => {
    fs.appendFileSync(path.join(team, 'skills', 'review-a-change', 'SKILL.md'), 'Read the tests first.\n');
    assert.deepEqual(reading(), { source: file, version, now: 'changed' });
    await assert.rejects(copy({ file, as: 'critic' }, ROOT), refusedWith('Conflict', '--keep review-a-change'));
    await copy({ file, as: 'critic', keep: ['review-a-change'] }, ROOT);
    const now = JSON.parse(fs.readFileSync(record, 'utf8'));
    assert.equal(now.source, file);
    assert.notEqual(now.version, version, 'the version moved');
    version = now.version;
    assert.deepEqual(reading(), { source: file, version, now: 'same' });
  });
  s.test('its source gone: said so', () => {
    fs.rmSync(file);
    assert.deepEqual(reading(), { source: file, version, now: 'gone' });
  });
});

describe('copy from a repository: its places listed by nemia agents sources, each agent copied with the skills a start would find', () => {
  let repo!: string;
  beforeAll(() => {
    const t = teardowns();
    repo = scratch('wf-agents-copy-known-');
    fs.cpSync(FIXTURE, repo, { recursive: true });
    return t.end;
  });
  const s = story(test);
  s.test(
    'nemia agents sources lists each repository the store knows, workflows/agents then .claude/agents, then yours, then --path',
    async () => {
      const home = scratch('wf-agents-copy-home-');
      const unknown = scratch('wf-agents-copy-unknown-');
      fs.cpSync(FIXTURE, unknown, { recursive: true });
      addFactoryAt(home, { name: 'sources', volumes: [repo].map((r) => `${r}:rw`) });
      const team = teamCopy();
      await copy({ file: path.join(team, 'agents', 'implementer.md') }, home);
      const { sources } = await sourcesAt({ at: path.join(team, 'agents'), home });
      const ours = sources.filter((s) => s.repo === null || s.repo === repo);
      assert.deepEqual(
        ours.map((s) => [s.place, s.name]),
        [
          ['repository', 'planner'],
          ['repository', 'counted'],
          ['repository', 'scout'],
          ['library', 'implementer'],
          ['path', 'implementer'],
          ['path', 'reviewer'],
          ['path', 'shipper'],
        ],
      );
      assert.ok(!sources.some((s) => s.file.includes(`${path.sep}docs${path.sep}`)), 'a folder no place names is never listed');
      assert.ok(!sources.some((s) => s.repo === unknown), 'a repository the store does not know is never listed');
      const scout = sources.find((s) => s.name === 'scout')!;
      assert.equal(scout.description, 'Reads a codebase ahead of a change and says where it lands.');
      assert.match(scout.version ?? '', /^[0-9a-f]{16}$/);
      assert.match(sources.find((s) => s.name === 'counted')?.error ?? '', /`maxTurns`/);
      assert.ok(
        ours.some((s) => s.place === 'repository' && s.repo === repo && s.dir === path.join(repo, '.claude', 'agents')),
        "a repository's .claude/agents is listed under that repository",
      );
      await assert.rejects(sourcesAt({ at: path.join(home, 'none'), home }), refusedWith('NotFound', 'none is not a folder'));
    },
  );
  s.test('nemia agents sources lists the agents a harness keeps for its user, and a folder named from ~ under the home', async () => {
    assert.notEqual(os.homedir(), REAL_HOME, "the test's home is a throwaway, never the person's");
    const home = scratch('wf-agents-copy-harness-');
    const [kept] = userAgentFolders();
    assert.ok(kept !== undefined);
    fs.mkdirSync(kept.folder, { recursive: true });
    fs.cpSync(path.join(teamCopy(), 'agents', 'implementer.md'), path.join(kept.folder, 'drafter.md'));
    const { sources } = await stage.runWith(stage.board().e, Effect.provideService(AGENTS_SOURCES.handler({}), StoreRoot, home));
    assert.deepEqual(
      sources.filter((s) => s.place === 'harness').map((s) => [s.name, s.dir]),
      [['drafter', kept.folder]],
    );
    const tilde = path.join(os.homedir(), 'agent-files');
    fs.mkdirSync(tilde, { recursive: true });
    fs.cpSync(path.join(teamCopy(), 'agents', 'implementer.md'), path.join(tilde, 'scout.md'));
    const named = (await sourcesAt({ at: '~/agent-files', home })).sources.filter((s) => s.place === 'path');
    assert.deepEqual(
      named.map((s) => [s.name, s.dir]),
      [['scout', tilde]],
    );
  });
  s.test('nemia agents sources reads each folder through the Agent door: an agent only its memory holds is listed', async () => {
    const home = scratch('wf-agents-copy-home-');
    const at = { dir: libraryOf(home).agents, anywhere: true };
    const { sources } = await stage.runWith(
      stage.board().e,
      Effect.gen(function* () {
        yield* (yield* AgentDoor).agents.write(AgentName.read('scribe'), anAgent('scribe'), undefined, at);
        return yield* agentSources({ home });
      }).pipe(Effect.provide(agentDoorMemory()), Effect.provideService(StoreRoot, home)),
    );
    assert.equal(fs.existsSync(path.join(at.dir, 'scribe.md')), false, 'the agent is on no disk');
    const scribe = sources.find((s) => s.name === 'scribe');
    assert.deepEqual([scribe?.place, scribe?.file, scribe?.error], ['library', path.join(at.dir, 'scribe.md'), null]);
    assert.match(scribe?.version ?? '', /^[0-9a-f]{16}$/);
  });
  s.test('an agent never copied, and every agent of a repository, has no record', () => {
    const home = scratch('wf-agents-copy-home-');
    const only = scratch('wf-agents-copy-repo-');
    fs.cpSync(path.join(FIXTURE, 'workflows'), path.join(only, 'workflows'), { recursive: true });
    fs.mkdirSync(path.join(home, 'agent-sources'), { recursive: true });
    fs.writeFileSync(path.join(home, 'agent-sources', 'planner.json'), JSON.stringify({ source: '/x.md', version: 'v', at: 'now' }));
    assert.deepEqual(
      agentsRead({ repo: only, home })
        .agents.filter((a) => a.from !== 'builtin')
        .map((a) => [a.from, a.name, a.copied]),
      [['repo', 'planner', null]],
    );
  });
  s.test('a scout from .claude/ brings its skill from the repository, and reads as the store would run it', async () => {
    const home = scratch('wf-agents-copy-home-');
    const copied = await copy({ file: path.join(repo, '.claude', 'agents', 'scout.md') }, home);
    assert.deepEqual(copied.copied.sort(), ['agents/scout.md', 'scouting']);
    assert.ok(fs.existsSync(path.join(libraryOf(home).skills, 'scouting', 'SKILL.md')));
    assert.doesNotMatch(fs.readFileSync(path.join(libraryOf(home).agents, 'scout.md'), 'utf8'), /^(name|color):/m);
  });
  s.test("an agent of the repository's workflows/agents brings a skill only its other place holds, as a start finds it", async () => {
    const home = scratch('wf-agents-copy-home-');
    const surveyor = path.join(repo, 'workflows', 'agents', 'surveyor.md');
    fs.writeFileSync(surveyor, '---\ndescription: Surveys the ground.\nskills: scouting\n---\nSurvey it.\n');
    const copied = await copy({ file: surveyor }, home);
    assert.deepEqual(copied.copied.sort(), ['agents/surveyor.md', 'scouting']);
    assert.ok(fs.existsSync(path.join(libraryOf(home).skills, 'scouting', 'SKILL.md')));
  });
  s.test(
    'a builtin skill Nemia ships, and a skill named with its folder, are not copied: the agent keeps the name, the library holds none',
    async () => {
      for (const line of ['grilling', 'app:y']) {
        const home = scratch('wf-agents-copy-home-');
        const from = scratch('wf-agents-copy-hand-');
        fs.mkdirSync(path.join(from, 'agents'));
        fs.mkdirSync(path.join(from, 'app', '.claude', 'skills', 'y'), { recursive: true });
        fs.writeFileSync(path.join(from, 'app', '.claude', 'skills', 'y', 'SKILL.md'), '---\ndescription: Nested.\n---\nDo it.\n');
        fs.writeFileSync(path.join(from, 'agents', 'hand.md'), `---\ndescription: Lends a hand.\nskills: ${line}\n---\nHelp.\n`);
        const copied = await copy({ file: path.join(from, 'agents', 'hand.md') }, home);
        assert.deepEqual([copied.copied, copied.reused], [['agents/hand.md'], []], line);
        const skills = libraryOf(home).skills;
        assert.equal(fs.existsSync(skills) && fs.readdirSync(skills).length > 0, false, `no skill is filed for ${line}`);
        assert.match(fs.readFileSync(path.join(libraryOf(home).agents, 'hand.md'), 'utf8'), new RegExp(`^skills: ${line}$`, 'm'));
      }
    },
  );
});

describe('REFUSED: a copy the library or its source cannot take, by kind and exit 2 naming the fix, and nothing written; one failing part-way takes back only its own writes', () => {
  const reviewer = (team: string) => path.join(team, 'agents', 'reviewer.md');
  test('a skill the library holds otherwise, naming --keep; kept, the library keeps its own', async () => {
    const home = scratch('wf-agents-copy-home-');
    const team = teamCopy();
    const ours = path.join(libraryOf(home).skills, 'review-a-change');
    fs.mkdirSync(ours, { recursive: true });
    fs.writeFileSync(path.join(ours, 'SKILL.md'), '---\nname: review-a-change\ndescription: "Ours."\n---\nOur own way.\n');
    const before = written(home);
    await assert.rejects(
      copy({ file: reviewer(team) }, home),
      (err: never) =>
        refusedWith('Conflict', 'the skill review-a-change in', 'differs', '--keep review-a-change', 'nothing was copied')(err) &&
        causedBy('reviewer', 'review-a-change')(err),
    );
    assert.deepEqual(written(home), before);
    const kept = await copy({ file: reviewer(team), keep: ['review-a-change'] }, home);
    assert.ok(kept.copied.includes('agents/reviewer.md'));
    assert.ok(!kept.copied.includes('review-a-change'));
    assert.match(fs.readFileSync(path.join(ours, 'SKILL.md'), 'utf8'), /Our own way\./);
  });
  test("a skill the library holds otherwise only in the Skill door's memory is judged differing, naming --keep", async () => {
    const home = scratch('wf-agents-copy-home-');
    const team = teamCopy();
    const program = Effect.gen(function* () {
      const { skills } = yield* SkillDoor;
      const name = SkillName.read('review-a-change');
      const theirs = aSkill('review-a-change', { body: 'Their way.' });
      yield* skills.write(name, theirs, undefined, path.join(team, 'skills'), { anywhere: true });
      const ours = aSkill('review-a-change', { body: 'Our own way.' });
      yield* skills.write(name, ours, undefined, libraryOf(home).skills, { anywhere: true });
      return yield* AGENTS_COPY.handler({ file: reviewer(team), name: 'reviewer' }).pipe(Effect.provide(configGiven(home, ENV)));
    }).pipe(Effect.provide(skillDoorMemory()));
    await assert.rejects(
      stage.runWith(stage.board().e, program),
      (err: never) =>
        refusedWith('Conflict', 'the skill review-a-change in', 'differs', '--keep review-a-change', 'nothing was copied')(err) &&
        causedBy('reviewer', 'review-a-change')(err),
    );
    assert.deepEqual(written(home), NOTHING);
  });
  test('another agent of the same name in the library, naming --as; copied under another name, it is written', async () => {
    const home = scratch('wf-agents-copy-home-');
    const team = teamCopy();
    fs.mkdirSync(libraryOf(home).agents, { recursive: true });
    fs.writeFileSync(path.join(libraryOf(home).agents, 'reviewer.md'), '---\ndescription: Ours.\n---\nOur reviewer.\n');
    const before = written(home);
    await assert.rejects(
      copy({ file: reviewer(team) }, home),
      refusedAs('AlreadyExists', {
        kind: 'Agent',
        name: 'reviewer',
        causes: [
          {
            reason: 'FieldValueDuplicate',
            field: 'agents/reviewer.md',
            message: `${path.join(libraryOf(home).agents, 'reviewer.md')} is another agent of that name: copy this one under a name of its own, --as <name>.`,
          },
        ],
      }),
    );
    assert.deepEqual(written(home), before);
    assert.ok((await copy({ file: reviewer(team), as: 'second' }, home)).copied.includes('agents/second.md'));
    assert.match(fs.readFileSync(path.join(libraryOf(home).agents, 'reviewer.md'), 'utf8'), /Our reviewer\./);
  });
  test('a result schema the library holds otherwise, naming --keep', async () => {
    const home = scratch('wf-agents-copy-home-');
    fs.mkdirSync(libraryOf(home).agents, { recursive: true });
    fs.writeFileSync(path.join(libraryOf(home).agents, 'review.schema.json'), '{"type":"object"}\n');
    const before = written(home);
    await assert.rejects(
      copy({ file: reviewer(teamCopy()) }, home),
      (err: never) =>
        refusedWith('Conflict', 'review.schema.json differs from the schema beside', '--keep review.schema.json')(err) &&
        causedBy('reviewer', 'review.schema.json')(err),
    );
    assert.deepEqual(written(home), before);
  });
  test('a Claude Code key the run refuses, naming the key and the copy to make without it', async () => {
    const home = scratch('wf-agents-copy-home-');
    await assert.rejects(
      copy({ file: path.join(FIXTURE, '.claude', 'agents', 'counted.md') }, home),
      refusedWith('Invalid', "`maxTurns` is Claude Code's own subagent key", 'delete that line there, and copy from that path'),
    );
    assert.deepEqual(written(home), NOTHING);
  });
  test('an agent file not there, naming it and nemia agents sources', async () => {
    const home = scratch('wf-agents-copy-home-');
    const file = path.join(home, 'nowhere', 'ghost.md');
    await assert.rejects(copy({ file }, home), refusedWith('NotFound', `${file} is not there`, 'nemia agents sources'));
    assert.deepEqual(written(home), NOTHING);
  });
  test('a --keep naming no part of the copy', async () => {
    const home = scratch('wf-agents-copy-home-');
    await assert.rejects(
      copy({ file: reviewer(teamCopy()), keep: ['nothing-of-it'] }, home),
      (err: never) =>
        refusedWith('Invalid', '--keep nothing-of-it names no skill nor schema of this copy')(err) && causedBy('reviewer', 'keep')(err),
    );
    assert.deepEqual(written(home), NOTHING);
  });
  test('a link where the schema would be, dangling or not, beside the agent it holds or none, and nothing written through it', async () => {
    const home = scratch('wf-agents-copy-home-');
    const file = reviewer(teamCopy());
    const { agents } = libraryOf(home);
    const schema = path.join(agents, 'review.schema.json');
    const outside = scratch('wf-agents-copy-outside-');
    fs.mkdirSync(agents, { recursive: true });
    fs.symlinkSync(path.join(outside, 'x.json'), schema);
    const before = written(home);
    const link = refusedWith('Invalid', `${schema} is a link, and an agent's result schema is its own`);
    await assert.rejects(copy({ file }, home), link);
    assert.deepEqual(written(home), before, 'no skill copied before the refusal');
    fs.rmSync(schema);
    await copy({ file }, home);
    fs.rmSync(schema);
    fs.symlinkSync(path.join(outside, 'x.json'), schema);
    backdated(home);
    const held = written(home);
    await assert.rejects(copy({ file }, home), link);
    assert.deepEqual(written(home), held, 'the library as it was');
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing written through the link, outside the library');
  });
  test('a write that fails after the skills are copied removes the skills this copy wrote, and no other', async (sub) => {
    const home = scratch('wf-agents-copy-home-');
    const team = teamCopy();
    const { agents, skills } = libraryOf(home);
    fs.mkdirSync(path.join(skills, 'review-a-change'), { recursive: true });
    fs.cpSync(path.join(team, 'skills', 'review-a-change'), path.join(skills, 'review-a-change'), { recursive: true });
    fs.mkdirSync(agents, { recursive: true });
    fs.chmodSync(agents, 0o555);
    sub.onTestFinished(() => fs.chmodSync(agents, 0o755));
    await assert.rejects(copy({ file: reviewer(team) }, home), /EACCES/);
    assert.deepEqual(fs.readdirSync(skills), ['review-a-change']);
    assert.deepEqual(fs.readdirSync(agents), []);
    assert.ok(!fs.existsSync(path.join(home, 'agent-sources')));
  });
  test("a record that cannot be written removes the skills, the schema and the agent this copy wrote, and the library's own stay", async () => {
    const home = scratch('wf-agents-copy-home-');
    const team = teamCopy();
    const { agents, skills } = libraryOf(home);
    fs.mkdirSync(path.join(skills, 'review-a-change'), { recursive: true });
    fs.cpSync(path.join(team, 'skills', 'review-a-change'), path.join(skills, 'review-a-change'), { recursive: true });
    fs.writeFileSync(path.join(home, 'agent-sources'), 'not a folder\n');
    await assert.rejects(copy({ file: reviewer(team) }, home), /EEXIST|ENOTDIR/);
    assert.deepEqual(fs.readdirSync(skills), ['review-a-change'], "the library's own skill stays, the one this copy wrote goes");
    assert.deepEqual(fs.readdirSync(agents), [], 'neither the agent nor its schema stays');
  });
});
