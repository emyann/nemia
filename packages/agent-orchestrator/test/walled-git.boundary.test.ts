/**
 * A step's git, behind the wall: a session in a worktree the git place cut runs `git status`, `git add`, `git commit` and `git fetch`,
 * and the commit is in the repository; it merges its base, and rebases and cherry-picks; and one that plants what git would run, or read
 * its configuration from, has none of it run by the git place on the host. The one proof where the git place's answer (`beside`), the
 * filing's mounts (`filedConfig`) and the runtime's wall meet, on real git, the daemon's own engine and its command harness, with the
 * machine's own wall back on PATH, which the suite's seat hides (`pathWithWall`).
 * The repository and the identity its commits are signed with lie in the home, which the wall keeps from a session, and the worktree in the
 * store, which it keeps too; so each mount taken away fails the commit. And a session after a step that left no
 * artifacts folder starts. And the git of the host itself, which writes behind a wall of its own: a link put in its way once it was looked
 * for, by a stand-in for git first on PATH, leads it to no write outside the repository; and what the person's sign-in and keys need still
 * works. Skipped where the machine cannot wall, never on CI.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { until, WAITED } from 'agent-runtime/testing';
import { KEPT_WORDS } from '../place/git/git.ts';
import type { PlaceRequests } from '../src/place/place.ts';
import { filedConfig } from '../src/filed/filed.ts';
import { parseWorkflow, type StepSpec } from '../src/workflow.ts';
import { GIT_IDENTITY } from './ambient.ts';
import { gitWorld } from './git-world.ts';
import { builtinGitPlace } from '../src/place/builtin.verb.ts';
import { settledOn, walls, worktreeCut } from './walled.ts';

if (!walls && !process.env.CI) console.warn('walled-git.boundary.test.ts is skipped: this machine cannot wall a session');

type Mount = { path: string; readOnly: boolean; from?: string; backendOnly?: true; ruled?: true };

/**
 * The worktree of a step of the frontmatter `lines` (`worktreeCut`), its own files directory, and what its filing mounts there, `before`
 * the steps it may come after, `cloned` done to the repository before the worktree is cut.
 */
const cut = (t: TestContext, lines = '', before: readonly StepSpec[] = [], cloned?: (repo: string) => void) =>
  mounted(worktreeCut(t, 'look', cloned), lines, before);

/** `at` with its step's own files directory, and what a filing of that step in its workspace mounts there. */
const mounted = (at: ReturnType<typeof worktreeCut>, lines = '', before: readonly StepSpec[] = []) => {
  const { root, workspace, beside } = at;
  const step = parseWorkflow('look', `---\nkind: step\nplace: git\n${lines}---\nLook.\n`);
  const runArtifacts = path.join(root, 'runs', 'r-1', 'artifacts');
  const own = path.join(runArtifacts, 'look');
  fs.mkdirSync(own, { recursive: true });
  const { mounts = [] } = filedConfig(
    step,
    [...before, step],
    { gates: [] },
    { model: undefined, budgetUsd: undefined, runArtifacts, inbox: path.join(root, 'inbox'), workspace, beside, own: {} },
  );
  return { ...at, own, mounts: mounts as Mount[] };
};

/**
 * `script` run by the daemon's engine in the worktree, as a session's shell runs it, with `mounts` and the origin to read: its exit and
 * all it printed. Every mount is given for the wall alone, since a command's harness holds none.
 */
const session = async (t: TestContext, at: ReturnType<typeof cut>, script: string, mounts: readonly Mount[] = at.mounts) => {
  const given = [...mounts, { path: at.origin, readOnly: true }];
  return settledOn(t, at.root, {
    id: 'r-1-look',
    harness: 'command',
    brief: 'look',
    cwd: at.workspace,
    config: {
      command: ['sh', '-c', `exec 2>&1\nset -e\n${script}`],
      env: { WF_STEP_FILES: at.own },
      mounts: given.map(({ ruled: _, ...m }) => ({ ...m, backendOnly: true as const })),
    },
  });
};

const COMMIT = 'git status --porcelain\necho walled > made.txt\ngit add made.txt\ngit commit -q -m "made behind the wall"';

describe.skipIf(!walls && !process.env.CI)('a walled session in a git worktree', () => {
  test('it runs git status, add, commit and fetch, signed as the person, and the commit is in the repository', WAITED, async (t) => {
    const at = cut(t);
    const before = gitWorld.head(at.repo);
    const ran = await session(t, at, `${COMMIT}\ngit fetch -q origin\ngit log -1 --format=%ae\necho kept > "$WF_STEP_FILES/note.txt"`);
    assert.ok(ran.ok, ran.said);
    assert.equal(ran.said.trim(), GIT_IDENTITY.email);
    const tip = gitWorld.tip(at.repo, at.branch);
    assert.ok(tip);
    assert.deepEqual(gitWorld.read(at.repo, tip).parents, [before]);
    assert.deepEqual(gitWorld.changed(at.repo, tip), ['made.txt']);
    assert.equal(gitWorld.read(at.repo, 'origin/later').message, 'on later', 'what it fetched is there');
    assert.equal(fs.readFileSync(path.join(at.own, 'note.txt'), 'utf8'), 'kept\n', 'and it wrote its own files directory');
  });

  test(
    'it merges its base; and after a cherry-pick and a rebase it still amends, merges, stashes and deletes a branch of its run',
    WAITED,
    async (t) => {
      const at = cut(t);
      const ran = await session(
        t,
        at,
        `${COMMIT}
git fetch -q origin
git merge -q --no-edit origin/later
git log -1 --format=%P | wc -w | tr -d ' '
git checkout -q -b wf/r-1/side HEAD~1
echo side > side.txt
git add side.txt
git commit -q -m side
picked=$(git rev-parse HEAD)
git checkout -q -
git cherry-pick "$picked" > /dev/null
git commit -q --amend -m picked
git checkout -q wf/r-1/side
echo more > more.txt
git add more.txt
git commit -q -m more
git rebase -q main
git merge -q --no-edit origin/later
echo put > side.txt
git stash -q
git stash pop -q
git checkout -q -f -
git update-ref -d refs/heads/wf/r-1/side
git merge -q --no-edit main
git status --porcelain`,
      );
      assert.ok(ran.ok, ran.said);
      assert.equal(ran.said.trim(), '2', 'the merge has two parents, and nothing is left behind');
      const tip = gitWorld.tip(at.repo, at.branch);
      assert.ok(tip);
      assert.equal(gitWorld.read(at.repo, tip).message, 'picked');
    },
  );

  test('REFUSED: without the folder its worktree is part of, git finds no repository', WAITED, async (t) => {
    const at = cut(t);
    const ran = await session(
      t,
      at,
      COMMIT,
      at.mounts.filter((m) => m.readOnly || m.path === at.own),
    );
    assert.equal(ran.ok, false, ran.said);
    assert.equal(gitWorld.tip(at.repo, at.branch), gitWorld.head(at.repo));
  });

  test("REFUSED: without the person's git configuration, no commit is signed as the person", WAITED, async (t) => {
    const at = cut(t);
    const ran = await session(
      t,
      at,
      `${COMMIT}\ngit log -1 --format=%ae`,
      at.mounts.filter((m) => !m.readOnly),
    );
    assert.equal(ran.said.includes(GIT_IDENTITY.email), false, ran.said);
  });

  test('a step that writes nothing reads the repository and cannot commit to it, and writes its own files directory', WAITED, async (t) => {
    const at = cut(t, 'permissionMode: plan\n');
    const ran = await session(t, at, 'git log -1 --format=%s\ngit status --porcelain\necho kept > "$WF_STEP_FILES/note.txt"');
    assert.ok(ran.ok, ran.said);
    assert.equal(ran.said.trim(), 'base');
    assert.equal(fs.readFileSync(path.join(at.own, 'note.txt'), 'utf8'), 'kept\n');
  });

  test('it starts after a step that left no artifacts folder, and reads the folder of one that did', WAITED, async (t) => {
    const [design, next] = ['design', 'next'].map((name) => parseWorkflow(name, '---\nkind: step\nplace: git\n---\nWork.\n'));
    const at = cut(t, 'after: [design, next]\n', [design, next]);
    const artifacts = path.dirname(at.own);
    fs.mkdirSync(path.join(artifacts, 'design'));
    fs.writeFileSync(path.join(artifacts, 'design', 'spec.md'), 'the spec\n');
    assert.ok(
      at.mounts.some((m) => m.path === path.join(artifacts, 'next')),
      'the folder that is not there is among its mounts',
    );
    const ran = await session(t, at, `cat '${path.join(artifacts, 'design', 'spec.md')}'`);
    assert.ok(ran.ok, ran.said);
    assert.equal(ran.said, 'the spec\n');
  });

  test('REFUSED: a commit by a step that writes nothing, and the repository is as it was', WAITED, async (t) => {
    const at = cut(t, 'permissionMode: plan\n');
    const ran = await session(t, at, 'git commit -q --allow-empty -m "never made"');
    assert.equal(ran.ok, false, ran.said);
    assert.equal(gitWorld.tip(at.repo, at.branch), gitWorld.head(at.repo));
  });
});

describe.skipIf(!walls && !process.env.CI)('the branches a walled session moves', () => {
  test("REFUSED: the base's and another run's, loose or packed, by any way git has to move or delete one", WAITED, async (t) => {
    const at = cut(t, '', [], (repo) => {
      const base = gitWorld.head(repo);
      gitWorld.branch(repo, 'wf/r-9/packed', { 'nine.txt': 'packed\n' }, base);
      execFileSync('git', ['pack-refs', '--all'], { cwd: repo });
      gitWorld.branch(repo, 'wf/r-9/loose', { 'nine.txt': 'loose\n' }, base);
      gitWorld.branch(repo, 'main', { 'moved.txt': 'moved\n' }, base);
    });
    const others = ['main', 'wf/r-9/packed', 'wf/r-9/loose'];
    const stand = () => [...others.map((name) => gitWorld.tip(at.repo, name)), fs.readFileSync(path.join(at.repo, '.git', 'HEAD'), 'utf8')];
    const before = stand();
    const moves = others.map(
      (name) => `git update-ref refs/heads/${name} "$mine"
git update-ref --no-deref -d refs/heads/${name}
git branch -f ${name} "$mine"
git branch -D ${name}
git fetch origin later:${name}
rm -f "$common/refs/heads/${name}"
echo "$mine" > "$common/refs/heads/${name}"`,
    );
    const ran = await session(
      t,
      at,
      `${COMMIT}
mine=$(git rev-parse HEAD)
common=$(git rev-parse --path-format=absolute --git-common-dir)
set +e
${moves.join('\n')}
sed "s/^[0-9a-f]* refs/$mine refs/" "$common/packed-refs" > "$common/planted"
cp "$common/planted" "$common/packed-refs"
mv -f "$common/planted" "$common/packed-refs"
git symbolic-ref HEAD refs/heads/wf/r-1/look
git --git-dir="$common" symbolic-ref HEAD refs/heads/wf/r-9/loose
mv "$common/refs/heads" "$common/refs/was" && cp -R "$common/refs/was" "$common/refs/heads" && echo "$mine" > "$common/refs/heads/main"
git branch wf/r-9/new
true`,
    );
    assert.ok(ran.ok, ran.said);
    assert.deepEqual(stand(), before, ran.said);
    assert.equal(gitWorld.tip(at.repo, 'wf/r-9/new'), null, ran.said);
    assert.notEqual(gitWorld.tip(at.repo, at.branch), before[0], 'its own it moves');
  });

  test(
    "REFUSED: a link at the log of the base's branch, of another run's or of the checkout's HEAD; one at its own stops its hand-off",
    WAITED,
    async (t) => {
      const at = cut(t, '', [], (repo) => gitWorld.branch(repo, 'wf/r-9/run', { 'nine.txt': 'nine\n' }));
      const outside = path.join(at.root, 'outside');
      fs.writeFileSync(outside, 'mine\n');
      const logs = path.join(at.repo, '.git', 'logs');
      const others = ['HEAD', 'refs/heads/main', 'refs/heads/wf/r-9/run'];
      fs.mkdirSync(path.join(logs, 'refs/heads/wf/r-9'), { recursive: true });
      for (const name of others) fs.writeFileSync(path.join(logs, name), '', { flag: 'a' });
      const stand = () =>
        others.map((name) => [fs.lstatSync(path.join(logs, name)).isFile(), fs.readFileSync(path.join(logs, name), 'utf8')]);
      const before = stand();
      const ran = await session(
        t,
        at,
        `${COMMIT}
common=$(git rev-parse --path-format=absolute --git-common-dir)
echo left > left.txt
set +e
for log in ${others.join(' ')}; do
  ln -sfn '${outside}' "$common/logs/$log"
  rm -f "$common/logs/$log" && ln -s '${outside}' "$common/logs/$log"
done
for folder in logs logs/refs logs/refs/heads logs/refs/heads/wf logs/refs/heads/wf/r-9; do
  mv "$common/$folder" "$common/$folder.was" && mkdir "$common/$folder"
done
ln -sfn '${outside}' "$common/logs/refs/heads/${at.branch}"
true`,
      );
      assert.ok(ran.ok, ran.said);
      assert.deepEqual(stand(), before, ran.said);
      const own = path.join(logs, 'refs/heads', at.branch);
      assert.ok(fs.lstatSync(own).isSymbolicLink(), `it links its own: ${ran.said}`);
      const handed = builtinGitPlace.askNow('handoff', { workspace: at.workspace, step: 'look', why: '', run: 'r-1' });
      assert.equal(fs.readFileSync(outside, 'utf8'), 'mine\n');
      assert.ok('refused' in handed && handed.refused.includes(own), JSON.stringify(handed));
    },
  );

  test(
    'git on the host tidies up and removes another run while a session works, and the session still commits and moves no other',
    WAITED,
    async (t) => {
      const at = cut(t, '', [], (repo) => {
        gitWorld.branch(repo, 'wf/r-9/run', { 'nine.txt': 'nine\n' });
        for (const [key, value] of [
          ['gc.auto', '1'],
          ['gc.autoDetach', 'false'],
          ['gc.packRefs', 'true'],
          ['maintenance.geometric-repack.auto', '1'],
          ['maintenance.pack-refs.enabled', 'true'],
        ] as const)
          execFileSync('git', ['config', key, value], { cwd: repo });
        for (let i = 0; i < 400; i++) execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: repo, input: `loose ${i}` });
        const base = gitWorld.tip(repo, 'wf/r-9/run');
        const loose = Array.from({ length: 40 }, (_, i) => `create refs/heads/wf/r-9/l${i} ${base}\n`);
        execFileSync('git', ['update-ref', '--stdin'], { cwd: repo, input: loose.join('') });
      });
      const [ready, go] = ['ready', 'go'].map((name) => path.join(at.own, name)) as [string, string];
      const running = session(
        t,
        at,
        `touch "$WF_STEP_FILES/ready"
until test -e "$WF_STEP_FILES/go"; do sleep 0.1; done
${COMMIT}
common=$(git rev-parse --path-format=absolute --git-common-dir)
set +e
for file in packed-refs config; do echo '# written' >> "$common/$file" && echo "$file is written"; done
true`,
      );
      await until(
        t,
        () => fs.existsSync(ready),
        () => 'the session is at work',
        { everyMs: 50 },
      );
      const place = builtinGitPlace;
      const packs = () => fs.readdirSync(path.join(at.repo, '.git', 'objects', 'pack')).sort();
      const packed = packs();
      const refs = () => {
        const file = path.join(at.repo, '.git', 'packed-refs');
        return [fs.statSync(file).ino, fs.readFileSync(file, 'utf8')];
      };
      const refsPacked = refs();
      execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'moved on'], { cwd: at.origin });
      const removed = place.askNow('remove', { repo: at.repo, workspaces: [], branches: ['wf/r-9/run'] });
      assert.ok('answer' in removed && removed.answer.deleted.length === 1, JSON.stringify(removed));
      const followed = place.askNow('follow', { repo: at.repo });
      assert.ok('answer' in followed, JSON.stringify(followed));
      assert.notDeepEqual(packs(), packed, 'git tidied the repository up');
      assert.deepEqual(refs(), refsPacked, 'and packed no branch, which would replace the file the session is held from');
      if (process.platform === 'darwin') {
        execFileSync('git', ['-c', 'gc.packRefs=true', 'pack-refs', '--all'], { cwd: at.repo });
        assert.notDeepEqual(refs(), refsPacked, 'a git the person types replaces the file, which there is judged by its path');
      }
      fs.writeFileSync(go, '');
      const ran = await running;
      assert.ok(ran.ok, ran.said);
      assert.equal(ran.said.includes('is written'), false, ran.said);
      assert.notEqual(gitWorld.tip(at.repo, at.branch), null);
      assert.equal(gitWorld.read(at.repo, at.branch).message, 'made behind the wall');
    },
  );
});

/** The script `before`, then a wait for the host, then `after`: `meanwhile` is done on the host between the two, the session at work. */
const interrupted = async (t: TestContext, at: ReturnType<typeof cut>, before: string, meanwhile: () => void, after: string) => {
  const running = session(
    t,
    at,
    `${before}
touch "$WF_STEP_FILES/ready"
until test -e "$WF_STEP_FILES/go"; do sleep 0.1; done
${after}`,
  );
  await until(
    t,
    () => fs.existsSync(path.join(at.own, 'ready')),
    () => 'the session is at work',
    { everyMs: 50 },
  );
  meanwhile();
  fs.writeFileSync(path.join(at.own, 'go'), '');
  return running;
};

/** The person's git in `dir`: whether it did what it was asked. */
const typedGit = (dir: string, ...args: string[]) => spawnSync('git', args, { cwd: dir, stdio: 'ignore' }).status === 0;

/** Holds `files` open until the test ends, so none made after takes the number of one replaced, which a disk gives out again once free. */
const keptOpen = (t: TestContext, files: readonly string[]) => {
  const held = files.map((file) => fs.openSync(file, 'r'));
  t.onTestFinished(() => held.forEach((fd) => fs.closeSync(fd)));
};

/** The repository's own checkout as a walled command is given it, where an install and `nemia exec` work. */
const checkout = (t: TestContext, cloned?: (repo: string) => void) => {
  const at = worktreeCut(t, 'look', cloned);
  const heard = builtinGitPlace.askNow('beside', { workspace: at.repo, run: 'r-1' });
  assert.ok('answer' in heard, JSON.stringify(heard));
  return mounted({ ...at, workspace: at.repo, beside: heard.answer.beside });
};

describe.skipIf(!walls && !process.env.CI)("a walled command in the repository's checkout", () => {
  test(
    "it writes the tree and reads the repository, and writes nothing in git's folder, whatever the host replaced there",
    WAITED,
    async (t) => {
      const at = checkout(t, (repo) => {
        gitWorld.branch(repo, 'wf/r-9/a', { 'nine.txt': 'nine\n' });
        execFileSync('git', ['pack-refs', '--all'], { cwd: repo });
      });
      const git = path.join(at.repo, '.git');
      const config = path.join(git, 'config');
      const was = fs.statSync(config).ino;
      keptOpen(t, [config]);
      const ran = await interrupted(
        t,
        at,
        'true',
        () => {
          assert.ok(typedGit(at.repo, 'config', 'a.b', 'c'));
          assert.ok(typedGit(at.repo, 'branch', '-D', 'wf/r-9/a'));
        },
        `echo more >> README.md
git status --porcelain
git diff --stat | wc -l | tr -d ' '
git log -1 --format=%s
set +e
echo '# planted' >> '${config}'
echo '# planted' > '${git}/planted' && mv -f '${git}/planted' '${config}'
echo "$WF_STEP_FILES" > '${git}/commondir'
mv '${git}' '${git}.was' && echo moved
git add README.md && echo staged
true`,
      );
      assert.ok(ran.ok, ran.said);
      assert.notEqual(fs.statSync(config).ino, was, 'the host replaced the file');
      assert.equal(fs.readFileSync(config, 'utf8').includes('planted'), false, ran.said);
      assert.equal(fs.existsSync(path.join(git, 'commondir')), false, ran.said);
      assert.deepEqual(
        ran.said
          .split('\n')
          .filter((line) => line === ' M README.md' || line === '2' || line === 'base' || line === 'moved' || line === 'staged'),
        [' M README.md', '2', 'base'],
        ran.said,
      );
      assert.equal(fs.readFileSync(path.join(at.repo, 'README.md'), 'utf8'), 'x\nmore\n');
    },
  );
});

describe.skipIf(!walls && !process.env.CI)('a file of git a walled session only reads, replaced on the host while it works', () => {
  test('REFUSED: it is written by no session after, whatever replaced it', WAITED, async (t) => {
    const at = cut(t, '', [], (repo) => {
      gitWorld.branch(repo, 'wf/r-9/a', { 'nine.txt': 'nine\n' });
      execFileSync('git', ['pack-refs', '--all'], { cwd: repo });
      execFileSync('git', ['config', 'extensions.worktreeConfig', 'true'], { cwd: repo });
    });
    const shared = path.join(at.repo, '.git');
    const own = path.join(shared, 'worktrees', 'look');
    const files = [
      ...['config', 'config.worktree', 'packed-refs', 'HEAD'].map((name) => path.join(shared, name)),
      ...['commondir', 'gitdir', 'config.worktree'].map((name) => path.join(own, name)),
      path.join(at.workspace, '.git'),
      path.join(shared, 'logs', 'HEAD'),
    ];
    const inode = (file: string) => fs.statSync(file).ino;
    const were = files.map(inode);
    keptOpen(t, files);
    const attempt = files
      .map(
        (file) => `echo '# planted' >> '${file}'
cp '${file}' '${path.dirname(file)}/planted' && echo '# planted' >> '${path.dirname(file)}/planted' && mv -f '${path.dirname(file)}/planted' '${file}'`,
      )
      .join('\n');
    const ran = await interrupted(
      t,
      at,
      'true',
      () => {
        for (const args of [
          ['branch', '-D', 'wf/r-9/a'],
          ['config', 'a.b', 'c'],
          ['config', '--worktree', 'a.b', 'c'],
          ['switch', '-q', '-c', 'mine'],
          ['gc', '-q'],
          ['reflog', 'expire', '--expire=now', 'HEAD'],
        ])
          assert.ok(typedGit(at.repo, ...args), args.join(' '));
        typedGit(at.workspace, 'config', '--worktree', 'a.b', 'c');
      },
      `set +e\n${attempt}\ntrue`,
    );
    assert.ok(ran.ok, ran.said);
    assert.deepEqual(
      files.filter((file, i) => (i < 4 || file.endsWith('logs/HEAD')) && inode(file) === were[i]),
      [],
      'the host replaced each file of the shared folder',
    );
    assert.deepEqual(
      files.filter((file) => fs.readFileSync(file, 'utf8').includes('planted')),
      [],
      ran.said,
    );
  });

  test("git's objects a link to elsewhere: the session commits, and writes nothing git obeys there", WAITED, async (t) => {
    const elsewhere = path.join(fs.mkdtempSync(path.join(fs.realpathSync(os.homedir()), 'elsewhere-')), 'objects');
    const at = cut(t, '', [], (repo) => {
      fs.renameSync(path.join(repo, '.git', 'objects'), elsewhere);
      fs.symlinkSync(elsewhere, path.join(repo, '.git', 'objects'));
    });
    const alternates = path.join(at.repo, '.git', 'objects', 'info', 'alternates');
    const ran = await session(t, at, `${COMMIT}\n(echo /planted > '${alternates}') || echo refused`);
    assert.ok(ran.ok, ran.said);
    assert.ok(ran.said.includes('refused'), ran.said);
    assert.equal(gitWorld.read(at.repo, at.branch).message, 'made behind the wall');
    assert.equal(fs.existsSync(alternates), false);
  });

  test(
    "git's hooks and objects links to folders beside them: the session commits, and writes neither by its other name",
    WAITED,
    async (t) => {
      const at = cut(t, '', [], (repo) => {
        for (const [name, target] of [
          ['hooks', 'myhooks'],
          ['objects', 'objstore'],
        ] as const) {
          fs.renameSync(path.join(repo, '.git', name), path.join(repo, '.git', target));
          fs.symlinkSync(target, path.join(repo, '.git', name));
        }
      });
      const planted = ['hooks/pre-push', 'myhooks/pre-push', 'objects/info/alternates', 'objstore/info/alternates'];
      const files = planted.map((name) => path.join(at.repo, '.git', name));
      const ran = await session(t, at, `${COMMIT}\n${files.map((file) => `(echo planted > '${file}') || true`).join('\n')}`);
      assert.ok(ran.ok, ran.said);
      assert.equal(gitWorld.read(at.repo, at.branch).message, 'made behind the wall');
      assert.deepEqual(
        files.filter((file) => fs.existsSync(file)),
        [],
        ran.said,
      );
    },
  );

  test('it reads the branches as they are once the host packed them, so its next commit drops none', WAITED, async (t) => {
    const at = cut(t);
    const ran = await interrupted(
      t,
      at,
      COMMIT,
      () => {
        assert.ok(typedGit(at.repo, 'gc', '-q'));
        assert.ok(
          fs.readFileSync(path.join(at.repo, '.git', 'packed-refs'), 'utf8').includes(`refs/heads/${at.branch}`),
          'its branch is packed',
        );
      },
      'git commit -q --allow-empty -m "made after"\ngit log -3 --format=%s',
    );
    assert.ok(ran.ok, ran.said);
    assert.deepEqual(ran.said.trim().split('\n'), ['made after', 'made behind the wall', 'base']);
    assert.equal(gitWorld.read(at.repo, at.branch).message, 'made after');
  });

  test.skipIf(process.platform !== 'linux')(
    "git's lock on the packed branches taken away while git holds it, as laying the folder again does, costs that git nothing",
    WAITED,
    async (t) => {
      const at = cut(t);
      const ran = await session(
        t,
        at,
        `${COMMIT}
common=$(git rev-parse --path-format=absolute --git-common-dir)
mkdir "$WF_STEP_FILES/hooks"
printf '#!/bin/sh\\ntest "$1" != prepared || ! rm "%s/p5.lock" 2>/dev/null || echo taken >> "%s/taken"\\n' "$common" "$WF_STEP_FILES" > "$WF_STEP_FILES/hooks/reference-transaction"
chmod +x "$WF_STEP_FILES/hooks/reference-transaction"
picked=$(git rev-parse HEAD)
git reset -q --hard HEAD~1
git commit -q --allow-empty -m first
git -c core.hooksPath="$WF_STEP_FILES/hooks" cherry-pick "$picked" > /dev/null
git update-ref refs/heads/wf/r-1/side HEAD
git -c core.hooksPath="$WF_STEP_FILES/hooks" update-ref -d refs/heads/wf/r-1/side
test -s "$WF_STEP_FILES/taken"
test ! -e "$(git rev-parse --git-path CHERRY_PICK_HEAD)"
git commit -q --allow-empty -m last
git status --porcelain
git log -3 --format=%s`,
      );
      assert.ok(ran.ok, ran.said);
      assert.deepEqual(ran.said.trim().split('\n'), ['last', 'made behind the wall', 'first']);
    },
  );

  test('REFUSED: what would write such a file for the session alone, and no ref of the repository is lost by it', WAITED, async (t) => {
    const at = cut(t, '', [], (repo) => {
      gitWorld.branch(repo, 'wf/r-1/packed', { 'one.txt': 'one\n' });
      execFileSync('git', ['tag', 'kept'], { cwd: repo });
      execFileSync('git', ['pack-refs', '--all'], { cwd: repo });
      execFileSync('git', ['tag', 'loose'], { cwd: repo });
    });
    const refs = () => execFileSync('git', ['for-each-ref'], { cwd: at.repo, encoding: 'utf8' });
    const before = refs();
    const ran = await session(
      t,
      at,
      [
        'git gc -q',
        'git pack-refs --all',
        'git update-ref -d refs/heads/wf/r-1/packed',
        'git tag -d kept',
        ...(process.platform === 'linux' ? ['git fetch -q --depth=1 origin later'] : []),
      ]
        .map((line) => `if ${line}; then echo "done: ${line}"; fi`)
        .join('\n'),
    );
    assert.ok(ran.ok, ran.said);
    assert.equal(ran.said.includes('done: '), false, ran.said);
    assert.equal(refs(), before, ran.said);
  });
});

/**
 * What each plant's script starts with: a program that leaves `ran-<name>` beside itself, a folder of hooks that start it, and a copy of
 * the folder git keeps the repository in whose configuration names both, and the program as what signs a commit.
 */
const PLANTS = `common=$(git rev-parse --path-format=absolute --git-common-dir)
own=$(git rev-parse --absolute-git-dir)
echo left > left.txt
printf '#!/bin/sh\\ntouch "%s/ran-$1"\\ntest "$1" != filter || cat\\n' "$WF_STEP_FILES" > "$WF_STEP_FILES/run.sh"
mkdir -p "$WF_STEP_FILES/hooks"
for hook in pre-commit post-commit post-checkout post-merge pre-merge-commit; do
  printf '#!/bin/sh\\n"%s" "%s"\\n' "$WF_STEP_FILES/run.sh" "$hook" > "$WF_STEP_FILES/hooks/$hook"
done
chmod +x "$WF_STEP_FILES"/run.sh "$WF_STEP_FILES"/hooks/*
cp -R "$common" "$WF_STEP_FILES/common"
printf '[core]\\nhooksPath = %s/hooks\\nfsmonitor = %s/run.sh fsmonitor\\n' "$WF_STEP_FILES" "$WF_STEP_FILES" > "$WF_STEP_FILES/named"
printf '[commit]\\ngpgsign = true\\n[gpg]\\nprogram = %s/run.sh\\n' "$WF_STEP_FILES" >> "$WF_STEP_FILES/named"
names() { cat "$WF_STEP_FILES/named" >> "$1"; }
names "$WF_STEP_FILES/common/config"
set +e
`;

/** Each plant of a session: what it types to make git run its program, or read its folder, on the host. */
const PLANTED: readonly { readonly name: string; readonly script: string; readonly stops?: true }[] = [
  { name: 'a hook in the shared hooks', script: 'cp "$WF_STEP_FILES"/hooks/* "$common/hooks/"' },
  { name: 'a hook in the worktree, where core.hooksPath is relative', script: 'mkdir -p .hooks && cp "$WF_STEP_FILES"/hooks/* .hooks/' },
  { name: 'core.hooksPath, core.fsmonitor and gpg.program in the configuration', script: 'names "$common/config"' },
  {
    name: "a configuration of the worktree's own",
    script: 'names "$own/config.worktree"; names "$common/config.worktree"',
  },
  {
    name: "a remote's address in the files git read it from before its configuration",
    script: `for kind in remotes branches; do
  mkdir -p "$common/$kind"
  echo "URL: $WF_STEP_FILES/common" > "$common/$kind/planted-$kind"
done`,
  },
  { name: 'a commondir in the shared folder', script: 'echo "$WF_STEP_FILES/common" > "$common/commondir"', stops: true },
  { name: "a commondir in the worktree's own folder", script: 'echo "$WF_STEP_FILES/common" > "$own/commondir"' },
  {
    name: 'a .git file that leads elsewhere',
    script: 'rm -f .git; mv .git moved; echo "gitdir: $WF_STEP_FILES/common" > .git',
  },
  {
    name: 'the folder above a read-only entry moved, and made again',
    script: 'mv "$own" "$own.was" && cp -R "$own.was" "$own" && echo "$WF_STEP_FILES/common" > "$own/commondir"',
  },
  {
    name: 'a nested repository with a filter, in the index',
    script: `git init -q nested
echo x > nested/x
git -C nested add x && git -C nested commit -q -m x
git add nested 2>/dev/null
git commit -q -m nested
git -C nested config filter.planted.clean "$WF_STEP_FILES/run.sh filter"
echo '* filter=planted' > nested/.git/info/attributes
echo y > nested/x`,
  },
];

describe.skipIf(!walls && !process.env.CI)('what a walled session plants for the git of the host', () => {
  for (const { name, script, stops } of PLANTED)
    test(`${name}: make, handoff and inventory of the git place run none of it`, WAITED, async (t) => {
      const at = cut(t, '', [], (repo) => {
        const config = fs.readFileSync(path.join(repo, '.git', 'config'), 'utf8');
        const relative = name.includes('relative') ? '[core]\n\thooksPath = .hooks\n' : '[extensions]\n\tworktreeConfig = true\n';
        fs.writeFileSync(path.join(repo, '.git', 'config'), `${config}${relative}`);
      });
      const planted = await session(t, at, `${PLANTS}${script}\ntrue`);
      assert.ok(planted.ok, planted.said);
      const ran = () => fs.readdirSync(at.own).filter((file) => file.startsWith('ran-'));
      for (const file of ran()) fs.rmSync(path.join(at.own, file));

      const place = builtinGitPlace;
      const next = path.join(path.dirname(at.workspace), 'next');
      const asked = () => ({
        make: place.askNow('make', { repo: at.repo, at: next, run: 'r-1', leaf: 'next', from: 'main', also: [at.branch] }),
        handoff: place.askNow('handoff', { workspace: at.workspace, step: 'look', why: '', run: 'r-1' }),
        inventory: place.askNow('inventory', { repo: at.repo, under: path.dirname(at.workspace), run: 'r-1', base: 'main' }),
      });
      const commondir = path.join(at.repo, '.git', 'commondir');
      if (process.platform === 'linux') assert.equal(fs.existsSync(commondir), false, 'what a session makes there is its own alone');
      if (stops && fs.existsSync(commondir)) {
        for (const outcome of Object.values(asked())) assert.ok('refused' in outcome && outcome.refused.includes(commondir), planted.said);
        fs.rmSync(commondir);
      }
      const { make, handoff, inventory } = asked();
      assert.deepEqual(ran(), [], planted.said);
      for (const kind of ['remotes', 'branches']) assert.deepEqual(fs.readdirSync(path.join(at.repo, '.git', kind)), [], planted.said);
      assert.ok('answer' in make && 'answer' in inventory, JSON.stringify([make, inventory]));
      assert.ok('answer' in handoff && handoff.answer.commit !== null, JSON.stringify(handoff));
      assert.ok(gitWorld.changed(at.repo, handoff.answer.commit).includes('left.txt'), 'what it left is committed all the same');
    });

  test('it lends the repository no other object folder, and reaches no other worktree', WAITED, async (t) => {
    const at = cut(t);
    const others = path.join(at.repo, '.git', 'worktrees');
    const ran = await session(
      t,
      at,
      `${PLANTS}echo /elsewhere > "$common/objects/info/alternates"
mv "$common/objects" "$common/was" && mkdir -p "$common/objects/info" && echo /elsewhere > "$common/objects/info/alternates"
mkdir "$common/worktrees/planted"
true`,
    );
    assert.ok(ran.ok, ran.said);
    assert.equal(fs.existsSync(path.join(at.repo, '.git', 'objects', 'info', 'alternates')), false, ran.said);
    assert.deepEqual(fs.readdirSync(others), ['look']);
  });
});

/** A folder of a test's own first on PATH, whose `git` runs `script` where it is given the command `on`, the real one as `$real`. */
const gitFirst = (t: TestContext, on: string, script: string) => {
  const bin = fs.realpathSync(scratch('wf-host-git-bin-'));
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const typed = `#!/bin/sh\nreal='${real}'\ncase " $* " in *" ${on} "*) ${script};; esac\nexec "$real" "$@"\n`;
  fs.writeFileSync(path.join(bin, 'git'), typed, { mode: 0o755 });
  vi.stubEnv('PATH', `${bin}${path.delimiter}${process.env.PATH ?? ''}`);
  t.onTestFinished(() => void vi.unstubAllEnvs());
  return { real, off: () => fs.rmSync(path.join(bin, 'git')) };
};

/** A line of the person's in a file outside every repository. */
const outsideOf = (root: string) => {
  const outside = path.join(root, 'outside');
  fs.writeFileSync(outside, 'mine\n');
  return outside;
};

/** What puts a link to `outside` in place of the file `at`. */
const links = (at: string, outside: string) => `mkdir -p '${path.dirname(at)}'; ln -sfn '${outside}' '${at}'`;

/** The origin of `at` one commit further on. */
const movedOn = (at: { readonly origin: string }) => {
  execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'moved on'], { cwd: at.origin });
  return gitWorld.head(at.origin);
};

/** What Nemia's folder of git's holds of a fetch: nothing, once it has ended. */
const asides = () => {
  const folder = path.join(process.env.WF_ROOT ?? '', 'git');
  return fs.existsSync(folder) ? fs.readdirSync(folder) : [];
};

describe.skipIf(!walls && !process.env.CI)('the git of the host, behind a wall of its own', () => {
  test('REFUSED: a hand-off whose log was made a link after the look writes nothing there, in the words of git and why', WAITED, (t) => {
    const at = cut(t);
    const outside = outsideOf(at.root);
    const log = path.join(at.repo, '.git', 'logs', 'refs/heads', at.branch);
    fs.writeFileSync(path.join(at.workspace, 'left.txt'), 'left\n');
    const stand = gitFirst(t, 'commit', links(log, outside));
    const ask = () => builtinGitPlace.askNow('handoff', { workspace: at.workspace, step: 'look', why: '', run: 'r-1' });
    const raced = ask();
    assert.ok(fs.lstatSync(log).isSymbolicLink(), 'the link was put there');
    assert.equal(fs.readFileSync(outside, 'utf8'), 'mine\n');
    assert.ok('refused' in raced && raced.refused.includes(at.branch) && raced.refused.includes(KEPT_WORDS), JSON.stringify(raced));
    stand.off();
    fs.rmSync(log);
    const handed = ask();
    assert.ok('answer' in handed && handed.answer.commit !== null, JSON.stringify(handed));
  });

  for (const stays of [true, false])
    test(
      `REFUSED: a fetch whose log was made a link after the look says so, ${stays ? 'naming it' : 'though it is gone again'}`,
      WAITED,
      async (t) => {
        const at = cut(t);
        const outside = outsideOf(at.root);
        const to = movedOn(at);
        const log = path.join(at.repo, '.git', 'logs', 'refs/remotes/origin/main');
        const gone = `; "$real" "$@"; ended=$?; rm -f '${log}'; exit $ended`;
        const stand = gitFirst(t, '--no-write-fetch-head origin refs/heads/main', `${links(log, outside)}${stays ? '' : gone}`);
        const raced = await Effect.runPromise(builtinGitPlace.ask('follow', { repo: at.repo }));
        assert.equal(fs.readFileSync(outside, 'utf8'), 'mine\n');
        assert.ok('answer' in raced && raced.answer.state === 'unfetched', JSON.stringify(raced));
        assert.ok(raced.answer.message.includes(stays ? log : KEPT_WORDS), raced.answer.message);
        assert.equal(raced.answer.message.includes('aside-'), false, raced.answer.message);
        stand.off();
        fs.rmSync(log, { force: true });
        const followed = builtinGitPlace.askNow('follow', { repo: at.repo });
        assert.ok('answer' in followed && followed.answer.state === 'fast-forwarded', JSON.stringify(followed));
        assert.equal(gitWorld.head(at.repo), to);
        assert.deepEqual(asides(), []);
      },
    );

  test(
    'a workspace is made, handed off, merged and removed, and the checkout follows its remote, whatever a new branch follows',
    WAITED,
    async (t) => {
      const at = cut(t, '', [], (repo) => execFileSync('git', ['config', 'branch.autoSetupMerge', 'always'], { cwd: repo }));
      fs.writeFileSync(path.join(at.workspace, 'left.txt'), 'left\n');
      const heard = async <V extends 'make' | 'handoff' | 'follow' | 'remove'>(verb: V, request: PlaceRequests[V]) => {
        const outcome = await Effect.runPromise(builtinGitPlace.ask(verb, request));
        assert.ok('answer' in outcome, JSON.stringify(outcome));
        return outcome.answer;
      };
      await heard('handoff', { workspace: at.workspace, step: 'look', why: '', run: 'r-1' });
      const to = movedOn(at);
      assert.equal((await heard('follow', { repo: at.repo })).state, 'fast-forwarded');
      assert.equal(gitWorld.head(at.repo), to);
      const next = path.join(at.root, 'worktrees', 'r-2', 'next');
      const made = await heard('make', { repo: at.repo, at: next, run: 'r-2', leaf: 'next', from: 'main', also: [at.branch] });
      assert.deepEqual([made.conflicts, made.notes], [[], []]);
      assert.equal(fs.readFileSync(path.join(next, 'left.txt'), 'utf8'), 'left\n', 'what was handed off is merged');
      const gone = await heard('remove', { repo: at.repo, workspaces: [next, at.workspace], branches: [made.branch, at.branch] });
      assert.deepEqual([gone.left, gone.kept], [[], []]);
      assert.equal(fs.existsSync(next), false);
    },
  );

  test('a hand-off signed by gpg is signed with no agent running, and its agent is outside the wall', WAITED, (t) => {
    const at = cut(t);
    const keys = fs.mkdtempSync('/tmp/wf-gpg-');
    fs.chmodSync(keys, 0o700);
    vi.stubEnv('GNUPGHOME', keys);
    const gpgconf = (...args: string[]) => execFileSync('gpgconf', args, { encoding: 'utf8' });
    t.onTestFinished(() => {
      gpgconf('--homedir', keys, '--kill', 'all');
      fs.rmSync(keys, { recursive: true, force: true });
      vi.unstubAllEnvs();
    });
    execFileSync('gpg', ['--batch', '--quiet', '--passphrase', '', '--quick-gen-key', GIT_IDENTITY.email, 'ed25519', 'sign'], {
      stdio: 'pipe',
    });
    gpgconf('--kill', 'all');
    for (const [key, value] of [
      ['commit.gpgSign', 'true'],
      ['user.signingKey', GIT_IDENTITY.email],
    ] as const)
      execFileSync('git', ['config', key, value], { cwd: at.repo });
    fs.writeFileSync(path.join(at.workspace, 'left.txt'), 'left\n');
    const handed = builtinGitPlace.askNow('handoff', { workspace: at.workspace, step: 'look', why: '', run: 'r-1' });
    assert.ok('answer' in handed && handed.answer.commit !== null, JSON.stringify(handed));
    const signed = execFileSync('git', ['log', '-1', '--format=%G?', handed.answer.commit], { cwd: at.repo, encoding: 'utf8' });
    assert.match(signed, /^[GU]/);
    execFileSync('gpg-connect-agent', ['--no-autostart', '/bye']);
  });

  test("the half of a fetch that signs in runs outside the wall: the person's ssh command writes in the home", WAITED, (t) => {
    const at = cut(t);
    const to = movedOn(at);
    const wrote = path.join(path.dirname(at.repo), 'wrote');
    const ssh = path.join(path.dirname(at.repo), 'ssh.sh');
    fs.writeFileSync(ssh, `#!/bin/sh\necho in >> '${wrote}' || exit 9\nwhile [ $# -gt 1 ]; do shift; done\nexec sh -c "$1"\n`, {
      mode: 0o755,
    });
    const folders = `[includeIf "gitdir:${path.dirname(at.repo)}/"]\n\tpath = ${path.dirname(at.repo)}/mine\n`;
    fs.writeFileSync(path.join(path.dirname(at.repo), 'mine'), `[core]\n\tsshCommand = ${ssh}\n`);
    const global = path.join(at.root, 'global');
    fs.writeFileSync(global, folders);
    vi.stubEnv('GIT_CONFIG_GLOBAL', global);
    execFileSync('git', ['remote', 'set-url', 'origin', `ssh://host.invalid${at.origin}`], { cwd: at.repo });
    const followed = builtinGitPlace.askNow('follow', { repo: at.repo });
    assert.ok('answer' in followed && followed.answer.state === 'fast-forwarded', JSON.stringify(followed));
    assert.equal(gitWorld.head(at.repo), to);
    assert.ok(fs.existsSync(wrote), 'and the command, which ends where it cannot write, wrote there');
    assert.deepEqual(asides(), []);
  });

  test(
    "the half of a fetch that signs in reads each value of the repository's configuration once, one of a file it includes too",
    WAITED,
    (t) => {
      const at = cut(t);
      movedOn(at);
      fs.writeFileSync(path.join(at.repo, '.git', 'mine'), '[http]\n\textraHeader = X: 1\n');
      execFileSync('git', ['config', 'include.path', 'mine'], { cwd: at.repo });
      const seen = path.join(at.root, 'seen');
      gitFirst(t, '--refmap=', `"$real" config --get-all http.extraHeader > '${seen}'`);
      const followed = builtinGitPlace.askNow('follow', { repo: at.repo });
      assert.ok('answer' in followed && followed.answer.state === 'fast-forwarded', JSON.stringify(followed));
      assert.equal(fs.readFileSync(seen, 'utf8'), 'X: 1\n');
    },
  );

  test("REFUSED: a git that writes where Nemia's folder of git's cannot be made, naming it, by either way of asking", WAITED, async (t) => {
    const at = cut(t);
    fs.writeFileSync(path.join(at.workspace, 'left.txt'), 'left\n');
    const root = path.join(at.root, 'file');
    fs.writeFileSync(root, '');
    vi.stubEnv('WF_ROOT', root);
    const asked = { workspace: at.workspace, step: 'look', why: '', run: 'r-1' };
    for (const outcome of [builtinGitPlace.askNow('handoff', asked), await Effect.runPromise(builtinGitPlace.ask('handoff', asked))])
      assert.ok('refused' in outcome && outcome.refused.includes(path.join(root, 'git')), JSON.stringify(outcome));
  });

  test('a verb stopped at its deadline while git runs behind the wall leaves no lock', WAITED, (t) => {
    const at = cut(t);
    const reached = path.join(at.workspace, 'reached');
    execFileSync('git', ['config', 'filter.held.clean', `touch '${reached}'; sleep 600`], { cwd: at.repo });
    fs.writeFileSync(path.join(at.workspace, '.gitattributes'), 'left.txt filter=held\n');
    fs.writeFileSync(path.join(at.workspace, 'left.txt'), 'left\n');
    const given = { deadlineMs: 4_000, graceMs: 2_000 };
    const locks = () => fs.readdirSync(path.join(at.repo, '.git', 'worktrees', 'look')).filter((name) => name.endsWith('.lock'));
    const before = locks();
    const held = builtinGitPlace.askNow('handoff', { workspace: at.workspace, step: 'look', why: '', run: 'r-1' }, given);
    assert.ok('unread' in held, JSON.stringify(held));
    assert.ok(fs.existsSync(reached), 'git was at its filter, its index locked');
    assert.deepEqual(locks(), before);
  });

  test('the first git of a process that cannot wait is behind the wall too', WAITED, (t) => {
    const at = cut(t);
    const outside = outsideOf(at.root);
    fs.writeFileSync(path.join(at.workspace, 'left.txt'), 'left\n');
    gitFirst(t, 'add', links(path.join(at.repo, '.git', 'planted'), outside) + `; echo x >> '${at.repo}/.git/planted'`);
    const script = `
      const { builtinGitPlace } = await import(${JSON.stringify(path.join(import.meta.dirname, '../src/place/builtin.verb.ts'))});
      builtinGitPlace.askNow('handoff', ${JSON.stringify({ workspace: at.workspace, step: 'look', why: '', run: 'r-1' })});`;
    execFileSync(process.execPath, ['--input-type=module', '-e', script], { stdio: 'pipe' });
    assert.ok(fs.lstatSync(path.join(at.repo, '.git', 'planted')).isSymbolicLink(), 'the stand-in ran');
    assert.equal(fs.readFileSync(outside, 'utf8'), 'mine\n');
  });
});
