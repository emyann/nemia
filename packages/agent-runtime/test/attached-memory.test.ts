/**
 * A held long-lived session under a memory limit (`resources.limits.memory`), on the stand-in Claude Code: refused its start where this
 * host makes no scope, its neighbour with no limit started all the same; ended, not taken up again and again, when a holder that makes no
 * scope finds it parked; and, where the host makes one, run in a scope of its own whose memory its run file and its sighting say.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { Effect } from 'effect';
import { RunnerError } from '../src/harness/error.ts';
import { filesOf } from '../src/harness/claude/attached-file.ts';
import { rewrite, type Live } from '../src/harness/claude/attached-session.ts';
import { scopeRefusal } from '../src/harness/cgroup.ts';
import { story, outlived } from 'test-kit/checkpoints';
import { until, WAITED } from '../src/waits/index.ts';
import { holder, kept, lines, NAME, plantRun, run } from './attached-held.ts';
import fs from 'node:fs';
import path from 'node:path';

/** A scope program that makes no scope: `false` exits 1, as `systemd-run` does on a host with no user manager. */
const NO_SCOPE = { scopeProgram: 'false' };
const LIMITED = { limits: { memory: '256Mi' } };

describe('a held session under a memory limit, on a host that makes no scope', WAITED, () => {
  const outer = outlived();
  const s = story(test);
  s.test('REFUSED: its start is refused, as a refusal, and no run file is written', async () => {
    const { root, request } = kept({});
    const h = await holder(root, undefined, undefined, NO_SCOPE);
    outer.onTestFinished(h.close);
    const exit = await Effect.runPromiseExit(h.attached.ops.spawn({ ...request, resources: LIMITED }));
    assert.equal(exit._tag, 'Failure', 'the limited spawn fails');
    const err = exit._tag === 'Failure' ? exit.cause.reasons.map((r) => ('error' in r ? r.error : undefined)).find(Boolean) : undefined;
    assert.ok(err instanceof RunnerError, `a runner's error: ${String(err)}`);
    assert.equal(err.refused, true, 'refused, so the attempt ends unstartable');
    assert.equal(fs.existsSync(filesOf(root, NAME).run), false, 'no run file was written');
  });
  s.test('REFUSED: a session asking `network: none` is refused by the host backend, and no run file is written', async () => {
    const { root, request } = kept({});
    const h = await holder(root);
    outer.onTestFinished(h.close);
    const exit = await Effect.runPromiseExit(h.attached.ops.spawn({ ...request, network: 'none' }));
    assert.equal(exit._tag, 'Failure', 'the spawn fails');
    const err = exit._tag === 'Failure' ? exit.cause.reasons.map((r) => ('error' in r ? r.error : undefined)).find(Boolean) : undefined;
    assert.ok(err instanceof RunnerError, `a runner's error: ${String(err)}`);
    assert.equal(err.refused, true);
    assert.equal(fs.existsSync(filesOf(root, NAME).run), false, 'no run file was written');
  });
  s.test('its neighbour with no limit starts on the same holder', async (st) => {
    const { root, dir, request } = kept({});
    const h = await holder(root, undefined, undefined, NO_SCOPE);
    st.onTestFinished(async () => {
      fs.writeFileSync(path.join(dir, 'end'), '');
      await h.close();
    });
    await Effect.runPromise(h.attached.ops.spawn(request));
    await until(st, () => run(root)?.state === 'idle', 'the unlimited session idle after its first turn', { everyMs: 50 });
  });
  s.test('REFUSED: a parked limited session a holder that makes no scope takes up ends failed, and is not taken up again', async (st) => {
    const { root, dir, request } = kept({});
    fs.mkdirSync(path.dirname(filesOf(root, NAME).run), { recursive: true });
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'left',
      request: { ...request, resources: LIMITED, brief: undefined },
    });
    const h = await holder(root, undefined, undefined, NO_SCOPE);
    st.onTestFinished(h.close);
    await Effect.runPromise(h.attached.ops.observe);
    await until(st, () => run(root)?.state === 'failed', 'the parked session ended failed', { everyMs: 50 });
    await Effect.runPromise(h.attached.ops.observe);
    assert.equal(run(root)?.state, 'failed', 'and the next look leaves it ended');
    assert.equal(lines(dir, 'argv.jsonl').length, 0, 'no Claude Code was started for it');
  });
});

const refused = scopeRefusal();

test.skipIf(refused)(
  'a held session under a memory limit runs in a scope of its own, and its run file and sighting say what the scope held',
  WAITED,
  async (t) => {
    const { root, dir, request } = kept({});
    const h = await holder(root);
    t.onTestFinished(async () => {
      fs.writeFileSync(path.join(dir, 'end'), '');
      await h.close();
    });
    await Effect.runPromise(h.attached.ops.spawn({ ...request, resources: LIMITED }));
    const idle = await until(t, () => run(root)?.state === 'idle' && run(root), 'the limited session idle', { everyMs: 50 });
    const pid = idle && idle.childPid;
    assert.ok(pid, 'its Claude Code has a pid');
    const cgroup = fs.readFileSync(`/proc/${pid}/cgroup`, 'utf8');
    assert.match(cgroup, /\.scope$/m, `its Claude Code runs in a scope of its own: ${cgroup}`);
    assert.equal(fs.readFileSync(`/sys/fs/cgroup${cgroup.trim().slice(3)}/memory.max`, 'utf8').trim(), '268435456', 'under the limit');
    const seen = (await Effect.runPromise(h.attached.ops.observe)).get(NAME);
    assert.equal(seen?.memory?.limitBytes, 268_435_456, `its sighting says the scope's limit: ${JSON.stringify(seen?.memory)}`);
    assert.equal(typeof seen?.memory?.oomKills, 'number');
    const inUse = seen?.memory?.inUsePeakBytes ?? 0;
    assert.ok(
      inUse > 0 && inUse <= (seen?.memory?.peakBytes ?? 0),
      `its sighting says the most it held in use: ${JSON.stringify(seen?.memory)}`,
    );
  },
);

test.skipIf(refused)(
  'a held session under a memory limit has its memory read on the holder’s beat, with no message of its own',
  WAITED,
  async (t) => {
    const { root, dir, request } = kept({});
    const h = await holder(root, undefined, undefined, { memoryBeatMs: 50 });
    t.onTestFinished(async () => {
      fs.writeFileSync(path.join(dir, 'end'), '');
      await h.close();
    });
    await Effect.runPromise(h.attached.ops.spawn({ ...request, resources: LIMITED }));
    await until(t, () => run(root)?.state === 'idle', 'the limited session idle', { everyMs: 50 });
    const first = run(root)?.memory?.inUsePeakBytes;
    assert.equal(typeof first, 'number', 'a read of its scope kept the most in use');
    const { memory: _, ...bare } = run(root) ?? assert.fail('its run file');
    plantRun(root, bare);
    assert.equal(run(root)?.memory, undefined, 'its run file says no memory now');
    await until(t, () => run(root)?.memory?.inUsePeakBytes !== undefined, 'the beat wrote its run file again', { everyMs: 50 });
  },
);

test.skipIf(refused)('a rewrite keeps the most a session held in use when its scope is read at less', WAITED, async (t) => {
  const { root, dir, request } = kept({});
  const h = await holder(root, undefined, undefined, { memoryBeatMs: 3_600_000 });
  t.onTestFinished(async () => {
    fs.writeFileSync(path.join(dir, 'end'), '');
    await h.close();
  });
  await Effect.runPromise(h.attached.ops.spawn({ ...request, resources: LIMITED }));
  const idle = await until(t, () => run(root)?.state === 'idle' && run(root), 'the limited session idle', { everyMs: 50 });
  const memory = idle && idle.memory;
  assert.ok(memory, 'its run file says what the scope held');
  const HIGH = 1_000_000_000_000;
  const live = {
    run: { ...idle, memory: { ...memory, oom: memory.oom ?? 0, inUsePeakBytes: HIGH } },
    limited: true,
    letGo: false,
    waiting: 0,
    calls: new Map(),
  } as unknown as Live;
  rewrite(root, live, 'noted');
  assert.equal(run(root)?.memory?.inUsePeakBytes, HIGH, 'the scope reads far below it, and the run file keeps the higher figure');
});
