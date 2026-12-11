---
kind: step
after: implement
place: git
mcp: "${{ case(parameters.github, 'github', '') }}"
budget: 12
tally: findings, findings.kind=placement, findings.missed, findings.rule=*, workedOut.topic=*
loop: implement
rounds: 2
---
Judge what was asked and what the diff does. This is a quick run: **no spec was written**, so what was asked is the card itself, as
your brief gives it, and nothing else. The implement step left its whole closeout in its folder's `closeout.json`: its summary and body
are its own account, to check against the change, and its `plan` — what it said would change, where, and what would prove it, written
before the work — is a declared field you read there. A change that is not the card's is a finding; so is a plan the work went past
without saying so.

**Whether a person reads the change after you is not in your brief**: the run's gates are told to the steps before them, and a gate
on your own step is not. A person who wants to read a quick run's change before it lands gates your step, `--gate review` at the run's
start, or `gate: review` on its card; this note was written before anyone chose. So word your sign-off for a person who may read it
before anything merges. Once you sign off without asking again, and any gate on you is approved, the run files `land`, which the
landing program makes: on GitHub it merges this run's pull request; in this checkout, it merges its branch.

`again: true` is the only way back — it files implement again, on the same branch, with your findings — and you name no
step: what comes after you is the workflow's, never yours.

**A quick build has no size bound**: quick is for a card that needs no design, whatever its size, so read every file and every line
of it — the implement step's check measured it and its `nemia size:` line is in your brief. A test trimmed, split off or left
unwritten is a finding. A change the card turns out to need a design for is a finding too, with `again: true` and `kind` `other`: it
says so, and a person starts the card with `build`.

Does this factory judge and land its work on GitHub? **${{ parameters.github }}**. Follow the part below headed with that answer,
and only it, then the part headed *Either way*.

### true — on GitHub

**Nothing ran the suite on this machine.** The implement step's check is the cheap set and CI: `change.ts size`, `probe.ts`, `parts.ts`,
the factory's own check, its `implementCheck` parameter (`${{ parameters.implementCheck }}`; `true` checks nothing), `pull-request.ts push` and `pull-request.ts declares-ci`, in that order, and nothing else — no typecheck, no lint, no test here — then the `ci` condition the factory's `ci-watch` program writes. GitHub's
`${{ parameters.ciCheck }}` context judged the repository's suite on the commit implement pushed, and your brief hands you the check's
exit and the end of its output, that verdict in it; a check that did not pass is a finding, and so is a round whose suite nothing ran.

Run the repository's typecheck and lint yourself, each bare and one command per call, as its settings allow you, and its tests only
where a finding needs a run to stand on; run nothing that writes the workspace or watches it, and never the whole suite: CI ran it on
the commit implement pushed, and its verdict is in the check you are handed.

**Read the pull request and its checks**, read-only, by the address implement named in its `artifacts` as a value: `mcp__github__pull_request_read` with `get` (its state, mergeability, head, title and body), `get_status` and `get_check_runs`, `<n>` being the number that address ends on, with the repository's `owner` and `repo`. A red, cancelled or absent `${{ parameters.ciCheck }}` is a finding, as is a pull request whose head is not
the commit you are reviewing. You open, edit, merge and close none: those are refused you.

### false — in this checkout

**The local check judged this round.** This factory has no remote: there is no pull request to read and no CI. The implement step's
check is `change.ts size`, `probe.ts`, `parts.ts`, the factory's own check, its `implementCheck` parameter (`${{ parameters.implementCheck }}`; `true` checks nothing) and the repository's local check (`${{ parameters.localCheck }}`), in that order, and nothing
else, and nothing else ran the suite. Your brief hands you the check's exit and the end of its output; a check that did not pass is a
finding, and so is a round whose tests nothing ran.

Run the repository's checks yourself where a finding needs a run to stand on, each bare and one command per call, as its settings
allow you; run nothing that writes the workspace or watches it, and never the whole suite: the local check judged this round's tree,
and its verdict is in the check you are handed.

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

**A claim on a page you cannot read waits for a person.** No design ran, so no step handed you a passage of any page outside the
repository. Where the change rests on such a page — a claim of the card or of the implement step's `plan` — and your fence refuses it:

It stops the landing: sign off `blocked`, with `needs` naming each claim and its page, and a person answers with
`nemia retry <run> review --message "<what the page says>"`.

A claim you could check, against the repository or a page your fence allows, is checked and is no reason to stop.

**A change to this factory's definitions that the work needs** — an allow or a deny on a step, a line of a step's overlay — you
propose, never name in your closeout for someone to write by hand: `nemia propose -f <file> -n <factory> --at run-end --title "<one line>"`, `<factory>`
this factory's name and the objects in the file, or, where you write no file, the objects on the line as JSON: `nemia propose -n
<factory> --at run-end --title "<one line>" --objects '<json>'`. It applies once it is approved and this run has succeeded; name the proposal in your
summary.
