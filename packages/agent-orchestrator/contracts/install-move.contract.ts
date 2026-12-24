/**
 * What a pass does about the install of a folder's dependencies (agent-orchestrator, `installMove` in src/workspace/install.ts; no code
 * yet): a worktree of a run, or the checkout of a clone Nemia keeps. An install runs the scripts its packages and its `package.json` name,
 * which are the branch's, so it is a task of the engine, walled as a check is, and never a process of the daemon. A pass files it and goes
 * on: what waits on the folder is filed by a later pass, once the task has ended.
 *
 * What the pass reads (`InstallSeen`): whether an install is due, off the disk now (`worktreeDeps`, `checkoutInstall`, `lockfileParting`),
 * and where the last install of that folder stands, off the engine: none that this run still waits on, at work, or ended and not told yet.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where the last install filed for a folder stands: none, at work (queued or running), or ended well or badly and not told yet. */
export type InstallTask = 'none' | 'atWork' | 'succeeded' | 'failed';

/** What a pass read of a folder before a filing in it. */
export type InstallSeen = {
  /** The folder's lockfile asks for packages it has not, and no link to another tree gives them. */
  readonly due: boolean;
  readonly task: InstallTask;
};

/**
 * What the pass does: goes on with the tree as it is (`goOn`), files an install (`file`), files nothing in the folder yet (`wait`), or
 * goes on, telling that the install ended well (`installed`) or that it did not (`notInstalled`).
 */
export type InstallMove = 'goOn' | 'file' | 'wait' | 'installed' | 'notInstalled';

const installMoveSpec = spec<(seen: InstallSeen) => InstallMove>({
  ensures: {
    nothingStartsOnATreeBeingWritten: {
      description: 'While an install is at work nothing is filed in its folder, whatever the disk says of the tree, and only then is it so',
      condition: ({ input: [seen], output }) => (output === 'wait') === (seen.task === 'atWork'),
    },
    anEndIsToldOnce: {
      description: 'An install that ended is told as it ended before another is filed, so a failed one never holds the run for ever',
      condition: ({ input: [seen], output }) =>
        (output === 'installed') === (seen.task === 'succeeded') && (output === 'notInstalled') === (seen.task === 'failed'),
    },
    onlyADueOneIsFiled: {
      description: 'An install is filed exactly where one is due and none is at work or waiting to be told',
      condition: ({ input: [seen], output }) => (output === 'file') === (seen.due && seen.task === 'none'),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type InstallMoved = Implementation<typeof installMoveSpec>;
