import '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Forgot } from 'agent-orchestrator';
import { forgottenOf } from './forgotten.ts';

/** A run `nemia delete runs` forgot, with nothing done but what `more` says. */
const forgot = (more: Partial<Forgot> = {}) =>
  ({
    id: 'r-1',
    kind: 'forgotten',
    removed: [],
    handedOff: [],
    gone: [],
    left: [],
    branches: [],
    files: [],
    ...more,
  }) satisfies Forgot;

/** A session's transcripts: one removed, one left in the person's own folder. */
const LEFT = {
  removed: 1,
  bytes: 5,
  left: [{ path: '~/.claude/projects/x/s.jsonl', reason: 'UsersOwn' as const }],
};

/** What is said of a run's files and transcripts where none was kept or left. */
const NOTHING_KEPT = { products: { fate: 'delete', files: 0, bytes: 0 }, transcripts: { removed: 0, bytes: 0, left: [] } };

describe('a removal answers each key of what `nemia delete runs` did with the run, and leaves out a key it has nothing for', () => {
  test('every key: worktrees, hand-offs, those gone, files, each branch’s fate, base, repository, isolate and why it never froze', () => {
    const branches: Forgot['branches'] = [
      { branch: 'wf/r-1/a', deleted: true, why: 'merged' },
      { branch: 'wf/r-1/b', deleted: true, why: 'forced' },
      { branch: 'wf/r-1/c', deleted: false, why: 'default' },
      { branch: 'wf/r-1/d', deleted: false, why: 'unmerged' },
      { branch: 'wf/r-1/e', deleted: false, why: { git: 'checked out at /x' } },
      { branch: 'wf/r-1/f', deleted: false, why: { unread: 'timed out' } },
    ];
    const answered = forgottenOf(
      forgot({
        removed: ['/w/a', '/w/b'],
        handedOff: [
          { step: 'implement', branch: 'wf/r-1/implement', commit: 'abcdef1234' },
          { step: 'review', commit: '1234abcdef' },
        ],
        gone: ['/w/c'],
        files: ['runs/r-1.json', 'runs/r-1/'],
        branches,
        base: 'main',
        repo: '/r',
        isolate: true,
        unfrozen: 'no workflow folder at /wf/dev',
        products: { fate: 'keep', files: 2, bytes: 30 },
        left: [{ path: '/w/d', unknown: true }],
        engine: {
          forgotten: ['r-1-implement'],
          waiting: [],
          why: [],
          refused: [],
          refusedWhy: [],
          left: [],
          transcripts: LEFT,
          journalBytes: 1,
          feedLines: 1,
        },
      }),
    );
    assert.deepEqual(answered, {
      worktrees: ['/w/a', '/w/b'],
      handedOff: [
        { step: 'implement', branch: 'wf/r-1/implement', commit: 'abcdef1234' },
        { step: 'review', commit: '1234abcdef' },
      ],
      gone: ['/w/c'],
      files: ['runs/r-1.json', 'runs/r-1/'],
      branches,
      base: 'main',
      repo: '/r',
      isolate: true,
      unfrozen: 'no workflow folder at /wf/dev',
      products: { fate: 'keep', files: 2, bytes: 30 },
      transcripts: LEFT,
    });
  });
  test('a session still ending is counted with the transcripts, since what it leaves is not known yet', () => {
    const task = 'r-1-implement';
    const ending = { forgotten: [], waiting: [task], why: ['w'], refused: [], refusedWhy: [], left: [], journalBytes: 0, feedLines: 0 };
    const { transcripts } = forgottenOf(forgot({ engine: { ...ending, transcripts: { removed: 0, bytes: 0, left: [] } } }));
    assert.deepEqual(transcripts, { removed: 0, bytes: 0, left: [], waiting: 1 });
  });
  test('a folder run says so; a run on its base itself says it cut no worktree; nothing else is sent empty', () => {
    assert.deepEqual(forgottenOf(forgot({ folder: true, files: ['runs/r-1.json'] })), {
      worktrees: [],
      handedOff: [],
      gone: [],
      files: ['runs/r-1.json'],
      branches: [],
      folder: true,
      ...NOTHING_KEPT,
    });
    assert.deepEqual(forgottenOf(forgot({ isolate: false, repo: '/r' })), {
      worktrees: [],
      handedOff: [],
      gone: [],
      files: [],
      branches: [],
      repo: '/r',
      isolate: false,
      ...NOTHING_KEPT,
    });
  });
});
