---
description: "Build a settled intent that leaves a decision open: a spec a person approves, then implement, review and land."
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
    description: "Whether the factory judges and lands its work on GitHub (true) or in the repository's own checkout (false)."
    default: false
  approveCommand:
    type: string
    description: "A command of the factory's own that moves each approved candidate over the file it replaces. true approves nothing."
    default: "true"
  implementCheck:
    type: string
    description: "A command of the factory's own that the implement step's check runs on each round's tree. true checks nothing."
    default: "true"
  pullRequestLabels:
    type: string
    description: "The labels the pull request is given from the run's own labels, rules apart by spaces, each key=value:label. Empty labels nothing."
    default: ""
  roundCheck:
    type: string
    description: "The command the implement step's check runs on each round's tree before CI judges, where github is true."
    default: npm run --if-present lint && npm run --if-present typecheck
  localCheck:
    type: string
    description: "The command that judges the work in the checkout, from the workspace's root, where there is no GitHub CI."
    default: node "$WF_CARRIED_FILES/local-check.ts" --runner npm
  ciCheck:
    type: string
    description: "The CI status context branch protection requires of the base branch."
    default: ci
  landingRefresh:
    type: string
    description: "The command that derives files from the tree where a branch lacks the base. Empty derives nothing."
    default: ""
  landingDerives:
    type: string
    description: "The paths landingRefresh derives, apart by spaces. Empty names none."
    default: ""
---
**Takes:** a card whose intent is settled (who it is for and what becomes true) but which leaves a decision to make: a shape, a contract, a choice between ways.

**Refuses:** an idea still loose (intake), a change its card settles with nothing to decide (quick), a question (the door's answer).

**Runs:** design writes a spec, or cuts the work into parts, each built by a build run of its own. A person approves at design's gate. Implement builds it. Review sends it back while a finding is worth a round, five at most. Its pass has the approve-candidates step move the candidate files review named (a picture a change moved, say) over the files they replace, then lands the change on main with no further gate, unless the run was started with `--gate review`.

**Costs:** the most of the three: a spec, a person's approval and up to five review rounds.

**Hands on:** a change merged on main, or one build run per part.
