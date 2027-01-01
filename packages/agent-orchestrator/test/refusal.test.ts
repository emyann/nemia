/**
 * The orchestrator's refusals (`src/refusal/refusal.ts`): `NotFound`, `AlreadyExists`, `Conflict`, `Invalid` and
 * `Forbidden`, each an `Error` with its words and `exitCode` 2, tagged so an Effect picks it out by kind, and
 * `isRefusal`, which tells one from any other error. What loads them is held
 * too: `agent-orchestrator/run` and `agent-orchestrator/workflow`, which the api loads, take `effect/Data`
 * and never the `effect` barrel, pinned by the modules a fresh `node` loads for each; and no file under `src` sets `exitCode: 2` on an
 * object of its own, so a refusal is thrown as one of the classes.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { AlreadyExists, Conflict, Forbidden, Invalid, NotFound, isRefusal } from '../src/refusal/refusal.ts';
import { maxRuns } from '../src/config/config.store.ts';
import { unhold } from '../src/wait/wait.verb.ts';
import { storeGiven } from './config-given.ts';
import { WorkflowError } from '../src/workflow.ts';

const ROOT = scratch('wf-refusal-store-');

const PKG = path.join(import.meta.dirname, '..');

/** Each refusal, by its row: what it is thrown as, and the exit code it carries — 2 for every kind. */
const KINDS = [
  ['NotFound', () => new NotFound({ message: 'the NotFound words' }), 'NotFound'],
  [
    'AlreadyExists',
    () => new AlreadyExists({ message: 'the AlreadyExists words', details: { kind: 'Factory', name: 'dev' } }),
    'AlreadyExists',
  ],
  ['Conflict', () => new Conflict({ message: 'the Conflict words' }), 'Conflict'],
  ['Forbidden', () => new Forbidden({ message: 'the Forbidden words', details: { causes: [{ reason: 'OwnerCredential' }] } }), 'Forbidden'],
  ['Invalid', () => new Invalid({ message: 'the Invalid words' }), 'Invalid'],
  ["a workflow's refusal is Invalid", () => new WorkflowError([{ reason: 'FieldValueInvalid', message: 'a step is wrong' }]), 'Invalid'],
  [
    'a Conflict with the steps that hold what is asked of',
    () => new Conflict({ message: 'held', details: { users: ['dev/review'] } }),
    'Conflict',
  ],
] as const;

describe('each refusal is an Error of its kind with its words and exit code 2, an Effect catches it by its tag, and isRefusal takes it', () => {
  for (const [row, made, tag] of KINDS)
    test(row, async () => {
      const err = made();
      assert.ok(err instanceof Error);
      assert.ok(err.message.length > 0);
      assert.equal(err._tag, tag);
      assert.equal(err.exitCode, 2);
      assert.equal(isRefusal(err), true);
      if (tag === 'Invalid') assert.ok(err instanceof Invalid, 'a subclass of a kind is that kind');
      assert.equal(await Effect.runPromise(Effect.flip(Effect.fail(err))), err, 'an Effect fails with the refusal itself');
      const caught = await Effect.runPromise(
        Effect.fail(err).pipe(
          Effect.catchTag(tag, (e) => Effect.succeed(`${e._tag} ${e.exitCode}`)),
          Effect.catch(() => Effect.succeed('caught by no tag')),
        ),
      );
      assert.equal(caught, `${tag} 2`);
    });
  test('a Conflict carries the steps that hold what is asked of, when that is why, and none otherwise', () => {
    assert.deepEqual(new Conflict({ message: 'held', details: { users: ['dev/review'] } }).details?.users, ['dev/review']);
    const bare = new Conflict({ message: 'the step is still running.' });
    assert.equal(bare.details, undefined);
    assert.equal(Object.hasOwn(bare, 'details'), false, 'no key for none, so its answer is `{ error }` alone');
  });
  test('REFUSED by isRefusal: a plain Error carrying exitCode 2, an object shaped like one, and what is no Error', () => {
    assert.equal(isRefusal(Object.assign(new Error('by hand'), { exitCode: 2 })), false, 'an exit code alone is no kind');
    assert.equal(isRefusal({ _tag: 'NotFound', message: 'a look-alike', exitCode: 2 }), false);
    assert.equal(isRefusal(undefined), false);
  });
  const thrown = async (made: () => unknown) => {
    try {
      return await made();
    } catch (err) {
      return err;
    }
  };
  for (const [row, made, Kind, details] of [
    [
      'unhold of no run id',
      () => Effect.runPromise(unhold('Not An Id')),
      Invalid,
      { kind: 'Run', name: 'Not An Id', causes: [{ reason: 'FieldValueInvalid', field: 'name' }] },
    ],
    [
      'unhold of a run the store has not',
      () => Effect.runPromise(storeGiven(ROOT)(unhold('r-nope'))),
      NotFound,
      { kind: 'Run', name: 'r-nope' },
    ],
    [
      'WF_MAX_RUNS that is no count',
      () => maxRuns({ WF_MAX_RUNS: 'two' }),
      Invalid,
      { causes: [{ reason: 'FieldValueInvalid', field: 'env.WF_MAX_RUNS' }] },
    ],
  ] as const)
    test(`REFUSED: a verb throws the kind of what it refuses — ${row}`, async () => {
      const err = await thrown(made);
      assert.ok(err instanceof Kind, String(err));
      assert.equal(err.exitCode, 2);
      assert.deepEqual(err.details, details, err.message);
    });
});

/**
 * The modules a fresh `node`, in the package, loads for `entry` and then for each of `more`, by URL: counted by a `registerHooks` load
 * hook, so a module is counted once however many import it.
 */
function modulesLoaded(entry: string, more: readonly string[] = []) {
  const program = [
    "import { registerHooks } from 'node:module';",
    'const seen = [];',
    'registerHooks({ load(url, context, nextLoad) { seen.push(url); return nextLoad(url, context); } });',
    ...[entry, ...more].map((m) => `await import(${JSON.stringify(m)});`),
    'process.stdout.write(JSON.stringify(seen));',
  ].join('\n');
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', program], {
    cwd: PKG,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
  });
  return JSON.parse(out) as string[];
}

/**
 * The modules each entry the api loads is pinned to: its own files, the runtime's vocabulary door's and `effect/Data`'s, measured on the
 * pinned `effect`.
 *
 * `agent-orchestrator/workflow` is 54 rather than 52 since `stepSetRefusal` reads `LINE_NAME`, the name a run's own line of work is cut
 * under, from `workspace/workspace.ts`: two pure modules more, that file and `record/record.ts`, and no file that touches a disk.
 *
 * Each is 77 more since the frontmatter is YAML: `frontmatter/frontmatter.ts`, the one reader every step, agent and card goes through,
 * and the 76 modules of the `yaml` package it parses with, none of which touches a disk.
 *
 * `agent-orchestrator/run` is one more for `former-reason/former-reason.ts`, the pure reading of the feed's former reason codes, kept in
 * a folder of its own so the card that drops them deletes it whole, and one more for `harness-settings/harness-settings.ts`, the pure
 * judgement of a factory's harness settings `filedConfig` copies the allowed ones by, which imports nothing.
 *
 * Each is two more for the budgets a gate sets: `budget/budget.ts`, which `question/question.ts` expands the `budgets` shape by and
 * `status/status.ts` reads the cap in force by (`capInForce`), and `shape/shape.ts`, the reading of an object's fields and a list's items
 * both share; both pure, neither touching a disk.
 *
 * `agent-orchestrator/workflow` is one more for `definition/served.ts`, the deciders of which origin serves a definition, of a namespace's
 * list and of whether a write of one is taken, which imports nothing but its contracts' types.
 *
 * `agent-orchestrator/run` is one more for `out-of-memory/out-of-memory.ts`, the judgement and the words of a session or a check killed
 * at its memory limit, which `list/list.ts` appends to a step's note: pure, importing nothing but its contract's types, and a leaf of its
 * own so that the listing does not load `views/views-words.ts` and the timeline behind it.
 *
 * Each is five more since a harness declares what it can do, once, in the runtime: the vocabulary door now reads every harness's
 * declaration, so `harness/declaration.ts`, `harness/claude/rules.ts`, `harness/command/vocabulary.ts`, `a2a/vocabulary.ts` and
 * `core/own.ts`, which `harness/reach.ts` reads a fence word's reach by, load with it: all five pure, importing nothing but each other's
 * declarations and their contracts' types, and none touching a disk.
 *
 * Each is more by a step's check failure policy: `check/check-policy.ts`, the judgement of a refused check's exit code against the
 * step's `checkFailurePolicy:` and its line's reader and writers, which `retry/retry.ts` and the step's parser read, and `check/index.ts`,
 * the check feature's face that the folder rule asks for once the folder holds two pure files. `agent-orchestrator/run` is those two
 * more; `agent-orchestrator/workflow`, which exports the policy's line (`checkFailurePolicyLine`) through that face, four more: those two,
 * `check/check.ts` behind the face and `out-of-memory/out-of-memory.ts`, which it reads the words of a check killed at its limit by. All
 * four pure, importing nothing but pure files and their contracts' types, and none touching a disk.
 *
 * `agent-orchestrator/run` is two more since `list/list.ts` and `tick/assess.ts` read a run's needs through the needs folder's face rather
 * than `needs/needs.ts` itself: `needs/index.ts`, the face, and `needs/harness.ts` behind it, whose mark of a harness's removal and
 * install command the face exports beside the needs' judgements. Both pure, importing nothing but types, and neither touching a disk.
 *
 * `agent-orchestrator/run` is two more since a blocked step's failed check may run again: `retry/blocked-recheck.ts`, its judgement and
 * its read off the record, which `retry/retry.ts` and `retry/retry-refusal.ts` read, and `retry/named.ts`, the `nemia retry` commands a
 * blocked step's `needs` names, which the retry folder's face exports. Both pure, importing nothing but `record/record.ts`, already
 * loaded, and types, and neither touching a disk.
 *
 * `agent-orchestrator/run` is two more since no contract reads the code that implements it (`tools/guards/test/contract-first.test.ts`):
 * `gate/holds-open/holds-open.ts`, `holdsOpen` out of `gate/gate.ts`, which hands it on, so the gate's contract reads it without reading
 * `gate.ts`; and `say/agent-frame/agent-frame.ts`, the frame an agent's words are said in, out of `say/say.ts`, which reads it and hands it
 * on, so the step speaker's contract reads it without reading `say.ts`. Both pure, importing nothing but files already loaded and
 * types, and neither touching a disk.
 *
 * `agent-orchestrator/run` is two more since the volume folder has a face (the layout rule, `test-kit/layout`):
 * `factory/volume/index.ts`, through which `start/inputs.ts` reads `volumeMounts`, and `factory/volume/origin-params.ts`, the
 * parameters a factory's first writable volume sets, which it exports beside it. Both pure, importing nothing but files already
 * loaded and types, and neither touching a disk.
 *
 * Each is two more since a step's checks are named (`checks:`): `check/checks-plan.ts`, the plan the loader resolves a step's checks
 * into, and `check/checks-due.ts`, which of them a pass files, both through the check folder's face. Both pure, importing nothing but
 * files already loaded and types, and neither touching a disk.
 *
 * Each is one more for `label-spelling/label-spelling.ts`, what a label key may be spelled and kubectl's edits of a map, which
 * `route/route-keys.ts` checks a patch node's `relabel:` by and the selector and the labels re-export: pure, importing nothing but
 * types, and touching no disk.
 *
 * Each is two more since the out-of-memory folder has a face (the layout rule, `test-kit/layout`): `out-of-memory/index.ts`, through
 * which the listing reads `outOfMemoryWords`, and `out-of-memory/peak.ts`, a try's memory peak, which it exports beside it. Both pure,
 * importing nothing but the runtime's vocabulary door, already loaded, and types, and neither touching a disk. `memoryBytesWord` stays in
 * `out-of-memory/out-of-memory.ts` rather than `objects`, whose one entry would load the effect barrel here.
 *
 * `agent-orchestrator/run` was one more once a run's asks became records of the keyspace: `runs/run-keys.ts`, the keys `forget/forget.ts`
 * named a run's asks by. It is one fewer again since `forget/forget.ts` names each ask by the command that takes it back (`askOffLine`),
 * and reads no key.
 *
 * `agent-orchestrator/run` is one fewer since the volumes' face no longer re-exports `factory/volume/origin-params.ts`, which nothing
 * imported through it.
 *
 * Both are two more since a step's model is judged against its harness's list: `workflow/models.ts` and `workflow/model-words.ts`, pure
 * modules that touch no disk.
 *
 * Both are one more for `step-meaning/step-meaning.ts`, what each step word means to what reads it: pure, importing nothing but types, and
 * touching no disk.
 *
 * `agent-orchestrator/run` and `agent-orchestrator/workflow` are three more for what the runtime's vocabulary door now loads for passing
 * a harness's variables and flags through: `harness/pass.ts` (the pure refusal), `harness/telemetry.ts` (the variables no child inherits)
 * and `harness/claude/job-env.ts` (the variables a Claude Code job is given), all pure and touching no disk.
 *
 * `agent-orchestrator/run` and `agent-orchestrator/workflow` are one more for `parts/parts.ts`, the pure shape of the parts a step
 * signs off with, which `question/question.ts` reads beside the budgets' shape.
 *
 * `agent-orchestrator/run` is one more for `needs/job.ts`, the one reader of a fix's and an upgrade's phase, which the needs folder's
 * face exports: pure, importing nothing but types, and touching no disk.
 *
 * `agent-orchestrator/run` and `agent-orchestrator/workflow` are one more for `frontmatter/frontmatter.ts`, which `folder/folder.ts` reads
 * a workflow page's parts by: pure, importing nothing but types, and touching no disk.
 *
 * `agent-orchestrator/run` and `agent-orchestrator/workflow` are one more for `check/check-unblock.ts`, the pure judgement of the move that
 * unblocks a failed check, which `check/index.ts` exports: it imports nothing but its contract's type, and touches no disk.
 *
 * `agent-orchestrator/run` and `agent-orchestrator/workflow` are one more for `wait-point/wait-point.ts`, where a gate, a hold and a
 * release are read: pure, importing nothing but types and `record/record.ts`, and touching no disk.
 *
 * `agent-orchestrator/run` and `agent-orchestrator/workflow` are one more for `workflow/flow.ts`, the pure order a workflow's handoffs
 * make and what it refuses: importing nothing but types and `step/step.ts`, and touching no disk.
 *
 * `agent-orchestrator/run` and `agent-orchestrator/workflow` are two more for `suggestion/suggestion.ts`, what a workflow's page suggests
 * starts it, and `selector-grammar/selector-grammar.ts`, which checks the selector it names: pure, touching no disk, and loading nothing
 * of the feed.
 *
 * Each is 100 more since a closeout's view is checked where a step is read: `view/index.ts`, `view/view.ts`, `view/refusals.ts`,
 * `@json-render/core` and the `zod` it checks a part's props by. None touches a disk, and `view/view.ts` takes no value of `objects`
 * (its parts are the keys of its own props), so no effect module is added.
 *
 * Each is one more for `step-asks/step-asks.ts`, the shape of what a step asks around its gate, which `question/question.ts` expands and
 * checks: pure, importing nothing but types, `shape/` and `step/step.ts`, which both load already, and touching no disk.
 *
 * `agent-orchestrator/run` is three more for a run's setup, which the listing reads what a step waits on from: `setup/index.ts`,
 * `setup/setup.ts` and `workqueue/workqueue.ts`, whose `retryDelay` spaces its attempts. All pure, and touching no disk.
 *
 * It is three more for the duties a factory's programs hold in that setup: `duty/index.ts`, `duty/duty.ts` and `duty/duties.ts`, pure,
 * importing nothing but types and touching no disk.
 *
 * It is one more for `feed/denied-once.ts`, a refused call as the feed's one-shot: pure, importing nothing but types and
 * `feed/reason.ts`, which it loads already, and touching no disk.
 *
 * It is one more for `gate-files/gate-files.ts`, which files a gate still asks a yes for, which `status/status.ts` and
 * `workflow/validate.ts` read: pure, importing
 * nothing but types, `record/record.ts` and `workspace/index.ts`, which it loads already, and touching no disk.
 *
 * It is three more for the kind a gate's file is served with: `resource/index.ts`, `resource/file-type.ts`, the types by extension, and
 * `resource/usage.ts`, which that face re-exports beside it: pure, touching no disk. `agent-orchestrator/workflow`, which reads
 * `gate-files/gate-files.ts` too, is five more: those, and the `usage/usage.ts` and `money/money.ts` the run entry loaded already.
 *
 * It is one more for `check/check-remedies.ts`, the ways out Nemia gives a check that did not pass, which the check's face re-exports:
 * pure, importing nothing but types and touching no disk. `agent-orchestrator/workflow`, which reads that face too, is one more.
 *
 * It is one more for `question/left-unanswered.ts`, the questions an act on a step leaves with no answer, which the question's face
 * re-exports: pure, importing nothing but types and touching no disk. `agent-orchestrator/workflow`, which reads that
 * face too, is one more.
 *
 * It is one more for `daemon/index.ts`, the daemon's face, now that the folder holds a second pure file: it re-exports `daemon.ts`, which
 * the run entry loaded already, and nothing of the daemon's log.
 *
 * It is one more for `feed/said.ts`, a feed line in a person's words, which the feed's face re-exports: pure, importing only the feed's own
 * `asked.ts` and `feed.ts`, which the run entry loaded already.
 *
 * It is one more for `check/checking-on.ts`, what a checking step is on, which the check's face re-exports: pure, importing only
 * `checks-due.ts` and `step.ts`, which the run entry loaded already. `agent-orchestrator/workflow`, which reads that face too, is one more.
 *
 * It is one more in each for `near/near.ts`, the word a refused one may have meant, which the readers of a step file ask: pure, importing
 * nothing but types and touching no disk.
 *
 * `agent-orchestrator/run` is ten more for how many of a step's tries ran, which `decide/decide.ts` words a cost by: `timeline/index.ts`,
 * the face it is asked through, the timeline's `timeline.ts`, `turns.ts`, `took.ts`, `clock.ts` and `rows.ts`, and what they read,
 * `skills/index.ts`, `skills/skills.ts`, `skills/loaded.ts` and `run-state/run-state.ts`: all pure, and touching no disk.
 *
 * `agent-orchestrator/run` is three more for a step that runs on what finished before it: `omitted/omitted.ts`, which steps are omitted,
 * `brief/omitted.ts`, what the next one is told of them, and `workflow/trigger-rule.ts`, why a step may not say the key: all pure, and
 * touching no disk. The last is one more for `agent-orchestrator/workflow`.
 *
 * It is one more in each for the runtime's `harness/claude/permission-words.ts`, which `agent-runtime/vocabulary` gives
 * `PERMISSION_ALWAYS` from, the answer whose rules Nemia's keeper keeps: constants and a pure reader, importing nothing.
 *
 * It is six more in each for the variables a step, a command and a check are given: `workflow/step-env.ts`, which reads a step's `env:`,
 * `variables/variable.ts`, which judges each variable, and `secret/index.ts`, the face they read a reference through, with its
 * `reference.ts`, `step-uses.ts` and `awaited.ts`: all pure, and touching no disk; and one more in each for that face's `program-uses.ts`,
 * the keys a program names, as pure.
 *
 * It is one more in each for the runtime's `harness/inherited-env.ts`, which `agent-runtime/vocabulary` gives `inheritedEnv` from: names
 * and a pure filter, importing the telemetry's names alone.
 *
 * `agent-orchestrator/run` is one more for `feed/stray-line.ts`, the feed's line of the files no run names, which the feed's face gives:
 * pure, importing the feed's own two files.
 *
 * It is three more in each for a large view judged in time in proportion to it: `view/circling.ts`, the nodes that hold one another,
 * `view/few.ts`, the few names a refusal says, and `view/size.ts`, how large a view may be: all pure, importing nothing but types.
 *
 * It is one more in each for `workflow/step-kept.ts`, a step's file written over the one on disk, which the face of `workflow/` gives:
 * pure, importing files each already loads.
 */
const PINNED_MODULES: Record<string, { all: number; effect: number }> = {
  'agent-orchestrator/run': { all: 406, effect: 15 },
  'agent-orchestrator/workflow': { all: 315, effect: 15 },
};

const isEffectModule = (url: string) => url.includes('/node_modules/effect/');

/** Why what `entry` loaded is not what it is pinned to, or nothing. */
function loadBreaks(entry: string, loaded: readonly string[]) {
  const pinned = PINNED_MODULES[entry];
  const out: string[] = [];
  const barrel = loaded.filter((url) => url.endsWith('/node_modules/effect/dist/index.js'));
  if (barrel.length)
    out.push(
      `${entry} loads the effect barrel: a pure file imports from 'effect/Data' alone (src/refusal/refusal.ts), never from 'effect'`,
    );
  const effect = loaded.filter(isEffectModule).length;
  if (effect !== pinned.effect)
    out.push(
      `${entry} loads ${effect} modules of effect, and is pinned to ${pinned.effect}, effect/Data's: a pure file imports from 'effect/Data' alone; an upgrade of effect is re-measured here`,
    );
  if (loaded.length !== pinned.all)
    out.push(
      `${entry} loads ${loaded.length} modules, and is pinned to ${pinned.all}: a pure import added on purpose is re-pinned in PINNED_MODULES in test/refusal.test.ts, after reading what it loads`,
    );
  return out;
}

test('agent-orchestrator/run and agent-orchestrator/workflow load effect/Data, and no more of effect, as pinned', () => {
  for (const entry of Object.keys(PINNED_MODULES)) {
    const loaded = modulesLoaded(entry);
    assert.deepEqual(loadBreaks(entry, loaded), [], loaded.join('\n'));
    assert.ok(
      loaded.some((url) => url.endsWith('/node_modules/effect/dist/Data.js')),
      `${entry} loads effect/Data`,
    );
  }
});

test('REFUSED: an entry that loads the effect barrel besides', () => {
  const breaks = loadBreaks('agent-orchestrator/run', modulesLoaded('agent-orchestrator/run', ['effect']));
  assert.equal(breaks.length, 3, breaks.join('\n'));
  assert.match(breaks[0], /loads the effect barrel/);
});

/** Each place in `texts`, by file and line, that sets `exitCode: 2` on an object: a refusal thrown as other than one of the classes. */
function untaggedRefusals(texts: Record<string, string>) {
  return Object.entries(texts).flatMap(([file, text]) =>
    [...text.matchAll(/\bexitCode\s*:\s*2\b/g)].map(
      (m) =>
        `${file}:${text.slice(0, m.index).split('\n').length} sets exitCode: 2 by hand: throw new NotFound, AlreadyExists, Conflict, Invalid or Forbidden ({ message, details }) from src/refusal/refusal.ts`,
    ),
  );
}

test('REFUSED: a refusal that sets exitCode: 2 by hand, on one line or across several; an exit code read or chosen is let through', () => {
  const planted = {
    'src/one.ts': 'throw Object.assign(new Error(words), { exitCode: 2 });',
    'src/two.ts': ['const a = 1;', 'throw Object.assign(', '  new Error(words),', '  {', '    exitCode:', '      2,', '  },', ');'].join(
      '\n',
    ),
    'src/read.ts': [
      'if ((err as { exitCode?: number }).exitCode === 2) return;',
      'throw Object.assign(new Error(words), { exitCode: failed ? 1 : 2 });',
      'throw Object.assign(new Error(words), { exitCode: 1 });',
      'throw Object.assign(new Error(words), { exitCode: 20 });',
    ].join('\n'),
  };
  assert.deepEqual(
    untaggedRefusals(planted).map((line) => line.split(' ')[0]),
    ['src/one.ts:1', 'src/two.ts:5'],
  );
});

test('no file under src sets exitCode: 2 by hand: each refusal is thrown as NotFound, AlreadyExists, Conflict, Invalid or Forbidden', () => {
  const files = fs
    .readdirSync(path.join(PKG, 'src'), { recursive: true, encoding: 'utf8' })
    .map((f) => `src/${f.split(path.sep).join('/')}`)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  assert.ok(files.includes('src/cancel/cancel.verb.ts') && files.includes('src/refusal/refusal.ts'), 'the walk reads src');
  assert.deepEqual(untaggedRefusals(Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(PKG, f), 'utf8')]))), []);
});
