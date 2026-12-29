/**
 * What the daemon says of a pass (`passSaid`) and how it says it (`logPass`): as logs, through whatever logger the process provides, each
 * annotated with the run and the steps it is about, and each failure said once while it stands; and the tools folder the daemon puts
 * first on its own PATH as it starts, with its release's `bin/` and its place's tools after it (`toolsOnPath`); that a check
 * finds a tool installed there is `src/needs/needs.test.ts`'s; and the harness a release carries adopted into the tools folder before
 * the first pass (`adoptedAtStart`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Logger, References } from 'effect';
import { scratch } from 'test-kit/scratch';
import { adoptedAtStart, logPass, NOTHING_SAID, passSaid, toolsOnPath, type UpSaid } from './up.verb.ts';
import { toolsBinDir, toolsDir } from '../config/root.store.ts';
import type { Pass } from '../tick/tick.verb.ts';

/** A pass that advanced one run, `r-1`: a note, `implement` filed and `review` checking; the rest of an `Advanced` is not read here. */
const advanced = () =>
  ({
    runs: [{ run: { id: 'r-1' }, notes: ['review: waits on implement'], filed: ['implement'], tried: [], looped: [], checked: ['review'] }],
  }) as never;

/** What a capturing logger was handed: each log's level, its message's text and its annotations. */
type Logged = { level: string; text: string; annotations: Record<string, unknown> };

/** Runs `logPass` under a logger that keeps what it is handed, in place of every other: answers with what it kept and what was said. */
async function logged(pass: Pass, was: UpSaid = NOTHING_SAID) {
  const logs: Logged[] = [];
  const keeper = Logger.make(({ message, logLevel, fiber }) => {
    logs.push({
      level: logLevel,
      text: (Array.isArray(message) ? message : [message]).join(' '),
      annotations: { ...fiber.getRef(References.CurrentLogAnnotations) },
    });
  });
  const said = await Effect.runPromise(logPass(pass, was).pipe(Effect.provide(Logger.layer([keeper]))));
  return { logs, said };
}

test('a pass that advanced a run is logged at Info, each line annotated with its run, and a line that names steps with them', async () => {
  const { logs } = await logged(advanced());
  assert.deepEqual(logs, [
    { level: 'Info', text: 'r-1  review: waits on implement', annotations: { run: 'r-1' } },
    { level: 'Info', text: 'r-1  filed implement', annotations: { run: 'r-1', step: 'implement' } },
    { level: 'Info', text: 'r-1  checking review', annotations: { run: 'r-1', step: 'review' } },
  ]);
});

test('a pass that filed two steps of a run says each on a line of its own, annotated with that step alone', async () => {
  const pass = { runs: [{ run: { id: 'r-1' }, notes: [], filed: ['a', 'b'], tried: [], looped: [], checked: [] }] } as never as Pass;
  const { logs } = await logged(pass);
  assert.deepEqual(logs, [
    { level: 'Info', text: 'r-1  filed a', annotations: { run: 'r-1', step: 'a' } },
    { level: 'Info', text: 'r-1  filed b', annotations: { run: 'r-1', step: 'b' } },
  ]);
});

test('a failure is a warning, said once while it stands and again once it cleared and came back; a quiet pass says nothing', async () => {
  const failing = { runs: [], feedError: 'the feed could not be written', unreadable: ['t-1: a line no runtime wrote'] } as never as Pass;
  const first = await logged(failing);
  assert.deepEqual(
    first.logs.map((l) => [l.level, l.text]),
    [
      ['Warn', 'the feed could not be written'],
      ['Warn', 'left out: t-1: a line no runtime wrote'],
    ],
  );
  const again = await logged(failing, first.said);
  assert.deepEqual(again.logs, [], 'said once while it stands');
  const cleared = await logged({ runs: [] }, again.said);
  assert.deepEqual(cleared.logs, [], 'a quiet pass says nothing');
  const back = await logged(failing, cleared.said);
  assert.equal(back.logs.length, 2, 'and again once it came back');
});

test("a harness the pass could not read is a warning in the runtime's words, said once while it lasts and again once it came back", async () => {
  const why = 'harness `h`: the registry lists `ae/t-1/1`, a session of ours, and its `sessionId` is missing.';
  const unread = { runs: [], unobserved: [why] } as never as Pass;
  const first = await logged(unread);
  assert.deepEqual(
    first.logs.map((l) => [l.level, l.text]),
    [['Warn', `a harness could not be read: ${why}`]],
  );
  const again = await logged(unread, first.said);
  assert.deepEqual(again.logs, [], 'said once while it lasts');
  const read = await logged({ runs: [] }, again.said);
  assert.deepEqual(read.logs, [], 'a pass that read it says nothing');
  const back = await logged(unread, read.said);
  assert.deepEqual(
    back.logs.map((l) => [l.level, l.text]),
    [['Warn', `a harness could not be read: ${why}`]],
    'and again once it came back',
  );
});

test('passSaid is the words alone, the lines logPass logs, read with no logger', () => {
  const { lines } = passSaid(advanced(), NOTHING_SAID, Date.parse('2026-10-05T08:00:00Z'));
  assert.deepEqual(
    lines.map((l) => l.text),
    ['r-1  review: waits on implement', 'r-1  filed implement', 'r-1  checking review'],
  );
});

test('a forgetting line is said once while its words stand, and again once they change, with its warning', async () => {
  const forgetting = (text: string, warn?: true) => ({ runs: [], forgetting: [{ text, ...(warn ? { warn } : {}) }] }) as never as Pass;
  const waiting = 'r-9 (removed): the engine forgot 1 task of it, and 1 waits to settle';
  const first = await logged(forgetting(waiting));
  assert.deepEqual(
    first.logs.map((l) => [l.level, l.text]),
    [['Info', waiting]],
  );
  const again = await logged(forgetting(waiting), first.said);
  assert.deepEqual(again.logs, [], 'said once while its words stand');
  const refused = 'r-9 (removed): the engine refused to forget r-9-implement';
  const changed = await logged(forgetting(refused, true), again.said);
  assert.deepEqual(
    changed.logs.map((l) => [l.level, l.text]),
    [['Warn', refused]],
    'said again once they change',
  );
});

test("a scheduled start is said about its run, a refusal and a failure as a warning; REFUSED: a failure the schedule's try already held", () => {
  const at = { factory: 'nemia', workflow: 'janitor', due: '2026-10-05T13:00:00.000Z' };
  const said = (scheduled: Pass['scheduled']) => passSaid({ runs: [], scheduled }, NOTHING_SAID, Date.parse('2026-10-05T13:00:01Z')).lines;
  assert.deepEqual(said({ ...at, run: 'read-the-stats-ab12' }), [
    { text: 'started nemia/janitor as read-the-stats-ab12, for its fire at 2026-10-05T13:00:00.000Z', run: 'read-the-stats-ab12' },
  ]);
  assert.deepEqual(
    said({ ...at, refused: 'no' }).map((l) => l.warn),
    [true],
  );
  assert.deepEqual(
    said({ ...at, failed: 'EIO', again: false }).map((l) => l.warn),
    [true],
  );
  assert.deepEqual(said({ ...at, failed: 'EIO', again: true }), []);
});

/** What a daemon run from a checkout runs. */
const CHECKOUT = { kind: 'checkout', root: '/repo' } as const;

test("the daemon's tools folder is made and led on its PATH once", () => {
  const home = scratch('wf-up-tools-');
  const env: Record<string, string | undefined> = { PATH: '/usr/bin:/bin' };
  const bin = toolsOnPath(home, env, CHECKOUT);
  toolsOnPath(home, env, CHECKOUT);
  assert.equal(bin, toolsBinDir(home));
  assert.deepEqual(env.PATH?.split(path.delimiter), [bin, '/usr/bin', '/bin', path.dirname(process.execPath)]);
  assert.ok(fs.statSync(bin).isDirectory());
});

test("the place's tools folders follow the tools bin on the daemon's PATH, once, and its variables are set under the tools folder", () => {
  const home = scratch('wf-up-place-tools-');
  const env: Record<string, string | undefined> = { PATH: '/usr/bin:/bin' };
  const declared = { toolsEnv: { TOOL_DATA_DIR: 'tool' }, toolsPath: ['tool/shims'] };
  const bin = toolsOnPath(home, env, CHECKOUT, declared);
  toolsOnPath(home, env, CHECKOUT, declared);
  const shims = path.join(toolsDir(home), 'tool', 'shims');
  assert.deepEqual(env.PATH?.split(path.delimiter), [bin, shims, '/usr/bin', '/bin', path.dirname(process.execPath)]);
  assert.equal(env.TOOL_DATA_DIR, path.join(toolsDir(home), 'tool'));
});

test("an install's own bin follows the tools bin on the daemon's PATH, before the place's, where it holds a launcher", () => {
  const home = scratch('wf-up-own-nemia-');
  const root = path.join(home, 'releases', 'v1');
  const running = { kind: 'install', root, tag: 'v1', commit: 'abc1234', source: 'https://example.com', builtAt: '' } as const;
  const led = () => {
    const env: Record<string, string | undefined> = { PATH: '/usr/bin' };
    toolsOnPath(home, env, running, { toolsPath: ['shims'] });
    return env.PATH?.split(path.delimiter).slice(0, -1);
  };
  const [bin, shims, own] = [toolsBinDir(home), path.join(toolsDir(home), 'shims'), path.join(root, 'bin')];
  assert.deepEqual(led(), [bin, shims, '/usr/bin'], 'a release built from a tag holds no launcher');
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, 'nemia'), '');
  assert.deepEqual(led(), [bin, own, shims, '/usr/bin']);
});

test('a harness another release carries is adopted into the tools folder at start, where the tools folder has none', async () => {
  const home = scratch('wf-up-adopt-');
  const release = path.join(home, 'releases', 'v1');
  const sdk = path.join(release, 'node_modules', '@anthropic-ai');
  const bundled = path.join(sdk, `claude-agent-sdk-${process.platform}-${process.arch}`);
  fs.mkdirSync(bundled, { recursive: true });
  fs.writeFileSync(path.join(bundled, 'claude'), '#!/bin/sh\necho bundled\n');
  fs.mkdirSync(path.join(sdk, 'claude-agent-sdk'));
  fs.writeFileSync(path.join(sdk, 'claude-agent-sdk', 'package.json'), JSON.stringify({ claudeCodeVersion: '2.1.300' }));
  fs.writeFileSync(
    path.join(release, 'release.json'),
    JSON.stringify({ tag: 'v1', commit: 'abc1234', source: 'https://example.com', builtAt: new Date().toISOString() }),
  );
  const checkout = { kind: 'checkout', root: scratch('wf-up-adopt-checkout-') } as const;
  const adopted = await Effect.runPromise(adoptedAtStart(home, checkout));
  assert.deepEqual(
    adopted.map((a) => [a.name, a.version]),
    [['claude', '2.1.300']],
  );
  const link = path.join(toolsBinDir(home), 'claude');
  assert.equal(fs.realpathSync(link), fs.realpathSync(path.join(toolsDir(home), 'harnesses', 'claude', '2.1.300', 'claude')));
  assert.ok((fs.statSync(link).mode & 0o111) !== 0, 'the adopted program runs');
  assert.deepEqual(await Effect.runPromise(adoptedAtStart(home, checkout)), [], 'a tools folder that has the program adopts nothing again');
});
