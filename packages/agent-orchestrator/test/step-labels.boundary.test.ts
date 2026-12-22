/**
 * What the client's engine hands the runtime, walked on the shipped engine, as one table: the collector the process exports to
 * (`otlpOf`), none when it exports nowhere, its sessions' tools' inputs asked for only when `NEMIA_TOOL_DETAILS` is `1`
 * (`sessionTelemetryOf`), which a stub `claude` on PATH reads back, and said on stderr for a value that asks nothing
 * (`toolDetailsRefusalOf`).
 *
 * - the shipped engine files a task on the shipped `check` harness, with a trace or none: what it joins is the runtime's journal.
 * - the stub `claude` is started by a real process: the one link of that chain no pure test reads, since `sessionTelemetryOf` and
 *   `claudeTelemetryEnv` are each pinned purely (`src/telemetry/telemetry.test.ts`, agent-runtime's `test/telemetry.test.ts`). One
 *   spawn, not one per value.
 * - the refusal is said as the client builds the shipped engine.
 *
 * The labels a step's task is filed with are read off the engine's stand-in, in the measured run's story. The test place does not
 * model the shipped engine nor a process. Its store is its own at `ROOT`, given to each engine the client builds.
 */
import { describe, test, type TestContext, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { until, WAITED } from 'agent-runtime/testing';
import { engine as clientEngine } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = allowBare(scratch('wf-step-labels-'));
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
/** The file's store and the settings it means, given to every engine the client builds here. */
const STORE: Env = { WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
/** The client's engine over the file's store, in the environment the test has set now (`withEnv`), with `vars` beside it. */
const engineNow = (vars: Env = {}) => clientEngine({ ...process.env, ...STORE, ...vars });

/** The engine the client builds, as this file's helpers hand it about. */
type ClientEngine = ReturnType<typeof clientEngine>;

/** Sets each of `vars` in this process's environment for the rest of test `t`, and deletes each given `undefined`. */
const withEnv = (t: TestContext, vars: Record<string, string | undefined>) => {
  const before = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  const put = (all: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(all)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  put(vars);
  t.onTestFinished(() => put(before));
};

/** Sets `OTEL_EXPORTER_OTLP_ENDPOINT` to `endpoint` for the rest of test `t`. */
const exportingTo = (t: TestContext, endpoint: string) => withEnv(t, { OTEL_EXPORTER_OTLP_ENDPOINT: endpoint });

/** A task the client's engine files on the shipped `check` harness, never started, and the trace context it was journalled with. */
const filedTrace = async () => {
  const e = engineNow();
  const id = await Effect.runPromise(
    e.file({ brief: 'b', cwd: ROOT, harness: 'check', config: { command: ['true'] } }).pipe(Effect.withSpan('the pass')),
  );
  return (await Effect.runPromise(e.view(id))).state.traceparent;
};

/**
 * Asks task `id` to stop when test `t` ends, and takes a task that has already settled for the end the stop was asked for: the engine
 * refuses a stop of a settled task by contract, and a teardown that tidies up after a test is no place to fail on it. A `StopRefused`
 * of a task that has not settled still fails the test.
 */
const stoppedAfter = (t: TestContext, e: ClientEngine, id: string) =>
  t.onTestFinished(() =>
    Effect.runPromise(
      e
        .stop(id)
        .pipe(
          Effect.catchTag('StopRefused', (refused) =>
            e.view(id).pipe(Effect.flatMap((view) => (view.state.settled ? Effect.void : Effect.fail(refused)))),
          ),
        ),
    ),
  );

/**
 * The variables the client's engine hands a job of the shipped `claude` harness, with `NEMIA_TOOL_DETAILS` set to `details` (or unset):
 * a stub `claude` writes the telemetry variables it was started with and exits, and the engine is ticked until it has. A job runs on
 * the Agent SDK, which spawns the Claude Code `AE_CLAUDE_EXECUTABLE` names (`bin/ae-claude-job.ts`), so the stub is named there as
 * well as put first on PATH: what it is started with is what the job's own process handed the SDK (`Options.env`). It answers the
 * runtime's `auth status` before the spawn signed in, and writes nothing then.
 */
const jobTelemetry = async (t: TestContext, details: string | undefined) => {
  const bin = scratch('wf-step-labels-bin-');
  const seen = path.join(bin, 'env.json');
  const script = `#!${process.execPath}
if (process.argv[2] === 'auth') { console.log('{"loggedIn":true}'); process.exit(0); }
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('OTEL_')));
require('node:fs').writeFileSync(${JSON.stringify(seen)}, JSON.stringify(env));
`;
  fs.writeFileSync(path.join(bin, 'claude'), script, { mode: 0o755 });
  withEnv(t, {
    PATH: `${bin}:${process.env.PATH}`,
    AE_CLAUDE_EXECUTABLE: path.join(bin, 'claude'),
    OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:9',
    NEMIA_TOOL_DETAILS: details,
  });
  const e = engineNow({ WF_MAX_CONCURRENT: '1' });
  const id = await Effect.runPromise(e.file({ brief: 'b', cwd: scratch('wf-step-labels-cwd-'), harness: 'claude' }));
  stoppedAfter(t, e, id);
  await until(
    t,
    async () => {
      if (fs.existsSync(seen)) return true;
      await Effect.runPromise(e.tick());
      return false;
    },
    'the stub claude started',
    { everyMs: 50 },
  );
  return { env: JSON.parse(fs.readFileSync(seen, 'utf8')) as Record<string, string>, e, id };
};

/** A row of the table: its name, its options, and what it holds. */
type Row = { name: string; options?: { timeout: number }; check: (t: TestContext) => Promise<void> };

const HANDED: Row[] = [
  {
    name: "the client's engine is handed the collector the process exports to: its tasks join the filing's trace",
    check: async (t) => {
      exportingTo(t, 'http://127.0.0.1:4318/');
      assert.match((await filedTrace()) ?? '', /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    },
  },
  {
    name: "REFUSED: the client's engine of a process that exports nowhere is handed no collector: its tasks carry no trace",
    check: async (t) => {
      exportingTo(t, '');
      assert.equal(await filedTrace(), undefined);
    },
  },
  {
    name: "the client's engine hands a session the collector and OTEL_LOG_TOOL_DETAILS when NEMIA_TOOL_DETAILS is 1: the one link no pure test reads",
    options: WAITED,
    check: async (t) => {
      const { env } = await jobTelemetry(t, '1');
      assert.equal(env.OTEL_EXPORTER_OTLP_ENDPOINT, 'http://127.0.0.1:9');
      assert.equal(env.OTEL_LOG_TOOL_DETAILS, '1');
    },
  },
  {
    name: 'REFUSED: a NEMIA_TOOL_DETAILS that asks nothing is said on stderr, once, as the engine is built',
    check: async (t) => {
      withEnv(t, { OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:9', NEMIA_TOOL_DETAILS: 'true' });
      const said = vi.spyOn(console, 'error');
      engineNow();
      const lines = said.mock.calls.map((c) => String(c[0])).filter((line) => line.includes('NEMIA_TOOL_DETAILS'));
      assert.equal(lines.length, 1, lines.join('\n'));
      assert.ok(lines[0].startsWith('nemia: ') && lines[0].includes('"true"'), lines[0]);
    },
  },
];

describe("what the client's engine hands the runtime of the process's telemetry: a collector or none, a session's tools' details, a refusal said", () => {
  for (const row of HANDED) test(row.name, row.options ?? {}, row.check);
});
