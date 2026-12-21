This factory has no remote: there is no pull request to read and no CI. The implement step's check ran the repository's local check
(`${{ settings.localCheck }}`) on this round's tree, and nothing else ran the suite. Your brief hands you its exit and the end of
its output; a check that did not pass is a finding, and so is a round whose tests nothing ran.

Run the repository's checks yourself where a finding needs a run to stand on, a test file at a time; run nothing that writes the workspace or watches it, and never the whole suite: the local check judged this round's
tree, and its verdict is in the check you are handed.

The landing program merges this run's branch in the repository's own checkout: it runs the local check (`${{ settings.localCheck }}`) on the base with the branch merged into it, and takes back a merge that conflicts or breaks it.
