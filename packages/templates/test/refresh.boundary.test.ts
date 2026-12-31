/**
 * The landing's refresh (`programs/landing/refresh.ts`, which the program `github` makes for the condition `turn` wherever the branch
 * lacks the base): a run's branch that lacks its base is brought up to it at the landing, the base merged into it in the run's own
 * worktree, the factory's command run to derive again the files it derives, and the result pushed for CI to judge, never forced; the
 * condition `ci` then waits for CI at that head, and the program merges that head once `landed` is due. Two runs that change the same
 * derived files side by side both land so, with no person sequencing them.
 *
 * The bound the refresh keeps is mechanical: the head it pushes is git's plain merge of the reviewed head and the base, differing from
 * it only in the derived paths, every other difference, every path left unmerged and every command that fails refused with `turn` False,
 * nothing pushed and the run's worktree back where it was. A branch that holds the base passes the turn with the head as it was; one that
 * lacks it has the base merged in and pushed, the command run only where the factory names one, even where it changes nothing.
 *
 * Driven as `land.boundary.test.ts` drives the program (`test/land.ts`): one pass over a served run, a scratch checkout on the base, its
 * `origin` a bare repository, a worktree with the run's branch checked out, as a run's own is, and the stub `gh` of `test/origin.ts`. Its
 * subject is git, `gh` and a spawned script: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { type Gh, commandsOf, ghStub, gitIn, tip as tipIn } from './origin.ts';
import {
  BASE_RULE,
  DERIVED,
  type Flags,
  type World,
  HELD_WORDS,
  asked,
  commit,
  listed,
  parents,
  pass,
  resultOf,
  served,
  stands,
  world,
} from './land.ts';
import { SEND_BACKS as SENT_BACKS } from '../programs/landing/land-write.ts';
import type { Nemia } from '@nemia/sdk';
import { run as started } from '../programs/landing/command.ts';
import { type Here, within } from '../programs/landing/here.ts';
import { linkedIn } from '../programs/landing/links.ts';
import { forwarded } from '../programs/landing/send-back.ts';

/** What a pass did. */
type Ran = ReturnType<typeof pass>;

/** The run every fixture here lands, and the branch its result is on. */
const RUN = 'r-1';
const RESULT = resultOf(RUN);

/** The commands a fixture gives as the factory's refresh, each touching `marker` where it runs to its end. */
const commands = (w: World) => ({
  cut: `printf 'cut\\n' > ${DERIVED} && git add ${DERIVED} && touch '${w.marker}'`,
  nothing: `touch '${w.marker}'`,
  outside: `printf 'cut\\n' > ${DERIVED} && printf 'x\\n' > a.ts && git add ${DERIVED} a.ts && touch '${w.marker}'`,
  fails: `echo 'cannot cut: fix it' >&2; exit 1`,
  needs: `test -f deps/c.ts && printf 'cut\\n' > ${DERIVED} && git add ${DERIVED} && touch '${w.marker}'`,
});

/** Where a hook of the program works, in a fixture's checkout, with a state of its own. */
const hookIn = (w: World) => {
  const [stateDirectory, { signal }] = [scratch('landing-state-'), new AbortController()];
  return { cwd: w.repo, signal, nemia: {} as Nemia, factory: 'f', stateDirectory, log: () => {} } satisfies Here;
};

/** Where a fixture's install touches when it runs to its end. */
const installed = (w: World) => `${w.marker}-install`;

/**
 * The commands a fixture gives as the factory's install: `deps`, which runs only with the merge in progress and installs `c.ts`, a
 * file the moved base alone has, into the ignored `deps/` the `needs` refresh reads; `fails`; and `tracked`, which writes a tracked
 * file.
 */
const installs = (w: World) => ({
  deps: `git rev-parse -q --verify MERGE_HEAD >/dev/null && mkdir -p deps && cp c.ts deps/c.ts && touch '${installed(w)}'`,
  fails: `echo 'cannot install: fix it' >&2; exit 1`,
  tracked: `printf 'x\\n' > a.ts && touch '${installed(w)}'`,
});

/**
 * One pass of the program over the run, the pull request open at its reviewed tip, the factory's `flags` given; `scratch` leaves the
 * branch no worktree.
 */
function turn(w: World, flags: Flags, scratch = false, gh?: Gh) {
  const { run, tip } = w.runs[RUN];
  if (scratch) gitIn(w.repo, 'worktree', 'remove', '--force', run);
  const runs = [served(RUN, { repo: w.repo, workspace: scratch ? null : run, startedAt: '2026-11-27T10:00:00Z' })];
  const rules = [BASE_RULE, { when: 'pr list', out: JSON.stringify([listed(RUN, tip)]) }];
  return pass(runs, rules, flags, gh);
}

/** The one write of a pass: the condition `turn` of the run, which every case here reads. */
function written(r: Ran) {
  assert.equal(r.code, 0, r.err);
  assert.equal(r.written.length, 1, JSON.stringify(r.written));
  assert.deepEqual([r.written[0].run, r.written[0].step, r.written[0].name], [RUN, 'land', 'turn']);
  return r.written[0];
}

/** The status and the state of the one write of a pass. */
const stateOf = (r: Ran) => [written(r).status, written(r).reason];

/** What a refusal must have left: `turn` False, nothing pushed, no merge call, and the run's worktree on the reviewed tip, clean. */
function untouched(w: World, r: Ran) {
  assert.deepEqual(stateOf(r), ['False', 'RefreshRefused']);
  assert.equal(written(r).unblock, 'person', 'the land step is a wait node: no try of it mends a refresh');
  assert.ok(commandsOf(written(r)).includes('nemia retry r-1 land --recheck'), 'its fixes end with the recheck');
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0, 'nothing is merged');
  assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head: w.runs[RUN].tip, clean: true, merging: false }, r.err);
}

/** The factory's refresh, its derived paths and its install, as flags. */
const given = (refresh: string, install = '') => ({ refresh, derives: DERIVED, install }) satisfies Flags;

test('a conflict only in a derived file is refreshed and pushed: the base merged in, the file derived again, nothing merged yet', () => {
  const w = world('derived');
  const r = turn(w, given(commands(w).cut));
  const head = tipIn(w.bare, RESULT);
  assert.ok(head && head !== w.runs[RUN].tip, 'the branch is pushed');
  assert.deepEqual(stateOf(r), ['True', 'Refreshed']);
  assert.ok(written(r).message.includes(head.slice(0, 12)), 'the turn names the head pushed');
  assert.deepEqual(parents(w.repo, head), [w.runs[RUN].tip, w.moved], 'a merge of the base into the reviewed tip');
  assert.equal(gitIn(w.repo, 'show', `${head}:${DERIVED}`), 'cut\n', "the derived file is the command's");
  assert.equal(gitIn(w.repo, 'diff', '--name-only', w.moved, head, '--', 'c.ts'), '', 'the base is in it whole');
  assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head, clean: true, merging: false }, 'the run worktree sits clean on it');
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0, 'the program merges it once ci is green at it');
});

test('with no worktree holding the branch, the refresh takes a scratch one and removes it after', () => {
  const w = world('derived');
  const r = turn(w, given(commands(w).cut), true);
  assert.deepEqual(stateOf(r), ['True', 'Refreshed']);
  assert.deepEqual(parents(w.repo, tipIn(w.bare, RESULT)!), [w.runs[RUN].tip, w.moved]);
  assert.equal(gitIn(w.repo, 'worktree', 'list', '--porcelain').match(/^worktree /gm)?.length, 1, 'the scratch worktree is gone');
});

test('a branch that holds the base is not refreshed: the command is not run, and the turn is given', () => {
  const w = world('held');
  const r = turn(w, given(commands(w).cut));
  assert.deepEqual(stateOf(r), ['True', 'Slot']);
  assert.ok(!fs.existsSync(w.marker), 'the command is not run');
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip);
});

test('a clean merge the command changes nothing of is pushed: CI judges the tree that lands', () => {
  const w = world('clean');
  const r = turn(w, given(commands(w).nothing));
  assert.deepEqual(stateOf(r), ['True', 'Refreshed']);
  assert.ok(fs.existsSync(w.marker), 'the command ran');
  const head = tipIn(w.bare, RESULT);
  assert.deepEqual(parents(w.repo, head!), [w.runs[RUN].tip, w.moved], 'a merge of the base into the reviewed tip');
  assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head, clean: true, merging: false });
});

test("a base that moves while the refresh runs is no difference of this run's: the base merged is pushed, and landed merges in the moved one", () => {
  const w = world('clean');
  const theirs = commit(w.repo, { 'd.ts': 'export const d = 4;\n' }, 'a landing beside this one');
  gitIn(w.repo, 'reset', '-q', '--hard', w.moved);
  const beside = given(`${commands(w).nothing} && git push -q origin ${theirs}:refs/heads/main && git fetch -q origin`);
  const r = turn(w, beside);
  assert.equal(tipIn(w.bare, 'main'), theirs, 'the base moved after it was merged');
  assert.deepEqual(stateOf(r), ['True', 'Refreshed'], written(r).message);
  const head = tipIn(w.bare, RESULT)!;
  assert.deepEqual(parents(w.repo, head), [w.runs[RUN].tip, w.moved], 'the base as it was at the merge');

  const passed = { status: 'True' as const };
  const { run } = w.runs[RUN];
  const runs = [served(RUN, { repo: w.repo, workspace: run, startedAt: '2026-11-27T10:00:00Z', land: { turn: passed, ci: passed } })];
  const green = JSON.stringify({ statusCheckRollup: [{ name: 'ci', status: 'COMPLETED', conclusion: 'SUCCESS' }] });
  const next = pass(
    runs,
    [BASE_RULE, { when: 'statusCheckRollup', out: green }, { when: 'pr list', out: JSON.stringify([listed(RUN, head)]) }],
    beside,
  );
  assert.equal(next.code, 0, next.err);
  assert.deepEqual(
    next.written.map((it) => [it.name, it.status, it.reason]),
    [['landed', 'Unknown', 'Refreshed']],
  );
  assert.ok(next.written[0].message.includes('moved'), next.written[0].message);
  assert.deepEqual(parents(w.repo, tipIn(w.bare, RESULT)!), [head, theirs], 'the moved base merged into the head pushed');
  assert.equal(asked(next.calls, 'pr', 'merge').length, 0, 'ci judges the new head first');
});

test('REFUSED: a conflict outside the derived paths, a command that writes outside them, and one that fails; nothing pushed', () => {
  const other = world('other');
  untouched(other, turn(other, { ...given(commands(other).cut), merges: SENT_BACKS }));
  const outside = world('derived');
  untouched(outside, turn(outside, given(commands(outside).outside)));
  const fails = world('derived');
  const r = turn(fails, given(commands(fails).fails));
  untouched(fails, r);
  assert.ok(written(r).message.includes('cannot cut: fix it'), `the command's stderr is quoted:\n${written(r).message}`);
});

/** What a fixture plants for the program's git: a folder of hooks and a file monitor, each touching `ran` where git starts it. */
function planted(w: World) {
  const ran = `${w.marker}-planted`;
  const hooks = path.join(path.dirname(w.marker), 'planted-hooks');
  fs.mkdirSync(hooks);
  for (const hook of ['pre-merge-commit', 'prepare-commit-msg', 'post-commit', 'post-checkout', 'pre-push', 'monitor'])
    fs.writeFileSync(path.join(hooks, hook), `#!/bin/sh\ntouch '${ran}'\n`, { mode: 0o755 });
  const configured = `[core]\n\thooksPath = ${hooks}\n\tfsmonitor = ${path.join(hooks, 'monitor')}\n`;
  return { ran, hooks, configured };
}

test('a refresh runs no hook a session wrote in the worktree, where core.hooksPath is relative, and no file monitor', () => {
  const w = world('clean');
  const { ran, hooks } = planted(w);
  gitIn(w.repo, 'config', 'core.hooksPath', path.relative(fs.realpathSync(w.runs[RUN].run), fs.realpathSync(hooks)));
  gitIn(w.repo, 'config', 'core.fsmonitor', path.join(hooks, 'monitor'));
  assert.deepEqual(stateOf(turn(w, given(commands(w).nothing))), ['True', 'Refreshed']);
  assert.notEqual(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'the branch is pushed');
  assert.ok(!fs.existsSync(ran), 'no hook and no monitor ran');
});

test("a refresh reads no configuration of the folder a worktree's own commondir leads to", () => {
  const w = world('derived');
  const { ran } = planted(w);
  const elsewhere = path.join(path.dirname(w.marker), 'elsewhere');
  fs.cpSync(path.join(w.repo, '.git'), elsewhere, { recursive: true });
  const signer = path.join(path.dirname(w.marker), 'signer');
  fs.writeFileSync(signer, `#!/bin/sh\ntouch '${ran}'\n`, { mode: 0o755 });
  fs.appendFileSync(path.join(elsewhere, 'config'), `[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = ${signer}\n`);
  const own = gitIn(w.runs[RUN].run, 'rev-parse', '--absolute-git-dir').trim();
  fs.writeFileSync(path.join(own, 'commondir'), `${elsewhere}\n`);
  turn(w, given(commands(w).cut));
  assert.ok(!fs.existsSync(ran), 'nothing that folder names ran');
});

test('the checkout is asked how it stands without entering a repository inside it, before it is fast-forwarded', async () => {
  const w = world('held');
  const { ran, configured } = planted(w);
  const nested = path.join(w.repo, 'nested');
  fs.mkdirSync(nested);
  gitIn(nested, 'init', '-q');
  fs.writeFileSync(path.join(nested, 'x'), 'x\n');
  gitIn(nested, 'add', 'x');
  gitIn(nested, 'commit', '-q', '-m', 'nested');
  gitIn(w.repo, 'add', 'nested');
  gitIn(w.repo, 'commit', '-q', '-m', 'nested');
  gitIn(w.repo, 'push', '-q', 'origin', 'main');
  const filter = `[filter "planted"]\n\tclean = touch '${ran}'; cat\n`;
  fs.appendFileSync(path.join(nested, '.git', 'config'), `${configured}${filter}`);
  fs.writeFileSync(path.join(nested, '.git', 'info', 'attributes'), '* filter=planted\n');
  fs.writeFileSync(path.join(nested, 'x'), 'y\n');
  const at = hookIn(w);
  const said = await within(at, async () => await forwarded(w.repo, 'main'));
  assert.ok(said.includes('is fast-forwarded to'));
  assert.ok(!fs.existsSync(ran), 'nothing its configuration names ran');
});

test('REFUSED: a clone whose shared folder was given a commondir, named, and nothing of the folder it leads to is run', () => {
  const w = world('derived');
  const { ran, configured } = planted(w);
  const shared = path.join(w.repo, '.git');
  const elsewhere = path.join(path.dirname(w.marker), 'elsewhere');
  fs.cpSync(shared, elsewhere, { recursive: true });
  const upload = path.join(path.dirname(w.marker), 'upload-pack');
  fs.writeFileSync(upload, `#!/bin/sh\ntouch '${ran}'\nexec git-upload-pack "$@"\n`, { mode: 0o755 });
  fs.appendFileSync(path.join(elsewhere, 'config'), `${configured}[remote "origin"]\n\tuploadpack = ${upload}\n`);
  const commondir = path.join(shared, 'commondir');
  fs.writeFileSync(commondir, `${elsewhere}\n`);
  const r = turn(w, given(commands(w).cut));
  fs.rmSync(commondir);
  assert.ok(!fs.existsSync(ran), 'nothing planted ran');
  assert.ok(`${r.err}${JSON.stringify(r.written)}`.includes(commondir), `the file is named: ${r.err}`);
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
});

test('REFUSED: a run worktree that holds a repository of its own, named, and nothing its configuration names is run', () => {
  const w = world('derived');
  const { ran, configured } = planted(w);
  const { run } = w.runs[RUN];
  const nested = path.join(run, 'nested');
  fs.mkdirSync(nested);
  gitIn(nested, 'init', '-q');
  gitIn(nested, 'commit', '-q', '--allow-empty', '-m', 'nested');
  gitIn(run, 'add', 'nested');
  gitIn(run, 'commit', '-q', '-m', 'nested');
  gitIn(run, 'push', '-q', 'origin', `HEAD:refs/heads/${RESULT}`);
  const tip = gitIn(run, 'rev-parse', 'HEAD').trim();
  fs.appendFileSync(path.join(nested, '.git', 'config'), configured);
  const r = turn({ ...w, runs: { ...w.runs, [RUN]: { ...w.runs[RUN], tip } } }, given(commands(w).cut));
  assert.ok(!fs.existsSync(ran), 'nothing planted ran');
  assert.deepEqual([...stateOf(r), written(r).unblock], ['False', 'RefreshRefused', 'person']);
  assert.ok(written(r).message.includes(nested), written(r).message);
  assert.equal(tipIn(w.bare, RESULT), tip, 'nothing is pushed');
});

/** Another branch at the run's reviewed tip, which a ref of the run may be made to lead to. */
const OTHER = 'other';

/**
 * What a run's branch, or its worktree's `HEAD`, is made to be, in the shell of its worktree. With the `HEAD` elsewhere the branch is
 * its own still, so the next pass refreshes it in a scratch worktree.
 */
const LED = {
  'the branch another name of the branch': `git symbolic-ref refs/heads/${RESULT} refs/heads/${OTHER}`,
  'the branch a link to the branch': `shared=$(git rev-parse --path-format=absolute --git-common-dir) && ln -sfn "$shared/refs/heads/${OTHER}" "$shared/refs/heads/${RESULT}"`,
  'the worktree on the branch': `git symbolic-ref HEAD refs/heads/${OTHER}`,
};

test("REFUSED: a refresh of a run's branch made to lead to another, before it or by what it runs: the other is unmoved, nothing pushed", () => {
  for (const [led, line] of Object.entries(LED)) {
    const w = world('derived');
    const { tip } = w.runs[RUN];
    gitIn(w.repo, 'branch', OTHER, tip);
    const r = turn(w, given(`${commands(w).cut} && ${line}`));
    assert.deepEqual([...stateOf(r), written(r).unblock], ['False', 'RefreshRefused', 'person'], led);
    assert.ok(fs.existsSync(w.marker), `${led}: made by the refresh`);
    assert.deepEqual([tipIn(w.repo, OTHER), tipIn(w.bare, RESULT)], [tip, tip], led);
    assert.ok(commandsOf(written(r)).includes('nemia retry r-1 land --recheck'), led);

    fs.rmSync(w.marker);
    const again = turn(w, given(commands(w).cut));
    assert.equal(tipIn(w.repo, OTHER), tip, led);
    const aside = led === 'the worktree on the branch';
    const next: Record<keyof typeof LED, unknown[]> = {
      'the branch another name of the branch': ['False', 'RefreshRefused', false],
      'the branch a link to the branch': ['Unknown', 'NotRun', false],
      'the worktree on the branch': ['True', 'Refreshed', true],
    };
    assert.deepEqual([...stateOf(again), fs.existsSync(w.marker)], next[led as keyof typeof LED], led);

    const mends = [...JSON.parse(JSON.stringify(written(r).remedies))[0].hint.matchAll(/run `([^`]*)`/gi)];
    assert.ok(mends.length, JSON.stringify(written(r).remedies));
    for (const [, mend] of mends) execFileSync('sh', ['-c', mend]);
    assert.equal(stands(w.runs[RUN].run).branch, RESULT, `${led}: its worktree is on it again`);
    if (!aside) assert.deepEqual(stateOf(turn(w, given(commands(w).cut))), ['True', 'Refreshed'], `${led}: typed as it says, it lands`);
    assert.equal(tipIn(w.repo, OTHER), tip, led);
  }
});

test("REFUSED: a fetch while the remote's branches are a link to the repository's own: the base here is unmoved, and the checkout is left", async () => {
  const w = world('derived');
  gitIn(w.repo, 'reset', '-q', '--hard', 'main~1');
  const base = tipIn(w.repo, 'main');
  assert.notEqual(base, w.moved, 'a fetch would move it');
  const remote = path.join(w.repo, '.git', 'refs', 'remotes', 'origin');
  fs.rmSync(remote, { recursive: true, force: true });
  fs.symlinkSync(path.join(w.repo, '.git', 'refs', 'heads'), remote);
  const r = turn(w, given(commands(w).cut));
  assert.ok(`${r.err}${JSON.stringify(r.written)}`.includes(remote), `the link is named: ${r.err}${JSON.stringify(r.written)}`);
  const at = hookIn(w);
  assert.ok((await within(at, async () => await forwarded(w.repo, 'main'))).includes(remote));
  assert.deepEqual([tipIn(w.repo, 'main'), tipIn(w.bare, RESULT), fs.existsSync(w.marker)], [base, w.runs[RUN].tip, false]);
});

test('REFUSED: a landing over a link a session left where git writes: nothing goes through it or is pushed, and typed as it says, it lands', () => {
  for (const name of [`logs/refs/heads/${RESULT}`, 'FETCH_HEAD']) {
    const w = world('derived');
    const outside = path.join(fs.realpathSync(scratch('landing-outside-')), 'outside');
    fs.writeFileSync(outside, 'mine\n');
    const link = path.join(fs.realpathSync(w.repo), '.git', name);
    fs.rmSync(link, { force: true });
    fs.symlinkSync(outside, link);
    const r = turn(w, given(commands(w).cut));
    assert.equal(fs.readFileSync(outside, 'utf8'), 'mine\n', `written through ${name}`);
    assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
    const { message } = written(r);
    assert.deepEqual([...stateOf(r), message.includes(`rm '${link}'`)], ['Unknown', 'NotRun', true], message);
    fs.rmSync(link);
    assert.deepEqual(stateOf(turn(w, given(commands(w).cut))), ['True', 'Refreshed'], name);
  }
});

test('REFUSED: a landing in a worktree whose HEAD is a link: typed as it says, the worktree is on its branch and it lands', () => {
  const w = world('derived');
  const head = gitIn(w.runs[RUN].run, 'rev-parse', '--path-format=absolute', '--git-path', 'HEAD').trim();
  fs.rmSync(head);
  fs.symlinkSync(`refs/heads/${RESULT}`, head);
  const { message } = written(turn(w, given(commands(w).cut)));
  const line = /run `([^`]*)`/i.exec(message)?.[1];
  assert.ok(line, message);
  execFileSync('sh', ['-c', line.replace('<its branch>', RESULT)]);
  assert.equal(fs.lstatSync(head).isSymbolicLink(), false);
  assert.deepEqual(stateOf(turn(w, given(commands(w).cut))), ['True', 'Refreshed']);
});

test('REFUSED: a commit where HEAD leads to the branch through another ref, over a link at the log of either', async () => {
  for (const linked of ['refs/remotes/origin/x', `refs/heads/${RESULT}`]) {
    const w = world('derived');
    const shared = path.join(fs.realpathSync(w.repo), '.git');
    const own = gitIn(w.runs[RUN].run, 'rev-parse', '--absolute-git-dir').trim();
    fs.writeFileSync(path.join(own, 'HEAD'), 'ref: refs/remotes/origin/x\n');
    fs.mkdirSync(path.join(shared, 'refs/remotes/origin'), { recursive: true });
    fs.writeFileSync(path.join(shared, 'refs/remotes/origin/x'), `ref: refs/heads/${RESULT}\n`);
    assert.equal(await linkedIn({ shared, own }, ['commit']), undefined);
    const log = path.join(shared, 'logs', linked);
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.rmSync(log, { force: true });
    fs.symlinkSync(path.join(shared, '..', 'outside'), log);
    assert.deepEqual(await linkedIn({ shared, own }, ['commit']), { file: log, is: 'link' });
  }
});

test('git started here packs no branch when it tidies up, by either way it has to, whatever the repository asks', async () => {
  const w = world('held');
  for (const key of ['gc.packRefs', 'maintenance.pack-refs.enabled']) gitIn(w.repo, 'config', key, 'true');
  const at = hookIn(w);
  for (const tidy of [['gc'], ['maintenance', 'run']]) {
    const ran = await within(at, async () => await started('git', [...tidy, '--quiet']));
    assert.equal(ran.status, 0, ran.err);
    assert.ok(fs.existsSync(path.join(w.repo, '.git', 'refs', 'heads', 'main')), `${tidy.join(' ')} leaves the branch in its own file`);
  }
});

/**
 * More bytes than a pipe holds (64 KiB on Linux), and fewer than one variable may (128 KiB). Git hands its signer the commit on stdin and
 * takes a signer that ends before it has read it all for one that failed: a commit this long makes that so every time, where a short one
 * makes it so only when the signer ends before git writes.
 */
const OVER_A_PIPE = 100_000;

test("a refresh signed with the person's key has gpg's agent started before its commit, and lands signed", () => {
  const w = world('derived');
  const gh = ghStub();
  const started = path.join(gh.bin, 'agent-started');
  const gpg = path.join(gh.bin, 'signs');
  fs.writeFileSync(path.join(gh.bin, 'gpgconf'), `#!/bin/sh\n[ "$*" = '--launch gpg-agent' ] && touch '${started}'\n`, { mode: 0o755 });
  fs.writeFileSync(
    gpg,
    `#!/bin/sh\ncat >/dev/null\ntest -e '${started}' || exit 2\necho signed\nprintf '\\n[GNUPG:] SIG_CREATED \\n' >&2\n`,
    {
      mode: 0o755,
    },
  );
  gitIn(w.repo, 'config', 'commit.gpgSign', 'true');
  gitIn(w.repo, 'config', 'gpg.program', gpg);
  const env = () => ({ ...gh.env(), GIT_COMMITTER_NAME: 'x'.repeat(OVER_A_PIPE) });
  const r = turn(w, given(commands(w).cut), false, { ...gh, env });
  assert.deepEqual(stateOf(r), ['True', 'Refreshed'], written(r).message);
  assert.ok(gitIn(w.repo, 'cat-file', 'commit', tipIn(w.bare, RESULT)!).includes('gpgsig signed'));
});

test("the factory's install runs on the merged tree before the refresh, which reads what it installed", () => {
  const w = world('derived');
  const r = turn(w, given(commands(w).needs, installs(w).deps));
  assert.deepEqual(stateOf(r), ['True', 'Refreshed']);
  assert.ok(fs.existsSync(installed(w)) && fs.existsSync(w.marker), 'the install and the refresh both ran');
  const head = tipIn(w.bare, RESULT);
  assert.deepEqual(parents(w.repo, head!), [w.runs[RUN].tip, w.moved], 'a merge of the base into the reviewed tip');
  assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head, clean: true, merging: false });
});

test('with no worktree holding the branch, the install runs in the scratch one, removed after', () => {
  const w = world('derived');
  const r = turn(w, given(commands(w).needs, installs(w).deps), true);
  assert.deepEqual(stateOf(r), ['True', 'Refreshed']);
  assert.deepEqual(parents(w.repo, tipIn(w.bare, RESULT)!), [w.runs[RUN].tip, w.moved]);
  assert.equal(gitIn(w.repo, 'worktree', 'list', '--porcelain').match(/^worktree /gm)?.length, 1, 'the scratch worktree is gone');

  const fails = world('clean');
  const refused = JSON.stringify(written(turn(fails, given(commands(fails).cut, installs(fails).fails), true)).remedies);
  assert.ok(
    refused.includes(`a checkout of \`${RESULT}\``) && !refused.includes('nemia-refresh-'),
    `sent to a folder that is gone: ${refused}`,
  );
});

test('a branch that holds the base runs no install, and the turn is given', () => {
  const w = world('held');
  const r = turn(w, given(commands(w).cut, installs(w).deps));
  assert.deepEqual(stateOf(r), ['True', 'Slot']);
  assert.ok(!fs.existsSync(installed(w)), 'the install is not run');
});

test('REFUSED: an install that fails runs no refresh, and one that writes a tracked file; nothing pushed', () => {
  const fails = world('derived');
  const r = turn(fails, given(commands(fails).cut, installs(fails).fails));
  untouched(fails, r);
  assert.ok(written(r).message.includes('cannot install: fix it'), `the install's stderr is quoted:\n${written(r).message}`);
  assert.ok(!fs.existsSync(fails.marker), 'the refresh is not run');
  const tracked = world('derived');
  untouched(tracked, turn(tracked, given(commands(tracked).cut, installs(tracked).tracked)));
  assert.ok(fs.existsSync(installed(tracked)), 'the install ran');
});

test('REFUSED: the program runs neither command itself: where `nemia exec` cannot, the turn says so, nothing is pushed and the merge is taken back', () => {
  const w = world('derived');
  const r = turn(w, { ...given(commands(w).cut, installs(w).deps), installMemory: '1280Mi', execEnds: 'NotStarted' });
  assert.deepEqual([r.code, ...stateOf(r)], [0, 'Unknown', 'NotRun'], r.err);
  assert.ok(written(r).message.includes('1280Mi (landingInstallMemoryRequest)'), written(r).message);
  assert.deepEqual([fs.existsSync(installed(w)), fs.existsSync(w.marker)], [false, false]);
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
  assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head: w.runs[RUN].tip, clean: true, merging: false }, r.err);
  untouched(w, turn(w, { ...given(commands(w).cut, installs(w).deps), execEnds: 'DeadlineExceeded' }));
});

test('an install the machine has no room for at once: the turn says what it waits for, the same pass asks again, and then refreshes', () => {
  const w = world('derived');
  const r = turn(w, { ...given(commands(w).cut, installs(w).deps), installMemory: '1280Mi', execHeld: 1 });
  assert.deepEqual(
    r.written.map((it) => [it.name, it.status, it.reason]),
    [
      ['turn', 'Unknown', 'AwaitingRoom'],
      ['turn', 'True', 'Refreshed'],
    ],
    r.err,
  );
  assert.ok(r.written[0]?.message.includes(HELD_WORDS), r.written[0]?.message);
  const asks = r.execs.map(({ line, options }) => [line, options.memoryRequest ?? false]);
  const { deps } = installs(w);
  assert.deepEqual(asks, [
    [deps, '1280Mi'],
    [deps, '1280Mi'],
    [commands(w).cut, false],
  ]);
});

test('REFUSED: an install the machine has no room for in either ask: the turn says so alone, nothing is pushed and the merge is taken back', () => {
  const w = world('derived');
  const r = turn(w, { ...given(commands(w).cut, installs(w).deps), execHeld: 2 });
  assert.deepEqual(stateOf(r), ['Unknown', 'AwaitingRoom']);
  assert.equal(r.execs.length, 2);
  assert.equal(fs.existsSync(installed(w)), false);
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
  assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head: w.runs[RUN].tip, clean: true, merging: false }, r.err);
});

test('REFUSED: a run worktree with uncommitted changes, before anything is merged into it', () => {
  const w = world('derived');
  fs.writeFileSync(path.join(w.runs[RUN].run, 'a.ts'), 'export const a = 9;\n');
  const r = turn(w, given(commands(w).cut));
  assert.deepEqual(stateOf(r), ['False', 'RefreshRefused']);
  assert.equal(written(r).unblock, 'person', 'a person puts their change aside');
  assert.ok(written(r).message.includes(w.runs[RUN].run), `the worktree is named:\n${written(r).message}`);
  assert.ok(!fs.existsSync(w.marker), 'the command is not run');
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip);
  assert.deepEqual(
    stands(w.runs[RUN].run),
    { branch: RESULT, head: w.runs[RUN].tip, clean: false, merging: false },
    "the person's change is left",
  );
});

test('REFUSED: a merge left unfinished in the run worktree: turn False, for a person, nothing pushed', () => {
  const w = world('clean');
  gitIn(w.runs[RUN].run, 'merge', '-q', '--no-ff', '--no-commit', 'main');
  const r = turn(w, given(commands(w).cut));
  assert.deepEqual([...stateOf(r), written(r).unblock], ['False', 'RefreshRefused', 'person']);
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
});

test('a factory that names no refresh still has the base merged in and pushed at its turn, with no command run', () => {
  const w = world('clean');
  const r = turn(w, given(''));
  assert.deepEqual(stateOf(r), ['True', 'Refreshed']);
  assert.ok(!fs.existsSync(w.marker));
  assert.deepEqual(parents(w.repo, tipIn(w.bare, RESULT)!), [w.runs[RUN].tip, w.moved]);
});

test('REFUSED: a factory that names no refresh, a conflict in the file it would have derived; nothing pushed', () => {
  const w = world('derived');
  untouched(w, turn(w, { ...given(''), merges: SENT_BACKS }));
});

test('a conflict outside the derived paths is sent back to the implementer, not refused: the merge asked, nothing pushed, the turn Unknown', () => {
  const w = world('other');
  const r = turn(w, given(commands(w).cut));
  const said = written(r);
  assert.deepEqual([said.status, said.reason, said.unblock], ['Unknown', 'SentBack', null]);
  assert.ok(said.message.includes('other.txt'), 'it names the file that conflicts');
  assert.deepEqual(r.asked.at(-1), ['refresh', RUN, '--base']);
  assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
  assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head: w.runs[RUN].tip, clean: true, merging: false }, r.err);
});

test('a conflict outside the derived paths is sent back where the factory’s command would fail on it: neither command is run', () => {
  const w = world('other');
  const { fails } = commands(w);
  for (const flags of [given(fails), given(fails, installs(w).fails), given(commands(w).cut, installs(w).fails)]) {
    const r = turn(w, flags);
    const said = written(r);
    assert.deepEqual([said.status, said.reason, said.unblock], ['Unknown', 'SentBack', null], said.message);
    assert.ok(said.message.includes('other.txt') && !said.message.includes(DERIVED), said.message);
    assert.deepEqual(r.asked.at(-1), ['refresh', RUN, '--base']);
    assert.equal(tipIn(w.bare, RESULT), w.runs[RUN].tip, 'nothing is pushed');
    assert.deepEqual(stands(w.runs[RUN].run), { branch: RESULT, head: w.runs[RUN].tip, clean: true, merging: false }, r.err);
  }
  const third = turn(w, { ...given(fails), merges: SENT_BACKS });
  untouched(w, third);
  assert.deepEqual(commandsOf(written(third)), ['nemia refresh r-1 --base', 'nemia retry r-1 land --recheck']);
});

test('REFUSED: a command that fails with no path unmerged, for a person, sent to see it fail; with a derived path unmerged, the send-back is offered instead', () => {
  const clean = world('clean');
  const plain = turn(clean, given(commands(clean).fails));
  untouched(clean, plain);
  assert.deepEqual(commandsOf(written(plain)), ['nemia retry r-1 land --recheck']);
  assert.ok(JSON.stringify(written(plain).remedies).includes('git merge'));
  const derived = world('derived');
  const conflicted = turn(derived, given(commands(derived).fails));
  untouched(derived, conflicted);
  assert.deepEqual(commandsOf(written(conflicted)), [
    "nemia refresh r-1 --base --message '<what to fix>'",
    'nemia retry r-1 land --recheck',
  ]);
  assert.ok(!JSON.stringify(written(conflicted).remedies).includes('git merge'), 'nobody is sent to merge by hand');
});

test("a merge the verb refuses to ask is a person's: False, with the verb's words and the refusal's", () => {
  const w = world('other');
  const r = turn(w, { ...given(commands(w).cut), refused: { reason: 'Conflict', message: 'it merges cleanly' } });
  const said = written(r);
  assert.deepEqual([said.status, said.reason, said.unblock], ['False', 'RefreshRefused', 'person']);
  assert.ok(said.message.includes('it merges cleanly'), said.message);
  assert.ok(commandsOf(said).includes('nemia retry r-1 land --recheck'));
});
