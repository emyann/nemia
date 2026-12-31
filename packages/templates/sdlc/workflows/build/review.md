---
kind: step
consumes: [spec, change]
produces: findings
place: git
memoryRequest: ${{ settings.reviewMemoryRequest }}
budget: 24
checkMemory: ${{ settings.checkMemoryRequest }}
checks: [ { name: round, run: 'node "${WF_CARRIED_FILES:?nemia check: review-round.ts is read from the frozen carried files of a run, which sets this: run this check in a run}/review-round.ts"', after: [] } ]
retries: 2
checkFailurePolicy:
  rules:
    - action: FailStep
      onExitCodes:
        operator: In
        values:
          - 78
tally: findings, findings.severity=serious, findings.severity=minor, findings.severity=nit, findings.kind=placement, findings.missed, findings.by=spec-read, findings.rule=*, workedOut.topic=*
loop: implement
rounds: 5
---
Judge what was asked and what the diff does. The steps before you each left their whole closeout in their folder's `closeout.json`:
its summary and body are that step's own account, to check against the change, never taken as the answer to a finding.

**Whether a person reads the change after you is not in your brief**: the run's gates are told to the steps before them, and a gate
on your own step is not. A person reads the spec at design's gate; the landing has no gate of its own (it is the landing program's,
with no session), and a person who wants to read the change before it lands gates your step, `--gate review` at the run's start, or
`gate: review` on its card. So word your sign-off for a person who may read it before anything merges. Once you sign off without
asking again, and any gate on you is approved, the run files `land`, which the landing program makes.

A finding whose `severity` is `serious`, and so `again: true`, is the only way back — it files implement again, on the same branch, with
every finding — and you name no step: what comes after you is the workflow's, never yours. With none serious the work goes on, and where a
finding is minor the run files the one card of your `followUp` once the change has landed.

**When your check refuses**, the run continues this session and hands you what it printed: `again` and your severities disagree, or
`followUp` does not hold the card they ask for. Mend the closeout and sign off again; change a severity only where you judged it wrong.

**After work sent back, read only what changed since you read it.** Where your brief says `## A merge of <base>` and names the head you
had read, read the commits its command shows and no more of the change: what the work was sent back for is answered, and nothing else
moved. Where implement says the failure was a flake and committed empty, judge that by the failed job's log, not by its word.

**Read each picture the change commits from git**: `git diff --name-status main-worktree/HEAD...HEAD` names those it added, modified and
removed, and `git show "$(git merge-base main-worktree/HEAD HEAD)":<path>` writes one as it was. No step hands you a copy of them. Say in
your closeout which you read.

**Say whether the branch holds the base** as it is when you review. The base is the branch the repository's own checkout is on, and
from your workspace git names its tip `main-worktree/HEAD`, whatever that branch is called:
`git merge-base --is-ancestor main-worktree/HEAD HEAD` answers by its exit code alone, and
`git log --oneline HEAD..main-worktree/HEAD` lists what the branch lacks. Say in your summary the base's commit,
`git rev-parse main-worktree/HEAD`, and that the branch holds it or how many commits it lacks. A branch that lacks some costs a round,
a serious finding, its `kind` `other`, naming the files and the reason, only where what it lacks can change your verdict,
for one of four reasons. One: a file both changed, named by `git diff --name-only HEAD...main-worktree/HEAD` and by
`git diff --name-only main-worktree/HEAD...HEAD`, whose hunks overlap or touch: read each side's with
`git diff -U0 HEAD...main-worktree/HEAD -- <file>` and `git diff -U0 main-worktree/HEAD...HEAD -- <file>`, both counting the merge
base's lines in `@@ -<start>,<count>` (a count of 0 is an insertion after line `<start>`, and touches the lines on both sides of it);
two hunks touch where no line of the merge base that neither changed lies between them. Two: a test of either side that reads — imports,
loads, globs or counts — what the other side changed in a file, or the change's code that uses a name, a signature or a text the base
changed. Three: a contract, a baseline, a count that only shrinks or another measure either side wrote over files the other changed.
Four: a merge that does not go clean — `git merge-tree --write-tree --name-only HEAD main-worktree/HEAD` exits 1 and names the files
that conflict and nothing else.
Any other branch behind is no finding: say in your summary
the base, how far behind, and each file both changed whose hunks are apart, and let the land go.
A merge that conflicts or breaks what the landing checks is taken back by the landing: it costs a retry and never a broken base. Once implement has merged the base, the diff your brief
names shows the base's landings with the change: read the change alone with `git diff main-worktree/HEAD...HEAD`.

**Check the outside pages the spec rests on.** Design's `sources`, which your brief hands you with the rest of its declared fields,
are each page outside the repository the spec rests on, as design read it: its address, the day, the passage word for word and the
claims the spec takes from it. Check each claim of the spec and of the change that rests on such a page against its passage. A claim
with no passage there, on a page you cannot read:

A claim with no passage there stops the landing: sign off `blocked`, with `needs` naming each claim and its page, and a person answers with
`nemia retry <run> review --message "<what the page says>"`.

**A change to this factory's definitions that the work needs** — an allow or a deny on a step, a line of a step's overlay — you
propose, never name in your closeout for someone to write by hand: `nemia propose -f <file> -n <factory> --at run-end --title "<one line>"`, `<factory>`
this factory's name and the objects in the file, or, where you write no file, the objects on the line as JSON: `nemia propose -n
<factory> --at run-end --title "<one line>" --objects '<json>'`. It applies once it is approved and this run has succeeded; name the proposal in your
summary.
