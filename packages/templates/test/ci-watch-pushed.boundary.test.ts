/**
 * The condition `pushed`, as the `ci-watch` program writes it (`add-ons/github-landing/carried/pushed.ts`): one pass over a served run
 * whose implement step reached the condition, in a scratch repository whose `origin` is a bare one, so a push is a real push and its
 * refusal a real rejection, against a stub `gh` (`test/ci-watch.ts`, `test/origin.ts`). Which act is due is `pushedWrite`'s, proved by
 * `contracts/ci-write.contract.ts`; here is only that each fact is read from the world and each act done on it.
 *
 * Its subject is a spawned script, git and `gh`: a boundary file.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { BRANCH, asked, pass, placed, served, step } from './ci-watch.ts';
import { type Called, type Rule, bareOrigin, commandsOf, fixesOf, gitIn, listed, tip } from './origin.ts';

/** What the step's closeout says of its pull request. */
const TOLD = { title: 'Cache the entries', description: 'It keeps them.\n\nA test proves it.' };

/** The label rules the factory names, and the labels of its repository as `gh api --jq` prints them. */
const LABELS = 'work=fix:fix work=cleanup:internal';
const REPO_LABELS: Rule = { when: 'repos/{owner}/{repo}/labels', out: 'fix\ninternal\nbug' };

const ADDRESS = 'https://github.com/o/r/pull/7';

/** The rules of a repository signed in to, its default branch `main`, holding the labels above, whose list of pull requests is `lists`. */
const github = (...lists: string[]) =>
  [
    { when: 'auth status' },
    { when: 'repo view', out: JSON.stringify({ defaultBranchRef: { name: 'main' } }) },
    REPO_LABELS,
    { when: 'pr list', outs: lists },
  ] satisfies Rule[];

/** The step's pull request at `head`, as told and labelled `fix`, but for what `more` says. */
const right = (head: string, more: Record<string, unknown> = {}) =>
  listed(head, { title: TOLD.title, body: TOLD.description, labels: [{ name: 'fix' }], ...more });

/** A scratch repository on the run's branch, with a bare origin. */
function pushable() {
  const at = placed();
  return { ...at, bare: bareOrigin(at.repo) };
}

/** The served run, labelled `labels`, whose implement step waits on `pushed` once its `local` check passed or did not. */
const waiting = (
  repo: string,
  { labels = { work: 'fix' }, local = true, message }: { labels?: Record<string, string>; local?: boolean; message?: string } = {},
) =>
  JSON.stringify({
    items: [
      {
        metadata: { name: 'r-1', labels },
        status: {
          steps: [
            step('implement', repo, {}, [
              served('local', local),
              served('push', false, { name: 'pushed', ...(message === undefined ? {} : { status: 'Unknown', message }) }),
              served('ci', false, { name: 'ci' }),
            ]),
          ],
        },
      },
    ],
  });

/** One pass over the run in `repo`, its closeout `told`, the head read again for no time unless `more` says. */
const passed = (
  repo: string,
  rules: readonly Rule[],
  {
    told = TOLD,
    more = {},
    labels = LABELS,
    run = {},
  }: { told?: unknown; more?: Record<string, string>; labels?: string; run?: Parameters<typeof waiting>[1] } = {},
) =>
  pass(
    waiting(repo, run),
    rules,
    { NEMIA_CLOSEOUT: JSON.stringify(told), WF_PR_HEAD_SECONDS: '0', WF_PR_HEAD_POLL_SECONDS: '0', ...more },
    ['--wait-on-ci', 'true', '--labels', labels],
  );

/** The one write of a pass, on `pushed`: its status, who unblocks it, its state, and what it is about. */
function wrote(r: ReturnType<typeof pass>) {
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((w) => [w.run, w.step, w.name, w.tried]),
    [['r-1', 'implement', 'pushed', '1']],
    r.err,
  );
  const [one] = r.written;
  return {
    status: one?.status,
    unblock: one?.unblock,
    message: one?.message ?? '',
    reason: one?.reason,
    about: [one?.subject, one?.link],
    fixes: fixesOf(one).map(([name]) => name),
    commands: commandsOf(one),
  };
}

/** The calls of `gh` that write to GitHub: the opening of a pull request, and any with a method given. */
const writes = (calls: readonly Called[]) =>
  calls.filter(({ argv }) => argv.includes('-X') || argv[1] === 'create').map((call) => call.argv.slice(1));

/** The opening of the pull request as `TOLD`, labelled `labels`, as `writes` gives it. */
const opened = (...labels: string[]) =>
  ['create', '--head', BRANCH, '--base', 'main', '--title', TOLD.title, '--body', TOLD.description].concat(
    labels.flatMap((label) => ['--label', label]),
  );

/** A file written and committed in `repo`: the commit. */
function commit(repo: string, name: string) {
  fs.writeFileSync(path.join(repo, name), 'x\n');
  gitIn(repo, 'add', '-A');
  gitIn(repo, 'commit', '-qm', name);
  return gitIn(repo, 'rev-parse', 'HEAD').trim();
}

describe('the round’s commit is pushed, and its one pull request opened or brought up to date from the closeout', () => {
  test('first push: the branch at HEAD, one pull request opened as told with the run’s label, no write after it, True with its address', () => {
    const { repo, head, bare } = pushable();
    const r = passed(repo, github('[]', right(head, { labels: [] })));
    assert.equal(tip(bare, BRANCH), head);
    assert.deepEqual(writes(r.calls), [opened('fix')]);
    const { status, unblock, message, reason, about } = wrote(r);
    assert.deepEqual([status, unblock, reason, about], ['True', null, 'Pushed', ['#7', ADDRESS]]);
    assert.ok(message.includes(ADDRESS) && message.includes(head.slice(0, 12)), message);
  });

  test('a description past what the api answers unasked reaches GitHub whole: its fields are asked by name', () => {
    const { repo, head } = pushable();
    const told = { title: TOLD.title, description: 'A long line of it. '.repeat(200).trim() };
    const r = passed(repo, github('[]', right(head)), { told });
    assert.ok(writes(r.calls)[0]?.includes(told.description));
    assert.deepEqual(r.asked, [['step', 'r-1', 'implement', '--try', '1', '--fields', 'title,description', '--json']]);
    assert.equal(wrote(r).status, 'True');
  });

  test('second round: the new commit is pushed and what differs alone is written, nothing opened; a label no rule gives stays', () => {
    const { repo, head, bare } = pushable();
    gitIn(repo, 'push', '-q', 'origin', BRANCH);
    const next = commit(repo, 'b.ts');
    const labels = [{ name: 'internal' }, { name: 'bug' }];
    const r = passed(repo, github(right(head, { body: 'As it was.', labels }), right(next)));
    assert.equal(tip(bare, BRANCH), next);
    assert.deepEqual(writes(r.calls), [
      ['-X', 'PATCH', 'repos/{owner}/{repo}/pulls/7', '-f', `title=${TOLD.title}`, '-f', `body=${TOLD.description}`],
      ['-X', 'POST', 'repos/{owner}/{repo}/issues/7/labels', '-f', 'labels[]=fix'],
      ['-X', 'DELETE', 'repos/{owner}/{repo}/issues/7/labels/internal'],
    ]);
    assert.equal(wrote(r).status, 'True');
  });

  test('everything right already: True, with no write to GitHub, line endings of its own notwithstanding', () => {
    const { repo, head } = pushable();
    gitIn(repo, 'push', '-q', 'origin', BRANCH);
    const r = passed(repo, github(right(head, { body: `${TOLD.description.replaceAll('\n', '\r\n')}\r\n` })));
    assert.deepEqual(writes(r.calls), []);
    assert.equal(wrote(r).status, 'True');
  });

  test('no rule named: nothing is labelled, and the repository’s labels are not read', () => {
    const { repo, head } = pushable();
    const r = passed(repo, github(right(head, { labels: [{ name: 'internal' }] })), { labels: '', run: { labels: {} } });
    assert.deepEqual([writes(r.calls), asked(r.calls, '/labels')], [[], []]);
    assert.equal(wrote(r).status, 'True');
  });
});

describe('a restart, or a world that moves late, opens no second pull request', () => {
  test('stopped after the opening and before the write: the next pass finds it open, opens none, and writes True', () => {
    const { repo, head } = pushable();
    gitIn(repo, 'push', '-q', 'origin', BRANCH);
    const r = passed(repo, github(right(head)), { run: { message: 'as the pass before left it' } });
    assert.deepEqual(writes(r.calls), []);
    assert.equal(wrote(r).status, 'True');
  });

  test('GitHub saying one exists already, or not listing the one just opened, is Unknown, and asked once', () => {
    const exists: Rule = {
      when: 'pr create',
      status: 1,
      err: `a pull request for branch "${BRANCH}" into branch "main" already exists:\n${ADDRESS}`,
    };
    for (const rules of [[exists, ...github('[]')], github('[]')]) {
      const r = passed(pushable().repo, rules);
      assert.deepEqual([wrote(r).status, wrote(r).reason, wrote(r).about, writes(r.calls).length], ['Unknown', 'Waiting', [null, null], 1]);
    }
  });

  test('one opened whose label GitHub then failed is Unknown, and the next pass labels it and opens none', () => {
    const { repo, head } = pushable();
    const unlabelled = right(head, { labels: [] });
    const cut: Rule = {
      when: 'pr create',
      status: 1,
      out: ADDRESS,
      err: 'pull request update failed: HTTP 502 (https://api.github.com/graphql)',
    };
    const first = passed(repo, [cut, ...github('[]', unlabelled)]);
    assert.deepEqual([wrote(first).status, wrote(first).reason, writes(first.calls)], ['Unknown', 'Waiting', [opened('fix')]]);
    const next = passed(repo, github(unlabelled), { run: { message: wrote(first).message } });
    assert.deepEqual(writes(next.calls), [['-X', 'POST', 'repos/{owner}/{repo}/issues/7/labels', '-f', 'labels[]=fix']]);
    assert.equal(wrote(next).status, 'True');
  });

  test('a label with a comma in its name is given to gh as one label', () => {
    const { repo, head } = pushable();
    const named: Rule = { when: 'repos/{owner}/{repo}/labels', out: 'fix,small' };
    const r = passed(repo, [named, ...github('[]', right(head))], { labels: 'work=fix:fix,small' });
    assert.deepEqual(writes(r.calls), [opened('"fix,small"')]);
  });

  test('a create GitHub fails for no fault of what it gives is Unknown, and spends no try', () => {
    for (const said of [
      'Resource not accessible by personal access token (createPullRequest)',
      'was submitted too quickly (createPullRequest)',
    ]) {
      const failed: Rule = { when: 'pr create', status: 1, err: `pull request create failed: GraphQL: ${said}` };
      const { status, unblock, reason } = wrote(passed(pushable().repo, [failed, ...github('[]')]));
      assert.deepEqual([status, unblock, reason], ['Unknown', null, 'Waiting'], said);
    }
  });

  test('a head GitHub shows late passes within the bound; one that stays elsewhere is Unknown', () => {
    const { repo, head } = pushable();
    const elsewhere = right('f'.repeat(40));
    const late = passed(repo, github(elsewhere, elsewhere, right(head)), { more: { WF_PR_HEAD_SECONDS: '30' } });
    assert.equal(wrote(late).status, 'True');
    const { status, reason, about } = wrote(passed(repo, github(elsewhere)));
    assert.deepEqual([status, reason, about], ['Unknown', 'Waiting', ['#7', ADDRESS]]);
  });
});

describe('REFUSED for a retry: what the step’s session answers', () => {
  test('a commit on origin that HEAD does not hold: never forced, origin keeps its tip, nothing opened', () => {
    const { repo, bare } = pushable();
    const theirs = commit(repo, 'theirs.ts');
    gitIn(repo, 'push', '-q', 'origin', BRANCH);
    gitIn(repo, 'reset', '-q', '--hard', 'HEAD~1');
    commit(repo, 'mine.ts');
    const r = passed(repo, github('[]'));
    const { status, unblock, message, reason } = wrote(r);
    assert.deepEqual([status, unblock, reason], ['False', 'retry', 'Refused']);
    assert.ok(message.includes('git merge main-worktree/HEAD'), message);
    assert.equal(tip(bare, BRANCH), theirs);
    assert.deepEqual(writes(r.calls), []);
  });

  for (const [what, told] of [
    ['a null title', { ...TOLD, title: null }],
    ['a blank description', { ...TOLD, description: ' \n' }],
  ] as const)
    test(`${what}: nothing is pushed`, () => {
      const { repo, bare } = pushable();
      const { status, unblock, reason } = wrote(passed(repo, github('[]'), { told }));
      assert.deepEqual([status, unblock, reason, tip(bare, BRANCH)], ['False', 'retry', 'Refused', null]);
    });

  test('a workspace on another branch: nothing is pushed', () => {
    const { repo, bare } = pushable();
    gitIn(repo, 'switch', '-q', '-c', 'wf/r-2/run');
    const { status, unblock, reason } = wrote(passed(repo, github('[]')));
    assert.deepEqual([status, unblock, reason, tip(bare, BRANCH), tip(bare, 'wf/r-2/run')], ['False', 'retry', 'Refused', null, null]);
  });

  test('a pull request GitHub refuses as told, with GitHub’s own words', () => {
    const refusal: Rule = {
      when: 'pr create',
      status: 1,
      err: 'pull request create failed: GraphQL: title is too long (createPullRequest)',
    };
    const { status, unblock, message, reason, fixes } = wrote(passed(pushable().repo, [refusal, ...github('[]')]));
    assert.deepEqual([status, unblock, reason, fixes], ['False', 'retry', 'Refused', []], 'the next session answers it, by no fix');
    assert.ok(message.includes('title is too long'), message);
  });
});

describe('REFUSED for a person: what no try answers, nothing pushed', () => {
  const at = 'a'.repeat(40);
  const again = 'nemia retry r-1 implement --recheck';
  const rows: readonly {
    what: string;
    fix: string;
    rules: readonly Rule[];
    labels?: string;
    run?: { labels: Record<string, string> };
    one?: true;
    commands?: string[];
  }[] = [
    {
      what: 'gh signed out',
      fix: 'Sign in to GitHub',
      rules: [{ when: 'auth status', status: 1, err: 'You are not logged into any GitHub hosts.' }],
    },
    { what: 'a draft', fix: 'Mark the pull request ready', rules: github(right(at, { isDraft: true })), one: true },
    { what: 'another base', fix: 'Change the base of the pull request', rules: github(right(at, { baseRefName: 'next' })), one: true },
    {
      what: 'two open pull requests',
      fix: 'Leave the run one pull request',
      rules: github(JSON.stringify([...JSON.parse(right(at)), ...JSON.parse(right(at, { number: 8 }))])),
    },
    { what: 'a malformed rule', fix: 'Fix the label rules', rules: github('[]'), labels: 'work=fix:fix work' },
    { what: 'a rule whose key starts with a dash', fix: 'Fix the label rules', rules: github('[]'), labels: 'work=fix:fix -work=fix:fix' },
    { what: 'a rule on a key Nemia keeps', fix: 'Fix the label rules', rules: github('[]'), labels: 'kind=bug:bug work=fix:fix' },
    { what: 'a rule whose value is no label’s', fix: 'Fix the label rules', rules: github('[]'), labels: 'work=fix:fix work=a/b:fix' },
    { what: 'only rules on a label Nemia sets', fix: 'Fix the label rules', rules: github('[]'), labels: 'workflow=quick:fix' },
    {
      what: 'a run no rule matches, one of them on a label Nemia sets',
      fix: 'Label the run and check again',
      rules: github('[]'),
      labels: 'workflow=quick:fix work=cleanup:internal',
      commands: ['nemia label runs/r-1 work=cleanup --overwrite', again],
    },
    { what: 'a label the repository lacks', fix: 'Create the label on GitHub', rules: github('[]'), labels: 'work=fix:fix work=docs:docs' },
    {
      what: 'a run no rule matches',
      fix: 'Label the run and check again',
      rules: github('[]'),
      run: { labels: { work: 'feature' } },
      commands: [`nemia label runs/r-1 '<work=fix|work=cleanup>' --overwrite`, again],
    },
  ];
  for (const { what, fix, rules, labels, run, one, commands: typed = [again] } of rows)
    test(what, () => {
      const { repo, bare } = pushable();
      const r = passed(repo, rules, { ...(labels === undefined ? {} : { labels }), ...(run ? { run } : {}) });
      const { status, unblock, reason, about, fixes, commands, message } = wrote(r);
      assert.deepEqual([status, unblock, reason, tip(bare, BRANCH), writes(r.calls)], ['False', 'person', 'Blocked', null, []]);
      assert.deepEqual([fixes[0], commands], [fix, typed]);
      assert.ok(!message.includes('nemia '), 'the message says why, and no command');
      assert.deepEqual(about, one ? ['#7', ADDRESS] : [null, null]);
    });

  test('no origin', () => {
    const { status, unblock, reason, fixes } = wrote(passed(placed().repo, github('[]')));
    assert.deepEqual([status, unblock, reason, fixes[0]], ['False', 'person', 'Blocked', 'Add the remote']);
  });

  test('no gh on the PATH', () => {
    const { repo, bare } = pushable();
    const bin = scratch('wf-ci-watch-nogh-');
    fs.symlinkSync(execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim(), path.join(bin, 'git'));
    const { status, unblock, fixes } = wrote(passed(repo, [], { more: { NO_GH_PATH: bin } }));
    assert.deepEqual([status, unblock, tip(bare, BRANCH), fixes[0]], ['False', 'person', null, 'Install the GitHub CLI']);
  });
});

test('a push that never reached the remote is Unknown and spends no try', () => {
  const { repo, bare } = pushable();
  fs.rmSync(bare, { recursive: true });
  const r = passed(repo, github('[]'));
  const { status, unblock, reason } = wrote(r);
  assert.deepEqual([status, unblock, reason, writes(r.calls)], ['Unknown', null, 'Pushing', []]);
});

test('a read of GitHub that failed is Unknown, says so as Unread, and is about no pull request', () => {
  const { repo } = pushable();
  const { status, reason, about } = wrote(passed(repo, [{ when: 'pr list', status: 1, err: 'HTTP 502' }, ...github('[]')]));
  assert.deepEqual([status, reason, about], ['Unknown', 'Unread', [null, null]]);
});

test('a hook the worktree holds, or its configuration names a folder of, does not run at the push', () => {
  for (const named of [false, true]) {
    const { repo, head, bare } = pushable();
    const hooks = named ? path.join(repo, 'planted') : path.join(repo, '.git', 'hooks');
    const mark = path.join(scratch('wf-ci-watch-hook-'), 'ran');
    fs.mkdirSync(hooks, { recursive: true });
    fs.writeFileSync(path.join(hooks, 'pre-push'), `#!/bin/sh\ntouch '${mark}'\n`, { mode: 0o755 });
    if (named) gitIn(repo, 'config', 'core.hooksPath', hooks);
    assert.equal(wrote(passed(repo, github(right(head)))).status, 'True');
    assert.equal(tip(bare, BRANCH), head);
    assert.equal(fs.existsSync(mark), false, 'the machine’s sign-in never meets a hook a session wrote');
  }
});

test('a step whose checks before it have not passed, or that waits on no pushed (a run of an older sdlc), is pushed nothing', () => {
  const { repo, bare } = pushable();
  const before = passed(repo, github('[]'), { run: { local: false } });
  const older = JSON.stringify({
    items: [
      {
        metadata: { name: 'r-1', labels: { work: 'fix' } },
        status: { steps: [step('implement', repo, {}, [served('push', false), served('ci', false, { name: 'ci' })])] },
      },
    ],
  });
  for (const r of [before, pass(older, github('[]'))]) assert.deepEqual([r.written, r.calls, r.asked], [[], [], []], r.err);
  assert.equal(tip(bare, BRANCH), null);
});
