/**
 * One pass of a landing add-on's program, for the files that drive one: its hooks asked in a process of their own (`once.ts`), a stub `gh`
 * (`test/origin.ts`) first on the PATH and git with no configuration of the person's, and what the pass wrote, asked and printed.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Remedy } from 'objects';
import { scratch } from 'test-kit/scratch';

/** What `once.ts` is handed: the program, the factory's settings, the runs served and what Nemia answers of them. */
export type Given = {
  program: string;
  settings: Record<string, string | boolean>;
  runs: readonly unknown[];
  /** How many tries of a step a merge of the base moved behind, before the `retries` a retry did, and what sent each of the first back. */
  merges?: number;
  retries?: number;
  sent?: readonly unknown[];
  /** The tries whose check printed what is looked for. */
  askedTries?: readonly number[];
  /** What the current try of a step signed off with. */
  closeout?: Record<string, unknown>;
  /** The words a merge of the base is refused with, where it is. */
  refused?: { reason: 'Raced' | 'Conflict'; message: string };
  /** How many of the first lines run behind the wall find no room, and what Nemia says each waits for. */
  execHeld?: number;
  heldWords?: string;
  /** How a line behind the wall ends, where it is not run to its end. */
  execEnds?: 'DeadlineExceeded' | 'NotStarted';
};

/** A condition a pass wrote. */
type Written = {
  run: string;
  step: string;
  name: string;
  status: string;
  message: string;
  tried: string;
  unblock: string | null;
  reason: string | null;
  subject: string | null;
  link: string | null;
  remedies: Remedy[] | null;
};

/** Why the api says a step stands as it does, by its status, for a fixture that gives the status alone. */
const REASONS: Readonly<Record<string, string>> = { checking: 'Checking', 'failed (check)': 'CheckFailed' };

/** A served step with its reason, any other value as it is. */
const reasoned = (value: unknown) => {
  if (typeof value !== 'object' || value === null || !('status' in value) || typeof value.status !== 'string') return value;
  const reason = REASONS[value.status];
  return reason === undefined ? value : { reason, ...value };
};

/** What a pass wrote and what it asked of Nemia: its reads and merges asked, and each line it had run behind the wall. */
type Did = { written: Written[]; asked: string[][]; execs: { run: string; line: string; options: Record<string, unknown> }[] };

const PROGRAMS = path.join(import.meta.dirname, '..', 'programs');

/** The two programs. */
export const GITHUB = path.join(PROGRAMS, 'github', 'github.ts');
export const LOCAL = path.join(PROGRAMS, 'local-landing', 'land.ts');

/** The settings of a factory that set none, as each add-on declares them, but the memory a line asks. */
export const SETTINGS = {
  ciCheck: 'ci',
  landingWaitsOnCi: true,
  landingRefresh: '',
  landingDerives: '',
  landingInstall: '',
  landingInstallMemoryRequest: '',
  landingParallel: false,
  pullRequestLabels: '',
  localCheck: '',
  landingCheckMemoryRequest: '',
} as const satisfies Given['settings'];

/**
 * One pass of a program.
 * @param given The program, its settings and what Nemia serves it; a step is served with the reason of its status.
 * @param bin A folder that holds the stub `gh`.
 * @param env What else its environment holds.
 * @param rest The PATH after `bin`.
 */
export function passOf(given: Given, bin: string, env: Record<string, string>, rest = process.env.PATH ?? '') {
  const into = scratch('wf-hooks-');
  const [handed, out] = [path.join(into, 'in.json'), path.join(into, 'out.json')];
  const cwd = fs.realpathSync(scratch('wf-hooks-cwd-'));
  fs.writeFileSync(
    handed,
    JSON.stringify(given, (_key, value: unknown) => reasoned(value)),
  );
  const ran = spawnSync(process.execPath, [path.join(import.meta.dirname, 'once.ts')], {
    cwd,
    env: {
      PATH: `${bin}${path.delimiter}${rest}`,
      HOME: bin,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
      ONCE_IN: handed,
      ONCE_OUT: out,
      ONCE_STATE: scratch('wf-hooks-state-'),
      ...env,
    },
    encoding: 'utf8',
    timeout: 120_000,
  });
  const did: Did = fs.existsSync(out) ? (JSON.parse(fs.readFileSync(out, 'utf8')) as Did) : { written: [], asked: [], execs: [] };
  return { ...did, code: ran.status, out: ran.stdout, err: ran.stderr, cwd };
}
