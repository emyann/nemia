/**
 * One pass of the `ci-watch` program (`add-ons/github-landing/carried/ci-watch.ts`, `--once`), for the two files that drive it
 * (`ci-watch.boundary.test.ts`, `ci-watch-pushed.boundary.test.ts`), as `test/land.ts` is for the landing's: a scratch repository on a
 * run's branch, the runs and the closeout a stub `nemia` serves, a stub `gh` answering from a fixture (`test/origin.ts`), and what the
 * pass wrote and called.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Remedy } from 'objects';
import { scratch } from 'test-kit/scratch';
import { GITHUB_CARRIED } from './template.ts';
import { type Called, type Rule, ghIn, gitIn } from './origin.ts';

const SCRIPT = path.join(GITHUB_CARRIED, 'ci-watch.ts');

/** The result branch of the run `r-1`. */
export const BRANCH = 'wf/r-1/run';

/**
 * The stub `nemia`: `get` answers the fixture of runs, `step` the tries of the step asked (`NEMIA_MERGES` of them moved behind by a
 * merge, each with the `sentBack` `NEMIA_SENT` gives it in turn, then `NEMIA_RETRIES` by `retries:`), the current one signed off with the
 * fields of `NEMIA_CLOSEOUT` where a test gives them, a
 * field whose JSON is over 2,000 characters left out unless `--fields` names it, as the api leaves it; `check-output` a line matched on
 * each try `NEMIA_ASKED_TRIES` names (comma-separated), `refresh` exits 0 or 1 saying `NEMIA_REFRESH_REFUSED`, `exec` runs its line in
 * its folder, or exits `NEMIA_EXEC_EXIT` and runs nothing, each recorded as asked; any other call is a condition written.
 */
const NEMIA = `#!${process.execPath}
const fs = require('node:fs');
const argv = process.argv.slice(2);
if (argv[0] === 'get') {
  process.stdout.write(fs.readFileSync(process.env.NEMIA_RUNS, 'utf8'));
} else if (argv[0] === 'step') {
  fs.appendFileSync(process.env.NEMIA_ASKED, JSON.stringify(argv) + '\\n');
  const merges = Number(process.env.NEMIA_MERGES || 0);
  const retries = Number(process.env.NEMIA_RETRIES || 0);
  const sent = JSON.parse(process.env.NEMIA_SENT || '[]');
  const tries = Array.from({ length: merges + retries }, (_, i) => ({ try: i + 1, cause: i < merges ? 'merge' : 'retries', current: false, sentBack: sent[i] }));
  const named = argv.includes('--fields') ? argv[argv.indexOf('--fields') + 1].split(',') : null;
  const keeps = ([name, value]) => (named ? named.includes(name) : JSON.stringify(value).length <= 2000);
  const said = process.env.NEMIA_CLOSEOUT;
  const closeout = said ? { closeout: { output: Object.fromEntries(Object.entries(JSON.parse(said)).filter(keeps)) } } : {};
  process.stdout.write(JSON.stringify({ tries: [...tries, { try: merges + retries + 1, cause: null, current: true, ...closeout }] }));
} else if (argv[0] === 'check-output') {
  fs.appendFileSync(process.env.NEMIA_ASKED, JSON.stringify(argv) + '\\n');
  const n = argv[argv.indexOf('--try') + 1];
  if ((process.env.NEMIA_ASKED_TRIES || '').split(',').includes(n)) process.stdout.write('3:' + argv[argv.indexOf('--match') + 1] + ' on its next try\\n');
} else if (argv[0] === 'refresh') {
  fs.appendFileSync(process.env.NEMIA_ASKED, JSON.stringify(argv) + '\\n');
  if (process.env.NEMIA_REFRESH_REFUSED) {
    process.stderr.write(process.env.NEMIA_REFRESH_REFUSED);
    process.exit(1);
  }
} else if (argv[0] === 'exec') {
  const exit = Number(process.env.NEMIA_EXEC_EXIT || 0);
  if (exit) {
    process.stderr.write('the line has no code of its own');
    process.exit(exit);
  }
  const cwd = argv[argv.indexOf('--workdir') + 1];
  process.exit(require('node:child_process').spawnSync('sh', ['-c', argv.at(-1)], { cwd, stdio: 'inherit' }).status ?? 1);
} else {
  fs.appendFileSync(process.env.NEMIA_LOG, JSON.stringify(argv) + '\\n');
}
`;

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
export const runOf = (...steps: unknown[]) => JSON.stringify({ items: [{ metadata: { name: 'r-1' }, status: { steps } }] });

/**
 * One pass of the watcher on `runs`, answering `rules`, with `more` in its environment: the writes and the calls of `gh`. Where `more`
 * gives `NO_GH_PATH`, a PATH that holds no `gh`, the pass runs on it with the stub `nemia` alone, as on a machine without `gh`.
 */
export function pass(runs: string, rules: readonly Rule[], more: Record<string, string> = {}, flags = ['--wait-on-ci', 'true']) {
  const bin = scratch('wf-ci-watch-bin-');
  const gh = ghIn(bin, rules);
  const alone = more.NO_GH_PATH;
  if (alone) fs.rmSync(path.join(bin, 'gh'));
  fs.writeFileSync(path.join(bin, 'nemia'), NEMIA, { mode: 0o755 });
  const log = path.join(bin, 'conditions.jsonl');
  const askedLog = path.join(bin, 'asked.jsonl');
  const file = path.join(bin, 'runs.json');
  fs.writeFileSync(file, runs);
  const outside = fs.realpathSync(scratch('wf-ci-watch-cwd-'));
  const ran = spawnSync(process.execPath, [SCRIPT, '--check', 'ci', ...flags, '--once'], {
    cwd: outside,
    env: {
      PATH: `${bin}${path.delimiter}${alone ?? process.env.PATH ?? ''}`,
      HOME: bin,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
      NEMIA_RUNS: file,
      NEMIA_LOG: log,
      NEMIA_ASKED: askedLog,
      ...gh.env(),
      ...more,
    },
    encoding: 'utf8',
    timeout: 60_000,
  });
  const written = (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : []).map((line) => {
    const argv = JSON.parse(line) as string[];
    const at = (flag: string) => argv[argv.indexOf(flag) + 1] ?? '';
    return {
      run: argv[1] ?? '',
      step: argv[2] ?? '',
      name: argv[3] ?? '',
      status: at('--status'),
      message: at('--message'),
      tried: at('--try'),
      unblock: argv.includes('--unblock') ? at('--unblock') : null,
      reason: argv.includes('--reason') ? at('--reason') : null,
      subject: argv.includes('--subject') ? at('--subject') : null,
      link: argv.includes('--link') ? at('--link') : null,
      remedies: argv.includes('--remedies') ? (JSON.parse(at('--remedies')) as Remedy[]) : null,
    };
  });
  const toNemia = (fs.existsSync(askedLog) ? fs.readFileSync(askedLog, 'utf8').split('\n').filter(Boolean) : []).map(
    (line) => JSON.parse(line) as string[],
  );
  const calls = gh.calls();
  assert.deepEqual(
    calls.filter((call) => call.cwd === outside),
    [],
    "no gh call is made from the watcher's own folder, which is no repository: each reads GitHub from the step's workspace",
  );
  return { code: ran.status, err: ran.stderr, written, calls, asked: toNemia };
}

/** The calls of `gh` whose words hold `words`. */
export const asked = (calls: readonly Called[], words: string) => calls.filter((call) => call.argv.join(' ').includes(words));
