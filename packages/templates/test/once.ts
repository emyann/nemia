/**
 * One pass of a landing add-on's program in a process of its own, spawned by `hooks.ts`: every question its runs ask that is due is asked
 * once of the hook that answers it, run after run, and what the program wrote and asked of Nemia is written to `ONCE_OUT`. Nemia and the
 * SDK's loop are this file, no entry of the SDK giving one pass: when a question is due is the SDK's to prove (its `asks.contract.ts`), and
 * a built program asked by the real loop is `programs.boundary.test.ts`'s. What is written of a run
 * shows in its list, as the api's does, and the run a hook is handed is the one the test gave, so a test says what the next pass is served.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import type { Run } from 'objects';
import { NemiaError } from '@nemia/sdk';
import type { Given } from './hooks.ts';

type Step = Run['status']['steps'][number];
type Checks = NonNullable<Step['checks']>;

const given = JSON.parse(fs.readFileSync(process.env.ONCE_IN ?? '', 'utf8')) as Given;
const items = given.runs as Run[];
const now = structuredClone(items);
const written: Record<string, unknown>[] = [];
const asked: string[][] = [];
const execs: { run: string; line: string; options: Record<string, unknown> }[] = [];
const refused = (given: { reason: 'Raced' | 'Conflict'; message: string }) => new NemiaError(409, given.reason, given.message);

/** A condition written, as the api takes it at its path, and shown from then on in its list of runs. */
const wrote = ([run, , step, , name]: string[], said: Record<string, unknown>) => {
  const served = now.find((one) => one.metadata.name === run)?.status.steps.find((one) => one.name === step);
  const check = served?.checks?.find((one) => one.condition?.name === name);
  if (check?.condition) Object.assign(check.condition, { reason: null }, said);
  written.push({
    run,
    step,
    name,
    status: said.status,
    message: said.message ?? '',
    tried: String(said.try),
    ...Object.fromEntries(['unblock', 'reason', 'subject', 'link', 'remedies'].map((field) => [field, said[field] ?? null])),
  });
};

/** The tries of a step, as many moved behind by a merge and by a retry as the test says, the last the current one. */
const triesOf = () => {
  const behind = [
    ...Array.from({ length: given.merges ?? 0 }, (_, i) => ({ cause: 'merge', sentBack: given.sent?.[i] })),
    ...Array.from({ length: given.retries ?? 0 }, () => ({ cause: 'retries' })),
  ];
  return [...behind.map((one, i) => ({ ...one, try: i + 1, current: false })), { try: behind.length + 1, cause: null, current: true }];
};

/** What the api answers a call by its method and path. */
const request = (method: string, at: string, body?: unknown) => {
  const url = new URL(at, 'http://api');
  const parts = url.pathname.split('/').slice(2).map(decodeURIComponent);
  if (method === 'PUT') return wrote(parts.slice(3), body as Record<string, unknown>);
  if (method === 'POST') {
    const { message } = body as { message?: string };
    asked.push(['refresh', parts[3] ?? '', '--base', ...(message === undefined ? [] : ['--message', message])]);
    if (given.refused) throw refused(given.refused);
    return {};
  }
  if (parts[0] === 'namespaces') return { items: now, metadata: {} };
  const [, run = '', , step = '', , n = ''] = parts;
  if (parts.length === 4) {
    asked.push(['step', run, step]);
    return { tries: triesOf() };
  }
  const match = url.searchParams.get('match') ?? '';
  asked.push(['check-output', run, step, n, url.searchParams.get('check') ?? '', match]);
  return { lines: given.askedTries?.includes(Number(n)) ? [`${match} on its next try`] : [] };
};

/** What a line run behind the wall ends as: run here in its folder, but where the test says the machine had no room, or it did not end. */
const exec = (run: string, line: string, options: Record<string, unknown> = {}) => {
  execs.push({ run, line, options });
  const ended = { exitCode: null, stdout: '', stderr: '' };
  if (execs.length <= (given.execHeld ?? 0)) return { ...ended, reason: 'NotAdmitted' as const, message: given.heldWords };
  if (given.execEnds) return { ...ended, reason: given.execEnds };
  const ran = spawnSync('sh', ['-c', line], { cwd: options.workdir as string, encoding: 'utf8' });
  return { reason: 'Exited' as const, exitCode: ran.status, stdout: ran.stdout, stderr: ran.stderr };
};

const nemia = {
  run: (name: string) => Promise.resolve(items.find((run) => run.metadata.name === name)),
  step: (run: string, step: string) => {
    asked.push(['closeout', run, step]);
    const { current } = items.find((one) => one.metadata.name === run)?.status.steps.find((one) => one.name === step) ?? {};
    return Promise.resolve({ try: current?.try ?? 1, closeout: given.closeout ? { output: given.closeout } : null });
  },
  exec: (...call: Parameters<typeof exec>) => Promise.resolve(exec(...call)),
  request: async (...call: Parameters<typeof request>) => await Promise.resolve().then(() => request(...call)),
};

/** A program's hooks, as its file exports them, each asked by what it is handed. */
type Hooks = Record<string, (call: unknown) => Promise<Record<string, unknown> | null | undefined>>;

/** The conditions a program looks at again once answered. */
const REVISITED = ['ci'];

/** Whether the condition a check waits on is asked now: reached and unanswered, or looked at again before its step is over. */
const due = (step: Step, checks: Checks, at: number) => {
  const { name = '', status = null } = checks[at]?.condition ?? {};
  if (status === 'True' || status === 'False') return REVISITED.includes(name) && ['Checking', 'CheckFailed'].includes(step.reason ?? '');
  return step.reason === 'Checking' && checks.slice(0, at).every((check) => check.verdict?.result === 'passed');
};

/** What of an answer a reader sees, a part not said as one that is empty: the same twice is not written twice. */
const seen = (one: Record<string, unknown>) => [
  ...['status', 'reason', 'message', 'subject', 'link'].map((field) => one[field] ?? null),
  one.remedies ?? [],
];

const { hooks } = (await import(given.program)) as { hooks: Hooks };
for (const run of items)
  for (const [name, hook] of Object.entries(hooks))
    for (const step of run.status.steps) {
      const checks = step.checks ?? (step.check === null ? [] : [step.check]);
      const at = checks.findIndex((check) => check.condition?.name === name);
      const was = checks[at]?.condition;
      if (!was || !due(step, checks, at)) continue;
      const log = (line: string) => void process.stderr.write(`${line}\n`);
      const { signal } = new AbortController();
      const call = {
        factory: 'f',
        stateDirectory: process.env.ONCE_STATE ?? '',
        settings: given.settings,
        nemia,
        log,
        run,
        step,
        try: was.try,
        was,
        signal,
      };
      try {
        const answer = await hook(call);
        if (!answer) continue;
        const { again: _again, ...said } = { message: '', ...answer } as Record<string, unknown>;
        if (!isDeepStrictEqual(seen(was), seen(said))) wrote([run.metadata.name, '', step.name, '', name], { ...said, try: was.try });
      } catch (err) {
        process.stderr.write(`${run.metadata.name} ${step.name} ${name}: ${err instanceof Error ? err.message : String(err)}\n`);
      }
    }
fs.writeFileSync(process.env.ONCE_OUT ?? '', JSON.stringify({ written, asked, execs }));
