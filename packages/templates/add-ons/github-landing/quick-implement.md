**Open the pull request before you sign off**, once a round and after you merged the base: this run's change is judged on GitHub. Your
fence refuses every `git push` and every `gh` call, so the push is one frozen script, read from the run's frozen carried files
(`$WF_CARRIED_FILES`) as your check reads it, and the pull request is yours, through the GitHub server. Run the script first:

```
node "$WF_CARRIED_FILES/pull-request.ts" branch
```

It pushes your own branch, never another, never the base and never forced, calls no GitHub, and prints `repository <owner/repo>`, `head`,
`base` and `commit`. Then write the body in a file of your files directory (`$WF_STEP_FILES/pr-body.md`): what the change does and what
proves it, a few paragraphs, amended as the rounds go. Then, through the server (`mcp__github__<tool>`):

1. `list_pull_requests` with the repository's `owner` and `repo`, `head` as `<owner>:<head branch>` and `state` `open`;
2. where none is open, `create_pull_request` with `owner`, `repo`, `head`, `base`, a `title` (the card's line) and the `body`, never `draft`;
3. where one is open, `update_pull_request` with `owner`, `repo`, `pullNumber`, the `title` and the `body`.

Name its address in your `artifacts` as a value, `{"name": "pull request", "value": "<the url>"}`, and in your closeout's `pullRequest`, which review is handed. You label nothing: your check sets the
labels the factory's rules give the run's labels (`${{ settings.pullRequestLabels }}`), each round, and refuses a draft, another base,
two open pull requests, or a head that is not your commit, however the pull request was opened.

Your check then pushes again through the same script, so CI's verdict is for the commit it judges, and the factory's `ci-watch` program
writes the `ci` condition your step waits on: CI runs the repository's suite on that commit, and a red, cancelled or missing
`${{ settings.ciCheck }}` comes back as the condition's `False` or its `Unknown`, with the head, the Actions URL and the failing jobs
(no log lines: you read why through the GitHub server, below).
A red whose job's log names a line that failed it is `False` after the first run, not re-run; a failing line your change did not touch (a
flaky test) you say so in your sign-off. Any other red context has been re-run once by then, its failed jobs, read from GitHub's `run_attempt`:
a job red twice is the change's. A step whose note says `ci` is `Unknown` asks nothing of the work: change nothing, and sign off as before;
the next pass reads the re-run's own verdict and re-runs nothing again.

**Don't wait on CI yourself.** Push and open the pull request, then sign off: your `ci` condition waits on `${{ settings.ciCheck }}` and
hands you its verdict, the failing jobs and the Actions address. A session that sleeps or polls on `${{ settings.ciCheck }}` holds
its slot and its context for nothing.

**Read a red CI yourself where its lines do not say why.** Your step loads the factory's `github` server, and a red `${{ settings.ciCheck }}` whose handed lines
do not explain the failure (a page's failure detail, a log the job printed past the tail, a job with no failing test) is read from the
failed jobs themselves through it, read-only: `actions_list` the run's jobs, `actions_get` a run or a job, and `get_job_logs` the log of a
failed job, each as `mcp__github__<tool>`. Your fence refuses its writes (`actions_run_trigger`: run, re-run, cancel, delete
logs): the `ci-watch` program re-runs what it re-runs.

**Nothing runs your tests for you.** The check measures the change, proves the probes and the parts, then pushes the branch, and the `ci` condition waits on CI: it
runs `change.ts size`, `probe.ts`, `parts.ts`, the factory's own check, its `implementCheck` setting (`${{ settings.implementCheck }}`; `true` checks nothing), `pull-request.ts declares-ci` and `pull-request.ts push`, in that order, and nothing else; where neither the head nor the base branch declares
a CI workflow under `.github/workflows`, its `local` check runs the local check (`${{ settings.localCheck }}`) in place of the condition, which is then written `True`. Run them yourself
before you sign off, as the repository's instructions say of a session's checks: the tests of what you changed, and the
repository's static check, the one command its instructions name for the format, the lint and the types. CI's `${{ settings.ciCheck }}` context runs the repository's suite on the commit your check pushed, before the review, and that
is the last thing any suite reads: the landing program merges that same commit. A red
`${{ settings.ciCheck }}` comes back to you, with what the check said; the landing program refuses before anything is merged — a pull request
GitHub calls unmergeable, a `${{ settings.ciCheck }}` no longer green — and nothing landed.

**A refusal that says the base's `${{ settings.ciCheck }}` is red too**, at the commit your branch holds, names the base's jobs that did not pass:
read the failing lines against them, and where a failure is the base's, change nothing for it and sign off `blocked`, saying so in
`needs`: only a try that merges the base once it is fixed clears it. A refusal only a person can answer exits 78: no `gh` or none logged in, no `origin`, a draft or wrongly based pull
request, the label rules, CI that never judged the commit.
