/**
 * What is left of the pull request in sdlc's checks, now that the `ci-watch` program pushes and opens it
 * (`ci-watch-pushed.boundary.test.ts`): `declares-ci` (`github-landing/carried/pull-request.ts`), whether a CI context will judge the
 * round, run in a scratch repository with a worktree of its own, no remote and no `gh` on the PATH; and build's implement check, read off
 * sdlc as a factory gets it, rendered by `nemia factory add --template` and the controller on a scratch store, which pushes nothing on
 * GitHub or in the checkout.
 *
 * Its subject is git and a spawned script: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkflows } from 'agent-orchestrator';
import { factoryText } from 'agent-orchestrator/testing';
import { checkArgv } from 'agent-orchestrator/run';
import { scratch } from 'test-kit/scratch';
import { copyOf, GITHUB_CARRIED, onGithub, rendered } from './template.ts';
import { bareOrigin, ghStub, gitIn, passing, tip } from './origin.ts';

/** The template these scripts ship in. */
const SDLC = path.join(import.meta.dirname, '..', 'sdlc');

/** The carried folder, where the script and the helpers it shares with the landing are kept once. */
const CARRIED = GITHUB_CARRIED;

const SCRIPT = path.join(CARRIED, 'pull-request.ts');

/** sdlc as a factory gets it: the factory's rendered tree, and the scratch store it is in. */
type Rendered = { tree: string; store: string; name: string };

/**
 * A step's checks as one shell line, each joined to the one before it by `&&`: the order the pass runs sdlc's chained checks in, each
 * filed only once the one above it passed, so the line refuses where the first refusing check would; the step's `check:` where it has one.
 */
const chainOf = (step: { check?: string; checks?: readonly { run?: string | undefined }[] } | undefined) =>
  step?.checks ? step.checks.flatMap((c) => c.run ?? []).join(' && ') : step?.check;

/** The steps of the rendered tree's `workflow`, read as a start of it in the factory reads them: with the factory's hires. */
function stepsOf(at: Rendered, workflow: string) {
  const { hires } = JSON.parse(fs.readFileSync(path.join(at.tree, 'factory.json'), 'utf8')) as { hires: Record<string, string> };
  const agents = Object.fromEntries(
    Object.entries(hires).flatMap(([step, agent]) => (step.startsWith(`${workflow}/`) ? [[step.slice(workflow.length + 1), agent]] : [])),
  );
  const record = JSON.parse(factoryText(at.store, at.name) ?? '{}') as { settings?: Record<string, string | number | boolean> };
  return loadWorkflows(
    path.join(at.tree, 'workflows', workflow),
    { home: at.store },
    { factory: 'sdlc', workflow, agents, settings: record.settings },
  );
}

/**
 * sdlc rendered the two ways the implement checks and notes are read here, applied on one scratch store and rendered by one `nemia
 * up` (`rendered`), the first test that asks rendering them: on GitHub with a round check and a CI context of its own, and in the checkout
 * with a stub's name for its local check.
 */
let rendering: Promise<Record<'round' | 'local', Rendered>> | undefined;
const renders = () =>
  (rendering ??= (async () => {
    const all = await rendered([
      {
        name: 'round',
        template: copyOf(SDLC),
        ...onGithub(['roundCheck=round-check --all', 'ciCheck=gate']),
      },
      { name: 'local', template: copyOf(SDLC), sets: ['localCheck=local-check'] },
    ]);
    const treeOf = (name: 'round' | 'local') => {
      const at = all[name];
      assert.ok(at?.tree, `${name} was rendered: ${JSON.stringify(at?.conditions)}`);
      return { tree: at.tree, store: at.store, name };
    };
    return { round: treeOf('round'), local: treeOf('local') };
  })());

/** A place to push from: a scratch repository on `branch`, its `origin` a bare repository, and a stub `gh` answering `rules`. */
function placed({ branch = 'wf/r-1/run', remote = true } = {}) {
  const repo = scratch('wf-pr-repo-');
  gitIn(repo, 'init', '-q', '-b', branch);
  fs.writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
  gitIn(repo, 'add', '-A');
  gitIn(repo, 'commit', '-qm', 'work');
  const bare = remote ? bareOrigin(repo) : undefined;
  return { repo, bare, branch, gh: ghStub(passing(repo)) };
}

/** Run the script in the worktree `cwd` with `args`, git alone on the PATH: its exit. */
function declares(cwd: string, ...args: string[]) {
  const bin = scratch('wf-pr-git-');
  fs.symlinkSync(execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim(), path.join(bin, 'git'));
  const ran = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    env: { PATH: bin, HOME: cwd, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    encoding: 'utf8',
    timeout: 60_000,
  });
  return ran.status;
}

test('declares-ci passes where HEAD or the base the checkout is on declares a CI workflow, with no gh and no remote; REFUSED where neither does, and for any other verb', () => {
  const ci = (repo: string) => {
    fs.mkdirSync(path.join(repo, '.github', 'workflows'), { recursive: true });
    fs.writeFileSync(path.join(repo, '.github', 'workflows', 'ci.yml'), 'name: ci\n');
    gitIn(repo, 'add', '-A');
    gitIn(repo, 'commit', '-qm', 'ci');
  };
  const worked = ({ base, head }: { base: boolean; head: boolean }) => {
    const { repo } = placed({ branch: 'main', remote: false });
    const run = path.join(scratch('wf-pr-run-'), 'run');
    gitIn(repo, 'worktree', 'add', '-q', '-b', 'wf/r-1/run', run);
    if (base) ci(repo);
    if (head) ci(run);
    return run;
  };
  assert.equal(declares(worked({ base: false, head: true }), 'declares-ci'), 0);
  assert.equal(declares(worked({ base: true, head: false }), 'declares-ci'), 0, 'a change turns the gate of its base off by no removal');
  assert.equal(declares(worked({ base: false, head: false }), 'declares-ci'), 1);
  const both = worked({ base: true, head: true });
  for (const args of [['branch'], ['push'], [], ['declares-ci', 'x']]) assert.equal(declares(both, ...args), 1, args.join(' '));
});

test("build's implement check, rendered on GitHub, waits on the push before its round check and on CI after it, and runs no suite, no e2e and no push itself", async () => {
  const at = (await renders()).round;
  const implement = stepsOf(at, 'build').find((step) => step.name === 'implement');
  assert.deepEqual(
    implement?.checks?.slice(-3).map((c) => [c.name, c.condition ?? c.run]),
    [
      ['push', 'pushed'],
      ['round', '{ round-check --all; }'],
      ['ci', 'ci'],
    ],
    "the push is before the round check, so CI's wall time overlaps the local gates",
  );
  const frozen = chainOf(implement) ?? '';
  const clauses = [...frozen.matchAll(/node\s+"\$\{WF_CARRIED_FILES:\?[^}]*\}\/([\w-]+\.ts)"\s+(\w+)?/g)].map(
    ([, script, verb]) => `${script} ${verb}`,
  );
  assert.deepEqual(clauses, ['probe.ts check', 'parts.ts check']);
  assert.doesNotMatch(frozen, /npm test|npm run e2e/, "the suite is CI's, on the pushed commit");
});

test('no note, instruction or schema of the implement and review steps, rendered on GitHub, asks an agent to push, to open a pull request or to give its address', async () => {
  const at = (await renders()).round;
  const files = ['build', 'quick'].flatMap((workflow) =>
    ['implement.md', 'review.md', 'implement.schema.json'].map((name) => path.join(at.tree, 'workflows', workflow, name)),
  );
  for (const file of [...files, ...['grace', 'agora'].map((name) => path.join(at.tree, 'workflows', 'agents', `${name}.md`))])
    assert.doesNotMatch(
      fs.readFileSync(file, 'utf8'),
      /\bpullRequest\b|pr-body|create_pull_request|update_pull_request|pull-request\.ts"? (?:branch|push)/,
      file,
    );
});

test("REFUSED at shipped defaults, in the checkout: build's implement check runs the probes, then the local check, pushes nothing and calls no gh", async () => {
  const at = (await renders()).local;
  const check = chainOf(stepsOf(at, 'build').find((step) => step.name === 'implement'));
  assert.equal(typeof check, 'string', "sdlc's build has an implement step with a check");
  const place = placed();
  fs.writeFileSync(path.join(place.gh.bin, 'claude'), '#!/bin/sh\necho "[]"\n', { mode: 0o755 });
  const run = (exit: number) => {
    fs.writeFileSync(path.join(place.gh.bin, 'local-check'), `#!/bin/sh\necho "local check ran"\nexit ${exit}\n`, { mode: 0o755 });
    const [cmd, ...argv] = checkArgv(check!);
    const ran = spawnSync(cmd, argv, {
      cwd: place.repo,
      env: {
        PATH: `${place.gh.bin}${path.delimiter}${process.env.PATH ?? ''}`,
        HOME: place.repo,
        TMPDIR: scratch('wf-pr-tmp-'),
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_NOSYSTEM: '1',
        WF_RUN: 'r-1',
        WF_CARRIED_FILES: path.join(at.tree, 'workflows', 'carried'),
        ...place.gh.env(),
      },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 120_000,
    });
    return { code: ran.status, out: ran.stdout, err: ran.stderr };
  };
  const passed = run(0);
  assert.equal(passed.code, 0, passed.out + passed.err);
  const probes = passed.out.search(/no live probe of run r-1/);
  assert.ok(probes >= 0 && probes < passed.out.indexOf('local check ran'), `the probes, then the local check:\n${passed.out}`);
  assert.deepEqual(place.gh.calls(), [], 'no gh');
  assert.equal(tip(place.bare!, place.branch), null, 'and nothing is pushed');
  const red = run(3);
  assert.notEqual(red.code, 0, red.out);
  assert.equal(tip(place.bare!, place.branch), null);
});
