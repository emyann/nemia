/**
 * One pass of the program `github` for the two files that drive the conditions it writes of a round (`github-ci.boundary.test.ts`,
 * `github-pushed.boundary.test.ts`), as `test/land.ts` is for the landing's: a scratch repository on a run's branch, the runs served, and
 * a stub `gh` answering from a fixture (`test/origin.ts`).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { GITHUB, type Given, SETTINGS, passOf } from './hooks.ts';
import { type Called, type Rule, ghIn, gitIn } from './origin.ts';

/** The result branch of the run `r-1`. */
export const BRANCH = 'wf/r-1/run';

/** A scratch repository on the result branch, one commit in, and the commit. */
export function placed() {
  const repo = scratch('wf-ci-watch-repo-');
  gitIn(repo, 'init', '-q', '-b', BRANCH);
  fs.writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
  gitIn(repo, 'add', '-A');
  gitIn(repo, 'commit', '-qm', 'work');
  return { repo, head: gitIn(repo, 'rev-parse', 'HEAD').trim() };
}

/** A check of a served step: passed or not, and the condition it waits on where it waits on one. */
export const served = (
  name: string,
  passed: boolean,
  condition?: {
    name: string;
    status?: 'True' | 'False' | 'Unknown';
    message?: string;
    reason?: string;
    subject?: string;
    link?: string;
    remedies?: unknown[];
  },
) => ({
  name,
  verdict: { result: passed ? 'passed' : 'running' },
  ...(condition
    ? {
        condition: {
          name: condition.name,
          try: 1,
          status: condition.status ?? null,
          message: condition.message ?? null,
          reason: condition.reason ?? null,
          subject: condition.subject ?? null,
          link: condition.link ?? null,
          ...(condition.remedies ? { remedies: condition.remedies } : {}),
        },
      }
    : {}),
});

/** A served step. */
export const step = (name: string, repo: string, over: Record<string, unknown>, checks: unknown[]) => ({
  name,
  status: 'checking',
  workspace: repo,
  branch: BRANCH,
  current: { try: 1 },
  check: null,
  checks,
  ...over,
});

/** A served run holding `steps`. */
export const runOf = (...steps: unknown[]) => [
  { metadata: { name: 'r-1' }, spec: { repo: null, branch: 'main', brief: '' }, status: { steps } },
];

/** What Nemia answers of the runs, the factory's settings that are not the default, and the program's environment beyond the pass's own. */
export type More = Partial<Omit<Given, 'program' | 'runs' | 'settings'>> & { env?: Record<string, string>; noGh?: string };

/**
 * One pass of the program `github` on `runs`, answering `rules`: the writes and the calls of `gh`. Where `more` gives `noGh`, a PATH that
 * holds no `gh`, the pass runs on it, as on a machine without one.
 */
export function pass(
  runs: readonly unknown[],
  rules: readonly Rule[],
  more: More = {},
  settings: Partial<Record<keyof typeof SETTINGS, string | boolean>> = {},
) {
  const { env = {}, noGh, ...answers } = more;
  const bin = scratch('wf-github-bin-');
  const gh = ghIn(bin, rules);
  if (noGh) fs.rmSync(path.join(bin, 'gh'));
  const given = { program: GITHUB, settings: { ...SETTINGS, ...settings }, runs, ...answers };
  const ran = passOf(given, bin, { ...gh.env(), ...env }, noGh);
  const calls = gh.calls();
  assert.deepEqual(
    calls.filter((call) => call.cwd === ran.cwd),
    [],
    "no gh call is made from the program's own folder, which is no repository: each reads GitHub from the step's workspace",
  );
  return { ...ran, calls };
}

/** The calls of `gh` whose words hold `words`. */
export const asked = (calls: readonly Called[], words: string) => calls.filter((call) => call.argv.join(' ').includes(words));
