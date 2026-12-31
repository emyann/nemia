/**
 * A template's round trip, told as one person's story on the stage (`story.ts`) over a scratch store: the tests' team exported into a
 * folder that passes its check, a setting declared, `nemia template lint` saying it passes with its digest, `pack` and `unpack` giving
 * the folder back byte for byte with its modes under one digest, `nemia factory add --template` of the archive with `--set` filing only the
 * factory's file and trusting its repository, the controller rendering the base read-only and seeding the tree once, a bare workflow
 * name started and a due schedule both running the tree's workflow as the person changed it, and a new version packed onto the same
 * archive said as drift and previewed by `nemia factory upgrade --dry-run`.
 *
 * What export, pack, unpack and lint write and refuse beyond the trip is `src/template/template.store.test.ts`; what apply refuses
 * and what the controller says of a template moved, `src/factory/applied/applied.verb.test.ts`; what a render writes and refuses,
 * `src/factory/applied/render.test.ts`; the system's own tar, `template-tar.boundary.test.ts`. Its store is its own at `ROOT`, given as
 * `ENV`, and `CLAUDE_CONFIG_DIR` is set before any test runs.
 */
import { runRecord, stepsOfRecord } from '../testing.ts';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Clock, Effect } from 'effect';
import { parse, stringify } from 'yaml';
import { setKey } from './step-key.ts';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { teamCopy } from './team.ts';
import { templated as programsAt, seededClock } from './templated.ts';
import { secretFiles } from '../src/secret/secret.store.ts';
import { checkedTree, packageSkillNames } from '../src/template/template.store.ts';
import { dropRecord, factoryText, plantKey, readFactoriesAt, readFactoryAt, recordRevision, recordText } from '../testing.ts';
import { appliedDir, treeDir } from '../src/factory/applied/applied.store.ts';
import { readStatus } from '../testing.ts';
import { appliedKey } from '../src/factory/door/index.ts';
import { reconcileOnce } from '../src/factory/applied/applied.verb.ts';
import { startDue } from '../src/factory/schedule/schedule.verb.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { TemplateDoor } from '../src/template/door/templates.store.ts';
import { TemplateSource } from '../src/template/door/templates.model.ts';
import { factoryTyped } from './factory-typed.ts';
import type { StartedAnswer } from './typed.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';
import { volumeBase } from '../src/factory/volume/volume.ts';

const ROOT = scratch('wf-template-trip-');
const CONFIG = scratch('wf-template-trip-harness-');
process.env.CLAUDE_CONFIG_DIR = CONFIG;
const FACTORIES = path.join(ROOT, 'factories');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const { exportTemplate, reconciled, reconciledAt } = programsAt(ROOT);
/** The time the controller's passes here are seeded at: the time each condition of the factory last moved. */
const AT = '2026-11-01T09:00:00.000Z';
const stage = staged({ runWith, main: factoryTyped, engineOf, env: ENV });

/** The document `file` of `dir`, its spec changed by `change`. */
function edit(dir: string, file: string, change: (spec: Record<string, any>) => void) {
  const doc = parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  change(doc.spec);
  fs.writeFileSync(path.join(dir, file), stringify(doc, { lineWidth: 0 }));
}

/** The files under `dir`, each with its mode and its bytes in hex, by path from it. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function filesOf(dir: string, under = ''): Array<[string, number, string]> {
  return fs
    .readdirSync(path.join(dir, under), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const file = under ? `${under}/${entry.name}` : entry.name;
      const at = path.join(dir, file);
      if (entry.isDirectory()) return filesOf(dir, file) satisfies Array<[string, number, string]>;
      return [[file, fs.statSync(at).mode & 0o777, fs.readFileSync(at).toString('hex')]] satisfies Array<[string, number, string]>;
    });
}

/** What `argv` printed, as `nemia` prints it, line by line. */
async function printedBy(t: TestContext, ...argv: string[]) {
  const printed: string[] = [];
  const log = vi.spyOn(console, 'log');
  try {
    await stage.main(argv);
  } finally {
    printed.push(...log.mock.calls.flatMap((words) => [words.join(' ')]));
    log.mockRestore();
  }
  return printed.flatMap((p) => p.split('\n'));
}

/** The folders the harness file of the factory `trip` says are trusted. */
const trusted = () => {
  const file = path.join(ROOT, 'factories', 'trip', 'harness', 'claude', '.claude.json');
  if (!fs.existsSync(file)) return [] satisfies string[];
  const { projects } = JSON.parse(fs.readFileSync(file, 'utf8')) as { projects: Record<string, { hasTrustDialogAccepted?: boolean }> };
  return Object.keys(projects).filter((key) => projects[key].hasTrustDialogAccepted === true) satisfies string[];
};

/** The template at `source`, a folder or an archive, read through the Template door. */
const readTemplate = (source: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TemplateDoor).templates.read(TemplateSource.read(path.resolve(source)));
    }).pipe(Effect.provideService(StoreRoot, ROOT)),
  );

/** The factory `name`, read as the controller reads it. */
const factory = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

const REVIEW = 'workflows/dev/review.md';

describe("a template's round trip: the team exported, checked, packed, unpacked, applied with --set, rendered, started and diffed", () => {
  let repo!: string;
  let dir!: string;
  let archive!: string;
  let parent!: string;
  beforeAll(() => {
    const t = teardowns();
    repo = scratch('wf-template-trip-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    dir = path.join(scratch('wf-template-trip-out-'), 'team');
    archive = path.join(scratch('wf-template-trip-pack-'), 'team.tgz');
    parent = scratch('wf-template-trip-unpack-');
    return t.end;
  });
  const s = story(test);
  const checked = (source: string) => checkedTree(readTemplate(source), packageSkillNames()).problems;
  s.test("the tests' team exports into a folder that passes its check, each part said with where it came from", () => {
    stage.place().world.repository(repo, {});
    stage.place().world.commit(repo, 'base');
    const reviewer = path.join(repo, 'workflows', 'agents', 'reviewer.md');
    fs.writeFileSync(reviewer, fs.readFileSync(reviewer, 'utf8').replace('skills: review-a-change,', 'skills: grilling, review-a-change,'));
    fs.writeFileSync(path.join(repo, 'workflows', 'skills', 'review-a-change', 'look.sh'), '#!/bin/sh\n', { mode: 0o755 });
    const { from } = exportTemplate({ dir, from: repo });
    assert.deepEqual(checked(dir), []);
    const said = new Map(from.map(({ part, from: at }) => [part, at]));
    assert.equal(said.get('workflows/dev/'), path.join(repo, 'workflows', 'dev'));
    assert.equal(said.get('agents/reviewer/'), reviewer);
    assert.equal(said.get('skills/review-a-change/'), path.join(repo, 'workflows', 'skills', 'review-a-change'));
    assert.equal(said.get('nemia.yaml hires dev/review: reviewer'), `${path.join(repo, 'workflows', 'dev', 'review.md')}, its agent: line`);
    assert.match(said.get('skills/grilling/') ?? '', /left out: a builtin skill of Nemia/);
    assert.equal(fs.existsSync(path.join(dir, 'skills', 'grilling')), false, 'a builtin skill is not carried');
    assert.deepEqual(parse(fs.readFileSync(path.join(dir, 'nemia.yaml'), 'utf8')).spec, {
      version: '0.1.0',
      hires: {
        'dev/implement': 'implementer',
        'dev/review': 'reviewer',
        'dev/ship': 'shipper',
        'triage/build-backend': 'implementer',
        'triage/build-web': 'implementer',
        'triage/notes': 'implementer',
        'triage/plan': 'reviewer',
      },
    });
    const agent = parse(fs.readFileSync(path.join(dir, 'agents/reviewer/agent.yaml'), 'utf8')).spec;
    assert.deepEqual(agent.claude, {
      model: 'opus',
      effort: 'high',
      context: '200k',
      fence: {
        permissionMode: 'dontAsk',
        tools: ['Read', 'Grep', 'Glob', 'Bash', 'Skill'],
        allowedTools: ['Bash(git diff:*)', 'Bash(git log:*)', 'Bash(git show:*)', 'Bash(git status)'],
      },
    });
    assert.deepEqual(agent.output, { path: 'agents/reviewer/output.schema.json' });
    assert.equal(
      fs.readFileSync(path.join(dir, 'agents/reviewer/output.schema.json'), 'utf8'),
      fs.readFileSync(path.join(repo, 'workflows/agents/review.schema.json'), 'utf8'),
    );
  });
  s.test('a setting given its place, nemia template lint says the folder passes, with the digest of its content', async (t) => {
    edit(dir, 'nemia.yaml', (spec) => {
      spec.settings = {
        budget: { type: 'number', description: 'dollars for a review' },
        model: { type: 'string', description: 'the reviewer model', default: 'opus' },
      };
    });
    setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', '{ budget: { type: number, description: dollars for a review } }');
    setKey(dir, 'workflows/dev/review.md', 'check', 'go ${{ settings.budget }}');
    setKey(dir, 'workflows/dev/review.md', 'budget', '7');
    edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
      spec.claude.model = '${{ settings.model }}';
    });
    const printed = await printedBy(t, 'template', 'lint', dir);
    assert.deepEqual(printed, [`${dir} passes`, `digest of the content: ${readTemplate(dir).digest}`]);
    assert.match(printed[1], /^digest of the content: sha256:[0-9a-f]{64}$/);
  });
  s.test('pack and unpack give the folder back byte for byte with its modes, one digest for all three', async (t) => {
    const digest = `digest of the content: ${readTemplate(dir).digest}`;
    const team = path.join(parent, 'team');
    assert.deepEqual(await printedBy(t, 'template', 'pack', dir, '--out', archive), [`written: ${archive}`, digest]);
    assert.deepEqual(await printedBy(t, 'template', 'unpack', archive, parent), [
      `written: ${team}`,
      digest,
      `lint it: nemia template lint ${team}`,
    ]);
    assert.deepEqual(fs.readdirSync(parent), ['team'], 'no staged folder is left beside it');
    assert.deepEqual(fs.readdirSync(path.dirname(archive)), ['team.tgz'], 'no staged file is left beside it');
    assert.deepEqual(filesOf(team), filesOf(dir));
    assert.ok(filesOf(dir).some(([file, mode]) => file === 'skills/review-a-change/look.sh' && mode === 0o755));
    assert.deepEqual([checked(archive), checked(team)], [[], []]);
    assert.deepEqual([readTemplate(archive).digest, readTemplate(team).digest], [readTemplate(dir).digest, readTemplate(dir).digest]);
    const again = path.join(path.dirname(archive), 'again.tgz');
    await printedBy(t, 'template', 'pack', dir, '--out', again);
    assert.deepEqual(fs.readFileSync(again), fs.readFileSync(archive), 'the same folder packs to the same bytes');
    fs.rmSync(again);
  });
  s.test("apply of the archive with --set files only the factory's record, and trusts the repository it names", async () => {
    const { secrets } = secretFiles(ROOT);
    secrets.set('trip', 'left', 'token', 'old', '2026-12-31T00:00:00.000Z');
    const made = (await stage.main(['factory', 'add', 'trip', '--template', archive, '--volume', `${repo}:rw`, '--set', 'budget=7'])) as {
      trusts: ReadonlyArray<{ place: string; wrote?: boolean }>;
    };
    assert.deepEqual(secrets.keys('trip'), [], 'a Secret a factory removed under that name left is not handed on');
    assert.deepEqual(
      (fs.existsSync(FACTORIES) ? (fs.readdirSync(FACTORIES, { recursive: true }) as string[]) : []).filter((f) => f.startsWith('trip')),
      ['trip', 'trip/harness', 'trip/skills.json', 'trip/harness/claude', 'trip/harness/claude/.claude.json'],
      "no file but the harness folder the trust is kept in, a record and the factory's list of skills",
    );
    assert.deepEqual(JSON.parse(factoryText(ROOT, 'trip') ?? '{}'), {
      volumes: [{ path: repo, readOnly: false, name: volumeBase(repo) }],
      template: { source: archive, version: '0.1.0' },
      settings: { budget: 7, model: 'opus' },
      generation: 1,
    });
    assert.deepEqual(readFactoryAt(ROOT, 'trip').workflows, [], 'a tree not rendered yet offers nothing');
    assert.deepEqual(
      (readFactoriesAt(ROOT).find((f) => f.name === 'trip') as { status?: unknown }).status,
      { applied: null, conditions: [] },
      'none is applied before the controller renders it',
    );
    await assert.rejects(
      stage.main(['factory', 'add', 'trip', '--template', archive, '--volume', `${repo}:rw`, '--set', 'budget=7']),
      (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) =>
        err._tag === 'AlreadyExists' && err.exitCode === 2 && isDeepStrictEqual(err.details, { kind: 'Factory', name: 'trip' }),
    );
    assert.deepEqual(trusted(), [repo]);
    assert.ok(
      made.trusts.some((one) => one.place === repo && one.wrote === true),
      JSON.stringify(made.trusts),
    );
  });
  s.test('the controller renders the base read-only and seeds the tree once; the tree, once seeded, is the person’s', async () => {
    const at = AT;
    const status = await reconciledAt(factory('trip'), at);
    assert.deepEqual(status.conditions, [
      {
        type: 'Applied',
        status: 'True',
        reason: 'Rendered',
        message: `The base holds ${archive} at 0.1.0; the tree is yours to change.`,
        lastTransitionTime: at,
      },
      {
        type: 'ConflictsPending',
        status: 'False',
        reason: 'NoUpgrade',
        message: 'No upgrade is under way, so no change waits to be merged.',
        lastTransitionTime: at,
      },
    ]);
    assert.equal(status.version, '0.1.0');
    assert.match(status.digest ?? '', /^sha256:[0-9a-f]{64}$/);
    assert.deepEqual(readStatus(ROOT, 'trip'), status);
    const review = path.join(treeDir(ROOT, 'trip'), REVIEW);
    assert.match(fs.readFileSync(review, 'utf8'), /^budget: 7$/m);
    assert.match(fs.readFileSync(path.join(treeDir(ROOT, 'trip'), 'workflows/agents/reviewer.md'), 'utf8'), /^model: opus$/m);
    const script = path.join(treeDir(ROOT, 'trip'), 'workflows/skills/review-a-change/look.sh');
    assert.equal(fs.statSync(script).mode & 0o111, 0o111, 'a copied file keeps the mode the archive holds');
    assert.equal(fs.statSync(path.join(appliedDir(ROOT, 'trip'), REVIEW)).mode & 0o222, 0, 'the base is read-only');
    assert.throws(
      () => fs.writeFileSync(path.join(appliedDir(ROOT, 'trip'), 'factory.json'), '{}'),
      (err: NodeJS.ErrnoException) => err.code === 'EACCES',
    );
    assert.deepEqual(readFactoryAt(ROOT, 'trip').workflows, ['dev', 'instructions-review', 'stats-review', 'triage']);
    fs.writeFileSync(review, fs.readFileSync(review, 'utf8').replace('budget: 7', 'budget: 9'));
    const written = recordRevision(ROOT, appliedKey('trip'));
    assert.deepEqual(await reconciled(factory('trip')), status, 'a second pass reads the archive to the same base');
    assert.match(fs.readFileSync(review, 'utf8'), /^budget: 9$/m, "the tree, once seeded, is the person's");
    assert.equal(recordRevision(ROOT, appliedKey('trip')), written, 'a status that did not change is not written');
  });
  s.test('a restart reads it all again off the disk, a status it cannot read written again, a tree removed seeded again', async () => {
    const status = readStatus(ROOT, 'trip')!;
    const tree = path.join(treeDir(ROOT, 'trip'), REVIEW);
    const kept = fs.readFileSync(tree, 'utf8');
    dropRecord(ROOT, appliedKey('trip'));
    fs.rmSync(treeDir(ROOT, 'trip'), { recursive: true });
    await Effect.runPromise(
      reconcileOnce().pipe(Effect.provideService(StoreRoot, ROOT), Effect.provideService(Clock.Clock, seededClock(Date.parse(AT)))),
    );
    assert.deepEqual(readStatus(ROOT, 'trip'), status);
    assert.match(fs.readFileSync(tree, 'utf8'), /^budget: 7$/m, 'a tree removed is seeded again from the base');
    const onDisk = JSON.parse(recordText(ROOT, appliedKey('trip')) ?? '{}');
    const [applied, conflicts] = status.conditions;
    plantKey(ROOT, appliedKey('trip'), JSON.stringify({ ...onDisk, conditions: [{ ...applied, reason: 'Mystery' }, conflicts] }));
    assert.equal(readStatus(ROOT, 'trip'), undefined, 'a condition word outside FactoryConditionReason reads as no status');
    assert.deepEqual(await reconciledAt(factory('trip'), AT), status, 'and the next pass writes it again');
    fs.writeFileSync(tree, kept);
  });
  s.test("a bare workflow name started is the tree's, and the run is told the tree's step as the person changed it", async () => {
    const started = (await stage.main(['start', 'Cache the views', '--factory', 'trip', '--workflows', 'dev'])) as StartedAnswer;
    const run = runRecord(ROOT, started.id);
    assert.equal(run.workflowDir, path.join(treeDir(ROOT, 'trip'), 'workflows', 'dev'));
    assert.equal(stepsOfRecord(ROOT, run.id).find((step) => step.name === 'review')?.budget, 9);
    assert.equal(run.factory, 'trip');
  });
  s.test("a due schedule starts the tree's workflow, as a person's start does, never the repository's", async (t) => {
    await printedBy(t, 'factory', 'schedule', 'trip', 'dev', '--cron', '* * * * *', '--brief', 'Cache the views');
    const started = await stage.runWith(stage.board().e, startDue([], Date.parse('2100-01-01T00:00:00Z')));
    assert.ok(started && 'run' in started, `the due schedule started a run: ${JSON.stringify(started)}`);
    const run = runRecord(ROOT, started.run);
    assert.equal(run.workflowDir, path.join(treeDir(ROOT, 'trip'), 'workflows', 'dev'));
    assert.equal(stepsOfRecord(ROOT, run.id).find((step) => step.name === 'review')?.budget, 9);
  });
  s.test('a new version packed onto the archive is drift, left as it is, and nemia factory upgrade --dry-run previews it', async (t) => {
    const before = readStatus(ROOT, 'trip')!;
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    fs.rmSync(archive);
    await printedBy(t, 'template', 'pack', dir, '--out', archive);
    const status = await reconciled(factory('trip'));
    const { message, lastTransitionTime: _driftedAt, ...drifted } = status.conditions[0];
    assert.deepEqual(drifted, { type: 'Applied', status: 'False', reason: 'VersionDrift' });
    assert.ok(message.includes('nemia factory upgrade trip --to 0.2.0 --dry-run'), message);
    assert.equal(status.digest, before.digest);
    assert.doesNotMatch(fs.readFileSync(path.join(treeDir(ROOT, 'trip'), REVIEW), 'utf8'), /^rounds: 5$/m);
    const plan = (await stage.main(['factory', 'upgrade', 'trip', '--to', '0.2.0', '--dry-run'])) as {
      from: string;
      to: string;
      merge: { merged: ReadonlyArray<{ at: string; from: string }>; conflicts: readonly unknown[] };
    };
    assert.deepEqual([plan.from, plan.to], ['0.1.0', '0.2.0']);
    assert.ok(
      plan.merge.merged.some((m) => m.at === REVIEW && m.from === 'both'),
      JSON.stringify(plan.merge.merged),
    );
    assert.deepEqual(plan.merge.conflicts, []);
    assert.deepEqual(readStatus(ROOT, 'trip'), status, 'the plan writes nothing');
    const board = stage.board();
    assert.deepEqual([board.filings, board.stopped], [[], []], 'no command of the trip filed on the engine');
  });
});
