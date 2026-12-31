/**
 * How each entry at the top of the folder git keeps a repository in is given to a walled session on Linux (place/git/layout.ts,
 * `gitLayout`): the git place's `beside` asks it of each entry it finds there.
 *
 * The session is not given that folder itself. Linux takes a read-only mount of a file away once a program outside the wall replaces the
 * file, as git does on every change, and the session could then write the new one. It is given a folder made for it in that folder's place
 * (the laid folder), which nothing outside the wall reads: git's own folders are mounted in it, and its files are links into git's real
 * folder, mounted whole and read-only inside it. A folder's mount outlives what is done to its files, and a link always leads to the file
 * as it is now.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One entry at the top of git's shared folder: its name, and whether it is a folder or a file. */
export type GitTop = { readonly name: string; readonly kind: 'folder' | 'file' };

/**
 * How an entry is given in the laid folder: `mounted` at its own path; `linked` to the real file; `lockable`, linked so that git makes the
 * file's lock in the laid folder and not beside the real file; or `left` out.
 */
export type GitLaid = 'mounted' | 'linked' | 'lockable' | 'left';

/** Whether the entry is the place's own: the folder it keeps the laid folders of every worktree in, or the name of the real folder. */
const placesOwn = (e: GitTop) => e.name === 'nemia' || e.name === 'nemia-host';

/** Whether the entry would send git elsewhere, or tells one git that another is at work, which means nothing in a folder of its own. */
const misleads = (e: GitTop) => e.name === 'commondir' || e.name === 'gitdir' || e.name === 'gc.pid';

const gitLayoutSpec = spec<(entry: GitTop) => GitLaid>({
  ensures: {
    othersAreLeft: {
      description:
        'No session is given the folders laid for other worktrees, nor a file that sends git elsewhere or says another git is at work',
      condition: ({ input: [e], output }) => (placesOwn(e) || misleads(e) ? output === 'left' : true),
    },
    foldersAreMounted: {
      description: "Every other folder of git's is mounted, so what the session writes there is in the repository",
      condition: ({ input: [e], output }) => (e.kind === 'folder' && !placesOwn(e) && !misleads(e) ? output === 'mounted' : true),
    },
    packedBranchesTakeALock: {
      description: 'Git may lock the packed branches though it cannot write them: it takes that lock to end a cherry-pick or a rebase',
      condition: ({ input: [e], output }) => (e.kind === 'file' && e.name === 'packed-refs' ? output === 'lockable' : true),
    },
    headIsAFile: {
      description: 'The shared `HEAD` is a file and no link, or git finds no repository there',
      condition: ({ input: [e], output }) => (e.kind === 'file' && e.name === 'HEAD' ? output === 'mounted' : true),
    },
    filesAreLinked: {
      description: 'Any other file is a link to the real one, never mounted: read as it is now, and written by no session',
      condition: ({ input: [e], output }) =>
        e.kind === 'file' && !placesOwn(e) && !misleads(e) && e.name !== 'packed-refs' && e.name !== 'HEAD' ? output === 'linked' : true,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type GitLayoutOf = Implementation<typeof gitLayoutSpec>;
