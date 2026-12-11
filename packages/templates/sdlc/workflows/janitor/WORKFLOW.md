---
description: Read how the factory's work went and propose corrections as cards, which a person approves.
settings:
  lightMemoryRequest:
    type: string
    description: "The memory the sessions of the steps that run no test, build or typecheck ask of the machine, a Kubernetes quantity such as 1Gi. Empty asks the daemon's default."
    default: 1Gi
  pullRequestLabels:
    type: string
    description: "The labels the pull request is given from the run's own labels, rules apart by spaces, each key=value:label. Empty labels nothing."
    default: ""
  skillSignRuns:
    type: string
    description: "How many runs a sign must come back in before the janitor suggests a new skill on it."
    default: "3"
  skillWindowDays:
    type: string
    description: "How many days, ending on the period's last day, the janitor's skill cards read."
    default: "30"
  keptSkills:
    type: string
    description: "The skills a person chose to keep, apart by spaces, by their bare names. Empty keeps none."
    default: ""
---
**Takes:** no card; started on demand.

**Runs:** the janitor reads `nemia stats` since its last run against the period before, writes a short report, and proposes one correction per card: an allow or a deny, a line in an agent or a skill, a skill to write or retire. It also says of each card in play whether it is done, replaced, stale or standing. A person approves the report at its gate; then card nodes file the cards, remove the cards judged done or replaced, and amend the stale ones, each skipping a card written or started since.

**Costs:** one session and a person's read.

**Hands on:** cards in this factory's inbox, unstarted; it starts no run.
