This factory has no remote: nothing is pushed and no pull request is opened, and you open none, and your closeout's `title` and `description` are null. Your check runs `probe.ts`,
`parts.ts` and the factory's own check, its `implementCheck` setting (`${{ settings.implementCheck }}`; `true` checks nothing), then the repository's local check (`${{ settings.localCheck }}`) on this round's tree, from the workspace's root, and nothing else: a refusal
of it comes back to you with the end of its output (*When your check refuses*, below). That command is the only judge of the change before it
lands, and the landing runs it again, on the base with your branch merged into it, before the merge is committed.
