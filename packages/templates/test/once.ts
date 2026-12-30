/**
 * One pass of a landing add-on's program in a process of its own, spawned by `hooks.ts`: every question its runs ask that is due is asked
 * once of the hook that answers it, run after run, by the SDK's own reading of what is due (`questions.ts`, `asks.ts`), and what the
 * program wrote and asked of Nemia is written to `ONCE_OUT`. Nemia is this file: what is written of a run
 * shows in its list, as the api's does, and the run a hook is handed is the one the test gave, so a test says what the next pass is served.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import type { Run } from 'objects';
import { NemiaError } from '@nemia/sdk';
import { askDue, writeDue } from '../../sdk/src/asks.ts';
import { saidOf } from '../../sdk/src/program.ts';
import { conditionAsked } from '../../sdk/src/questions.ts';
import type { Given } from './hooks.ts';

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

const { default: program } = (await import(given.program)) as { default: unknown };
const conditions = saidOf(program)?.conditions ?? [];
const factory = { name: 'f', settings: given.settings };
for (const run of items)
  for (const condition of conditions)
    for (const asking of conditionAsked(run, condition)) {
      if (!askDue({ ...asking, calling: false, now: 0, notBefore: 0 })) continue;
      const call = { ...factory, factory: factory.name, nemia, run, step: asking.step, try: asking.try, was: asking.was };
      const about = `${run.metadata.name} ${asking.step?.name} ${asking.name}`;
      try {
        const answer = await condition.hook({ ...call, signal: new AbortController().signal } as never);
        if (!answer) continue;
        const { again: _again, ...said } = answer as { again?: number; status: string; message?: string; remedies?: unknown[] };
        const body = { ...said, try: asking.try, message: said.message ?? '' } as never;
        if (!writeDue(asking.was, body, isDeepStrictEqual(asking.remedies, said.remedies ?? []))) continue;
        wrote([run.metadata.name, '', asking.step?.name ?? '', '', asking.name], body);
      } catch (err) {
        process.stderr.write(`${about}: ${err instanceof Error ? err.message : String(err)}\n`);
      }
    }
fs.writeFileSync(process.env.ONCE_OUT ?? '', JSON.stringify({ written, asked, execs }));
