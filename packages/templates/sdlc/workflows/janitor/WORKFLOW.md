---
description: Read how the factory's work went and propose corrections as cards, which a person approves.
settings:
  lightMemoryRequest:
    type: string
    description: "The memory the sessions of the steps that run no test, build or typecheck ask of the machine, a Kubernetes quantity such as 1Gi, by which the daemon admits them: front-door's door and answer, intake's intake, janitor's argus. Each session keeps its limit, the daemon's default. Read the peaks they reached (nemia stats, and a run's step page) before you set it. Empty asks the daemon's default request."
    default: 1Gi
    group: Machine
  pullRequestLabels:
    type: string
    description: "The labels the implement step gives the run's pull request as it opens it, and its check again each round, from the run's own labels: rules apart by spaces, each <key>=<value>:<label>, so kind=bug:bug kind=chore:maintenance labels a run whose kind is bug with bug and one whose kind is chore with maintenance. The labels the rules give the run are added and any other a rule could give is removed; a label no rule gives is left alone, and each label a rule gives must exist in the repository. It is written inside a double-quoted shell word, so it holds no quote, no $ and no backtick. Empty (the default) labels nothing. Read by the pull request only where github is true; the janitor's check reads it either way, holding each card it proposes to labels at least one rule reads where there are rules."
    default: ""
    group: Labels
  skillSignRuns:
    type: string
    description: "How many runs a sign must come back in before the janitor suggests a new skill on it: a refused call, a review finding's rule, or a topic a session worked out. One run can be an accident. Read by the janitor's check, which refuses a new-skill card whose signs none came back in that many runs of its skill window."
    default: "3"
    group: Janitor
  skillWindowDays:
    type: string
    description: "How many days, ending on the janitor's period's last day, its skill cards read: a skill is suggested for retiring only where no step loaded it in these days, and a new skill only on signs seen in them. Read by the janitor's check, which refuses a closeout whose skill window is not this long."
    default: "30"
    group: Janitor
  keptSkills:
    type: string
    description: "The skills a person chose to keep, apart by spaces, by their bare names: the janitor's check refuses a retire-skill card for any of them. Each retire card says how to add one: nemia factory upgrade <factory> --to <version> --set \"keptSkills=<the names, old and new>\". Empty (the default) keeps none."
    default: ""
    group: Janitor
---
**Takes:** no card; started on demand.

**Runs:** the janitor reads `nemia stats` since its last run against the period before, writes a short report, and proposes one correction per card: an allow or a deny, a line in an agent or a skill, a skill to write or retire. It also says of each card in play whether it is done, replaced, stale or standing. A person approves the report at its gate; then card nodes file the cards, remove the cards judged done or replaced, and amend the stale ones, each skipping a card written or started since.

**Costs:** one session and a person's read.

**Hands on:** cards in this factory's inbox, unstarted; it starts no run.
