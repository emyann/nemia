---
kind: step
place: git
consumes: [intent]
produces: change
context: 400k
memoryRequest: ${{ settings.implementMemoryRequest }}
budget: 20
checkMemory: ${{ settings.checkMemoryRequest }}
checks: [ { name: size, run: 'node "${WF_WORKFLOW_FILES:?nemia check: change.ts is read from the frozen workflow files of a run, which sets this: run this check in a run}/change.ts" size', after: [] }, { name: probe, run: 'node "${WF_CARRIED_FILES:?nemia check: probe.ts is read from the frozen carried files of a run, which sets this: run this check in a run}/probe.ts" check', after: [ size ] }, { name: parts, run: 'node "${WF_CARRIED_FILES:?nemia check: parts.ts is read from the frozen carried files of a run, which sets this: run this check in a run}/parts.ts" check', after: [ probe ] }, { name: own, memoryRequest: "${{ settings.implementCheckMemoryRequest }}", run: "{ ${{ settings.implementCheck }}; }", after: [ parts ] }, { name: local, memoryRequest: "${{ settings.localCheckMemoryRequest }}", run: "if [ -f \"$WF_CARRIED_FILES/pull-request.ts\" ] && node \"$WF_CARRIED_FILES/pull-request.ts\" declares-ci; then echo 'nemia ci: the CI context judges this head'; else { ${{ settings.localCheck }}; }; fi", after: [ own ] } ]
retries: 2
checkFailurePolicy:
  rules:
    - action: FailStep
      onExitCodes:
        operator: In
        values:
          - 78
output: implement.schema.json
tally: workedOut.topic=*
---
**When your check refuses**, the run tries you again on its own, up to twice a round (`retries: 2`): it continues this session and
hands you, as data, the command, its exit and the last lines of what it printed. Make the work pass it, never weaken it, merge the base again, and sign off as before. A refusal only a person can answer — every refusal of `change.ts` — exits 78, which this
step's `checkFailurePolicy:` names: the run does not try you again on it and waits on the person, so you are not asked about it. Where a failure has nothing to do
with your change (a flake, the machine out of memory), change nothing and sign off `done` as before, saying why in `summary`: signing
off again runs the check again, as far as this step's `retries:` allow, and only a session that signs off is asked. Past the retries, past the step's budget, or when the check did
not finish, the run waits on a person.

This is a quick build: no spec was written for you. You are handed a card, and a review reads your plan and your change — Agora's,
read-only, which asks for another round or passes. Its pass lands the change: unless the run was started with a gate on the review (`--gate review`, or a card's `gate: review`), there is no
person's gate after it, so the review is the one reader between your work and the base branch.

**Write your plan first**, before you build: what changes, where, and what proves it, in a few lines. It goes in your closeout's `plan`,
as you wrote it, corrected where the work proved it wrong. Then build it, with the tests that prove it.

**Decide nothing the card does not give.** When the change needs a decision the card leaves open (a taste call, a name a person will
read, which of two behaviours), sign off `blocked` and say in `needs` what is undecided; do not choose for them.

**A quick build has no size bound**: quick is for a card that needs no design, whatever its size. The check measures it first
(`change.ts`): files and lines, added plus removed, tests and docs counted, generated files (`package-lock.json`, and each file the
repository marks `linguist-generated`) left out, said as a fact and refused by no number. Do not trim the work, split it or drop its
tests to make it look smaller: the review reads every line.

**Merge the base before you sign off**, on every try: the base moves while you work, and a base you did not merge is one the
landing refuses rather than lands: on GitHub, CI judges the commit pushed for your step and nothing judges the merged tree afterwards —
the landing program merges at the head `ci` judged — so GitHub may call the pull request unmergeable; in this checkout, the landing program stages your branch
on the base as it is then, runs the local check on the merged tree, and takes a merge that conflicts or breaks it back. The measure counts your own change alone, from the base you merged last. The base is the branch the repository's own checkout is on, and from your worktree git names its tip
`main-worktree/HEAD`, whatever that branch is called. Commit your work, then `git merge main-worktree/HEAD`:
keep both meanings in each conflict, and sign off `blocked` where both cannot hold. Then run again the tests of
what the merge touched: those of each file of yours it changed, and of each file it changed that your code or your tests read.
Measure again whatever your change wrote by a measure, a baseline or a count that only shrinks: the number was true of the tree before
the merge. Say in your summary the commit you merged, or that git answered `Already up to date`. You merge the base into your
branch, never your branch into the base. On a try whose brief is headed `## Merge`, merge the commit it names and no other. On a try whose brief is headed `## Sent back`, your work was
judged and came back: bring the base in first, at the commit it names, then fix what its words name and nothing else. Where they name a
failure that has nothing to do with your change (a flake), say so in your summary with the lines of the log that show it, and commit
empty (`git commit --allow-empty`), so `ci` judges a new head.

**Settle every part of the run before you sign off.** Where you built through parts, each on a branch of its own beside yours
(`wf/<run>/<part>`), the landing refuses a part whose work the branch it lands does not hold, by patch (`git cherry`), so each is
taken into your branch, by a merge or as commits of your own, or settled. A part whose work your branch replaced (an earlier cut of
it, its work moved or made again) you declare replaced: `node "$WF_CARRIED_FILES/parts.ts" replaced <part>…` removes its branch,
keeping its tip as `refs/backup/wf/<run>/<part>`, which a step may not do by hand; name each part you declared, and what replaced it,
in your closeout. Your check runs `parts.ts check`, which refuses while a part is neither, naming each and both ways to settle it.

**Say why you hand on each picture.** For each picture in your `artifacts`, write in `says` one sentence on what to look at in it, for the
person who decides and the step after you. The run finds a picture's before on its own where the base holds another picture at the same
path, or where you also name an `x-before` beside its `x-after`; where its before is any other file, name that one in `before`, a file of
your `artifacts` or a path of the repository at the base. Else `before` is null. Name no
copy of a picture your branch commits, nor of its before: the steps after you read both from git, on the branch and at its base.

When you start a Claude Code session of your own to measure something, a probe, start it through the run's frozen copy, `node
"$WF_CARRIED_FILES/probe.ts" start <label> -- <prompt>`: a bare `claude --bg` or Remote Control is refused to you.
It names the session for the run, runs it in the machinery's trusted folder (`$WF_ROOT/probes`), and tells the person no action is
needed; pass `--settings` rather than edit a folder's settings. Only when the measurement needs the person's answer, add `--answer
"<what to press>"`: the session then reaches their phone, and you stop `blocked` with the `needs` line it prints. Read your probes with
`list`, and stop them with `stop` before you sign off: the check refuses a live one.
