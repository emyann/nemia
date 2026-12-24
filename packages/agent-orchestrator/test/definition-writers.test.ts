/**
 * The definition writers judge freshness themselves, with no api in the path: a write or a removal names the `resourceVersion` the
 * definition was read at, which the writer holds to the revision the definition stands at now (`definitionRevisionNow`, worked out with no
 * write) and refuses `Conflict` where it moved; a definition no sweep has numbered is written and removed at the revision it was read at,
 * and stands at a real one after (the writer sweeps once it has written). Refusals are asserted by their class, never their sentence.
 *
 * And no writer of Nemia's is taken for a hand: each one that writes a file of a factory's definitions is a row of a table, which writes on
 * a factory of its own and finds no edit made outside Nemia in the audit log after a look. A new writer is a new row.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from '../place/memory/index.ts';
import { eachTest, runOver } from './placed.ts';
import { runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { agentDraftOf } from '../src/agents/agents.ts';
import { AGENTS_WRITE } from '../src/agents/library.verb.ts';
import { WORKFLOWS_REMOVE } from '../src/workflows/workflows.verb.ts';
import { definitionRevisionNow, indexSweep } from '../src/definition-index/definition-index.store.ts';
import { keyspaceHead } from '../src/list-watch/kind-watch.store.ts';
import type { Env } from '../src/config/config.store.ts';
import { Effect } from 'effect';
import { parse, stringify } from 'yaml';
import { isOutsideEdit } from 'objects';
import { AgentDoor } from '../src/agents/agent-door.store.ts';
import { AgentName, SkillName } from '../src/agents/agents.model.ts';
import { approveProgram } from '../src/approval/approve.verb.ts';
import { auditRead } from '../src/audit/audit.verb.ts';
import { outsideEditsNoticed } from '../src/audit/outside-edit.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import { FactoryDoor } from '../src/factory/door/factories.store.ts';
import { FactoryName } from '../src/factory/factory.model.ts';
import { FACTORY_HIRE, FACTORY_RM } from '../src/factory/factory.verb.ts';
import { FRONTMATTER_REWRITE } from '../src/frontmatter/frontmatter.verb.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { proposeProgram } from '../src/propose/propose.verb.ts';
import { SkillDoor } from '../src/skills/skill-door.store.ts';
import { WorkflowDir } from '../src/folder/folder.model.ts';
import { WorkflowDoor } from '../src/workflows/workflows.store.ts';
import { plantFactory, readFactoryAt } from '../testing.ts';
import { anAgent } from './agent-walks.ts';
import { factoryTyped } from './factory-typed.ts';
import { aSkill } from './skill-walks.ts';
import { teamCopy } from './team.ts';
import { templated } from './templated.ts';
import { aWorkflow } from './workflow-walks.ts';

const ROOT = scratch('wf-definition-writers-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const e = () => engineOf(engine().layer);

const AGENT = '---\nrole: coder\ndescription: Writes code.\n---\nWrite it.\n';
const agentFile = path.join(ROOT, 'workflows', 'agents', 'coder.md');
fs.mkdirSync(path.dirname(agentFile), { recursive: true });
fs.writeFileSync(agentFile, AGENT);
const draft = agentDraftOf('coder', AGENT.replace('Write it.', 'Write it well.'));

const revisionOf = () => runWith(e(), definitionRevisionNow('Agent', undefined, 'coder')).then(String);
const head = () => runWith(e(), keyspaceHead());

test('REFUSED: a write at a revision the definition has moved from is refused Conflict by the writer, and the file is untouched', async () => {
  await runWith(e(), indexSweep());
  const read = await revisionOf();
  fs.appendFileSync(agentFile, 'Changed by hand.\n');
  const before = fs.readFileSync(agentFile, 'utf8');
  assert.notEqual(await revisionOf(), read, 'a hand edit moved the revision with no write');
  await assert.rejects(
    runWith(e(), AGENTS_WRITE.handler({ from: 'user', name: 'coder', draft, schema: null, version: read })),
    (err: Error) => (err as { _tag?: string })._tag === 'Conflict',
  );
  assert.equal(fs.readFileSync(agentFile, 'utf8'), before);
});

test('a definition no sweep has numbered is written at the revision it was read at, and stands at a real revision after', async () => {
  const read = await revisionOf();
  const before = await head();
  await runWith(e(), AGENTS_WRITE.handler({ from: 'user', name: 'coder', draft, schema: null, version: read }));
  assert.match(fs.readFileSync(agentFile, 'utf8'), /Write it well\./);
  assert.ok((await head()) > before, 'the writer swept, so the index moved');
  assert.ok(Number(await revisionOf()) <= (await head()), 'the definition stands at a revision the keyspace holds');
});

test('a folder no sweep has numbered is removed at the revision it was read at', async () => {
  const dir = path.join(ROOT, 'workflows', 'gone');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'only.md'), '---\nkind: step\nplace: git\n---\nDo it.\n');
  const read = String(await runWith(e(), definitionRevisionNow('Workflow', undefined, 'gone')));
  await runWith(e(), WORKFLOWS_REMOVE.handler({ from: 'user', name: 'gone', version: read }));
  assert.equal(fs.existsSync(dir), false);
});

test('REFUSED: a removal at a stale revision is refused Conflict and the folder stays', async () => {
  const dir = path.join(ROOT, 'workflows', 'kept');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'only.md'), '---\nkind: step\nplace: git\n---\nDo it.\n');
  await runWith(e(), indexSweep());
  const read = String(await runWith(e(), definitionRevisionNow('Workflow', undefined, 'kept')));
  fs.appendFileSync(path.join(dir, 'only.md'), 'More.\n');
  await assert.rejects(
    runWith(e(), WORKFLOWS_REMOVE.handler({ from: 'user', name: 'kept', version: read })),
    (err: Error) => (err as { _tag?: string })._tag === 'Conflict',
  );
  assert.ok(fs.existsSync(dir));
});

const { exportTemplate, reconciled } = templated(ROOT);
const PLACE = { home: ROOT, repo: ROOT };

/** `nemia factory <argv>`, typed over this test's engine and place. */
const typed = (...argv: string[]) => factoryTyped(['factory', ...argv], e(), undefined, stand().place, ENV);

/** Where the store keeps the file `file` of the factory `name`. */
const inFactory = (name: string, ...file: string[]) => path.join(ROOT, 'factories', name, ...file);

/** `text` written as a file of the factory `name`, by hand. */
const put = (name: string, file: string, text: string) => {
  fs.mkdirSync(path.dirname(inFactory(name, file)), { recursive: true });
  fs.writeFileSync(inFactory(name, file), text);
};

/** The record of a factory `name` made from a template, with no folder. */
const recorded = (name: string) => {
  const volumes = [{ path: scratch('wf-definition-writers-repo-'), readOnly: false }];
  plantFactory(ROOT, name, JSON.stringify({ volumes, template: { source: '/t/team', version: '0.1.0', params: {} } }));
};

/** A factory `name` made from a template, its tree planted: the workflow `dev` of one step, and an agent beside it. */
const planted = (name: string) => {
  put(name, 'tree/factory.json', JSON.stringify({ workflows: ['dev'], hires: {} }));
  put(name, 'tree/workflows/dev/WORKFLOW.md', '---\ndescription: Plan.\n---\n# dev\n');
  put(name, 'tree/workflows/dev/plan.md', '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n');
  put(name, 'tree/workflows/agents/implementer.md', '---\nrole: Architect\ndescription: Designs.\n---\nDesign the change.\n');
  recorded(name);
};

/** A repository holding the tests' team as its `workflows/`, in one commit. */
const repoWithTeam = () => {
  const repo = scratch('wf-definition-writers-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  return repo;
};

/** The tests' team exported from `repo` as a template. */
const templateOf = (repo: string) => {
  const dir = path.join(scratch('wf-definition-writers-template-'), 'team');
  exportTemplate({ dir, from: repo });
  return dir;
};

/** The template `dir` moved to 0.2.0, a line added to a step of it. */
const released = (dir: string) => {
  const file = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8')) as { spec: Record<string, unknown> };
  fs.writeFileSync(file, stringify({ ...doc, spec: { ...doc.spec, version: '0.2.0' } }, { lineWidth: 0 }));
  fs.appendFileSync(path.join(dir, 'workflows/dev/review.md'), '\nRead it twice.\n');
};

/** One pass of the controller over the factory `name`. */
const pass = (name: string) => reconciled(readFactoryAt(ROOT, name) as Parameters<typeof reconciled>[0]);

/** `verb` of the factory `name` previewed, then done at the plan it previewed. */
const planned = async (verb: string, name: string, ...words: string[]) => {
  const preview = (await typed(verb, name, ...words, '--dry-run')) as { digest?: string; next?: { digest: string } };
  await typed(verb, name, ...words, '--plan', preview.digest ?? preview.next?.digest ?? '');
};

/** An add-on that needs no template: a workflow of one step. */
const addOn = () => {
  const dir = path.join(scratch('wf-definition-writers-add-on-'), 'notes');
  const files = {
    'nemia.yaml': stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'AddOn',
      metadata: { name: 'notes', description: 'Writes the notes.' },
      spec: { version: '1.0.0' },
    }),
    'workflows/notes/WORKFLOW.md': '---\ndescription: Writes the notes.\n---\n\nNotes.\n',
    'workflows/notes/write.md': '---\nkind: step\nplace: git\nbudget: 2\n---\n\nWrite the notes.\n',
  };
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
};

/** The files a look compares of the factory `name`, each with its text: what a row's act is seen to have changed. */
const filesOf = (name: string) =>
  Object.fromEntries(
    ['RULES.md', 'NEMIA.md', 'tree'].flatMap((top) =>
      fs.existsSync(inFactory(name, top))
        ? [top, ...(fs.statSync(inFactory(name, top)).isDirectory() ? fs.readdirSync(inFactory(name, top), { recursive: true }) : [])]
            .map((file) => (file === top ? top : path.join(top, String(file))))
            .filter((file) => fs.statSync(inFactory(name, file)).isFile())
            .map((file) => [file, fs.readFileSync(inFactory(name, file), 'utf8')])
        : [],
    ),
  );

/** What the audit log says was changed outside Nemia in the factory `name`, after a look. */
const outside = async (name: string) => {
  await runWith(e(), outsideEditsNoticed({ stillAsked: 0 }));
  const { items } = await runWith(e(), auditRead({ limit: null }));
  return items
    .filter(isOutsideEdit)
    .filter(({ objectRef }) => (objectRef.namespace ?? objectRef.name) === name)
    .flatMap(({ files }) => files.map(({ path: file, change }) => `${change} ${file}`));
};

/** A writer: what it writes, the factory it writes on made, and its writes in order, each of which changes a file. */
type Writer = {
  readonly what: string;
  readonly made: (name: string) => unknown;
  readonly writes: readonly ((name: string) => Promise<unknown>)[];
};

/** The version of what a door says is there, which a removal names. */
const versionOf = (there: { readonly kind: string } | { readonly version: string }) => ('version' in there ? there.version : undefined);

const agents = (name: string) => ({ dir: inFactory(name, 'tree/workflows/agents'), anywhere: true });
const skills = (name: string) => inFactory(name, 'tree/workflows/skills');
const dev = (name: string) => WorkflowDir.read(inFactory(name, 'tree/workflows/dev'));
const factoryOf = (name: string) => FactoryName.read(name);
const placed = (name: string, body: string) =>
  runWith(
    e(),
    Effect.flatMap(FactoryDoor, (door) =>
      door.folder.place(factoryOf(name), [{ path: 'tree/workflows/dev/plan.md', bytes: Buffer.from(body), mode: 0o644 }]),
    ),
  );

const WRITERS: readonly Writer[] = [
  {
    what: 'an agent written, then removed',
    made: planted,
    writes: [
      (name) =>
        runWith(
          e(),
          Effect.flatMap(AgentDoor, (door) => door.agents.write(AgentName.read('scribe'), anAgent('scribe'), undefined, agents(name))),
        ),
      (name) =>
        runWith(
          e(),
          Effect.gen(function* () {
            const door = yield* AgentDoor;
            const scribe = AgentName.read('scribe');
            return yield* door.agents.remove(scribe, versionOf(yield* door.agents.there(scribe, agents(name))), agents(name));
          }),
        ),
    ],
  },
  {
    what: 'a skill written, copied, then removed',
    made: planted,
    writes: [
      (name) =>
        runWith(
          e(),
          Effect.flatMap(SkillDoor, (door) =>
            door.skills.write(SkillName.read('tidy-notes'), aSkill(), undefined, skills(name), { anywhere: true }),
          ),
        ),
      (name) =>
        runWith(
          e(),
          Effect.gen(function* () {
            const door = yield* SkillDoor;
            const from = path.join(ROOT, 'workflows', 'skills');
            yield* door.skills.write(SkillName.read('copied'), aSkill('copied'), undefined, from);
            return yield* door.skills.copy(SkillName.read('copied'), from, skills(name), { anywhere: true });
          }),
        ),
      (name) =>
        runWith(
          e(),
          Effect.gen(function* () {
            const door = yield* SkillDoor;
            const notes = SkillName.read('tidy-notes');
            return yield* door.skills.remove(notes, skills(name), versionOf(yield* door.skills.there(notes, skills(name))));
          }),
        ),
    ],
  },
  {
    what: 'a workflow written, then removed',
    made: planted,
    writes: [
      (name) =>
        runWith(
          e(),
          Effect.flatMap(WorkflowDoor, (door) =>
            door.workflows.write(WorkflowDir.read(inFactory(name, 'tree/workflows/fresh')), aWorkflow(), undefined),
          ),
        ),
      (name) =>
        runWith(
          e(),
          Effect.gen(function* () {
            const door = yield* WorkflowDoor;
            return yield* door.workflows.remove(dev(name), versionOf(yield* door.workflows.there(dev(name))), []);
          }),
        ),
    ],
  },
  {
    what: 'the rules written, then cleared',
    made: (name) => typed('add', name, '--volume', `${repoWithTeam()}:rw`),
    writes: [
      (name) =>
        runWith(
          e(),
          Effect.flatMap(FactoryDoor, (door) => door.rules.write(factoryOf(name), 'Say it plainly.')),
        ),
      (name) =>
        runWith(
          e(),
          Effect.flatMap(FactoryDoor, (door) => door.rules.clear(factoryOf(name))),
        ),
    ],
  },
  {
    what: 'the instruction written, then cleared',
    made: (name) => typed('add', name),
    writes: [
      (name) =>
        runWith(
          e(),
          Effect.flatMap(FactoryDoor, (door) => door.instruction.write(factoryOf(name), 'This factory writes the notes.\n')),
        ),
      (name) =>
        runWith(
          e(),
          Effect.flatMap(FactoryDoor, (door) => door.instruction.clear(factoryOf(name))),
        ),
    ],
  },
  {
    what: 'an agent hired, which the tree’s wiring says',
    made: planted,
    writes: [(name) => runWith(e(), FACTORY_HIRE.handler({ factory: name, agent: 'implementer', step: 'dev/plan' }))],
  },
  {
    what: 'the access mode set, which writes the tree’s wiring again without its empty map',
    made: (name) => {
      planted(name);
      put(name, 'tree/factory.json', JSON.stringify({ workflows: ['dev'], hires: {}, workflowRepos: {} }));
    },
    writes: [
      (name) =>
        runWith(
          e(),
          Effect.flatMap(FactoryDoor, (door) => door.access.write(factoryOf(name), 'refuse')),
        ),
    ],
  },
  {
    what: 'a factory’s folder placed, then removed and placed again',
    made: recorded,
    writes: [
      (name) => placed(name, 'Plan it.\n'),
      async (name) => {
        await runWith(
          e(),
          Effect.flatMap(FactoryDoor, (door) => door.folder.remove(factoryOf(name))),
        );
        recorded(name);
        await placed(name, 'Plan it again.\n');
      },
    ],
  },
  {
    what: 'a factory removed, then made again under its name with an instruction',
    made: async (name) => {
      await typed('add', name);
      await runWith(
        e(),
        Effect.flatMap(FactoryDoor, (door) => door.instruction.write(factoryOf(name), 'The first.\n')),
      );
    },
    writes: [
      async (name) => {
        await runWith(e(), FACTORY_RM.handler({ factory: name }));
        await typed('add', name);
      },
    ],
  },
  {
    what: 'a tree first rendered from its template, then upgraded',
    made: (name) => typed('add', name, '--template', templateOf(repoWithTeam()), '--volume', `${repoWithTeam()}:rw`),
    writes: [
      pass,
      async (name) => {
        released((readFactoryAt(ROOT, name).template as { source: string }).source);
        await typed('upgrade', name, '--to', '0.2.0');
        await pass(name);
      },
    ],
  },
  {
    what: 'a factory made from no template given its first add-on',
    made: (name) => typed('add', name, '--volume', `${repoWithTeam()}:rw`),
    writes: [(name) => planned('upgrade', name, '--add-on', addOn())],
  },
  {
    what: 'a factory made by hand adopted by a template',
    made: async (name) => {
      await typed('add', name, '--volume', `${repoWithTeam()}:rw`, '--no-trust');
      await typed('attach', name, 'dev');
    },
    writes: [(name) => planned('adopt', name, '--template', templateOf(repoWithTeam()))],
  },
  {
    what: 'a proposal approved, which writes the workflow it changes',
    made: planted,
    writes: [
      async (name) => {
        const now = await runWith(e(), currentOf(PLACE, name, 'Workflow', 'dev'));
        const spec = now.spec as { nodes: { name: string }[] };
        const changed = {
          kind: 'Workflow' as const,
          metadata: { name: 'dev', resourceVersion: now.version ?? undefined },
          spec: { ...spec, nodes: spec.nodes.map((node) => ({ ...node, body: 'Plan it twice.\n' })) },
        };
        const { metadata } = await runWith(e(), proposeProgram(OWNER, name, { title: 'A change', objects: [changed] }, PLACE));
        await runWith(e(), approveProgram(OWNER, name, metadata.name, PLACE));
      },
    ],
  },
  {
    what: 'the frontmatter of a former file rewritten',
    made: (name) => {
      planted(name);
      const former = fs.readFileSync(path.join(import.meta.dirname, 'fixtures/former-frontmatter/build-land.md'), 'utf8');
      put(name, 'tree/workflows/dev/land.md', former);
    },
    writes: [(name) => runWith(e(), FRONTMATTER_REWRITE.handler({ folders: [inFactory(name, 'tree')] }))],
  },
];

describe('a write of Nemia’s to a factory’s files is never said to be made outside it', () => {
  test.each(WRITERS.map((writer, at) => ({ ...writer, name: `written-${at}` })))('$what', async ({ name, made, writes }) => {
    vi.spyOn(console, 'log');
    await made(name);
    await runWith(e(), outsideEditsNoticed({ stillAsked: 0 }));
    const before = await outside(name);
    for (const write of writes) {
      const was = filesOf(name);
      await write(name);
      assert.notDeepEqual(filesOf(name), was, 'the write changes a file');
      assert.deepEqual(await outside(name), before);
    }
    fs.mkdirSync(inFactory(name, 'tree'), { recursive: true });
    fs.writeFileSync(inFactory(name, 'tree', 'by-hand.md'), 'By hand.\n');
    assert.deepEqual(await outside(name), [...before, 'added tree/by-hand.md'], 'an edit by hand after it is');
  });
});
