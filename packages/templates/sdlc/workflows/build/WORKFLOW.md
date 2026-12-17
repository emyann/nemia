---
description: "Build a settled intent that leaves a decision open: a spec a person approves, then implement, review and land."
takes:
  intent:
    description: "The intent an intake run settled, which a person approved; none where the card was routed to this workflow directly."
    optional: true
needs:
  - name: gh
    message: "gh, the GitHub CLI, on the PATH, which pushes the run's branch, labels its pull request, watches its checks (the factory's ci-watch program) and lands it: needed only where github is true"
    check: if [ "${{ settings.github }}" = true ]; then command -v gh >/dev/null; fi
    fixes:
      - message: install the latest gh release for this machine into Nemia's tools folder, its sum checked against the release's checksums, with no sudo
        command: node "$WF_CARRIED_FILES/needs.ts" install-gh
  - name: gh-sign-in
    message: "gh signed in to github.com with the workflow scope, which a push of a CI file takes: needed only where github is true"
    check: if [ "${{ settings.github }}" = true ]; then node "$WF_CARRIED_FILES/needs.ts" scope workflow; fi
    fixes:
      - message: "sign gh in to GitHub in a browser: open https://github.com/login/device, type the code shown here and approve; gh then serves git's https sign-in"
        command: gh auth login --hostname github.com --web --git-protocol https --scopes workflow </dev/null && gh auth setup-git
        code: "[A-Z0-9]{4}-[A-Z0-9]{4}"
  - name: git-identity
    message: git commits under the GitHub account gh is signed in to
    check: git config --global user.name >/dev/null && git config --global user.email >/dev/null
    fills: git-identity
    fixes:
      - message: "set git's name and email from the GitHub account gh is signed in to: its name (its login where it has none) and its noreply address, <id>+<login>@users.noreply.github.com; where gh is not signed in, take the next fix, which asks for a name and an email"
        command: node "$WF_CARRIED_FILES/needs.ts" identity
  - name: github-server
    message: "the factory's github MCP server, added to the factory and signed in, through which Grace opens her pull request and Agora reads it and its checks: needed only where github is true. Add it on the factory's MCP page, where Nemia's builtin github is offered, or by nemia apply -f server.yaml -n <factory>, then sign it in there"
    check: if [ "${{ settings.github }}" = true ]; then nemia get mcpservers/github -n "$WF_FACTORY" -o name >/dev/null; fi
  - name: browser
    message: the Chromium build the steps' browser tools launch, which they look at the web app with
    scope: repository
    check: node "$WF_CARRIED_FILES/needs.ts" browser
    fixes:
      - message: install the Chromium build your browser tools' Playwright launches, with that Playwright's own installer, in the repository, as the user the daemon runs as
        command: node "$WF_CARRIED_FILES/needs.ts" browser --install
settings:
  github:
    type: boolean
    description: "How the factory judges and lands its work. false (the default): with no remote, the implement step's check runs localCheck on each round's tree, and the landing merges the run's result in the repository's own checkout, judged by localCheck on the merged tree. true: the implement step pushes its branch and opens a pull request through the factory's github MCP server, which the factory adds and signs in (the github-server need), and the review step reads it through the same server; its check runs roundCheck, the factory's ci-watch program writes the CI context ciCheck names as a condition the step waits on, and the landing merges that pull request on GitHub; set it with --set github=true. It follows the factory's first writable volume: true where that volume is cloned from github.com, false where it is a folder of the machine or another host's clone; a later volume leaves it as it is. Where neither the pull request's head nor the base branch declares a CI workflow in .github/workflows, the implement step's local check runs localCheck and the program writes the condition True, and the landing merges with no context."
    default: false
    group: Landing
  approveCommand:
    type: string
    description: "A command of the factory's own that the approve-candidates step of build and quick runs after review has passed and before the landing, from the workspace's root, with each candidate review approved (a path from the root, single-quoted) after it, and also where review approved none. A candidate is a file an implement step drew beside a file the repository's own checks compare against (a picture, a snapshot), which it may not write over; the command moves each approved candidate over the file it replaces, and refuses, exit non-zero naming the fix, where a candidate was left unnamed or a name is no candidate. The step commits what it changed and, where github is true, pushes the branch so CI judges the result. It is written inside a double-quoted shell word, so it holds no double quote, no $ and no backtick. true, the default, approves nothing and changes nothing."
    default: "true"
    group: Checks
  implementCheck:
    type: string
    description: "A command of the factory's own that the implement step's check of build and of quick runs on each round's tree, from the workspace's root, either way: after sdlc's own scripts and before anything is pushed or the local check runs, so a non-zero exit refuses the round with nothing pushed. A script of the factory's own is written as node \"$WF_CARRIED_FILES/<script>.ts\", a file the factory keeps once in its carried folder. sh runs it inside { ...; }, so it is a whole command, its quotes and braces balanced. true, the default, checks nothing."
    default: "true"
    group: Checks
  pullRequestLabels:
    type: string
    description: "The labels the implement step gives the run's pull request as it opens it, and its check again each round, from the run's own labels: rules apart by spaces, each <key>=<value>:<label>, so kind=bug:bug kind=chore:maintenance labels a run whose kind is bug with bug and one whose kind is chore with maintenance. The labels the rules give the run are added and any other a rule could give is removed; a label no rule gives is left alone, and each label a rule gives must exist in the repository. It is written inside a double-quoted shell word, so it holds no quote, no $ and no backtick. Empty (the default) labels nothing. Read by the pull request only where github is true."
    default: ""
    group: Labels
  roundCheck:
    type: string
    description: "The command the implement step's check runs on each round's tree before CI judges, from the workspace's root: the quick refusal before CI judges. Read only where github is true; where it is false, localCheck judges."
    default: npm run --if-present check
    group: Checks
  localCheck:
    type: string
    description: "The command that judges the work where github is false, from the workspace's root: the implement step's check runs it on each round's tree, and the landing program on the merged tree. It is the only judge there, so it runs the tests. Where github is true, it judges a round where neither the head nor the base branch declares a CI workflow. The default, carried local-check.ts, runs the repository's check (its format, lint and types in one script) and test scripts by the package manager its --runner names, each where its package.json declares it, leaving out the placeholder test a package manager's init writes, and runs nothing and passes where there is no package.json: it refuses nothing a repository of any kind does not refuse itself. The landing program is handed it inside a single-quoted shell word, so it holds no single quote."
    default: node "$WF_CARRIED_FILES/local-check.ts" --runner npm
    group: Checks
  ciCheck:
    type: string
    description: "The CI status context branch protection requires of the base branch, which the ci-watch program watches for the implement step and the land step, and the landing merges on; where landingWaitsOnCi is true, the base-ci condition then reads it at the merge commit on the base branch. Read only where github is true."
    default: ci
    group: Checks
  landingRefresh:
    type: string
    description: "A command of the factory's own that derives files of its own from the tree (a version, a digest), which the ci-watch program also runs where an implement step's pull request conflicts with its base (a conflict only in landingDerives costs the try nothing), and which the landing program runs where the run's branch lacks the base (it merges the base into a branch that lacks it and pushes the merge whether or not this is set, so CI judges the tree that lands, and runs this on top of that merge): the landing merges the base into the branch in the run's worktree, runs it there from the worktree's root with the merge in progress, and pushes the result for CI to judge, the condition ci then judging that head, and the landing program merging it once CI is green there. It resolves and git adds each file it derives, changes nothing else, and exits non-zero naming the fix where it cannot. A merge that differs from git's plain merge outside landingDerives is refused. Read only where github is true. It is written inside a double-quoted shell word, so it holds no quote, no $ and no backtick. Empty (the default) derives nothing: the base is still merged into a branch that lacks it and pushed, and a conflict outside landingDerives goes back to the implementer to merge the base, twice at most, then to a person."
    default: ""
    group: Landing
  landingDerives:
    type: string
    description: "The paths landingRefresh derives, apart by spaces (the ci-watch program also reads them where an implement step's pull request conflicts with its base), each a git glob from the repository's root (a * matches no /): the only paths where the landed commit may differ from git's plain merge of the reviewed head and the base, and the only files where the review lets a conflict with the base go, since the landing derives them again. Read only where github is true. It is written inside a double-quoted shell word, so it holds no quote, no $ and no backtick. Empty (the default) names none."
    default: ""
    group: Landing
  implementMemoryRequest:
    type: string
    description: "The memory the sessions of build's and quick's implement steps ask of the machine, a Kubernetes quantity such as 4Gi, by which the daemon admits them: they build, typecheck and run tests, and peak well above the daemon's default request. Each session keeps its limit, the daemon's default. Set it within the room the machine has when idle, its available memory less the daemon's reserved floor and the room kept for a person's turn: an ask that never fits that room waits in the queue for good. A factory on a smaller machine or repository sets it lower. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 4Gi
    group: Machine
  lightMemoryRequest:
    type: string
    description: "The memory the steps that run no test, build or typecheck ask of the machine, a Kubernetes quantity such as 1Gi, by which the daemon admits them: front-door's door and answer, intake's intake, and the approve-candidates step of build and quick. Each keeps its limit, the daemon's default. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 1Gi
    group: Machine
---
**Takes:** a card whose intent is settled (who it is for and what becomes true) but which leaves a decision to make: a shape, a contract, a choice between ways.

**Refuses:** an idea still loose (intake), a change its card settles with nothing to decide (quick), a question (the door's answer).

**Runs:** design writes a spec, or cuts the work into parts, each built by a build run of its own. A person approves at design's gate. Implement builds it. Review sends it back while a finding is worth a round, five at most. Its pass has the approve-candidates step move the candidate files review named (a picture a change moved, say) over the files they replace, then lands the change on main with no further gate, unless the run was started with `--gate review`.

**Costs:** the most of the three: a spec, a person's approval and up to five review rounds.

**Hands on:** a change merged on main, or one build run per part.
