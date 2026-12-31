/**
 * A program written with `@nemia/sdk` in a factory that refuses a call no role grants, end to end: built into a template's folder, checked
 * there, started by the daemon the api runs, answering a run's duty and its step's condition through the api as it is served, handed each
 * event once across a restart of both, and handed a setting's new value at its next call; and the same program shared by two factories.
 * The machine's `mise`, which a run waits for, is a stand-in that answers every question, so the test needs none.
 */
import { away, bin, PERSON_TOKEN, seatPerson } from './harness.ts';
import { test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { until } from 'agent-runtime/testing';
import type { Factory, FactoryUpgradePlan, ProgramLog, Run } from 'objects';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';

const API = path.join(import.meta.dirname, '..');
const FIXTURE = path.join(import.meta.dirname, 'fixtures/program');
const SDK_BIN = path.join(API, '../../packages/sdk/bin/nemia-sdk.ts');

/** How often a state of the api, or of a file, is read again. */
const PACED = { everyMs: 100 };

/** The api over the store at `root`, its daemon ticking, once it listens: a call of it as the person, and its end. */
const serving = async (t: TestContext, root: string) => {
  const child = spawn(process.execPath, ['src/main.ts'], {
    cwd: API,
    env: {
      ...process.env,
      PORT: '0',
      WF_ROOT: root,
      HKB_REPO: root,
      WF_MAX_CONCURRENT: '2',
      WF_MAX_RUNS: '2',
      OTEL_EXPORTER_OTLP_ENDPOINT: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const ended = new Promise<void>((resolve) => child.on('exit', () => resolve()));
  t.onTestFinished(() => void child.kill());
  await until(
    t,
    () => /api listening/.test(output) || child.exitCode !== null,
    () => `the api listens: ${output}`,
    PACED,
  );
  const at = /api listening on (http:\S+)/.exec(output)?.[1];
  assert.ok(at, output);
  const call = async (method: string, target: string, body?: unknown) => {
    const answered = await fetch(`${at}${target}`, {
      method,
      headers: { authorization: `Bearer ${PERSON_TOKEN}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await answered.text();
    assert.ok(answered.ok, `${method} ${target}: ${answered.status} ${text}\n${output}`);
    return JSON.parse(text) as unknown;
  };
  const stop = async () => {
    child.kill();
    await ended;
  };
  return { call, stop, output: () => output };
};

type Serving = Awaited<ReturnType<typeof serving>>;

/** What the program answered of a run of the one workflow of `factory`, once its duty and its step's condition are both True. */
const answered = async (t: TestContext, { call, output }: Serving, factory = 'mill') => {
  const { id: run } = (await call('POST', `/api/namespaces/${factory}/runs`, { workflow: 'hold', brief: 'Wait for the answer.' })) as {
    id: string;
  };
  return until(
    t,
    async () => {
      const { status } = (await call('GET', `/api/namespaces/${factory}/runs/${run}`)) as Run;
      const done = status.setup?.some(({ name, state }) => name === 'ready' && state === 'done');
      const condition = status.steps[0]?.check?.condition;
      return done && condition?.status === 'True' && { run, message: condition.message };
    },
    () => `${run} is answered: ${output()}`,
    PACED,
  );
};

/** A store at rest, and a template that declares the program `source` builds: what makes a factory of it, and what each has heard. */
const world = (t: TestContext, source: string) => {
  const root = allowBare(scratch('nemia-program-sdk-'));
  fs.writeFileSync(path.join(away, '.gitconfig'), '[user]\n\tname = t\n\temail = t@t.invalid\n');
  fs.writeFileSync(path.join(bin, 'mise'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const template = path.join(scratch('nemia-program-sdk-template-'), 'template');
  fs.cpSync(path.join(FIXTURE, 'template'), template, { recursive: true });
  execFileSync(process.execPath, [SDK_BIN, 'build', path.join(FIXTURE, source), '--to', template]);
  seatPerson(root);
  const repo = scratch('nemia-program-sdk-repo-');
  for (const words of [
    ['init', '-qb', 'main'],
    ['-c', 'user.name=t', '-c', 'user.email=t@t.invalid', 'commit', '-q', '--allow-empty', '-m', 'base'],
  ])
    execFileSync('git', words, { cwd: repo });
  const made = async (api: Serving, name: string) => {
    await api.call('POST', '/api/factories', { name, template: { path: template }, volumes: [`${repo}:rw`] });
    await until(
      t,
      async () => {
        const { status } = (await api.call('GET', `/api/factories/${name}`)) as Factory;
        return status?.conditions.some(({ type, status: held }) => type === 'Applied' && held === 'True');
      },
      () => `the factory is made: ${api.output()}`,
      PACED,
    );
    await api.call('PUT', `/api/factories/${name}/access`, { mode: 'refuse' });
  };
  const heard = (name: string) => {
    const file = path.join(root, 'factories', name, 'state/answers/heard');
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : [];
  };
  return { root, made, heard };
};

/** The factory `name` given the setting `tone`. */
const toned = async (api: Serving, name: string, tone: string) => {
  const sets = [`tone=${tone}`];
  const plan = (await api.call('POST', `/api/factories/${name}/upgrade?dryRun=All`, { sets })) as FactoryUpgradePlan;
  await api.call('POST', `/api/factories/${name}/upgrade`, { sets, plan: plan.next.digest });
};

test('a program built with the SDK answers and listens in a factory that refuses, across a restart and a changed setting', async (t) => {
  const { root, made, heard } = world(t, 'answers.ts');
  let api = await serving(t, root);
  await made(api, 'mill');

  const first = await answered(t, api);
  assert.equal(first.message, 'checked in a plain tone');
  await until(t, () => heard('mill').length > 0, 'the first event is heard', PACED);

  await api.stop();
  api = await serving(t, root);
  await toned(api, 'mill', 'dry');
  const second = await answered(t, api);
  assert.equal(second.message, 'checked in a dry tone');
  await until(t, () => heard('mill').length > 1, 'the second event is heard', PACED);
  assert.deepEqual(heard('mill'), [first.run, second.run], 'each event once, in its order');
});

test('one process of a shared program answers two factories that refuse, each with its settings, its events once and its log, across a restart', async (t) => {
  const { root, made, heard } = world(t, 'shared.ts');
  let api = await serving(t, root);
  await made(api, 'mill');
  const alone = await answered(t, api, 'mill');
  await made(api, 'press');
  await toned(api, 'press', 'dry');
  const joined = await answered(t, api, 'press');
  assert.deepEqual([alone.message, joined.message], ['checked in a plain tone', 'checked in a dry tone']);

  await api.stop();
  api = await serving(t, root);
  const [mill, press] = [await answered(t, api, 'mill'), await answered(t, api, 'press')];
  assert.deepEqual([mill.message, press.message], ['checked in a plain tone', 'checked in a dry tone']);
  await until(t, () => heard('mill').length > 1 && heard('press').length > 1, 'each event is heard', PACED);
  assert.deepEqual(
    [heard('mill'), heard('press')],
    [
      [alone.run, mill.run],
      [joined.run, press.run],
    ],
    'each once, in its factory alone',
  );

  assert.equal(fs.readdirSync(path.join(root, 'programs')).length, 1, 'one task serves both');
  const lines = async (name: string) =>
    ((await api.call('GET', `/api/namespaces/${name}/programs/answers/log`)) as ProgramLog).lines.filter((line) => line.includes('heard'));
  assert.deepEqual(
    [await lines('mill'), await lines('press')],
    [[`[factory/mill] heard ${mill.run}`], [`[factory/press] heard ${press.run}`]],
  );
});
