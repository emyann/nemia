The implement step's check ran the repository's round check (`${{ settings.roundCheck }}`) on this round's tree, and waited on the
condition `${{ settings.ciCheck }}`, which the factory's `ci-watch` program writes from GitHub's context of that name: it judged the
repository's suite on the commit pushed for implement, and the check `push`, which waits on the condition `pushed`, proved the pull request's head is that commit. Your brief hands you
the checks' words, that verdict among them; a check that did not pass is a finding, and so is a round whose suite nothing ran.

**Read the pull request and its checks**, read-only. Find it by the run's branch, the one your workspace is on (`git branch --show-current`): `mcp__github__list_pull_requests` with
the repository's `owner` and `repo` (`git remote get-url origin`), `head` as `<owner>:<branch>` and `state` `open`. Then read it by its
number, `mcp__github__pull_request_read` with `get` (its state, mergeability, head, title and body), `get_status` and `get_check_runs`.
Its title and body are the `title` and `description` implement signed off with. A red, cancelled or absent `${{ settings.ciCheck }}` is a finding, as is a pull request whose head is not
the commit you are reviewing. You open, edit, comment on, merge and close none.

Run the repository's checks yourself where a finding needs a run to stand on, a test file at a time; run nothing that writes the workspace or watches it, and never the whole suite: CI ran it on the commit implement pushed,
and its verdict is in the check you are handed.

**On GitHub**, a pull request whose `mergeable` is anything but `MERGEABLE` (an `UNKNOWN` read once more first) is a merge that does not go clean, the fourth reason above. Where the factory names a refresh (its `landingRefresh`, here `${{ settings.landingRefresh }}`; empty, it names none), a
file of `${{ settings.landingDerives }}` is no finding of reasons one, three and four, nor a `mergeable` that is not `MERGEABLE` where
those files alone conflict: the landing merges the base into the branch and derives them again, and refuses a result that differs from
git's plain merge anywhere else. A conflict in any other file still is one.

Nothing runs the suite on the merged tree — the landing program merges what `ci` judged, and the base's own
`${{ settings.ciCheck }}` at the merge commit catches a break only after it lands — so what covers the rest is GitHub's own
`mergeable` on the pull request and the `${{ settings.ciCheck }}` context required of the commit you read: a base that moved under a
green pull request makes the landing refuse rather than land. The landing program merges this run's pull request.
