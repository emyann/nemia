---
kind: step
after: implement
input: design
place: git
mcp: "${{ case(parameters.github, 'github', '') }}"
budget: 24
tally: findings, findings.kind=placement, findings.missed, findings.rule=*, workedOut.topic=*
loop: implement
rounds: 5
---
Judge what was asked and what the diff does. The steps before you each left their whole closeout in their folder's `closeout.json`:
its summary and body are that step's own account, to check against the change, never taken as the answer to a finding.

**Whether a person reads the change after you is not in your brief**: the run's gates are told to the steps before them, and a gate
on your own step is not. A person reads the spec at design's gate; the landing has no gate of its own (it is the landing program's,
with no session), and a person who wants to read the change before it lands gates your step, `--gate review` at the run's start, or
`gate: review` on its card. So word your sign-off for a person who may read it before anything merges. Once you sign off without
asking again, and any gate on you is approved, the run files `land`, which the landing program makes: on GitHub it merges this run's
pull request; in this checkout, it merges its branch.

`again: true` is the only way back — it files implement again, on the same branch, with your findings — and you name no
step: what comes after you is the workflow's, never yours.

Does this factory judge and land its work on GitHub? **${{ parameters.github }}**. Follow the part below headed with that answer,
and only it, then the part headed *Either way*.

### true — on GitHub

The implement step's check ran the repository's round check (`${{ parameters.roundCheck }}`) on this round's tree, and waited on the
condition `${{ parameters.ciCheck }}`, which the factory's `ci-watch` program writes from GitHub's context of that name: it judged the
repository's suite on the commit implement pushed, and the check `push` proved that commit is the one it judged. Your brief hands you
the checks' words, that verdict among them; a check that did not pass is a finding, and so is a round whose suite nothing ran.

**Read the pull request and its checks**, read-only, by the address implement named in its `artifacts` as a value: `mcp__github__pull_request_read` with `get` (its state, mergeability, head, title and body), `get_status` and `get_check_runs`, `<n>` being the number that address ends on, with the repository's `owner` and `repo`. A red, cancelled or absent `${{ parameters.ciCheck }}` is a finding, as is a pull request whose head is not
the commit you are reviewing. You open, edit, merge and close none: those are refused you, and a person's.

Run the repository's checks yourself where a finding needs a run to stand on, each bare and one command per call, as its settings
allow you; run nothing that writes the workspace or watches it, and never the whole suite: CI ran it on the commit implement pushed,
and its verdict is in the check you are handed.

### false — in this checkout

This factory has no remote: there is no pull request to read and no CI. The implement step's check ran the repository's local check
(`${{ parameters.localCheck }}`) on this round's tree, and nothing else ran the suite. Your brief hands you its exit and the end of
its output; a check that did not pass is a finding, and so is a round whose tests nothing ran.

Run the repository's checks yourself where a finding needs a run to stand on, each bare and one command per call, as its settings
allow you; run nothing that writes the workspace or watches it, and never the whole suite: the local check judged this round's
tree, and its verdict is in the check you are handed.

### Either way

**Candidates: read each beside the file it replaces.** Where implement committed candidates (files drawn beside a file the repository's own checks compare against, named in its `artifacts`), read each next to its file, and name each you approve in `approved`: `candidate`, its path from the workspace's root, and `replaces`, the path of the file it takes the place of. A candidate you would not approve is a finding, with `again: true`, and is not named. After your pass the approve-candidates step moves exactly what you named over the files they replace, and refuses while a candidate is left unnamed, so name every one you approve and leave none you do not. `approved` is empty where the change holds no candidate.

**Say whether the branch holds the base** as it is when you review. The base is the branch the repository's own checkout is on, and
from your workspace git names its tip `main-worktree/HEAD`, whatever that branch is called:
`git merge-base --is-ancestor main-worktree/HEAD HEAD` answers by its exit code alone, and
`git log --oneline HEAD..main-worktree/HEAD` lists what the branch lacks. Say in your summary the base's commit,
`git rev-parse main-worktree/HEAD`, and that the branch holds it or how many commits it lacks. A branch that lacks some costs a round,
a finding with `again: true`, its `kind` `other`, naming the files and the reason, only where what it lacks can change your verdict,
for one of four reasons. One: a file both changed, named by `git diff --name-only HEAD...main-worktree/HEAD` and by
`git diff --name-only main-worktree/HEAD...HEAD`, whose hunks overlap or touch: read each side's with
`git diff -U0 HEAD...main-worktree/HEAD -- <file>` and `git diff -U0 main-worktree/HEAD...HEAD -- <file>`, both counting the merge
base's lines in `@@ -<start>,<count>` (a count of 0 is an insertion after line `<start>`, and touches the lines on both sides of it);
two hunks touch where no line of the merge base that neither changed lies between them. Two: a test of either side that reads — imports,
loads, globs or counts — what the other side changed in a file, or the change's code that uses a name, a signature or a text the base
changed. Three: a contract, a baseline, a count that only shrinks or another measure either side wrote over files the other changed.
Four: a merge that does not go clean — `git merge-tree --write-tree --name-only HEAD main-worktree/HEAD` exits 1 and names the files
that conflict — or, on GitHub, a pull request whose `mergeable` is anything but `MERGEABLE`, an `UNKNOWN` read once more first.
On GitHub, where the factory names a refresh (its `landingRefresh`, here `${{ parameters.landingRefresh }}`; empty, it names none), a
file of `${{ parameters.landingDerives }}` is no finding of reasons one, three and four, nor a `mergeable` that is not `MERGEABLE` where
those files alone conflict: the landing merges the base into the branch and derives them again, and refuses a result that differs from
git's plain merge anywhere else. A conflict in any other file still is one. Any other branch behind is no finding: say in your summary
the base, how far behind, and each file both changed whose hunks are apart, and let the land go.
On GitHub, nothing runs the suite on the merged tree — the landing program merges what `ci` judged, and the base's own
`${{ parameters.ciCheck }}` at the merge commit catches a break only after it lands — so what covers the rest is GitHub's own
`mergeable` on the pull request and the `${{ parameters.ciCheck }}` context required of the commit you read: a base that moved under a
green pull request makes the landing refuse rather than land. In this checkout, the landing's check runs the local check
(`${{ parameters.localCheck }}`) on the base with the branch merged into it: a merge that conflicts or breaks it is taken back. Either
way, it costs a retry and never a broken base. Once implement has merged the base, the diff your brief
names shows the base's landings with the change: read the change alone with `git diff main-worktree/HEAD...HEAD`.

**Check the outside pages the spec rests on.** Design's `sources`, which your brief hands you with the rest of its declared fields,
are each page outside the repository the spec rests on, as design read it: its address, the day, the passage word for word and the
claims the spec takes from it. Check each claim of the spec and of the change that rests on such a page against its passage. A claim
with no passage there, on a page your fence refuses:

A claim with no passage there stops the landing: sign off `blocked`, with `needs` naming each claim and its page, and a person answers with
`nemia retry <run> review --message "<what the page says>"`.

**A change to this factory's definitions that the work needs** — an allow or a deny on a step, a line of a step's overlay — you
propose, never name in your closeout for someone to write by hand: `nemia propose -f <file> -n <factory> --at run-end --title "<one line>"`, `<factory>`
this factory's name and the objects in the file, or, where you write no file, the objects on the line as JSON: `nemia propose -n
<factory> --at run-end --title "<one line>" --objects '<json>'`. It applies once it is approved and this run has succeeded; name the proposal in your
summary.
