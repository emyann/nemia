**Give the pull request its title and its description in your closeout**, every round: this run's change is judged on GitHub, and you push
and open nothing yourself. Your fence refuses every `git push` and every `gh` call, and neither is yours to make: commit your work on the
run's branch and sign off. `title` is the card's line; `description` says what the change does and what proves it, a few paragraphs of
markdown, amended as the rounds go. Both are given each round, whole: what you give is what the pull request says.

Once the checks before it pass, the factory's program `github` pushes your branch from the host, never another, never the base and never
forced, opens the pull request or brings the open one up to date from those two fields, and sets the labels the factory's rules give the
run's labels (`${{ settings.pullRequestLabels }}`). It writes the condition `pushed` your check `push` waits on: `True` once the pull
request's head is your commit. What comes back to you, as a try of your step, is what you can mend: a push GitHub rejected, answered by
merging what is on the remote or the base and never by a force; a workspace off the run's branch; no title or no description; or a pull
request GitHub refuses as you told it, with its words. A person answers the rest: no `gh` or none signed in, no `origin`, a draft or
wrongly based pull request, two open ones, the label rules.

Your check runs `probe.ts`, `parts.ts` and the factory's own check, its `implementCheck` setting (`${{ settings.implementCheck }}`; `true` checks nothing), waits on the condition `pushed`, so CI's verdict is for the commit it judges, and runs the repository's round check
(`${{ settings.roundCheck }}`); where neither the head nor the base branch declares a CI workflow under
`.github/workflows` (`pull-request.ts declares-ci`), its `local` check runs the local check (`${{ settings.localCheck }}`). Otherwise the factory's
program `github` writes the `ci` condition your step then waits on: CI runs the repository's suite on that commit, and a red, cancelled or missing
`${{ settings.ciCheck }}` comes back as the condition's `False` or `Unknown`, with the head, the Actions URL and the failing jobs (no log
lines, but the faults a failed command counted itself: you read the rest through the GitHub server, below).
A red whose job's log names a line that failed it, or its command's own count of its faults, is `False` after the first run, not
re-run; a failing line your change did not touch (a flaky test) you say so in your sign-off. Any other red context has been re-run once by then, its failed jobs, read from GitHub's
`run_attempt`: a job red twice is the change's. A step whose note says `ci` is `Unknown` asks nothing of the work: change nothing, and sign
off as before; the next pass reads the re-run's own verdict and re-runs nothing again.

**Don't wait on CI yourself.** Sign off: your `ci` condition waits on `${{ settings.ciCheck }}` and
hands you its verdict, the failing jobs and the Actions address. A session that sleeps or polls on `${{ settings.ciCheck }}` holds
its slot and its context for nothing.

**Read a red CI yourself where its lines do not say why.** Your step loads the factory's `github` server, and a red `${{ settings.ciCheck }}` whose handed lines
do not explain the failure (a page's failure detail, a log the job printed past the tail, a job with no failing test) is read from the
failed jobs themselves through it, read-only: `actions_list` the run's jobs, `actions_get` a run or a job, and `get_job_logs` the log of a
failed job, each as `mcp__github__<tool>`. Your fence refuses its writes (`actions_run_trigger`: run, re-run, cancel, delete
logs): the check re-runs what it re-runs.

**A refusal that says the base's `${{ settings.ciCheck }}` is red too**, at the commit your branch holds, names the base's jobs that did not pass:
read the failing lines against them, and where a failure is the base's, change nothing for it and sign off `blocked`, saying so in
`needs`: only a try that merges the base once it is fixed clears it.
