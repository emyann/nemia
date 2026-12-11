/**
 * The Workflow door's files layer: the door's walks (`test/workflow-walks.ts`) on a fresh scratch store each, what only the files can be
 * asked — a folder written byte for byte as today's writer writes it, a former spelling its files still hold read with its hint, the
 * default door's root — and the seam, refused: no code of `src` calls the stores the door is over.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { seamUses as usesOf, sourcesUnder } from 'test-kit/debt';
import { Effect, Layer } from 'effect';
import { scratch } from 'test-kit/scratch';
import { act, done, doorFrom, walksOn } from '../../test/door-walks.ts';
import { aStep, aWorkflow, carried, schemaOf, WORKFLOW_WALKS, yoursOn, type WorkflowSide } from '../../test/workflow-walks.ts';
import { WorkflowDoor, workflowDoorFiles } from './workflows.store.ts';
import { placesAroundAt, writeWorkflowAt } from '../folder/write.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { knownIn } from '../folder/known.store.ts';
import { factoriesNow } from '../../testing.ts';
import { WorkflowDir } from '../folder/folder.model.ts';
import { AgentDoor, agentDoorFiles, agentFiles } from '../agents/agent-door.store.ts';
import { agentDoorMemory } from '../agents/agent-memory.store.ts';
import { AgentName, SkillName } from '../agents/agents.model.ts';
import { SkillDoor, skillDoorFiles, skillFiles } from '../skills/skill-door.store.ts';
import { skillDoorMemory } from '../skills/skill-memory.store.ts';
import { anAgent } from '../../test/agent-walks.ts';
import { aSkill } from '../../test/skill-walks.ts';

const PKG = path.join(import.meta.dirname, '..', '..');

for (const [name, body] of walksOn(WORKFLOW_WALKS, () => {
  const root = scratch('wf-workflow-door-');
  const defs = { agents: doorFrom(AgentDoor, agentDoorFiles(root)), skills: doorFrom(SkillDoor, skillDoorFiles(root)) };
  return { door: doorFrom(WorkflowDoor, workflowDoorFiles(root)), root, layer: 'files', defs } satisfies WorkflowSide;
}))
  test(name, body);

/** A fresh store and its Workflow door over the files. */
const store = () => {
  const root = scratch('wf-workflow-door-');
  return { root, side: { root, door: doorFrom(WorkflowDoor, workflowDoorFiles(root)), layer: 'files' } };
};

/** Every file under `dir`, by its path from it, with its bytes. */
const bytes = (dir: string) =>
  Object.fromEntries(
    fs
      .readdirSync(dir)
      .sort()
      .map((file) => [file, fs.readFileSync(path.join(dir, file), 'utf8')]),
  ) satisfies Record<string, string>;

test("a folder written through the door is, byte for byte, the folder today's writer writes", () => {
  const { root, side } = store();
  const draft = aWorkflow(undefined, '---\ndescription: Plans, then builds.\n---\n# Dev\n');
  done(side.door.workflows.write(yoursOn(side, 'dev'), draft));
  const theirs = path.join(root, 'workflows', 'theirs');
  const where = { dir: theirs, places: placesAroundAt(root, theirs, factoriesNow(root, knownIn(root))) };
  const found = { agents: agentFiles(root).agents.found(where), skills: skillFiles(root).skills.found(where) };
  writeWorkflowAt(root, theirs, draft.steps, draft.page, { found });
  assert.deepEqual(bytes(path.join(root, 'workflows', 'dev')), bytes(theirs));
});

test('a former spelling the files still hold is read, and its hint names the fix', () => {
  const { root, side } = store();
  const dir = path.join(root, 'workflows', 'old');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'only.md'), '---\nkind: step\nworkspace: folder\n---\nDo it.\n');
  assert.deepEqual(
    done(side.door.workflows.read(yoursOn(side, 'old'))).map((s) => [s.name, s.place]),
    [['only', 'folder']],
  );
  const hints = done(side.door.workflows.hints(yoursOn(side, 'old')));
  assert.equal(hints.length, 1);
  assert.ok(hints[0]?.includes(path.join(dir, 'only.md')), hints[0]);
});

test('the default door reads the files at the store root the program is given, and refuses Invalid where it was given none', () => {
  const { root, side } = store();
  done(side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow()));
  const list = Effect.gen(function* () {
    return yield* (yield* WorkflowDoor).workflows.list(path.join(root, 'workflows'));
  });
  assert.deepEqual(act(Effect.provideService(list, StoreRoot, root)), ['dev']);
  assert.deepEqual(act(list), { refused: 'Invalid' });
});

/**
 * A store with the agent `scribe`, which may load a skill, held only by a fresh `agentDoorMemory()`, in the folder of agents a workflow
 * of yours looks in, and `tidy-notes` only by a fresh `skillDoorMemory()`, in your library: the store, the folder `dev` of yours, and
 * `over`, which gives a program both doors and the store's root, so the rooted Workflow door reads the files through them.
 */
const heldApart = () => {
  const root = scratch('wf-workflow-door-');
  const agents = agentDoorMemory();
  const skills = skillDoorMemory();
  done(
    doorFrom(AgentDoor, agents).agents.write(
      AgentName.read('scribe'),
      anAgent('scribe', { keys: { model: 'sonnet', tools: 'Read, Write, Skill' } }),
      undefined,
      {
        dir: path.join(root, 'workflows', 'agents'),
        anywhere: true,
      },
    ),
  );
  done(
    doorFrom(SkillDoor, skills).skills.write(SkillName.read('tidy-notes'), aSkill(), undefined, path.join(root, 'workflows', 'skills'), {
      anywhere: true,
    }),
  );
  const over = <A, E>(program: Effect.Effect<A, E>) =>
    Effect.provide(Effect.provideService(program, StoreRoot, root), Layer.mergeAll(agents, skills));
  return { root, dir: WorkflowDir.read(path.join(root, 'workflows', 'dev')), over };
};

/** A step file of `dev` that names its agent, and the skills it adds where given. */
const plantStep = (dir: string, skills?: string) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'build.md'),
    `---\nkind: step\nplace: git\nagent: scribe\n${skills ? `skills: ${skills}\n` : ''}---\nBuild it.\n`,
  );
};

test('a files workflow whose step names an agent only the agent door holds reads resolved with its keys', () => {
  const { dir, over } = heldApart();
  plantStep(dir);
  const steps = done(over(Effect.flatMap(WorkflowDoor, (door) => door.workflows.read(dir))));
  assert.deepEqual(
    steps.map((s) => [s.name, s.agent?.name, s.model, s.tools]),
    [['build', 'scribe', 'sonnet', ['Read', 'Write', 'Skill']]],
  );
});

test('a files workflow written naming an agent only the agent door holds is written and answers its steps resolved', () => {
  const { dir, over } = heldApart();
  const saved = done(
    over(
      Effect.flatMap(WorkflowDoor, (door) =>
        door.workflows.write(
          dir,
          aWorkflow([{ name: 'build', kind: 'step' as const, after: [], place: 'git', agent: 'scribe', body: 'Build it.' }]),
        ),
      ),
    ),
  );
  assert.deepEqual(saved.written, ['WORKFLOW.md', 'build.md']);
  assert.deepEqual(
    saved.steps.map((s) => [s.name, s.agent?.name, s.model]),
    [['build', 'scribe', 'sonnet']],
  );
  assert.ok(fs.existsSync(path.join(dir, 'build.md')), 'written to the files');
});

test("a step's own skills: line adding a skill only the skill door holds reads resolved", () => {
  const { dir, over } = heldApart();
  plantStep(dir, 'tidy-notes');
  const steps = done(over(Effect.flatMap(WorkflowDoor, (door) => door.workflows.read(dir))));
  assert.deepEqual(
    steps.map((s) => [s.name, s.skills, s.agent?.skills]),
    [['build', ['tidy-notes'], ['tidy-notes']]],
  );
});

/**
 * The functions of the stores the Workflow door is over that `src`'s code still calls rather than yielding the door, a call spread into a
 * list (`...formerKeyLines(dir)`) counted as any other.
 */
const SEAM = ['loadWorkflows', 'writeWorkflow', 'writeWorkflowAt', 'removeWorkflowAt', 'formerKeyLines'];

/** The stores the door is over, and the door's own files: where the seam is defined, not a debt. */
const OWN = [
  'src/folder/folder.store.ts',
  'src/folder/write.store.ts',
  'src/workflows/workflows.store.ts',
  'src/workflows/memory.store.ts',
];

/** Every file of `src` but the tests and the stores, by its path from the package. */
const sourcesOfSrc = () => sourcesUnder(PKG, 'src', OWN) satisfies Record<string, string>;

/** The seam's calls in each file, comment lines left out: what `seamRefusals` refuses. */
const seamUses = (sources: Record<string, string>) =>
  usesOf(sources, new RegExp(`(?<![\\w$]|[^.]\\.)(?:${SEAM.join('|')})\\s*\\(`, 'g')) satisfies Map<string, number>;

/**
 * Each file of `sources` that calls the workflow folder's stores rather than yielding the door, with how many times: a refusal, since
 * every caller is converted and none may come back.
 */
const seamRefusals = (sources: Record<string, string>) =>
  [...seamUses(sources)].map(
    ([file, n]) => `${file} calls the workflow folder's stores ${n} time(s): yield WorkflowDoor (src/workflows/workflows.store.ts) instead`,
  ) satisfies string[];

test("no file of src calls the workflow folder's stores: every caller yields WorkflowDoor", () => {
  assert.deepEqual(seamRefusals(sourcesOfSrc()), []);
});

test('REFUSED: a file that calls a store again, a call spread into a list among them', () => {
  const sources = sourcesOfSrc();
  const again = {
    ...sources,
    'src/workflows/workflows.verb.ts': `${sources['src/workflows/workflows.verb.ts']}\nconst x = loadWorkflows('a');\n`,
  };
  assert.equal(seamRefusals(again).length, 1);
  const spread = {
    ...sources,
    'src/workflows/workflows.verb.ts': `${sources['src/workflows/workflows.verb.ts']}\nconst y = [...formerKeyLines('a')];\n`,
  };
  assert.equal(seamRefusals(spread).length, 1, 'a call spread into a list is a call');
});

test("the door's version moves with an agent the folder names, and a write answers the version of the folder as written", () => {
  const { root, side } = store();
  const dir = WorkflowDir.read(path.join(root, 'workflows', 'notes'));
  const agents = path.join(root, 'workflows', 'agents');
  fs.mkdirSync(agents, { recursive: true });
  fs.writeFileSync(path.join(agents, 'scribe.md'), '---\ndescription: Writes notes.\n---\nWrite them.\n');
  const saved = done(
    side.door.workflows.write(
      dir,
      aWorkflow([{ name: 'build', kind: 'step' as const, after: [], place: 'git', agent: 'scribe', body: 'Build.' }]),
    ),
  );
  const there = done(side.door.workflows.there(dir));
  assert.deepEqual(there, { kind: 'folder', version: saved.version }, 'the write answers what the door reads after it');
  fs.writeFileSync(path.join(agents, 'scribe.md'), '---\ndescription: Writes notes.\n---\nOther words.\n');
  const moved = done(side.door.workflows.there(dir));
  assert.notDeepEqual(moved, there, 'an edit of the agent the folder names moves its version');
});

test("a draft's carried schema replaces the folder's own before the folder is judged, and a file it does not carry is left", () => {
  const { root, side } = store();
  done(side.door.workflows.write(yoursOn(side, 'dev'), carried('size')));
  const dir = path.join(root, 'workflows', 'dev');
  fs.writeFileSync(path.join(dir, 'landing.ts'), 'process.exit(1);\n');
  const { version } = done(side.door.workflows.there(yoursOn(side, 'dev'))) as { version: string };
  const saved = done(side.door.workflows.write(yoursOn(side, 'dev'), carried('pages'), version));
  assert.deepEqual(
    saved.steps.map((s) => s.output?.schema.required),
    [['pages']],
  );
  assert.deepEqual(
    { written: saved.written, kept: saved.kept },
    { written: ['build.schema.json'], kept: ['WORKFLOW.md', 'build.md', 'check.ts'] },
  );
  assert.equal(fs.readFileSync(path.join(dir, 'build.schema.json'), 'utf8'), schemaOf('pages'));
  assert.equal(fs.readFileSync(path.join(dir, 'landing.ts'), 'utf8'), 'process.exit(1);\n');
});

test('REFUSED: a carried file whose name in the folder is a link, read at its version as a link, is Invalid, and the folder is byte for byte as it was', () => {
  const { root, side } = store();
  done(side.door.workflows.write(yoursOn(side, 'dev'), carried('size')));
  const dir = path.join(root, 'workflows', 'dev');
  const outside = path.join(root, 'outside.ts');
  fs.writeFileSync(outside, 'outside\n');
  fs.rmSync(path.join(dir, 'check.ts'));
  fs.symlinkSync(outside, path.join(dir, 'check.ts'));
  const { version } = done(side.door.workflows.there(yoursOn(side, 'dev'))) as { version: string };
  const before = bytes(dir);
  const draft = { ...carried('pages'), steps: [{ ...aStep('build'), body: 'Do it now.', output: { file: 'build.schema.json' } }] };
  assert.deepEqual(act(side.door.workflows.write(yoursOn(side, 'dev'), draft, version)), { refused: 'Invalid' });
  assert.deepEqual(bytes(dir), before);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'outside\n');
});

test('REFUSED: a write of steps alone to a folder with a README and no WORKFLOW.md is Invalid, naming the page to write, and the folder is as it was', () => {
  const { root, side } = store();
  const dir = path.join(root, 'workflows', 'dev');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'README.md'), '# dev\n');
  fs.writeFileSync(path.join(dir, 'build.md'), 'Do it.\n');
  const { version } = done(side.door.workflows.there(yoursOn(side, 'dev'))) as { version: string };
  const before = bytes(dir);
  assert.deepEqual(act(side.door.workflows.write(yoursOn(side, 'dev'), aWorkflow(undefined, null), version)), { refused: 'Invalid' });
  assert.deepEqual(bytes(dir), before);
});

test("a whole write removes the folder's text files it does not carry, and leaves a picture's bytes and a folder inside", () => {
  const { root, side } = store();
  const { version } = done(side.door.workflows.write(yoursOn(side, 'dev'), carried()));
  const dir = path.join(root, 'workflows', 'dev');
  const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1, 0xff]);
  fs.writeFileSync(path.join(dir, 'logo.png'), picture);
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'note.txt'), 'kept\n');
  fs.writeFileSync(path.join(dir, 'NOTES.MD'), 'markdown in capitals\n');
  const { version: now } = done(side.door.workflows.there(yoursOn(side, 'dev'))) as { version: string };
  assert.notEqual(now, version, 'the picture is in the version');
  const draft = { steps: [aStep('build')], files: [{ path: 'check.ts', text: 'process.exit(1);\n' }], whole: true };
  const saved = done(side.door.workflows.write(yoursOn(side, 'dev'), draft, now));
  assert.deepEqual(saved.removed, ['build.schema.json']);
  assert.deepEqual(
    fs.readdirSync(dir).sort(),
    ['NOTES.MD', 'WORKFLOW.md', 'assets', 'build.md', 'check.ts', 'logo.png'],
    'markdown in capitals is no other file',
  );
  assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(dir, 'logo.png'))), picture);
  assert.equal(fs.readFileSync(path.join(dir, 'assets', 'note.txt'), 'utf8'), 'kept\n');
});

test('REFUSED: a whole write dropping the schema a step’s output names is Invalid, and the folder is byte for byte as it was', () => {
  const { root, side } = store();
  const { version } = done(side.door.workflows.write(yoursOn(side, 'dev'), carried()));
  const dir = path.join(root, 'workflows', 'dev');
  const before = bytes(dir);
  const draft = { ...carried(), files: [{ path: 'check.ts', text: 'process.exit(0);\n' }], whole: true };
  assert.deepEqual(act(side.door.workflows.write(yoursOn(side, 'dev'), draft, version)), { refused: 'Invalid' });
  assert.deepEqual(bytes(dir), before);
});
