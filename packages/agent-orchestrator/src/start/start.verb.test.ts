/**
 * What `startRun` copies of a person's labels, once, at creation: the `--after` and `--from` runs' labels where they agree, the card's
 * over them, the typed `--label` edits over those; a key two runs disagree on left out and said by `nemia start`; a malformed or reserved
 * edit refused before any file is written; and no labels record for a run started with none. On the files, with the test place.
 */
import { markerText, runsNow, runText } from '../../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runGiven } from '../../test/placed.ts';
import { startRun } from './start.verb.ts';
import { startedFacts } from './commands.verb.ts';
import type { Env } from '../config/config.store.ts';
import { addFactoryAt, attachWorkflowAt, factoryText, plantFactory, writeFactoryServers } from '../../testing.ts';
import { writeLibraryServers } from '../library/library.store.ts';
import type { StatusDetails } from 'objects';
import { dropSkillUse, putSkillUse } from '../skills/skill-list.store.ts';

const ROOT = scratch('wf-start-labels-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const RUNS_DIR = path.join(ROOT, 'runs');
const files = runsNow(ROOT);

const stand = eachTest(testPlace);
const runPlaced = runGiven(() => stand().layer, ENV);

/** A workflow folder of one step, in git. */
const folder = () => {
  const dir = scratch('wf-start-labels-team-');
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'work.md'), '---\nkind: step\nplace: git\n---\nwork it\n');
  return dir;
};

/** A repository of the test place's, and a run started in it now with `labels` put on it: its id. */
const parent = async (repo: string, labels: Record<string, string>) => {
  const run = await runPlaced(startRun({ brief: 'a parent', repo, workflowDir: folder(), isolate: true }));
  files.labels.put(run.id, labels);
  return run.id;
};

/** A repository the test place knows. */
const aRepo = () => {
  const repo = scratch('wf-start-labels-repo-');
  stand().world.repository(repo, {});
  return repo;
};

test("a start copies the labels its --after and --from runs agree on, the card's over them and its own edits over those", async () => {
  const repo = aRepo();
  const a = await parent(repo, { team: 'core', area: 'inbox', tier: 'one' });
  const b = await parent(repo, { team: 'core', tier: 'one' });
  const run = await runPlaced(
    startRun({
      brief: 'a child',
      repo,
      workflowDir: folder(),
      after: [a],
      context: [b],
      labels: { card: { tier: 'two' }, edits: ['area-', 'kind2=x'] },
    }),
  );
  const want = { team: 'core', tier: 'two', kind2: 'x' };
  assert.deepEqual(run.labels, want, "the card's tier beats the runs', and area- drops an inherited one");
  assert.equal(run.labelsLeftOut, undefined, 'nothing left out');
  assert.deepEqual(JSON.parse(markerText(ROOT, run.id, 'labels') ?? 'null'), want, 'written beside the record, as a record of its own');
  assert.equal('labels' in JSON.parse(runText(ROOT, run.id) ?? ''), false, 'never in it');
});

test('a key two named runs disagree on is left out, and `nemia start` answers it, with the runs and their values', async () => {
  const repo = aRepo();
  const a = await parent(repo, { team: 'core', area: 'inbox' });
  const b = await parent(repo, { team: 'infra', area: 'inbox' });
  const run = await runPlaced(startRun({ brief: 'a child', repo, workflowDir: folder(), context: [a, b] }));
  assert.deepEqual(run.labels, { area: 'inbox' });
  assert.deepEqual(run.labelsLeftOut, [
    {
      key: 'team',
      values: [
        { run: a, value: 'core' },
        { run: b, value: 'infra' },
      ],
    },
  ]);
  const facts = startedFacts({ home: ROOT, run });
  assert.deepEqual([facts.labels, facts.labelsLeftOut], [run.labels, run.labelsLeftOut], 'what the api answers the client to say it by');
  const typed = await runPlaced(
    startRun({ brief: 'typed', repo, workflowDir: folder(), context: [a, b], labels: { edits: ['team=ops'] } }),
  );
  assert.deepEqual([typed.labels, typed.labelsLeftOut], [{ area: 'inbox', team: 'ops' }, undefined], 'a typed key settles it');
});

test('a run started with no labels writes no .labels file, and its start answers no label', async () => {
  const run = await runPlaced(startRun({ brief: 'bare', repo: aRepo(), workflowDir: folder() }));
  assert.equal(markerText(ROOT, run.id, 'labels'), undefined);
  assert.equal(run.labels, undefined);
  const facts = startedFacts({ home: ROOT, run });
  assert.deepEqual([facts.labels, facts.labelsLeftOut], [undefined, undefined], 'nor a key of them in what the api answers');
});

describe('REFUSED before any file is written: a reserved key, a closed key and an edit that is neither key=value nor key-', () => {
  let repo!: string;
  beforeAll(() => {
    repo = aRepo();
  });
  const rows: Record<string, string> = { 'a reserved key': 'reason=x', 'a closed key': 'workflow=x', 'neither form': 'team' };
  for (const [row, edit] of Object.entries(rows))
    test(row, async () => {
      const before = fs.existsSync(RUNS_DIR) ? fs.readdirSync(RUNS_DIR).sort() : [];
      await assert.rejects(
        runPlaced(startRun({ brief: 'refused', repo, workflowDir: folder(), labels: { edits: [edit] } })),
        (err: Error & { _tag?: string; exitCode?: number }) => {
          assert.deepEqual([err._tag, err.exitCode], ['Invalid', 2], err.message);
          assert.deepEqual(
            (err as { details?: { causes?: { reason: string; field?: string }[] } }).details?.causes?.map(({ reason, field }) => [
              reason,
              field,
            ]),
            [['FieldValueInvalid', 'payload.label']],
            row,
          );
          return true;
        },
      );
      assert.deepEqual(fs.existsSync(RUNS_DIR) ? fs.readdirSync(RUNS_DIR).sort() : [], before, 'nothing written');
    });
});

describe("a start's own --label is judged against its factory's label values; a label that stands on its card is not", () => {
  let repo!: string;
  beforeAll(() => {
    repo = aRepo();
    addFactoryAt(ROOT, { name: 'lv', volumes: [`${repo}:rw`] });
    plantFactory(ROOT, 'lv', JSON.stringify({ ...JSON.parse(factoryText(ROOT, 'lv') ?? '{}'), labelValues: { work: ['feature', 'fix'] } }));
  });
  test('REFUSED: --label work=store in a factory that takes work=feature|fix is Invalid, naming it, before any file is written', async () => {
    const before = fs.existsSync(RUNS_DIR) ? fs.readdirSync(RUNS_DIR).sort() : [];
    await assert.rejects(
      runPlaced(startRun({ brief: 'refused', repo, factory: 'lv', workflowDir: folder(), labels: { edits: ['work=store'] } })),
      (err: Error & { _tag?: string; exitCode?: number }) => {
        assert.deepEqual([err._tag, err.exitCode], ['Invalid', 2], err.message);
        assert.deepEqual(
          (err as { details?: { causes?: { reason: string; field?: string }[] } }).details?.causes?.map(({ reason, field }) => [
            reason,
            field,
          ]),
          [['FieldValueInvalid', 'labels']],
        );
        return true;
      },
    );
    assert.deepEqual(fs.existsSync(RUNS_DIR) ? fs.readdirSync(RUNS_DIR).sort() : [], before, 'nothing written');
  });
  test("a card's standing work=store, with no --label, starts, and the run carries it", async () => {
    const team = scratch('wf-start-labels-dev-');
    const dev = path.join(team, 'dev');
    fs.mkdirSync(dev);
    fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.mkdirSync(path.join(team, 'agents'));
    fs.writeFileSync(path.join(team, 'agents', 'implementer.md'), '---\nrole: Engineer\ndescription: Does the work.\n---\nDo it.\n');
    fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dev, 'work.md'), '---\nkind: step\nplace: git\nagent: implementer\n---\nwork it\n');
    attachWorkflowAt(ROOT, { factory: 'lv', workflow: 'dev' });
    const run = await runPlaced(
      startRun({ brief: 'queued', repo, factory: 'lv', workflowDir: dev, labels: { card: { work: 'store' }, edits: [] } }),
    );
    assert.deepEqual(run.labels, { work: 'store' });
  });
});

describe("a run freezes the skills its factory's list withholds at its start: a later write to the list leaves the run's record as it was", () => {
  test('a list that keeps an offered skill to the steps that name it is recorded sorted, and a list with no say records none', async () => {
    const repo = aRepo();
    for (const name of ['zeta', 'alpha']) {
      fs.mkdirSync(path.join(repo, '.claude', 'skills', name), { recursive: true });
      fs.writeFileSync(
        path.join(repo, '.claude', 'skills', name, 'SKILL.md'),
        `---\nname: ${name}\ndescription: Does ${name}.\n---\nDo it.\n`,
      );
    }
    addFactoryAt(ROOT, { name: 'sk', volumes: [`${repo}:rw`] });
    const team = scratch('wf-start-skills-off-');
    const dev = path.join(team, 'dev');
    fs.mkdirSync(dev);
    fs.mkdirSync(path.join(team, 'agents'));
    fs.writeFileSync(path.join(team, 'agents', 'implementer.md'), '---\nrole: Engineer\ndescription: Does the work.\n---\nDo it.\n');
    fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dev, 'work.md'), '---\nkind: step\nplace: git\nagent: implementer\n---\nwork it\n');
    attachWorkflowAt(ROOT, { factory: 'sk', workflow: 'dev' });
    const none = await runPlaced(startRun({ brief: 'none off', repo, factory: 'sk', workflowDir: dev }));
    assert.equal(none.skillsOff, undefined);
    putSkillUse(ROOT, 'sk', 'zeta', { gets: 'named' });
    putSkillUse(ROOT, 'sk', 'alpha', { gets: 'named' });
    const run = await runPlaced(startRun({ brief: 'two off', repo, factory: 'sk', workflowDir: dev }));
    assert.deepEqual(run.skillsOff, ['alpha', 'zeta']);
    dropSkillUse(ROOT, 'sk', 'zeta');
    dropSkillUse(ROOT, 'sk', 'alpha');
    assert.deepEqual(run.skillsOff, ['alpha', 'zeta'], 'the record read from the start keeps what the list said then');
  });
});

describe('a start whose step names a server its factory does not hold', () => {
  test('REFUSED before a run is written, though the repository declares it in a .mcp.json, with a way out for each; started once held', async () => {
    const repo = aRepo();
    fs.writeFileSync(path.join(repo, '.mcp.json'), JSON.stringify({ mcpServers: { docs: { command: 'docs-server' } } }));
    addFactoryAt(ROOT, { name: 'serverless', volumes: [`${repo}:rw`] });
    const team = scratch('wf-start-servers-');
    const dev = path.join(team, 'dev');
    fs.mkdirSync(dev);
    fs.mkdirSync(path.join(team, 'agents'));
    fs.writeFileSync(path.join(team, 'agents', 'implementer.md'), '---\nmcp: docs, wiki\n---\nDo it.\n');
    fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dev, 'work.md'), '---\nkind: step\nplace: git\nagent: implementer\n---\nwork it\n');
    attachWorkflowAt(ROOT, { factory: 'serverless', workflow: 'dev' });
    const server = { type: 'http', url: 'https://mcp.example.test' } as const;
    writeLibraryServers(ROOT, { wiki: server });
    const started = () => runPlaced(startRun({ brief: 'look', repo, factory: 'serverless', workflowDir: dev }));
    const err = (await started().then(
      () => assert.fail('started'),
      (thrown: unknown) => thrown,
    )) as { _tag: string; details: StatusDetails };
    assert.equal(err._tag, 'Invalid');
    assert.deepEqual(
      err.details.causes?.map(({ reason, field }) => [reason, field]),
      [
        ['FieldValueNotFound', 'steps[work].mcp'],
        ['FieldValueNotFound', 'steps[work].mcp'],
      ],
    );
    assert.deepEqual(
      err.details.remedies?.map((fix) => ('acts' in fix ? fix.acts.map(({ command }) => command) : [])),
      [[], ['library add']],
      'docs is recorded, wiki added from the library that holds it',
    );
    assert.equal(
      (fs.existsSync(RUNS_DIR) ? fs.readdirSync(RUNS_DIR) : []).some((id) => runText(ROOT, id)?.includes('serverless') === true),
      false,
      'no run is written',
    );
    writeFactoryServers(ROOT, 'serverless', { docs: server, wiki: server });
    assert.equal((await started()).factory, 'serverless');
  });
});

test("REFUSED before a run is written: a workflow of a repository that names a Secret; the same one starts from the store's own", async () => {
  const repo = aRepo();
  const named = (dir: string) => {
    const ref = '{ valueFrom: { secretKeyRef: { name: github, key: token } } }';
    fs.writeFileSync(path.join(dir, 'work.md'), `---\nkind: step\nplace: git\nenv: { TOKEN: ${ref} }\n---\nwork it\n`);
    return dir;
  };
  const start = (workflowDir: string) => runPlaced(startRun({ brief: 'name one', repo, workflowDir }));
  const count = () => fs.readdirSync(ROOT, { recursive: true }).length;
  const before = count();
  await assert.rejects(start(named(folder())), (e: { _tag?: string; details?: StatusDetails }) => {
    assert.deepEqual([e._tag, e.details?.causes?.map((c) => c.field)], ['Invalid', ['steps.work.env.TOKEN']]);
    return true;
  });
  assert.equal(count(), before);
  const kept = path.join(ROOT, 'workflows', 'kept');
  fs.cpSync(named(folder()), kept, { recursive: true });
  assert.ok((await start(kept)).id);
});
