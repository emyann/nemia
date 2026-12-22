This factory has no remote: nothing is pushed and no pull request is opened, and you open none; your closeout's `title` and `description` are null.

**The local check is the only judge.** The check measures the change, proves the probes and the parts, then runs the repository's local check
(`${{ settings.localCheck }}`) on this round's tree, from the workspace's root: it runs `change.ts size`, `probe.ts`, `parts.ts`,
the factory's own check, its `implementCheck` setting (`${{ settings.implementCheck }}`; `true` checks nothing) and the local check, in that order, and nothing else. Run the tests of what you changed, the types and the lint yourself before you sign off, as the
repository's instructions say of a session's checks; a refusal of the local check comes back to you with the end of its output. The
landing runs the local check again, on the base with your branch merged into it, before the merge is committed: a merge that conflicts
or breaks it is taken back, and nothing landed.
