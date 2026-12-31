# The git place

The place a run in a git repository works through (`place.ts`, `verbs/`, and `declared.ts`, what it declares of itself). A step is told what its workspace is by `declared.contract`, in its brief under `## Your workspace`, and the commands it reads its work with by `declared.say`; there is no skill for it.

## What the run asks of this place

The run asks this place itself, in code beside this file (`place.ts`, `verbs/`): each question is a call that runs git, with no script
and no process between. What each takes and answers:

- `open` — the repository a run starts in: `{ "root", "isolate" }` answers `{ "repo", "baseRef", "branch" }`. With `isolate`, it refuses a
  `.worktreeinclude` that is no file or has a line outside the repository, the repository itself or `.git`.
- `follow` — the checkout brought up to its remote before a step of a run that cuts worktrees works from it: `{ "repo" }` answers
  `{ "state" }`. The truth is the upstream git names for the branch checked out (`git branch --set-upstream-to <remote>/<branch>`, as
  `git clone` sets it), fetched alone with the machine's own credentials and no prompt for one; a branch with no upstream, or a
  repository with no remote, follows nothing (`no-upstream`). A checkout clean and only behind is fast-forwarded (`fast-forwarded`,
  with `upstream`, `from` and `to`), never merged or reset; one with commits of its own, a merge in progress, changes not committed
  or no branch is left as it is (`left`), and a remote that cannot be read changes nothing (`unfetched`), each with a `message` that
  says what to do, which the run's log carries; so does a ref a session led to a branch here (below). So the base your step merges (`main-worktree/HEAD`) is the remote's, whoever landed
  on it.
- `locate` — the commit a name stands for now: `{ "repo", "ref" }` answers `{ "commit", "ref", "base", "remote" }`. No `ref`, and
  every name git reads as the branch checked out, is the base branch: its upstream's commit as last fetched where the checkout is only
  behind it, else the checkout's HEAD. Any other name is resolved as git does, then as a branch of each remote, and is never read as an
  option; `commit` is null where nothing has it, `ref` the whole name, null for a commit's id.
- `fetch` — the upstream of the branch checked out read again, as `follow` reads it, and no checkout moved: `{ "repo" }` answers
  `{ "state" }`: `fetched`, `no-upstream`, or `unfetched` with git's words in `message`.
- `make` — a step's worktree: `{ "repo", "at", "name", "from", "also" }` cuts one at `at` on a new branch `name` from `from`, or takes up
  the one already there on `name`, merges each branch of `also`, and copies in what `.worktreeinclude` lists and git ignores,
  a path a link of the worktree stands in the way of left out and named in `notes`; asked
  with `"given": { "from", "to" }`, it writes the folder `from` whole at `to` under the worktree, anew on every ask, and keeps it out of
  git with a `.gitignore` of `*` at its top; it answers `{ "workspace", "branch", "conflicts", "notes", "given" }`, `conflicts` the
  paths a merge left unmerged, `given` the `to` it copied to. With `"again": true` it brings back a worktree that is gone, on its branch as
  it stands, without what git ignores; with the branch gone too it refuses with `"sourceGone": true`. A first cut takes up a branch left
  with nothing of its own and refuses one with commits, which it would lose; a cut that died half way is cleared first. It refuses while
  a branch of the run leads to one that is not, since the new branch would be made there.
- `beside` — what a workspace's own programs need outside it, asked as a step's session is filed, so that a machine that walls its
  sessions gives it to them: `{ "workspace", "run" }`, `run` the run the workspace was cut for or null for the checkout itself, answers `{ "beside": [{ "path", "access", "from" }] }`, `from` where this machine has what the session finds at `path`, left out where that is `path`. The folder git keeps the
  repository in (`write`: a commit writes there), whatever the layout, a bare repository, a submodule or a checkout that holds it
  included, and a worktree's own folder in it; inside them, each entry git obeys (`read`, as `access.ts` says: the configuration, the hooks,
  `info`, other worktrees, submodules, the old files of a remote's address, and what says where the repository is), with the
  worktree's `.git` file; the branches (`refs/heads`, `packed-refs` and the checkout's `HEAD`, `read`) but the run's own
  (`refs/heads/wf/<run>`, `write`), and with `run` null every branch (`write`) but the runs' (`refs/heads/wf`, `read`); the branches' logs
  as the branches (`logs/refs/heads` and the checkout's `logs/HEAD`, `read`, but `logs/refs/heads/wf/<run>`, `write`); and each file git read its configuration from there, with the files those include, and the person's ignore
  file (`read`). An entry git would obey if it appeared is made first, empty, since what is not there cannot be mounted, and a checkout's `worktrees` holds a locked entry, `nemia-held`,
  so git does not take the folder away with the last worktree; the run's folders of branches and of their logs each hold `nemia-held.lock` for the same reason, which git
  passes over. Nothing it makes is made through a link: one a session left in its place is refused, naming it. A repository that keeps its refs in no files (`reftable`) is refused, since one branch could not be told from another. A file an include names in a folder the session writes is named (`read`)
  whether its condition holds or not, and refused where it is not there; so is a configuration file reached through a link there, since
  the link could be replaced. So a session commits, fetches, merges, rebases, cherry-picks and stashes,
  makes a branch under `wf/<run>/` and deletes it with `git update-ref -d refs/heads/wf/<run>/<name>`; another branch moved, made or
  deleted, `git branch -d`, `git pack-refs`, `git config`, `git worktree add` and a new submodule are refused it. A plain `git fetch`
  exits 1 in a repository that sets `fetch.prune` once the remote deleted a branch whose record here is packed, since pruning rewrites
  `packed-refs`: `git fetch --no-prune` does not. **So the person's git
  configuration is readable to a session**, a token in a URL or a header of it included, as it is to one that is not walled. Neither a
  key nor a credential helper's store is named. A folder in no repository answers none, and a path that is no directory is refused.
  For a worktree on Linux the shared folder is answered as a folder laid for it (*What a worktree's session finds at `.git` on Linux*, below).
- `handoff` — commit what a step left uncommitted: `{ "workspace", "step", "why", "run" }` answers `{ "commit" }`, null when the tree is clean.
  With `run`, it refuses to commit where the worktree is on a branch that is not the run's, or on one of the run's that leads to another,
  naming the command that puts it back; the step reads `unsigned` with those words, and nothing after it starts, until the hand-off is made.
  It is signed where the person's configuration says so, and runs no hook. A repository inside the workspace is recorded at its commit, and
  what it holds uncommitted stays there.
- `report` — what each result branch changed against a run's base, from git's object store: `{ "repo", "baseRef", "onto", "branches",
  "diffOf", "atBase" }` answers `{ "at", "files", "diffs", "atBase" }`. `at.from` is the commit each branch is measured from. A branch
  merged onto `onto`, or onto the branch `onto` follows, is measured from the commit it shares with the first parent of the merge that
  brought it in. One not merged is measured from the latest commit it shares with `onto`, the branch `onto` follows or `baseRef`, so a
  later base merged into it, from here or from the remote, brings no file of its own into the answer. One `onto` was fast-forwarded onto
  is measured from the commit it shares with `baseRef`; a branch that shares none is refused.
- `changed` — the files a branch changed since the commit it shares with its base, from git's object store: `{ "repo", "onto", "branch" }`
  answers `{ "base", "tip", "files" }`, each file's `{ "path", "change", "content" }`: `modified`, `removed` or `added`, and its mode and
  object id, null for one removed. A rename is a removal and an addition, a link and a mode are contents like any other. The shared commit
  is found against `onto` and the branch it follows, so what a merge of the base brought in is no change of the branch, though the local
  base be behind its remote.
- `read` — what commits hold at paths, from git's object store: `{ "repo", "at", "paths", "most" }` answers `{ "at" }`, for each commit
  asked null where git has none, else each path's `{ "kind" }`: `file`, `directory`, `link`, `other` (a repository recorded inside this one)
  or `absent`. A path is from the repository's root, taken as written and never as a pattern; a link is never followed, so a path through
  one is absent. A file has the `id` of its content, the same wherever the same bytes are, its `size`, and its `bytes` as they were
  committed, null where `most` is null or the file is larger. A file kept by Git LFS is committed as its pointer, and that is what is
  read. Two processes start for each commit and one more for all the bytes, however many paths are asked.
- `list` — one folder of a commit, or the files a glob names in every folder, from git's object store: `{ "repo", "commit", "path",
  "match", "skip", "most" }` answers `{ "at": "directory", "items", "total" }`, each item's `{ "path", "kind", "size" }`, or `{ "at" }`
  alone where `path` is no folder. In a glob `*` stays within a folder and `**` crosses them.
- `search` — the lines of a commit's text files that match, from git's object store: `{ "repo", "commit", "pattern", "fixed",
  "ignoreCase", "match", "skip", "most" }` answers `{ "items", "total" }`, each item's `{ "path", "line", "text" }`. The pattern is git's
  extended expression, or the text itself where `fixed`. Git is asked for each file's count, then for the lines of the files the window
  falls in alone, so a loose pattern never holds a whole repository's text.
- `log` — a commit's history, the latest first, those that touched `path` alone where one is given: `{ "repo", "commit", "path",
  "skip", "most" }` answers `{ "items", "more" }`, each item's `{ "commit", "author", "date", "message" }`, the author by name alone.
- `standing` — where result branches stand against the base they land on, in one listing of the repository's branches:
  `{ "repo", "branches": [{ "branch", "tip", "baseRef" }], "base" }` answers `{ "heads", "branches" }`, every branch and its commit, and
  for each asked its tip (null once git no longer has it), whether it is within `base` (`onBase`: yes, no or unknown), whether it holds
  work past its `baseRef` (`pastBase`), and how many commits it is ahead of `base`.
  A branch may carry `"known": { "tip", "pastBase" }`, what was last read of it: its `baseRef` is then left out of the listing, and its
  `pastBase` is believed only while its commit is still that `tip`, else asked of git.
- `trial` — whether branches merge, by a merge made in git's object store alone, which touches no checkout, index or ref:
  `{ "repo", "trials": [{ "onto", "branch" }] }` answers `{ "at", "trials" }`, the commit each `onto` names now and each trial in the
  order asked, `{ "clean": true }`, `{ "clean": false, "conflicts" }` or `{ "unknown" }` with git's words.
- `inventory` — what a run left, read and touched not at all: `{ "repo", "under", "prefix", "base" }` answers `{ "workspaces",
  "branches" }`, each worktree git lists inside `under` with its HEAD, branch, lock, whether it is clean and what it holds uncommitted, and
  each branch under `refs/heads/<prefix>` with whether it is merged into `base`. A `repo` that is no directory answers both empty.
- `remove` — take it away: `{ "repo", "workspaces", "branches" }` removes each worktree, never forced, prunes git's list, and deletes each
  branch with `git update-ref`, which rewrites neither the configuration nor, for a branch that is not packed, `packed-refs`, then each
  run's folder of branches and of their logs left empty. With the list pruned it takes away the folder laid for each worktree that is gone. It keeps a branch a worktree is on, one a rebase or a bisect is in the middle of, and one reached
  through a link a session left, which is another branch's file; it answers `{ "removed", "left", "deleted", "kept" }`, what git would not remove or delete in its words.
- `export` — a tag's tree written into an empty folder, from git's object store, never a working tree, for `nemia upgrade`:
  `{ "repo", "tag", "into" }` answers `{ "commit" }`. The tree gets an empty repository of its own, nothing committed, so its checks can
  list its files.
- `root` — the repository a folder is in, asked when a folder joins a factory: `{ "dir" }` answers `{ "root" }`, the main checkout's
  root from that root, a folder inside it or a linked worktree alike, and `null` for a folder in no repository.
- `seal` — that empty repository taken away once the checks passed: `{ "tree" }` answers `{ "removed" }`.
- `clone` — a repository named by its URL made into a folder, with the machine's own credentials and no prompt for one:
  `{ "url", "into" }` answers `{ "repo", "made" }`, `made` false when `into` holds a repository already, and nothing fetched then. It
  refuses an `into` holding anything else, and a clone git will not make, naming the setup the URL needs, nothing left behind.
- `snapshot` — one commit of a remote written into an empty folder as a tree, with no `.git`, with the machine's own credentials and no
  prompt for one: `{ "url", "ref", "into" }` answers `{ "commit", "ref" }`. `ref` is a branch or a tag, or null for the remote's default
  branch, which is named in the answer. Only that commit is fetched. It refuses an `into` holding anything, and a remote or a ref git cannot
  reach, nothing left behind.
- `init` — a folder made a repository a run can cut a worktree from: `{ "dir" }` answers `{ "repo", "made" }`. The folder is made
  where it is missing, `git init` where it is no repository's top, and one empty first commit where it has none, adding none of its
  files; `made` false for a repository with a commit already, nothing touched. It refuses a relative `dir`, a file, and a commit git
  will not make, naming `git config --global user.name` and `user.email` where git has no identity.

## What a worktree's session finds at `.git` on Linux

Linux drops a read-only mount of a file once a program outside the wall replaces the file, and git replaces `config`, `packed-refs` and
`HEAD` on every change: the session could then write the new one. So `beside` rests no file on such a mount. It lays a folder for the
worktree, `.git/nemia/<worktree>`, and the session finds that at `.git` (`layout.ts`, `contracts/git-layout.contract.ts`):

- **Git's folders are mounted in it**, each to read or to write as `access.ts` says, so what a session writes there is in the repository. What
  the checkout itself is in the middle of (`rebase-merge`, `rebase-apply`, `sequencer`) is not given.
- **Git's files are links** into the real folder, mounted whole and read-only at `nemia-host`: a session reads each as it is now, whoever
  replaced it. `HEAD` alone is a file, or git finds no repository, so a session reads the checkout's branch as it was when it started.
- **A folder of git's that is a link is mounted from where it leads**, and what a session only reads in it, `objects/info` for one, is held at its
  path there. Where the link leads to another folder of `.git`, it is held at that one's path too.
- **`logs` is read, and `logs/refs` in it written** as `access.ts` says: the log of the checkout's `HEAD`, which git replaces as it tidies up,
  lies in `logs` itself.
- **`packed-refs` is a chain of eight links.** Git locks it to end a cherry-pick or a rebase, beside the fifth link it follows, so the lock is
  made in the laid folder. A folder stands where git would write the new file, so `git gc`, `git pack-refs` and the delete of a packed
  branch or tag are refused. Five is a limit inside git, measured on 2.43.0: `test/git-place-verbs.boundary.test.ts` fails, naming the
  version, on a git that follows another number.
- **The worktree's own folder is the real one**, since the host reads `HEAD` and `index` there. The one file git replaces in it is
  `config.worktree`, so git's own lock on it, `config.worktree.lock`, is held while the worktree stands: `git config --worktree` is refused
  there, to the person too. Another program that saves by renaming could still replace that file, `commondir`, `gitdir` or the
  worktree's `.git` file under a session.

What a session makes directly in `.git` is its own: no other session and no git of the host sees it, and it is taken away when the folder is
laid again, each time something is filed in the worktree. That may be while a session works there: `nemia exec` can be asked then. What
stands is left alone, so no mount is lost, and a lock git holds at that moment may be taken away. The one lock ordinary git takes there is that
of `packed-refs`, which it can never write, so nothing is lost with it: git goes on and ends as it would have, which
`test/walled-git.boundary.test.ts` holds. A folder the session took its own rights from is given them back and taken away as the rest is; a laid
folder `remove` still cannot take away is passed over, and tried again at the next one.

A session cannot fetch part of a history (`git fetch --depth`), nor deepen a shallow clone, since both write `shallow`. Where git's
configuration names Git LFS, its folder `lfs` is made first, so that what a session stores is in the repository: **Git LFS itself was not
measured in a laid folder**.

**None of this reaches a session in the checkout itself** (`nemia start --no-worktree`), which must write `HEAD` and `index` in the real
folder: there, on Linux, a `git config` or a `git branch -d` the person types while it works lets it write `config` or `packed-refs` until it
ends. On macOS nothing is laid: the wall judges a path by its name, whatever file is there.

## What git runs on the host

A session writes the folders git works in, so a git of the place, which runs outside the wall, is started so that nothing a session wrote
is run or read as configuration (`host.ts`):

- **No hook runs, in any repository**, nor a file monitor: `core.hooksPath` and `core.fsmonitor` are set in the environment of each git,
  over what any file says. A session's own commits run the repository's hooks, inside the wall.
- **A repository inside the workspace is not entered**, since it has a configuration of its own. `make` leaves out a branch it would
  merge into a workspace that holds one, and says so.
- **A `commondir` in the folder the worktrees share refuses every verb**, naming the file. Git makes none there, and it would send git to
  another folder for its configuration. A person reads what it names and removes it.
- **Git that writes is not started over a link.** Git follows a link where it writes: `index`, a log, `COMMIT_EDITMSG`, `FETCH_HEAD`,
  `rr-cache`, a folder of `refs` or of `objects`. So before each git that writes, the place looks for a link in the folders that git
  writes and refuses, naming the link, where it leads and what a person types to remove it (`links.ts`, decided by
  `contracts/git-links.contract.ts`). A folder there that cannot be listed is refused too, and so is a link at any ref the
  worktree's `HEAD` leads through or at its log, since a commit writes the log of each. The folders are opened by the names git opens, so
  one renamed `LOGS` on a disk that takes it for `logs` is looked in. A link among another run's branches or their
  logs stops that run alone, one among the remote's stops a fetch and a push alone, and one at an entry `beside` mounts by name, such as
  `hooks`, is the person's and stops nothing. A link anywhere else in the shared folder stops every run until it is removed.
- **Git that only reads writes nothing**, and no link stops it: `GIT_OPTIONAL_LOCKS=0` keeps `git status` from writing the index.
- **Nothing is written through a ref a session led elsewhere.** A session writes its worktree's `HEAD`, its run's branches and a remote's
  refs, and could make one a symbolic ref to a branch it may not write. `handoff`, `make`, `follow` and `fetch` look first and
  refuse, naming the file and the command that puts it right (`strays.ts`).
- **Tidying up packs no refs** (`gc.packRefs`, and `maintenance.pack-refs.enabled`, which newer git reads in its place). Git packs by replacing `packed-refs`, and on Linux a file replaced under a session in
  the checkout itself is no longer held from it.

The look can be raced: a session at work can put a link in place between it and git's write. So git writes behind a wall as well.

### What it may write

- **A git that may write runs behind the machine's wall** while it runs: bubblewrap on Linux, Seatbelt on macOS (`wall.ts`, decided by
  `contracts/git-wall.contract.ts`, made by the runtime's `writesOnly`). The disk is read as the person reads it and the network is
  open. It writes the repository, its worktree, the folder worktrees are cut in, and Nemia's own `<store>/git`. The repository's
  `config` and `hooks` are kept from it. A link swapped in leads to a write the system refuses, and the refusal says so.
- **A git that only reads starts bare**, as it did.
- **A fetch is made in two halves** (`aside.ts`). ssh, a credential helper and a token's cache may write in the home, so the half that
  signs in runs outside the wall, in a repository made aside in `<store>/git`, which no session reaches. The other half brings what it
  got into the repository, behind the wall. The remote is asked first where its branch stands, and nothing is made aside where nothing
  is new.
- **gpg's agent is started first**, outside the wall, where the person signs commits with gpg (`signing.ts`).
- **Where the machine makes no wall**, git runs as before, and the look for links is all that holds. `nemia doctor` says what to install.

### What a git behind the wall cannot do

Git behind the wall writes nothing in the home. Each of these stops there, and has its cure:

| What stops | Why | The cure |
| --- | --- | --- |
| A credential cache that is not running (`git-credential-cache`), when git asks for a sign-in while it writes, as a partial clone does to download a file | its daemon would put its socket in the home | run `git fetch` in the repository yourself, which starts it, or use a helper that keeps nothing in a file of its own |
| gpg, where neither its agent nor Nemia could start one, or where keys are kept by `keyboxd` | both put a socket in the home | `gpgconf --launch gpg-agent`, and `gpgconf --launch keyboxd` |
| A filter that writes in the home, such as one with a cache there | a commit, a merge and a checkout run it behind the wall | point its cache inside the repository's `.git`, or at `$TMPDIR` |
| A download over ssh by a filter or a partial clone (git LFS, `--filter=blob:none`), on Linux, where `/etc/ssh` includes a file | behind the wall root's files belong to no one the ssh client trusts | download first, outside: `git lfs fetch`, or `git fetch --refetch --no-filter` |

Three things are left to the person. A command their own configuration names is run as written, so it must be no file a session writes, such as
a filter that is a script of the worktree. And a session in a clone or a checkout, or on macOS in a worktree, can make that `commondir`: the
place refuses it, and **a git the person types there does not**. And on Linux, whatever replaces `config` or `packed-refs` while a session
works in the checkout itself lets that session write the new file until it ends.

A verb that will not act answers `{ "refused": "<why>" }`; one git did not answer within its deadline, or that failed before it
answered, is not heard, and the run asks again on its next pass.
