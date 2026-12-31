/**
 * A folder run (`workspace: folder`, `place: { kind: 'folder' }` on the record), as the board reads it: no repository, no base, no
 * branch. The list, the detail and the decision answer for it without throwing, and say what the record says — null where a repository run
 * has a repository — rather than a repository run's words. In a scratch store, with no git repository anywhere, on the stand-ins: the
 * runtime's test engine, the step's task signed off by hand, and the test place.
 *
 * And a folder team as the board finds and files for it, with the repository of the factory `shore` a plain directory that is no
 * repository at all: the api runs, the store's own workflows list, and a card for a team that works in folders is filed by its
 * workflow's name with no `repo:` — a card's `repo` being retired, refused for every team — and started in `shore` (`?factory=shore`),
 * an old card's `repo:` said as ignored.
 */
import { root } from './harness.ts';
import { listedIn } from './definitions.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { Effect } from 'effect';
import type { Card, Factory, Status } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import {
  addFactory,
  attachWorkflow,
  cardNames,
  dropRun,
  hireAgent,
  keepSteps,
  plantCard,
  plantRun,
  testPlace,
} from 'agent-orchestrator/testing';
import { appOver, beforeEachTest, eachTest, engineFor } from './placed.ts';
import { linesOf, listedOf, listedRuns, objectOf, specOf, stepOf } from './run-reads.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));

/** The repository of the factory `shore`: a plain directory, no git, no workflows folder of its own until `teamInRepo`. */
const notARepo = scratch('nemia-api-folder-here-');

/** A folder team of the store's own, as workflows/note is: every step says `workspace: folder`, so it looks at no repository. */
const team = path.join(root, 'workflows', 'notes');
fs.mkdirSync(team, { recursive: true });
fs.writeFileSync(path.join(team, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(
  path.join(team, 'write.md'),
  '---\nkind: step\nworkspace: folder\npermissionMode: dontAsk\nallowedTools: Edit(**)\n---\nWrite the note.\n',
);
/** A team of the store's own that works on a repository, to hold the two apart. */
const onRepo = path.join(root, 'workflows', 'change');
fs.mkdirSync(onRepo, { recursive: true });
fs.writeFileSync(path.join(onRepo, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(onRepo, 'implement.md'), '---\nkind: step\nplace: git\n---\nMake the change.\n');

/** A workflow whose page declares a setting that does not read (no type), so its loader refuses it and its status says why. */
const loose = path.join(root, 'workflows', 'loose');
fs.mkdirSync(loose, { recursive: true });
fs.writeFileSync(path.join(loose, 'WORKFLOW.md'), '---\ndescription: A test workflow.\nsettings:\n  x:\n    description: d\n---\n');
fs.writeFileSync(path.join(loose, 'implement.md'), '---\nkind: step\nplace: git\n---\nMake the change.\n');

const at = '2026-09-19T00:10:00.000Z';
const work = path.join(root, 'runs', 'f-notes', 'work');

/** A task filed in the step's folder on the engine, and signed off. */
function signedOff(taskId: string, cwd: string) {
  Effect.runSync(engine().file({ id: taskId, brief: 'Write it.', cwd, harness: 'claude' }));
  standIn().settle(taskId, 'succeeded', {
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Wrote it.', needs: null, artifacts: [] },
  });
}

fs.mkdirSync(path.join(work, 'write'), { recursive: true });
beforeEachTest(() => {
  signedOff('t-write', path.join(work, 'write'));
});
plantRun(
  root,
  'f-notes',
  JSON.stringify({
    id: 'f-notes',
    /** A folder run whose one step signed off: its record as `nemia start` writes one, with `place`, none of a repository run's fields. */
    place: { kind: 'folder' },
    workspace: work,
    brief: 'Write a note.',
    createdAt: at,
    workflowDir: path.join(root, 'no-such-workflow'),
    stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'claude', workspace: 'folder' }]),
    steps: { write: { taskId: 't-write', workspace: path.join(work, 'write'), handedOff: 't-write' } },
  }),
);

/**
 * The folder of f-notes' step: a note, a sketch, a file of bytes, one in a folder of it, and a name no route takes, none of them named in
 * its closeout; and a link that leads out of the folder, which is no file of it.
 *
 * And given/, what the run itself copies in before the step starts, which is not what the step made: the files `nemia start --input`
 * gives it and a copy of each folder it waits on (`givenPlan` in the package). Every folder run started with `--input` has one.
 */
const wrote = path.join(work, 'write');
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
fs.writeFileSync(path.join(wrote, 'note.md'), 'The tides.\n');
fs.writeFileSync(path.join(wrote, 'sketch.png'), PNG);
fs.writeFileSync(path.join(wrote, 'bundle.zip'), 'PK');
fs.writeFileSync(path.join(wrote, '..hidden.md'), 'not reachable by name');
fs.mkdirSync(path.join(wrote, 'scratch'), { recursive: true });
fs.writeFileSync(path.join(wrote, 'scratch', 'kept.md'), 'Kept.\n');
fs.writeFileSync(path.join(root, 'runs', 'f-notes', 'outside.md'), 'outside the folder');
fs.symlinkSync(path.join(root, 'runs', 'f-notes', 'outside.md'), path.join(wrote, 'link.md'));
fs.mkdirSync(path.join(wrote, 'given', 'inputs'), { recursive: true });
fs.writeFileSync(path.join(wrote, 'given', 'inputs', 'mock.png'), PNG);
fs.mkdirSync(path.join(wrote, 'given', 'from', 'sketch'), { recursive: true });
fs.writeFileSync(path.join(wrote, 'given', 'from', 'sketch', 'side.md'), 'what the step before it made');

/** A word about git, which a person reading a folder run must not meet: it has no repository, no branch and nothing to merge. */
const GIT_WORD = /\b(branch|base|merge|merged|diff|commit|worktree|repository|repo|git)\b/i;

describe("a folder run read on the board: listed by its kind and place, its page with no repository and its step's folder, its decision with nothing about git, what its step left there said", () => {
  const s = story(test);
  s.test('the runs list shows a folder run with no repository, and says its kind', async () => {
    const run = await listedOf(app(), 'f-notes');
    assert.equal(run.spec.repo, null);
    assert.equal(run.spec.place, 'folder');
  });
  s.test(
    "the runs list says each run's place in the store's words: a folder run's, and a repository's for a record with no place",
    async () => {
      plantRun(
        root,
        'r-repo',
        JSON.stringify({
          id: 'r-repo',
          repo: notARepo,
          workspace: notARepo,
          baseRef: 'main',
          branch: 'main',
          isolate: true,
          brief: 'Make the change.',
          createdAt: at,
          workflowDir: onRepo,
          stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'Make the change.' }]),
          steps: { implement: { taskId: null } },
        }),
      );
      try {
        const listed = await listedRuns(app());
        assert.deepEqual(
          listed.map((r) => [r.metadata.name, r.spec.place]).sort(([a], [b]) => String(a).localeCompare(String(b))),
          [
            ['f-notes', 'folder'],
            ['r-repo', 'git'],
          ],
        );
        assert.equal((await objectOf(app(), 'r-repo')).spec.place, 'git');
      } finally {
        dropRun(root, 'r-repo');
      }
    },
  );
  s.test(
    "a folder run's detail has no repository, base, branch or isolation — where its work is instead, and its step's folder",
    async () => {
      const object = await objectOf(app(), 'f-notes');
      const run = object.spec;
      assert.deepEqual([run.repo, run.baseRef, run.branch, run.isolate, run.place], [null, null, null, null, 'folder']);
      const spec = specOf(object, 'write');
      assert.ok(spec, 'the run froze the spec of its step `write`');
      assert.deepEqual(spec.place, 'folder', 'a step frozen as `workspace: folder`, the former spelling, is shown as `place: folder`');
      assert.equal(
        run.work,
        work,
        'the one thing a person needs to find what it made, where a repository run has a repository and a branch',
      );
      const [write] = object.status.steps;
      assert.deepEqual([write.name, write.workspace, write.branch], ['write', path.join(work, 'write'), null]);
      const { fromNote } = await linesOf(app(), 'f-notes');
      for (const said of [object.status.warning, fromNote, ...object.status.steps.map((s) => s.note)]) {
        if (typeof said === 'string')
          assert.doesNotMatch(said, GIT_WORD, `the sentences it carries, what the board reads out loud, name no git: ${said}`);
      }
    },
  );
  s.test("a folder run's decision reads, with nothing to merge and nothing about git", async () => {
    const res = await app().request('/api/runs/f-notes/decision');
    assert.equal(res.status, 200);
    const decision = (await res.json()) as {
      standings: unknown[];
      touched: unknown[];
      sensitive: unknown[];
      commands: { label: string; command: string; said: string | null }[];
      lesson: { said: string };
      overBudget: string | null;
    };
    assert.deepEqual(
      [decision.standings, decision.touched, decision.sensitive],
      [[], [], []],
      'no branch to stand against a base, none touched to diff, and none read in full',
    );
    assert.deepEqual(
      decision.commands.map(({ label, command, said }) => ({ label, command, said })),
      [{ label: 'forget it', command: 'nemia delete runs/f-notes', said: 'forgets the run with its folders and files' }],
      'what `nemia decide` offers instead: the one command, and nothing to merge or delete (cli/main.ts, !git)',
    );
    for (const said of [...decision.commands.flatMap((c) => [c.command, c.said ?? '']), decision.overBudget ?? '']) {
      assert.doesNotMatch(said, GIT_WORD, `a sentence the board shows out of this answer names no git: ${said}`);
    }
  });
  s.test(
    'a folder step warns of what it left in its work folder, in its run and in the list, and no route serves a file of it',
    async () => {
      const run = await objectOf(app(), 'f-notes');
      const LEFT = { files: 5, size: 'The tides.\n'.length + PNG.length + 'PK'.length + 'not reachable by name'.length + 'Kept.\n'.length };
      assert.deepEqual(stepOf(run, 'write').workLeft, LEFT, "each file but the run's own given/ and a link, at any depth");
      assert.deepEqual(stepOf(await listedOf(app(), 'f-notes'), 'write').workLeft, LEFT);
      assert.equal(run.status.steps.find((step) => step.name === 'write')?.phase, 'succeeded', 'and the step succeeded');
      assert.deepEqual(run.status.storage, {
        products: { count: 0, size: 0 },
        byproducts: { count: 1, size: 0, unmeasured: 1 },
        uploads: { count: 0, size: 0, unmeasured: 0 },
      });
      assert.equal((await listedOf(app(), 'f-notes')).status.storage, undefined, 'the sums are one run’s own read');
      assert.equal((await app().request('/api/runs/f-notes/steps/write/files/note.md')).status, 404);
    },
  );
  s.test('a factory says what its runs hold only where asked', async () => {
    const asked = async (query: string) =>
      ((await (await app().request(`/api/factories/default${query}`)).json()) as Factory).status.storage;
    assert.equal(await asked(''), undefined);
    const storage = await asked('?include=storage');
    assert.equal(storage?.byproducts.count, 1);
    assert.deepEqual(storage?.largest, [], 'a run with no size yet is none of the largest');
  });
});

/**
 * The folder team as `shore`'s repository has it, and `shore` filed on that directory, offering it with an agent of the repository's
 * hired into its step: a card names a workflow its factory offers.
 */
const teamInRepo = () => {
  fs.cpSync(team, path.join(notARepo, 'workflows', 'notes'), { recursive: true });
  fs.mkdirSync(path.join(notARepo, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(notARepo, 'workflows', 'agents', 'scribe.md'), '---\nharness: claude\n---\nYou write notes.\n');
  addFactory({ name: 'shore', volumes: [notARepo].map((r) => `${r}:rw`) });
  attachWorkflow({ factory: 'shore', workflow: 'notes' });
  hireAgent({ factory: 'shore', agent: 'scribe', step: 'notes/write' });
};

/**
 * An old card, filed before `repo:` was retired, for the team that works on a repository, and started on the one that works in folders,
 * as the board's start form lets a person pick another: a filing refuses a `repo` now, so it is written as it was. Its name.
 */
const oldCard = (name: string, body: string, repo: string) => {
  plantCard(root, name, `---\nworkflow: change\nrepo: ${repo}\n---\n${body}\n`);
  return name;
};

describe('a folder team as the board finds and files for it, the repository a plain directory: listed as one, a card filed without a repository and refused with one, a card started on it says the `repo:` it read none of', () => {
  const s = story(test);
  s.test('the workflows listing says which teams work in folders, with the repository a plain directory', async () => {
    const listed = await listedIn<{ name: string; from: string; folderTeam: boolean; error: string | null }>(app(), 'workflows');
    const folderTeams = listed.filter((w) => w.folderTeam).map((w) => w.name);
    assert.deepEqual(
      folderTeams,
      ['notes'],
      `the store's own list, the board pointed at a directory that is no repository: ${listed.map((w) => `${w.name} (${w.from}) ${w.folderTeam}`).join(', ')}`,
    );
    assert.equal(listed.find((w) => w.name === 'change')?.folderTeam, false, 'a team that works on a repository is not one');
  });
  s.test(
    'a workflow whose page declares a setting that does not read is listed with its error, its spec leaving the setting out',
    async () => {
      const listed = await listedIn<{ name: string; error: string | null }>(app(), 'workflows');
      assert.notEqual(listed.find((w) => w.name === 'loose')?.error ?? null, null, 'listed, its status says why it does not load');
      const read = await app().request('/api/namespaces/default/workflows/loose');
      assert.equal(read.status, 200);
      const { spec, status } = (await read.json()) as { spec: { settings?: unknown; nodes: unknown[] }; status: { error: string | null } };
      assert.notEqual(status.error, null, 'read, its status says why too');
      assert.equal(spec.settings, undefined, 'the setting that does not read is not served as one');
      assert.equal(spec.nodes.length, 1, 'and its steps are served');
    },
  );
  s.test(
    "REFUSED: POST /api/namespaces/default/cards files a card for a folder team with a repository — filed by the workflow's name without one, refused with one, as for any team",
    async () => {
      const json = { 'content-type': 'application/json' };
      const filed = await app().request('/api/namespaces/default/cards', {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ body: 'a note on tides', workflow: 'notes', from: 'user' }),
      });
      assert.equal(filed.status, 201);
      const { spec } = (await filed.json()) as Card;
      assert.deepEqual([spec.repo, spec.workflow], [undefined, 'notes'], 'filed with no repository, its workflow by name, `from` ignored');

      const refused = await app().request('/api/namespaces/default/cards', {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ body: 'a note on tides', workflow: 'notes', from: 'user', repo: notARepo }),
      });
      assert.equal(refused.status, 422, 'a repo is retired for every team');
      assert.equal(((await refused.json()) as Status).reason, 'Invalid');
      assert.deepEqual(cardNames(root).length, 1, 'nothing more written');
    },
  );
  s.test(
    'a card started on a folder team carries the `repo:` an old card names and the run read none of — and a card that names none, nothing',
    async () => {
      const json = { 'content-type': 'application/json' };
      teamInRepo();
      const file = async (body: string) => {
        const res = await app().request('/api/namespaces/default/cards', {
          method: 'POST',
          headers: json,
          body: JSON.stringify({ body, workflow: 'change' }),
        });
        assert.equal(res.status, 201, await res.clone().text());
        return ((await res.json()) as Card).metadata.name;
      };
      const startOn = async (card: string) =>
        app().request(`/api/namespaces/default/cards/${card}/start?factory=shore`, {
          method: 'POST',
          headers: json,
          body: JSON.stringify({ workflow: 'notes', from: 'user', brief: 'Write the note.' }),
        });

      const named = oldCard('a-note-on-the-tides-k2q9', 'a note on the tides, from a card that names a repository', notARepo);
      const res = await startOn(named);
      const started = (await res.json()) as { id: string; card: string; ignoredRepo?: string; message?: string };
      assert.equal(res.status, 201, started.message);
      assert.equal(started.card, named);
      assert.equal(
        started.ignoredRepo,
        notARepo,
        "the api says what `nemia start` prints and a tick's line carries: the card's `repo:` was not read",
      );
      const run = (await objectOf(app(), started.id)).spec;
      assert.deepEqual(
        [run.repo, run.place],
        [null, 'folder'],
        'the run it started looked at none: no repository on its record, and its work is in a folder',
      );

      const plain = await file('a note on the moon, from a card that names none');
      const next = (await (await startOn(plain)).json()) as Record<string, unknown>;
      assert.equal(
        'ignoredRepo' in next,
        false,
        `the other way round, at the same shipped defaults: a card that names no repository has nothing to say, and the field is absent: ${JSON.stringify(next)}`,
      );
    },
  );
});
