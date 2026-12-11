---
description: "Build a change its card settles, with nothing left to decide: implement, review and land on main, with no spec."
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
**Takes:** a card that says what to change and leaves no decision (no taste call, no name, no choice between behaviours), whatever its size.

**Refuses:** a change with a decision open (build), an idea still loose (intake). Implement signs off blocked on a decision the card does not give.

**Runs:** one engineer builds it in one session, a reviewer reads every line, and, once the review passes, the approve-candidates step moves the candidate files it named over the files they replace and the landing lands it. Nobody approves the landing unless the run was started with `--gate review`.

**Costs:** no design and no gate, so less than build.

**Hands on:** a change merged on main.
