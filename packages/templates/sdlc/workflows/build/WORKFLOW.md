---
description: "Build a settled intent that leaves a decision open: a spec a person approves, then implement, review and land."
takes:
  intent:
    description: "The intent an intake run settled, which a person approved; none where the card was routed to this workflow directly."
    optional: true
needs:
  - name: gh
    message: "gh, the GitHub CLI, on the PATH, with which the factory's programs push the run's branch, open and label its pull request, watch its checks and land it: needed only with the github add-on attached"
    check: if [ -f "$WF_CARRIED_FILES/pull-request.ts" ]; then command -v gh >/dev/null; fi
    fixes:
      - message: install the latest gh release for this machine into Nemia's tools folder, its sum checked against the release's checksums, with no sudo
        command: node "$WF_CARRIED_FILES/needs.ts" install-gh
  - name: gh-sign-in
    message: "gh signed in to github.com with the workflow scope, which a push of a CI file takes: needed only with the github add-on attached"
    check: if [ -f "$WF_CARRIED_FILES/pull-request.ts" ]; then node "$WF_CARRIED_FILES/needs.ts" scope workflow; fi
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
    message: "the factory's github MCP server, added to the factory and signed in, through which Grace reads why its CI is red and Agora reads the pull request and its checks: needed only with the github add-on attached. Add it on the factory's MCP page, where Nemia's builtin github is offered, or by nemia apply -f server.yaml -n <factory>, then sign it in there"
    check: if [ -f "$WF_CARRIED_FILES/pull-request.ts" ]; then nemia get mcpservers/github -n "$WF_FACTORY" -o name >/dev/null; fi
  - name: browser
    message: the Chromium build the steps' browser tools launch, which they look at the web app with
    scope: repository
    check: node "$WF_CARRIED_FILES/needs.ts" browser
    fixes:
      - message: install the Chromium build your browser tools' Playwright launches, with that Playwright's own installer, in the repository, as the user the daemon runs as
        command: node "$WF_CARRIED_FILES/needs.ts" browser --install
settings:
  implementCheck:
    type: string
    description: "A command of the factory's own that the implement step's check of build and of quick runs on each round's tree, from the workspace's root, either way: after sdlc's own scripts and before anything is pushed or the local check runs, so a non-zero exit refuses the round with nothing pushed. A script of the factory's own is written as node \"$WF_CARRIED_FILES/<script>.ts\", a file the factory keeps once in its carried folder. sh runs it inside { ...; }, so it is a whole command, its quotes and braces balanced. true, the default, checks nothing."
    default: "true"
    group: Checks
  localCheck:
    type: string
    description: "The command that judges the work where nothing else does, from the workspace's root: the implement step's check runs it on each round's tree, and local landing's program on the merged tree. It is the only judge there, so it runs the tests. With GitHub landing attached, it judges a round only where neither the head nor the base branch declares a CI workflow. The default, carried local-check.ts, runs the repository's check (its format, lint and types in one script) and test scripts by the package manager its --runner names, each where its package.json declares it, leaving out the placeholder test a package manager's init writes, and runs nothing and passes where there is no package.json: it refuses nothing a repository of any kind does not refuse itself. The landing program is handed it inside a single-quoted shell word, so it holds no single quote."
    default: node "$WF_CARRIED_FILES/local-check.ts" --runner npm
    group: Checks
  implementMemoryRequest:
    type: string
    description: "The memory the sessions of build's and quick's implement steps ask of the machine, a Kubernetes quantity such as 4Gi, by which the daemon admits them: they build, typecheck and run tests, and peak well above the daemon's default request. Each session keeps its limit, the daemon's default. Set it within the room the machine has when idle, its available memory less the daemon's reserved floor and the room kept for a person's turn: an ask that never fits that room waits in the queue for good. A factory on a smaller machine or repository sets it lower. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 4Gi
    group: Machine
  designMemoryRequest:
    type: string
    description: "The memory the sessions of build's design step ask of the machine, a Kubernetes quantity such as 3Gi, by which the daemon admits them: they read the repository and run its checks, and peak above the daemon's default request. Each session keeps its limit, the daemon's default. Set it within the room the machine has when idle, as implementMemoryRequest is: an ask that never fits that room waits in the queue for good. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 3Gi
    group: Machine
  reviewMemoryRequest:
    type: string
    description: "The memory the sessions of build's and quick's review steps ask of the machine, a Kubernetes quantity such as 3Gi, by which the daemon admits them: they read the repository and run its checks, and peak above the daemon's default request. Each session keeps its limit, the daemon's default. Set it within the room the machine has when idle, as implementMemoryRequest is: an ask that never fits that room waits in the queue for good. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 3Gi
    group: Machine
  checkMemoryRequest:
    type: string
    description: "The memory each check of build's and quick's implement and review steps asks of the machine where it names no amount of its own, a Kubernetes quantity such as 256Mi, by which the daemon admits it: sdlc's own scripts, and any check an add-on or this factory adds. A check that builds, typechecks or runs tests needs far more: name its own amount (localCheckMemoryRequest, implementCheckMemoryRequest, or memoryRequest: on a check you add). A check may use more than it asks, up to the daemon's limit. Empty asks the daemon's default for a check, 256Mi unless the machine sets another."
    default: 256Mi
    group: Machine
  localCheckMemoryRequest:
    type: string
    description: "The memory the check local, which runs localCheck, asks of the machine, a Kubernetes quantity such as 2560Mi, by which the daemon admits it. Set it above the peak your checks and tests reach. With GitHub landing attached and a CI workflow declared, that check only prints a line: set it empty there, so it asks checkMemoryRequest and does not wait for memory it never uses."
    default: 2560Mi
    group: Machine
  implementCheckMemoryRequest:
    type: string
    description: "The memory the check own, which runs implementCheck, asks of the machine, a Kubernetes quantity, by which the daemon admits it. Empty (the default) asks checkMemoryRequest, enough for a script that reads files. Set it, to 2560Mi for example, where implementCheck builds, typechecks or runs tests."
    default: ""
    group: Machine
  lightMemoryRequest:
    type: string
    description: "The memory the steps that run no test, build or typecheck ask of the machine, a Kubernetes quantity such as 1Gi, by which the daemon admits them: front-door's door and answer, intake's intake, and every step of research but measure. Each keeps its limit, the daemon's default. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 1Gi
    group: Machine
---
**Takes:** a card whose intent is settled (who it is for and what becomes true) but which leaves a decision to make: a shape, a contract, a choice between ways.

**Refuses:** an idea still loose (intake), a change its card settles with nothing to decide (quick), a question (the door's answer), a decision that needs evidence nobody has (research).

**Runs:** design writes a spec, or cuts the work into parts, each built by a build run of its own. A person approves at design's gate, which files or edits the follow-up cards design proposed, bar those they decline. Implement builds it. Review sends it back only for a serious finding, with every finding, five rounds at most. Its minor findings become one follow-up card, filed once the change has landed. Its pass lands the change on main with no further gate, unless the run was started with `--gate review`.

**Costs:** the most: a spec, a person's approval and up to five review rounds.

**Hands on:** a change merged on main, or one build run per part, the follow-up cards design proposed, and one for the minor findings of the review.
