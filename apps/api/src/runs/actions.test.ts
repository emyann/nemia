/**
 * The run's named actions on their endpoints of `objects`' `Api` (objects/runs.ts), each its body decoded and handed to the orchestrator's
 * typed entry: an action asked on its endpoint writes what the same entry writes asked as `nemia` parses it, and refuses as it refuses;
 * then what an endpoint ignores of its body, and the removals the board will not do.
 *
 * At shipped defaults: the api's own engine over the harness's scratch store (`root`), which this file seeds.
 */
import { root, SEATED } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { app } from '../app.ts';
import { COMMANDS, engine, parseArgv, RM, TokenDoor, tokenDoorAt, triesDir } from 'agent-orchestrator';
import { forgottenOf } from '../objects/forgotten.ts';
import { parseWorkflow } from 'agent-orchestrator/workflow';
import { runWith } from '../../test/builtin-place.ts';
import type { RunConditionWritten, RunDutyWritten, Status } from 'objects';
import {
  askNames,
  askText,
  askWhere,
  keepSteps,
  markerText,
  plantDuties,
  plantFactory,
  plantMarker,
  plantRun,
  RunId,
  runDoorAt,
  runText,
  taskJournalWritten,
} from 'agent-orchestrator/testing';

const T0 = Date.parse('2026-10-02T09:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');
/** A step's task that ran once on Codex and signed off with `closeout`. */
const signedOff = (taskId: string, closeout: object) =>
  taskJournalWritten(
    root,
    taskId,
    jsonl([
      { kind: 'filed', at: at(0), brief: 'Do it.', cwd: '/code/app', maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at: at(1), attempt: 1 },
      { kind: 'spawned', at: at(1), attempt: 1 },
      { kind: 'ended', at: at(9), attempt: 1, sessionId: `ae/${taskId}/1`, observed: 'done', reason: 'harness', closeout },
      { kind: 'settled', at: at(9), outcome: 'succeeded' },
    ]),
  );

const DONE = { outcome: 'done', summary: 'Done.', needs: null, artifacts: [] };
const AGAIN = { type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false };

/** A run's record, with what every run here shares. */
const runRecord = (id: string, workflow: object[], steps: object, more: object = {}) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Parse the --flag option',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      stepsFiles: keepSteps(root, workflow),
      steps,
      ...more,
    }),
  );

/** A run of `plan → implement`, started `--gate plan`, whose plan signed off: it waits at its gate. */
const gatedRun = (id: string) => {
  runRecord(
    id,
    [
      { name: 'plan', after: [], body: 'Plan it.' },
      { name: 'implement', after: ['plan'], body: 'Implement it.' },
    ],
    { plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` }, implement: { taskId: null } },
    { gates: ['plan'] },
  );
  signedOff(`${id}-plan`, DONE);
};

/** A run of `implement ⇄ review`, `rounds: 1`, whose review asked for another round: its loop is out of rounds. */
const loopingRun = (id: string) => {
  runRecord(
    id,
    [
      { name: 'implement', after: [], body: 'Implement it.', harness: 'codex' },
      {
        name: 'review',
        after: ['implement'],
        body: 'Review it.',
        harness: 'codex',
        loop: 'implement',
        rounds: 1,
        output: { file: 'review.json', schema: AGAIN },
      },
    ],
    {
      implement: { taskId: `${id}-implement-1`, branch: `wf/${id}/implement` },
      review: { taskId: `${id}-review-1`, branch: `wf/${id}/implement` },
    },
  );
  signedOff(`${id}-implement-1`, DONE);
  signedOff(`${id}-review-1`, { ...DONE, again: true });
};

/** What the board sends, through vite's proxy: JSON, same-origin, and Host rewritten to the api's. */
const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

const post = (url: string, body: unknown, headers: Record<string, string> = BOARD) =>
  app.request(url, { method: 'POST', headers, body: JSON.stringify(body) });

/** The entry of the table named `name`. */
const entry = (name: string) => COMMANDS.find((c) => c.name === name)!;

/**
 * What the entry `name` answers asked as `nemia` parses `argv`: its check passed, its parsed arguments decoded through its `input` as the
 * CLI decodes them, its handler's data.
 */
async function asTyped(name: string, argv: string[]) {
  const command = entry(name);
  const args = parseArgv(command.spec, argv);
  assert.ok(args, `nemia ${name} ${argv.join(' ')} is given enough`);
  assert.equal(command.check?.(args) ?? null, null, `nemia ${name} ${argv.join(' ')} passes its check`);
  const given = command.input === undefined ? args : (Schema.decodeUnknownSync(command.input)(args) as typeof args);
  return runWith(engine(process.env), command.handler(given));
}

/** Every file under a run's asks directory, waiting or consumed. */
const asked = (run: string) => {
  return askNames(root, run).sort();
};

/** Each ask the run holds, by its name: its words but when and who wrote it (`actorIn`). */
const written = (run: string) =>
  Object.fromEntries(
    askNames(root, run).map((name) => {
      const { at: _when, actor: _who, ...rest } = JSON.parse(askText(root, run, name) ?? '') as Record<string, unknown>;
      return [name, rest];
    }),
  );

/** Who each ask the run holds says wrote it: the caller over the api, none for a verb run in-process. */
const actorIn = (run: string) =>
  askNames(root, run).map((name) => (JSON.parse(askText(root, run, name) ?? '') as Record<string, unknown>).actor);

/** A removal on the board, as its run page sends it. */
const remove = (id: string) => app.request(`/api/namespaces/default/runs/${id}`, { method: 'DELETE', headers: BOARD, body: '{}' });

/** A git repository at `repo` with one commit on `main`; git with a fixed identity and no hook or signing, in it. */
function aGitRepo(repo: string) {
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args],
      { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(repo, 'README.md'), '# app\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  return git;
}

/** A try of one step, `implement`, signed off and handed off, on `repo`: with its clean worktree on its branch when `repo` is git's. */
function aGitTry(id: string, repo: string, git?: ReturnType<typeof aGitRepo>) {
  const worktree = path.join(root, 'worktrees', id, 'implement');
  if (git) git('worktree', 'add', '-q', '-b', `wf/${id}/implement`, worktree);
  signedOff(`${id}-implement`, DONE);
  runRecord(
    id,
    [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }],
    { implement: { taskId: `${id}-implement`, workspace: worktree, branch: `wf/${id}/implement`, handedOff: `${id}-implement` } },
    { repo, workspace: repo, baseRef: git ? git('rev-parse', 'HEAD') : 'abc123', workflowDir: path.join(triesDir(root), 'scribe') },
  );
  return worktree;
}

/** What `nemia delete runs/<id>` answers for one run, as the CLI asks the entry once for each run it is given. */
function rmTyped(id: string) {
  return runWith(engine(process.env), RM.handler({ runId: id }));
}

describe('an action on its endpoint answers what its `nemia` entry answers: the same file and words written, the same refusal, the same removal', () => {
  test('an approval on its route writes what `nemia approve` writes: the same try, file and words, and answers what the board reads', async () => {
    gatedRun('r-cli-gate');
    gatedRun('r-api-gate');
    const typed = await asTyped('approve', ['r-cli-gate', 'plan', '--message', 'Go.']);
    const res = await post('/api/namespaces/default/runs/r-api-gate/steps/plan/approve', { message: 'Go.' });
    assert.equal(res.status, 202);
    const answered = (await res.json()) as { try: number; at: string; message: string; file: string; loop: boolean; next: string };
    assert.deepEqual(Object.keys(answered).sort(), ['actor', 'at', 'caps', 'file', 'loop', 'message', 'next', 'step', 'try']);
    assert.equal(answered.try, typed.try);
    assert.deepEqual([answered.loop, answered.next], [typed.loop, typed.next], 'what `nemia approve` prints of what is filed next');
    assert.equal(answered.file, askWhere(root, 'r-api-gate', { of: 'gate', step: 'plan', n: 1 }));
    assert.equal(typed.file, askWhere(root, 'r-cli-gate', { of: 'gate', step: 'plan', n: 1 }));
    assert.deepEqual(asked('r-api-gate'), asked('r-cli-gate'));
    assert.deepEqual(written('r-api-gate'), written('r-cli-gate'));
    assert.deepEqual([actorIn('r-api-gate'), actorIn('r-cli-gate')], [[SEATED], [undefined]], 'the api records its caller');
  });
  test('a round, `POST …/steps/:step/retry` with `"round": true`, writes what `nemia retry --round` writes: the same step, round and file', async () => {
    loopingRun('r-cli-loop');
    loopingRun('r-api-loop');
    const typed = await asTyped('retry', ['r-cli-loop', '--round']);
    const res = await post('/api/namespaces/default/runs/r-api-loop/steps/review/retry', { mode: 'continue', round: true });
    assert.equal(res.status, 202);
    const answered = (await res.json()) as { step: string; round: number; file: string };
    assert.deepEqual(Object.keys(answered).sort(), ['file', 'round', 'step']);
    assert.deepEqual([answered.step, answered.round], [typed.step, typed.round]);
    assert.equal(answered.file, String(typed.file).replace('r-cli-loop', 'r-api-loop'));
    assert.deepEqual(asked('r-api-loop'), asked('r-cli-loop'));
    assert.deepEqual(written('r-api-loop'), written('r-cli-loop'));
    assert.deepEqual([actorIn('r-api-loop'), actorIn('r-cli-loop')], [[SEATED], [undefined]], 'the api records its caller');
  });
  test('an acceptance, `POST …/steps/:step/approve` of a loop out of rounds, writes what `nemia approve` of a loop writes: the same step, try, words and file', async () => {
    loopingRun('r-cli-enough');
    loopingRun('r-api-enough');
    const typed = await asTyped('approve', ['r-cli-enough', 'review', '--message', 'Good enough.']);
    const res = await post('/api/namespaces/default/runs/r-api-enough/steps/review/approve', { message: 'Good enough.' });
    assert.equal(res.status, 202);
    const answered = (await res.json()) as { step: string; try: number; message: string; file: string };
    assert.deepEqual([answered.step, answered.try, answered.message], [typed.step, typed.try, typed.message]);
    assert.equal(answered.file, String(typed.file).replace('r-cli-enough', 'r-api-enough'));
    assert.deepEqual(asked('r-api-enough'), asked('r-cli-enough'));
    assert.deepEqual(written('r-api-enough'), written('r-cli-enough'));
    assert.deepEqual([actorIn('r-api-enough'), actorIn('r-cli-enough')], [[SEATED], [undefined]], 'the api records its caller');
  });
  test('a merge, `POST …/refresh` with `"base": true`, writes what `nemia refresh --base` writes: the same step, target, base commit and file', async () => {
    const repo = fs.mkdtempSync(path.join(root, 'repo-'));
    const git = aGitRepo(repo);
    const base = git('rev-parse', 'HEAD');
    for (const id of ['r-cli-base', 'r-api-base', 'r-api-words']) {
      git('checkout', '-q', '-b', `wf/${id}/implement`, base);
      fs.writeFileSync(path.join(repo, 'README.md'), `# app, as ${id} has it\n`);
      git('commit', '-q', '-am', id);
    }
    git('checkout', '-q', 'main');
    fs.writeFileSync(path.join(repo, 'README.md'), '# app, as main has it\n');
    git('commit', '-q', '-am', 'main moved');
    for (const id of ['r-cli-base', 'r-api-base', 'r-api-words']) {
      loopingRun(id);
      signedOff(`${id}-review-1`, { ...DONE, again: false });
      const record = JSON.parse(runText(root, id) ?? '') as object;
      plantRun(root, id, JSON.stringify({ ...record, repo, workspace: repo, baseRef: base }));
    }
    const typed = await asTyped('refresh', ['r-cli-base', '--base']);
    const res = await post('/api/namespaces/default/runs/r-api-base/refresh', { base: true });
    assert.equal(res.status, 202, JSON.stringify(await res.clone().json()));
    const answered = (await res.json()) as Record<string, unknown>;
    for (const key of ['step', 'target', 'onto', 'sha', 'round']) assert.deepEqual(answered[key], typed[key], key);
    assert.equal(answered.file, String(typed.file).replace('r-cli-base', 'r-api-base'));
    assert.deepEqual([answered.target, answered.onto, answered.sha], ['implement', 'main', git('rev-parse', 'main')]);
    assert.deepEqual(asked('r-api-base'), asked('r-cli-base'));
    const heads = ['r-api-base', 'r-cli-base'].map((id) =>
      Object.values(written(id)).map(({ head, ...ask }) => ({ ask, own: head === git('rev-parse', `wf/${id}/implement`) })),
    );
    assert.deepEqual(heads[0], heads[1], 'the same words, each with the commit its own branch is at');
    assert.deepEqual(
      heads.flat().map((one) => one.own),
      [true, true],
    );
    assert.deepEqual([actorIn('r-api-base'), actorIn('r-cli-base')], [[SEATED], [undefined]], 'the api records its caller');
    const words = await post('/api/namespaces/default/runs/r-api-words/refresh', { base: true, message: 'The lint fails: fix it.' });
    assert.equal(words.status, 202, JSON.stringify(await words.clone().json()));
    const [ask] = Object.values(written('r-api-words'));
    assert.equal(ask?.message, 'The lint fails: fix it.', 'what the work is sent back for');
    assert.deepEqual(actorIn('r-api-words'), [SEATED]);
  });
  test('REFUSED on its route: a merge of a run whose result step closes no loop — a 409 naming `nemia retry`, as `nemia refresh --base` says it, and no ask', async () => {
    gatedRun('r-cli-noloop');
    gatedRun('r-api-noloop');
    const typed = await asTyped('refresh', ['r-cli-noloop', '--base']).then(
      () => assert.fail('nemia refresh --base is refused'),
      (err: { _tag?: string }) => err._tag,
    );
    const res = await post('/api/namespaces/default/runs/r-api-noloop/refresh', { base: true });
    assert.equal(res.status, 409);
    const said = ((await res.json()) as Status).reason;
    assert.equal(said, typed);
    assert.equal(said, 'Conflict');
    assert.deepEqual([asked('r-api-noloop'), asked('r-cli-noloop')], [[], []]);
  });
  test('a try removed on its route answers what `nemia delete runs` answers: removed, its worktree gone through its place, its branch kept, and what the engine forgot', async () => {
    const repo = fs.mkdtempSync(path.join(root, 'repo-'));
    const git = aGitRepo(repo);
    const cli = aGitTry('r-cli-rm', repo, git);
    const api = aGitTry('r-api-rm', repo, git);
    const typed = await rmTyped('r-cli-rm');
    const res = await remove('r-api-rm');
    assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
    const answered = (await res.json()) as Record<string, unknown>;
    assert.deepEqual(
      answered,
      JSON.parse(
        JSON.stringify({ id: typed.id, removed: typed.removed, engine: typed.engine, ...forgottenOf(typed.forgot) }).replaceAll(
          'r-cli-rm',
          'r-api-rm',
        ),
      ),
    );
    assert.equal(answered.removed, true);
    assert.ok(!fs.existsSync(cli) && !fs.existsSync(api), 'both worktrees are gone');
    assert.equal(
      git('branch', '--list', 'wf/r-*-rm/implement', '--format=%(refname:short)'),
      'wf/r-api-rm/implement\nwf/r-cli-rm/implement',
    );
    assert.ok(runText(root, 'r-api-rm') === undefined && runText(root, 'r-cli-rm') === undefined);
  });
  test("REFUSED at shipped defaults: a try whose repository its place cannot read — no git repository — is a 409 in `nemia delete runs`'s words, never removed as one with nothing left, and its record kept", async () => {
    const plain = fs.mkdtempSync(path.join(root, 'plain-'));
    aGitTry('r-cli-unread', plain);
    aGitTry('r-api-unread', plain);
    const typed = await rmTyped('r-cli-unread');
    const res = await remove('r-api-unread');
    assert.equal(res.status, 409);
    assert.equal(((await res.json()) as Status).reason, 'Conflict');
    assert.equal(typeof (typed.forgot as { refusal?: string }).refusal, 'string', 'the typed removal refuses the same try');
    assert.ok(runText(root, 'r-api-unread') !== undefined && runText(root, 'r-cli-unread') !== undefined);
  });
});

describe('what an action ignores of its body, and the removals the board will not do — each refusal its status and the facts it names, nothing written', () => {
  test('a lift on its route reads no body: what its route fixes lifts the hold, whatever the body says, and the hold file is gone', async () => {
    for (const [id, body] of [
      ['r-lift-off', JSON.stringify({ off: false, until: ['r-other'] })],
      ['r-lift-bare', 'not json'],
    ]) {
      gatedRun(id);
      plantMarker(root, id, 'hold', JSON.stringify({ at: at(0), until: ['r-other'] }));
      const res = await app.request(`/api/namespaces/default/runs/${id}/hold`, { method: 'DELETE', headers: BOARD, body });
      assert.equal(res.status, 200, `${id}: ${await res.clone().text()}`);
      assert.deepEqual(await res.json(), { id, lifted: true, hold: { at: at(0), until: ['r-other'] } });
      assert.equal(markerText(root, id, 'hold'), undefined, id);
    }
  });
  test('REFUSED: the retired paths `POST …/round`, `POST …/steps/:step/accept` and `POST …/merge` are served no more — 404, nothing written', async () => {
    loopingRun('r-retired');
    for (const [route, body] of [
      ['/api/runs/r-retired/round', {}],
      ['/api/runs/r-retired/steps/review/accept', { message: 'Good enough.' }],
      ['/api/runs/r-retired/merge', {}],
    ] as const)
      assert.equal((await post(route, body)).status, 404, route);
    assert.deepEqual(asked('r-retired'), [], 'nothing written');
  });
  test('REFUSED at shipped defaults: a run that is no try, removed on the board — a 409 naming `nemia delete runs`, and the record kept', async () => {
    gatedRun('r-no-try');
    const res = await remove('r-no-try');
    assert.equal(res.status, 409);
    assert.equal(((await res.json()) as Status).reason, 'Conflict');
    assert.ok(runText(root, 'r-no-try') !== undefined, 'the record is kept');
  });
  test('REFUSED at shipped defaults: a try whose worktree its place will not remove — held — is a 409 naming the worktree, how to let it go and `nemia delete runs`, and its record kept', async () => {
    const id = 'r-held-try';
    const repo = fs.mkdtempSync(path.join(root, 'repo-'));
    const git = aGitRepo(repo);
    const worktree = aGitTry(id, repo, git);
    git('worktree', 'lock', '--reason', 'a person holds it', worktree);
    const res = await remove(id);
    assert.equal(res.status, 409);
    assert.equal(((await res.json()) as Status).reason, 'Conflict');
    assert.ok(runText(root, id) !== undefined, 'the record is kept');
    assert.ok(fs.existsSync(worktree), 'and the worktree');
  });
});

describe('POST …/cancel stops a run as `nemia cancel` does, so a seat that started it from outside can stop it; a run the store has not is a 404', () => {
  test('a run waiting at its gate is cancelled, its plan answered, and a second cancel reads it written', async () => {
    gatedRun('r-cancel');
    const res = await post('/api/namespaces/default/runs/r-cancel/cancel', {});
    assert.equal(res.status, 200, await res.clone().text());
    const answer = (await res.json()) as { id: string; plan: { kind: string } };
    assert.deepEqual([answer.id, answer.plan.kind], ['r-cancel', 'cancel']);
    const again = (await (await post('/api/namespaces/default/runs/r-cancel/cancel', {})).json()) as { plan: { kind: string } };
    assert.equal(again.plan.kind, 'already-cancelled', 'cancelling again reads the cancellation the first one wrote');
  });
  test('REFUSED: a run the store has not is a 404, nothing written', async () => {
    const res = await post('/api/namespaces/default/runs/r-no-such/cancel', {});
    assert.equal(res.status, 404);
    assert.equal(runText(root, 'r-no-such') !== undefined, false);
  });
});

/** A run of `plan → triage → build | docs`, `triage` a condition of `routes: [build, docs]` whose route no follower has taken yet. */
const conditionRun = (id: string) => {
  runRecord(
    id,
    [
      { name: 'plan', after: [], body: 'Plan it.' },
      { name: 'triage', after: ['plan'], body: '', routes: ['build', 'docs'], route: { kind: 'judge' } },
      { name: 'build', after: ['triage'], body: 'Build it.', when: ['build'] },
      { name: 'docs', after: ['triage'], body: 'Write the docs.', when: ['docs'] },
    ],
    { plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` }, triage: { taskId: null }, build: { taskId: null }, docs: { taskId: null } },
  );
  signedOff(`${id}-plan`, DONE);
};

describe('POST …/steps/:step/route routes a condition as `nemia route` does, writing what the same entry writes; a route off its list, a step that is no condition and a run the store has not are refused, nothing written', () => {
  test('a condition routed by hand: the route written for its try, as the command line writes it', async () => {
    conditionRun('r-cli-route');
    conditionRun('r-api-route');
    const typed = await asTyped('route', ['r-cli-route', 'triage', 'docs']);
    const res = await post('/api/namespaces/default/runs/r-api-route/steps/triage/route', { route: 'docs' });
    assert.equal(res.status, 200, await res.clone().text());
    const answered = (await res.json()) as { step: string; try: number; route: string; at: string; file: string };
    assert.deepEqual(Object.keys(answered).sort(), ['at', 'file', 'route', 'step', 'try']);
    assert.deepEqual([answered.step, answered.try, answered.route], ['triage', typed.try, 'docs']);
    assert.deepEqual(asked('r-api-route'), asked('r-cli-route'));
    assert.deepEqual(written('r-api-route'), written('r-cli-route'));
  });
  test('REFUSED: a route not in the condition’s routes: is a 422, nothing written', async () => {
    conditionRun('r-route-off');
    const res = await post('/api/namespaces/default/runs/r-route-off/steps/triage/route', { route: 'nope' });
    assert.equal(res.status, 422);
    assert.deepEqual(asked('r-route-off'), []);
  });
  test('REFUSED: a step that is no condition is a 422, a run of another namespace and one the store has not a 404', async () => {
    conditionRun('r-route-plan');
    assert.equal((await post('/api/namespaces/default/runs/r-route-plan/steps/plan/route', { route: 'build' })).status, 422);
    assert.equal((await post('/api/namespaces/mill/runs/r-route-plan/steps/triage/route', { route: 'build' })).status, 404);
    assert.deepEqual(asked('r-route-plan'), []);
    assert.equal((await post('/api/namespaces/default/runs/r-no-such/steps/triage/route', { route: 'build' })).status, 404);
    assert.equal(askNames(root, 'r-no-such').length > 0, false);
  });
  test('REFUSED: a body with no route is a 400', async () => {
    conditionRun('r-route-none');
    assert.equal((await post('/api/namespaces/default/runs/r-route-none/steps/triage/route', {})).status, 400);
    assert.deepEqual(asked('r-route-none'), []);
  });
});

/** A run of `plan → ship`, `ship` judged by a check that waits on the condition `ci-green`, on its first try. */
const waitingRun = (id: string) => {
  runRecord(
    id,
    [
      { name: 'plan', after: [], body: 'Plan it.' },
      { name: 'ship', after: ['plan'], body: 'Ship it.', checks: [{ name: 'ci', condition: 'ci-green', after: [] }] },
    ],
    { plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` }, ship: { taskId: null } },
  );
  signedOff(`${id}-plan`, DONE);
};

const put = (url: string, body: unknown) => app.request(url, { method: 'PUT', headers: BOARD, body: JSON.stringify(body) });

describe('PUT …/steps/:step/conditions/:condition writes a condition a check of the step waits on, as `nemia condition` does; one the step does not wait on, another try and a run the store has not are refused, nothing written', () => {
  const url = (run: string, condition = 'ci-green') => `/api/namespaces/default/runs/${run}/steps/ship/conditions/${condition}`;

  test('a condition written for the try the step is on is kept, and answered as it stands', async () => {
    waitingRun('r-cond-ok');
    const res = await put(url('r-cond-ok'), { status: 'True', try: 1, message: 'green' });
    assert.equal(res.status, 200, await res.clone().text());
    const { condition } = (await res.json()) as { condition: { name: string; try: number; status: string; message: string } };
    assert.deepEqual([condition.name, condition.try, condition.status, condition.message], ['ci-green', 1, 'True', 'green']);
    assert.equal(asked('r-cond-ok').length, 1);
  });
  test('a thing to do the step asks is ticked by who calls, answered as `by`', async () => {
    const plan = parseWorkflow('plan', '---\nkind: step\nplace: git\noutput: plan.schema.json\n---\nPlan it.\n', () =>
      JSON.stringify({ type: 'object', properties: { asks: { 'x-shape': 'asks' } }, required: ['asks'], additionalProperties: false }),
    );
    runRecord(
      'r-cond-do',
      [{ ...plan, after: [] }],
      { plan: { taskId: 'r-cond-do-plan', branch: 'wf/r-cond-do/plan' } },
      { gates: ['plan'] },
    );
    signedOff('r-cond-do-plan', { ...DONE, asks: [{ kind: 'do', name: 'secret', what: 'Set the secret', why: 'the build reads it' }] });
    const res = await put('/api/namespaces/default/runs/r-cond-do/steps/plan/conditions/secret', { status: 'True', try: 1, message: '' });
    assert.equal(res.status, 200, await res.clone().text());
    const { condition } = (await res.json()) as RunConditionWritten;
    const { token: _token, ...caller } = SEATED;
    assert.deepEqual([condition.name, condition.status, condition.by], ['secret', 'True', caller]);
  });
  test('a reason, a subject and a link are kept and served with the condition, null where none was written, and a write without them clears them', async () => {
    waitingRun('r-cond-reason');
    type Said = { reason: string | null; subject: string | null; link: string | null };
    type Served = { condition: Said };
    const said = (c: Said | undefined) => [c?.reason, c?.subject, c?.link];
    const about = { subject: '#12', link: 'https://example.com/12' };
    const first = await put(url('r-cond-reason'), { status: 'Unknown', try: 1, message: 'position 3 of 5', reason: 'Queued', ...about });
    assert.equal(first.status, 200);
    assert.deepEqual(said(((await first.json()) as Served).condition), ['Queued', about.subject, about.link]);
    const read = async () => {
      const run = (await (await app.request('/api/namespaces/default/runs/r-cond-reason', { headers: BOARD })).json()) as {
        status: { steps: { name: string; check: { condition?: Said } | null }[] };
      };
      return said(run.status.steps.find((s) => s.name === 'ship')?.check?.condition);
    };
    assert.deepEqual(await read(), ['Queued', about.subject, about.link]);
    const second = await put(url('r-cond-reason'), { status: 'True', try: 1, message: 'merged' });
    assert.deepEqual(said(((await second.json()) as Served).condition), [null, null, null]);
    assert.deepEqual(await read(), [null, null, null]);
  });
  test('REFUSED: a reason of the wrong form is a 400 on payload.reason, nothing written', async () => {
    waitingRun('r-cond-badreason');
    for (const reason of ['queued', 'Queued!']) {
      const res = await put(url('r-cond-badreason'), { status: 'Unknown', try: 1, message: '', reason });
      assert.equal(res.status, 400);
      assert.equal(
        ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } })
          .details?.causes?.[0]?.field,
        'payload.reason',
      );
    }
    assert.deepEqual(asked('r-cond-badreason'), []);
  });
  test('REFUSED: a condition no check of the step waits on is a 422, nothing written', async () => {
    waitingRun('r-cond-undeclared');
    assert.equal((await put(url('r-cond-undeclared', 'other'), { status: 'True', try: 1, message: '' })).status, 422);
    assert.deepEqual(asked('r-cond-undeclared'), []);
  });
  test('REFUSED: a write for a try the step is not on is a 409, nothing written', async () => {
    waitingRun('r-cond-try');
    assert.equal((await put(url('r-cond-try'), { status: 'True', try: 2, message: '' })).status, 409);
    assert.deepEqual(asked('r-cond-try'), []);
  });
  test('REFUSED: a run the store has not is a 404', async () => {
    assert.equal((await put(url('r-cond-none'), { status: 'True', try: 1, message: '' })).status, 404);
  });
});

/** A run of `plan`, `lint` and `ship` as `waitingRun` has it, with `lint` and `ship` each on a task still running. */
const sessionsRun = (id: string) => {
  runRecord(
    id,
    [
      { name: 'plan', after: [], body: 'Plan it.' },
      { name: 'lint', after: ['plan'], body: 'Lint it.' },
      { name: 'ship', after: ['plan'], body: 'Ship it.', checks: [{ name: 'ci', condition: 'ci-green', after: [] }] },
    ],
    { plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` }, lint: { taskId: `${id}-lint` }, ship: { taskId: `${id}-ship` } },
  );
  signedOff(`${id}-plan`, DONE);
  for (const step of ['lint', 'ship'])
    taskJournalWritten(
      root,
      `${id}-${step}`,
      jsonl([
        { kind: 'filed', at: at(0), brief: 'Do it.', cwd: '/code/app', maxAttempts: 1, harness: 'codex' },
        { kind: 'starting', at: at(1), attempt: 1 },
        { kind: 'spawned', at: at(1), attempt: 1 },
      ]),
    );
};

/** The headers of a session of `step` in `run`, its token minted for the task filed for it. */
const sessionOf = (run: string, step: string) => ({
  ...BOARD,
  authorization: `Bearer ${Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent: 'implementer',
        holds: 'agent',
        factory: 'default',
        run,
        workflow: null,
        step,
        attempt: 1,
        task: `${run}-${step}`,
      });
    }).pipe(Effect.provide(tokenDoorAt(root))),
  )}`,
});

describe('PUT …/runs/:name/conditions/:condition answers a duty of the run: its program or a person does, and nobody else', () => {
  const url = (run: string, duty = 'database') => `/api/namespaces/mill/runs/${run}/conditions/${duty}`;
  const body = (tried = 1) => JSON.stringify({ status: 'True', try: tried, message: 'ready' });

  const dutied = async (id: string, isAsked = true) => {
    const tree = path.join(root, 'factories', 'mill', 'tree');
    fs.mkdirSync(tree, { recursive: true });
    const duties = [{ condition: 'database', phase: 'setup', optional: false }];
    const programs = {
      preview: { run: 'node preview.ts', writes: ['database'], duties },
      other: { run: 'node other.ts', writes: ['lit'] },
    };
    fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: [], hires: {}, programs }));
    plantFactory(root, 'mill', JSON.stringify({ volumes: [], template: { source: root, version: '1.0.0', params: {} } }));
    runRecord(id, [{ name: 'plan', after: [], body: 'Plan it.' }], { plan: { taskId: `${id}-plan` } }, { factory: 'mill' });
    plantDuties(root, id, [{ name: 'database', phase: 'setup', program: 'preview' }]);
    if (isAsked) await runDoorAt(root, (door) => door.duties.ask(RunId.read(id), 'setup', null));
  };
  const tokenOf = (agent: string, step?: { readonly run: string }) => {
    const task = step === undefined ? `program-mill-${agent}` : `${step.run}-plan`;
    taskJournalWritten(
      root,
      task,
      jsonl([
        { kind: 'filed', at: at(0), brief: 'work', cwd: '/code/app', maxAttempts: 1, harness: 'command' },
        { kind: 'starting', at: at(1), attempt: 1 },
        { kind: 'spawned', at: at(1), attempt: 1 },
      ]),
    );
    const held =
      step === undefined
        ? ({ holds: 'program', run: null, step: null } as const)
        : ({ holds: 'agent', run: step.run, step: 'plan' } as const);
    const token = Effect.runSync(
      Effect.flatMap(TokenDoor, (door) => door.tokens.mint({ agent, factory: 'mill', workflow: null, attempt: 1, task, ...held })).pipe(
        Effect.provide(tokenDoorAt(root)),
      ),
    );
    return { ...BOARD, authorization: `Bearer ${token}` };
  };
  const answer = (address: string, headers: Record<string, string>, tried?: number) =>
    app.request(address, { method: 'PUT', headers, body: body(tried) });
  const markOf = async (id: string) => (await runDoorAt(root, (door) => door.duties.of(RunId.read(id)))).map((duty) => duty.mark);

  test('the program that declares it answers it, and a person does', async () => {
    for (const [id, headers] of [
      ['r-duty-program', tokenOf('preview')],
      ['r-duty-person', BOARD],
    ] as const) {
      await dutied(id);
      const res = await answer(url(id), headers);
      assert.equal(res.status, 200, await res.clone().text());
      const { duty } = (await res.json()) as RunDutyWritten;
      assert.deepEqual(duty, { name: 'database', phase: 'setup', try: 1, state: 'done', reason: null });
      assert.deepEqual(await markOf(id), ['done']);
    }
  });

  test('REFUSED: a step session of the run and another program of its factory are a 403, nothing written', async () => {
    await dutied('r-duty-others');
    for (const headers of [tokenOf('other'), tokenOf('planner', { run: 'r-duty-others' })])
      assert.equal((await answer(url('r-duty-others'), headers)).status, 403);
    assert.deepEqual(await markOf('r-duty-others'), ['asked']);
  });

  test('REFUSED: a duty the run has not is a 422, one nobody asked yet and another asking of it a 409, a run not there a 404', async () => {
    await dutied('r-duty-asked');
    await dutied('r-duty-idle', false);
    assert.equal((await answer(url('r-duty-asked', 'furnace'), BOARD)).status, 422);
    assert.equal((await answer(url('r-duty-asked'), BOARD, 2)).status, 409);
    assert.equal((await answer(url('r-duty-idle'), BOARD)).status, 409);
    assert.equal((await answer(url('r-duty-none'), BOARD)).status, 404);
  });
});

describe('PUT …/conditions/:condition judged by the session that presents it: the step’s own is refused, another step’s writes', () => {
  const url = (run: string) => `/api/namespaces/default/runs/${run}/steps/ship/conditions/ci-green`;
  const body = JSON.stringify({ status: 'True', try: 1, message: '' });

  test('REFUSED: the step’s own session is a 403 OwnStep, nothing written', async () => {
    sessionsRun('r-cond-own');
    const res = await app.request(url('r-cond-own'), { method: 'PUT', headers: sessionOf('r-cond-own', 'ship'), body });
    assert.equal(res.status, 403);
    assert.equal(
      ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.reason,
      'OwnStep',
    );
    assert.deepEqual(asked('r-cond-own'), []);
  });
  test('a program of the factory, whose token is no run’s, writes it', async () => {
    sessionsRun('r-cond-program');
    taskJournalWritten(
      root,
      'program-mill-ci-writer',
      jsonl([
        { kind: 'filed', at: at(0), brief: 'program', cwd: '/code/app', maxAttempts: 1, harness: 'command' },
        { kind: 'starting', at: at(1), attempt: 1 },
        { kind: 'spawned', at: at(1), attempt: 1 },
      ]),
    );
    const token = Effect.runSync(
      Effect.gen(function* () {
        return yield* (yield* TokenDoor).tokens.mint({
          agent: 'ci-writer',
          holds: 'agent',
          factory: 'default',
          run: null,
          workflow: null,
          step: null,
          attempt: 1,
          task: 'program-mill-ci-writer',
        });
      }).pipe(Effect.provide(tokenDoorAt(root))),
    );
    const res = await app.request(url('r-cond-program'), { method: 'PUT', headers: { ...BOARD, authorization: `Bearer ${token}` }, body });
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal(asked('r-cond-program').length, 1);
  });
  test('REFUSED: a program the factory no longer declares writes no condition, a 403 unwritten, nothing written', async () => {
    sessionsRun('r-cond-unwritten');
    taskJournalWritten(
      root,
      'program-mill-gone',
      jsonl([
        { kind: 'filed', at: at(0), brief: 'program', cwd: '/code/app', maxAttempts: 1, harness: 'command' },
        { kind: 'starting', at: at(1), attempt: 1 },
        { kind: 'spawned', at: at(1), attempt: 1 },
      ]),
    );
    const token = Effect.runSync(
      Effect.gen(function* () {
        return yield* (yield* TokenDoor).tokens.mint({
          agent: 'gone',
          holds: 'program',
          factory: 'default',
          run: null,
          workflow: null,
          step: null,
          attempt: 1,
          task: 'program-mill-gone',
        });
      }).pipe(Effect.provide(tokenDoorAt(root))),
    );
    const res = await app.request(url('r-cond-unwritten'), {
      method: 'PUT',
      headers: { ...BOARD, authorization: `Bearer ${token}` },
      body,
    });
    assert.equal(res.status, 403);
    assert.equal(
      ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.reason,
      'Unwritten',
    );
    assert.deepEqual(asked('r-cond-unwritten'), []);
  });
  test('another step’s session writes it', async () => {
    sessionsRun('r-cond-other');
    const res = await app.request(url('r-cond-other'), { method: 'PUT', headers: sessionOf('r-cond-other', 'lint'), body });
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal(asked('r-cond-other').length, 1);
  });
});
